import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { Color, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import CctvIcons from './CctvIcons.jsx'
import { CITY, EARTH_KM, gradeOf, METRICS, PLATE_THICKNESS } from './config.js'
import { onGlobe } from './geo.js'

const BUILDING_COLOR = new Color('#a4a9af')
const COVER_COLOR = new Color('#1b2a44')
const LINE_COLOR = '#ffd93b'
const BLINK_SECONDS = 3
const COVER_LIFT = 0.004 // 덮개를 땅 위로 띄우는 높이(km)
const calm = matchMedia('(prefers-reduced-motion: reduce)')

// 구마다 조금씩 다른 빠르기(2.4~3.6초)로 0(어두움)과 1(밝음) 사이를 오간다
const brightness = (n, count, time) => {
  if (calm.matches) return n % 2 // 움직임을 줄인 기기에서는 깜박이지 않는다
  const seconds = BLINK_SECONDS * (0.8 + (0.4 * n) / Math.max(count - 1, 1))
  return 0.5 - 0.5 * Math.cos((time / seconds + n * 0.37) * Math.PI * 2)
}

// 한반도 판 윗면의 대구 자리. 이 안에서는 1이 1km이고 y가 위쪽이다
const up = onGlobe(CITY.lon, CITY.lat)
const east = new Vector3(0, 1, 0).cross(up).normalize()
const south = new Vector3().crossVectors(east, up)
const PLACE = {
  position: up.clone().multiplyScalar(1 + PLATE_THICKNESS),
  quaternion: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(east, up, south)),
  scale: 1 / EARTH_KM,
}

// blend: 지금 보이는 정도 { model, city }. active: 도착해서 이름표를 보여 줄 수 있는 상태
// layers: 화면에 보일 자료 { buildings, air }, cameras: CCTV를 켰을 때 보여 줄 목록
// zones: 구 영역을 켰는지, onZone: 누른 구를 알린다
export default function City({ map, blend, active, stations, cameras, metric, layers, zones, onZone, selected, onSelect, camera, onCamera }) {
  const group = useRef(null)
  const solid = useRef(null)
  const covers = useRef(null)

  // 바닥 그림을 한 장씩 미리 그래픽 카드로 넘겨, 대구에 들어갈 때 화면이 멈추지 않게 한다
  const gl = useThree((state) => state.gl)
  useEffect(() => {
    const waiting = map.ground.map(({ texture }) => texture)
    const timer = setInterval(() => {
      const texture = waiting.shift()
      if (texture) gl.initTexture(texture)
      else clearInterval(timer)
    }, 30)
    return () => clearInterval(timer)
  }, [map, gl])

  // 대구로 내려오는 동안 서서히 나타난다
  useFrame(({ clock }) => {
    const opacity = MathUtils.smoothstep(blend.current.city, 0.15, 0.6)
    group.current.visible = opacity > 0
    solid.current.traverse(({ material }) => {
      if (!material) return
      material.opacity = opacity
      material.transparent = opacity < 1
    })

    // 구 영역: 덮개와 건물의 투명도와 밝기만 바꾼다
    const count = map.districts.length
    map.districts.forEach(({ name }, n) => {
      const light = zones ? brightness(n, count, clock.elapsedTime) : 1
      const cover = covers.current?.getObjectByName(name)
      if (cover) {
        cover.material.opacity = MathUtils.lerp(0.8, 0.12, light) * opacity
        cover.material.color.copy(COVER_COLOR).multiplyScalar(MathUtils.lerp(0.15, 1.6, light))
      }
      const block = solid.current.getObjectByName(name)
      if (block) {
        block.material.color.copy(BUILDING_COLOR).multiplyScalar(MathUtils.lerp(0.28, zones ? 1.15 : 1, light))
        block.material.opacity = MathUtils.lerp(0.55, 1, light) * opacity
        block.material.transparent = zones || opacity < 1
      }
    })
  })

  const pick = (name) => (e) => {
    // CCTV 아이콘을 누른 것이면 아이콘에 맡긴다
    if (e.delta >= 6 || e.intersections.some(({ object }) => object.isSprite)) return
    e.stopPropagation()
    onZone(name)
  }

  return (
    <group ref={group} {...PLACE}>
      <group ref={solid}>
        {map.ground.map(({ key, geometry, texture }) => (
          <mesh key={key} geometry={geometry}>
            <meshLambertMaterial map={texture} />
          </mesh>
        ))}
        <mesh geometry={map.walls}>
          <meshBasicMaterial color="#1c222a" side={2} />
        </mesh>
        {layers.buildings && map.buildings.map(({ name, geometry }) => (
          <mesh key={name} name={name} geometry={geometry} renderOrder={2} onClick={zones && active ? pick(name) : undefined}>
            <meshLambertMaterial color={BUILDING_COLOR} flatShading side={2} />
          </mesh>
        ))}
      </group>
      {zones && (
        <group ref={covers}>
          {map.districts.map(({ name, geometry, outline }) => (
            <group key={name}>
              <mesh name={name} geometry={geometry} position={[0, COVER_LIFT, 0]} renderOrder={1} onClick={active ? pick(name) : undefined}>
                <meshBasicMaterial transparent depthWrite={false} />
              </mesh>
              <Line points={outline} segments color={LINE_COLOR} lineWidth={2.5} renderOrder={3} raycast={() => null} />
            </group>
          ))}
        </group>
      )}
      {active && (
        <>
          {map.districts.map(({ name, center: [x, y, z] }) => (
            <Html key={`${name}-${zones}`} position={[x, y + 0.15, z]} center zIndexRange={zones ? [8, 7] : [2, 0]} style={{ pointerEvents: 'none' }}>
              <span className="district" data-zone={zones}>{name}</span>
            </Html>
          ))}
          {layers.air && stations.map((item) => item.position && (item[metric] != null || selected?.id === item.id) && <Station key={item.id} item={item} metric={metric} selected={selected?.id === item.id} onSelect={onSelect} />)}
          {cameras.length > 0 && <CctvIcons items={cameras} selected={camera} onSelect={onCamera} place={map.place} />}
        </>
      )}
    </group>
  )
}

// 측정소 기둥: 농도가 높을수록 높고, 등급에 따라 색이 다르다
function Station({ item, metric, selected, onSelect }) {
  const bar = useRef(null)
  const { color } = gradeOf(metric, item[metric])
  const height = 0.2 + Math.min(item[metric] / METRICS[metric].limits[2], 2) * 1.2

  useFrame((_, delta) => {
    bar.current.scale.y = MathUtils.damp(bar.current.scale.y, height, 5, delta)
  })

  return (
    <group position={item.position}>
      <group ref={bar} scale={[1, 0.01, 1]}>
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 1, 24]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} />
        </mesh>
      </group>
      <Html position={[0, height + 0.1, 0]} center zIndexRange={selected ? [9, 9] : [6, 3]}>
        <button className="value" type="button" data-selected={selected} style={{ '--grade': color }} onClick={() => onSelect(item)}>
          {item[metric] ?? '–'}
          {selected && <span>{item.station}</span>}
        </button>
      </Html>
    </group>
  )
}

// 이름으로 동 위치를 찾아 측정소를 지도에 놓는다. API는 측정소의 좌표를 주지 않는다
export function useStations(air, map) {
  return useMemo(() => {
    const list = air.items?.filter((item) => item.sido === '대구') ?? []
    return list.map((item) => {
      const place = map?.places[item.station]
      return {
        ...item,
        id: `air-${item.station}`,
        district: place && map.districtOf(...place),
        position: place && map.place(...place),
      }
    })
  }, [air, map])
}
