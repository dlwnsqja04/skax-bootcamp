import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { AdditiveBlending, CanvasTexture, Color, FileLoader, MathUtils, Raycaster, Sphere, SRGBColorSpace, TextureLoader, Vector2, Vector3 } from 'three'
import { fromGlobe } from './geo.js'

const RAD = Math.PI / 180
const KOREA_COLOR = '#6cc8ff'
const KOREA_OPACITY = 0.35

// 한반도 확대 사진(earth-korea-july.jpg)이 덮는 범위
const PATCH = { west: 118, east: 138, south: 28, north: 44 }
const patchArgs = (radius) => [
  radius, 96, 96,
  (PATCH.west + 180) * RAD, (PATCH.east - PATCH.west) * RAD,
  (90 - PATCH.north) * RAD, (PATCH.north - PATCH.south) * RAD,
]

// 한반도 모형으로 넘어가는 정도(0~1)에 따라 지구본과 별이 흐려진다
const globeOpacity = (model) => 1 - MathUtils.smoothstep(model, 0.1, 0.85)

// 드문드문 반짝이는 별
function Stars({ blend, count = 1400 }) {
  const material = useRef(null)
  const [positions, seeds] = useMemo(() => {
    const p = new Float32Array(count * 3)
    const s = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const y = Math.random() * 2 - 1
      const angle = Math.random() * Math.PI * 2
      const r = Math.sqrt(1 - y * y)
      p.set([Math.cos(angle) * r * 40, y * 40, Math.sin(angle) * r * 40], i * 3)
      s[i] = Math.random()
    }
    return [p, s]
  }, [count])
  const uniforms = useMemo(() => ({ time: { value: 0 }, ratio: { value: 1 }, opacity: { value: 1 } }), [])

  useFrame(({ clock, gl }) => {
    material.current.uniforms.time.value = clock.elapsedTime
    material.current.uniforms.ratio.value = gl.getPixelRatio()
    material.current.uniforms.opacity.value = globeOpacity(blend.current.model)
  })

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-seed" args={[seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={`
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute float seed;
          uniform float time, ratio;
          varying float glow;
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
            gl_PointSize = (2.2 + 3.2 * pow(seed, 5.0)) * ratio;
            glow = 0.6 + 0.4 * sin(time * (0.6 + seed * 1.8) + seed * 90.0);
          }`}
        fragmentShader={`
          #include <logdepthbuf_pars_fragment>
          uniform float opacity;
          varying float glow;
          void main() {
            #include <logdepthbuf_fragment>
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), smoothstep(0.5, 0.1, d) * glow * opacity);
          }`}
      />
    </points>
  )
}

// 카메라를 따라다니며 화면 왼쪽 위에서 비추는 햇빛
export function Sun() {
  const light = useRef(null)
  useFrame(({ camera }) => {
    light.current.position.set(-1.6, 1.4, 2).applyQuaternion(camera.quaternion)
  })
  return <directionalLight ref={light} intensity={2.2} color="#fff7ea" />
}

// 확대 사진의 가장자리를 투명하게 풀어 지구 사진과 자연스럽게 이어지게 한다
function makeFade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')
  const image = context.createImageData(256, 256)
  for (let i = 0; i < 256 * 256; i++) {
    const edge = Math.min(i % 256, 255 - (i % 256), Math.floor(i / 256), 255 - Math.floor(i / 256))
    const v = Math.min(edge / 50, 1) * 255
    image.data.set([v, v, v, 255], i * 4)
  }
  context.putImageData(image, 0, 0)
  return new CanvasTexture(canvas)
}

// 대한민국 영역을 확대 사진과 같은 좌표로 칠한다. 같은 방식으로 지구에 입혀서 사진과 정확히 겹친다
function paintKorea(geojson) {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = Math.round((4096 * (PATCH.north - PATCH.south)) / (PATCH.east - PATCH.west))
  const context = canvas.getContext('2d')
  context.fillStyle = '#ffffff'
  context.beginPath()
  for (const { geometry } of geojson.features) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const ring of polygons.flat()) {
      ring.forEach(([lon, lat], i) => {
        const x = ((lon - PATCH.west) / (PATCH.east - PATCH.west)) * canvas.width
        const y = ((PATCH.north - lat) / (PATCH.north - PATCH.south)) * canvas.height
        context[i ? 'lineTo' : 'moveTo'](x, y)
      })
      context.closePath()
    }
  }
  context.fill('evenodd')
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

const skyColor = new Color('#7db8f0')

// 화면의 한 점이 대한민국 영역 위인지 알아낸다
function useKoreaHit(geojson) {
  const camera = useThree((state) => state.camera)
  return useMemo(() => {
    const polygons = geojson.features.flatMap(({ geometry }) => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates))
    const raycaster = new Raycaster()
    const surface = new Sphere(new Vector3(), 1)
    const point = new Vector3()
    const contains = (ring, x, y) => {
      let inside = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]
        const [xj, yj] = ring[j]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
      }
      return inside
    }
    return (e, el) => {
      const rect = el.getBoundingClientRect()
      // 멀리서는 영토가 작게 보이므로 둘레 4px까지 함께 본다
      return [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].some(([dx, dy]) => {
        raycaster.setFromCamera(new Vector2(((e.clientX + dx - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY + dy - rect.top) / rect.height) * 2), camera)
        if (!raycaster.ray.intersectSphere(surface, point)) return false
        const [lon, lat] = fromGlobe(point)
        return polygons.some(([outer]) => contains(outer, lon, lat))
      })
    }
  }, [geojson, camera])
}

// blend: 한반도 모형으로 넘어간 정도(model)를 담은 ref. active: 대한민국을 클릭할 수 있는 상태
export default function Globe({ blend, active, stageRef, onEnterKorea }) {
  const [earth, korea] = useLoader(TextureLoader, ['/textures/earth-blue-marble-july.jpg', '/textures/earth-korea-july.jpg'])
  const border = useLoader(FileLoader, '/data/korea.geojson')
  const geojson = useMemo(() => JSON.parse(border), [border])
  const fade = useMemo(makeFade, [])
  const area = useMemo(() => paintKorea(geojson), [geojson])
  const group = useRef(null)
  const hitKorea = useKoreaHit(geojson)
  useMemo(() => {
    for (const texture of [earth, korea]) {
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 8
      texture.needsUpdate = true
    }
  }, [earth, korea])
  const airUniforms = useMemo(() => ({ tint: { value: skyColor }, opacity: { value: 1 } }), [])

  // 끌지 않고 제자리에서 눌렀다 뗀 것만 클릭으로 본다
  useEffect(() => {
    if (!active) return
    const el = stageRef.current
    let pressed = null
    const down = (e) => {
      pressed = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null
    }
    const move = (e) => {
      if (e.buttons === 0) el.dataset.korea = String(hitKorea(e, el))
    }
    const up = (e) => {
      const still = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6
      pressed = null
      if (still && hitKorea(e, el)) onEnterKorea()
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    return () => {
      el.dataset.korea = 'false'
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
  }, [active, stageRef, hitKorea, onEnterKorea])

  useFrame(() => {
    const opacity = globeOpacity(blend.current.model)
    group.current.visible = opacity > 0
    airUniforms.opacity.value = opacity
    group.current.traverse(({ material }) => {
      if (material && !material.uniforms) material.opacity = opacity * (material.userData.opacity ?? 1)
    })
  })

  return (
    <group ref={group}>
      <Stars blend={blend} />
      <mesh>
        <sphereGeometry args={[1, 192, 128]} />
        <meshStandardMaterial map={earth} transparent roughness={0.85} metalness={0} />
      </mesh>
      <mesh renderOrder={1}>
        <sphereGeometry args={patchArgs(1.0004)} />
        <meshStandardMaterial map={korea} alphaMap={fade} transparent depthWrite={false} roughness={0.85} metalness={0} />
      </mesh>
      <mesh renderOrder={2}>
        <sphereGeometry args={patchArgs(1.0006)} />
        <meshBasicMaterial color={KOREA_COLOR} alphaMap={area} transparent userData={{ opacity: KOREA_OPACITY }} opacity={KOREA_OPACITY} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* 지구 둘레의 옅은 대기 */}
      <mesh renderOrder={3}>
        <sphereGeometry args={[1.025, 96, 64]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
          uniforms={airUniforms}
          vertexShader={`
            #include <common>
            #include <logdepthbuf_pars_vertex>
            varying vec3 vNormal, vView;
            void main() {
              vec4 p = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vView = normalize(-p.xyz);
              gl_Position = projectionMatrix * p;
              #include <logdepthbuf_vertex>
            }`}
          fragmentShader={`
            #include <logdepthbuf_pars_fragment>
            uniform vec3 tint;
            uniform float opacity;
            varying vec3 vNormal, vView;
            void main() {
              #include <logdepthbuf_fragment>
              float facing = max(dot(vNormal, vView), 0.0);
              float rim = pow(1.0 - facing, 3.0) * smoothstep(0.0, 0.35, facing);
              gl_FragColor = vec4(tint, rim * 1.6 * opacity);
            }`}
        />
      </mesh>
    </group>
  )
}
