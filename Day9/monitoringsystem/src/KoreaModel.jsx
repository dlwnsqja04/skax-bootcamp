import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { BufferGeometry, Color, Float32BufferAttribute, FileLoader, MathUtils, ShapeUtils, Vector2, Vector3 } from 'three'
import { DAEGU_COLOR, gradeOf, PLATE_THICKNESS, shortName, SIDO } from './config.js'
import { onGlobe } from './geo.js'

const THICKNESS = PLATE_THICKNESS
const NO_DATA_COLOR = '#13235c' // 아직 값이 없는 시도
const DIM_COLOR = '#0a0e15' // 대구로 들어갔을 때 묻어 두는 색
const target = new Color()

const raised = (point) => point.clone().multiplyScalar(1 + THICKNESS)

// 시도 경계를 지구 표면의 제자리에서 솟아오르는 판으로 만든다
// 아랫면은 반지름 1, 윗면은 반지름 1 + THICKNESS. 마우스 판정이 보이는 높이와 맞도록 다 올라온
// 모습으로 만들고, 올라오는 동안에는 lift가 1인 점을 rise에 따라 낮춰 그린다
function makePlate({ type, coordinates }) {
  const positions = []
  const normals = []
  const lifts = []
  const edges = []
  const push = (point, normal, lift) => {
    positions.push(point.x, point.y, point.z)
    normals.push(normal.x, normal.y, normal.z)
    lifts.push(lift)
  }
  for (const rings of type === 'Polygon' ? [coordinates] : coordinates) {
    const outlines = rings.map((ring) => ring.slice(0, -1).map(([lon, lat]) => new Vector2(lon, lat)))
    const [outer, ...holes] = outlines
    if (ShapeUtils.isClockWise(outer)) outer.reverse()
    for (const hole of holes) if (!ShapeUtils.isClockWise(hole)) hole.reverse()
    const flat = outlines.flat().map(({ x, y }) => onGlobe(x, y))
    for (const triangle of ShapeUtils.triangulateShape(outer, holes)) {
      for (const index of triangle) push(raised(flat[index]), flat[index], 1)
    }
    for (const outline of outlines) {
      const points = outline.map(({ x, y }) => onGlobe(x, y))
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]
        const side = new Vector3().subVectors(b, a).cross(a).normalize()
        for (const [point, lift] of [[a, 0], [b, 0], [a, 1], [b, 0], [b, 1], [a, 1]]) push(lift ? raised(point) : point, side, lift)
        edges.push(a, b)
      })
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('lift', new Float32BufferAttribute(lifts, 1))
  return { geometry, edges }
}

// blend: 지금 보이는 정도를 담은 ref { model, city }. dimmed: 대구를 보는 동안 판을 어둡게 묻는다
// active: 모형이 다 올라와 마우스에 반응하는 상태
export default function KoreaModel({ blend, dimmed, active, averages, metric, onHover, onEnterDaegu }) {
  const text = useLoader(FileLoader, '/data/provinces.geojson')
  const plates = useMemo(() => JSON.parse(text).features.map(({ properties, geometry }) => ({ name: shortName(properties.name), fullName: properties.name, ...makePlate(geometry) })), [text])
  const edges = useMemo(() => plates.flatMap((plate) => plate.edges), [plates])
  const rise = useMemo(() => ({ value: 0 }), [])
  const group = useRef(null)
  const lines = useRef(null)
  const painted = plates.some(({ name }) => averages[name]?.[metric] != null)

  // 모형을 떠나면 마우스 패널도 닫는다
  useEffect(() => {
    if (!active) return
    return () => onHover(null)
  }, [active, onHover])

  // 모든 판이 같은 rise 값을 함께 쓴다
  const lift = useMemo(
    () => (shader) => {
      shader.uniforms.rise = rise
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float lift;\nuniform float rise;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed *= mix(1.0, (1.0 + rise * ${THICKNESS}) / ${1 + THICKNESS}, lift);`)
    },
    [rise],
  )

  useFrame((_, delta) => {
    const t = blend.current.model
    const opacity = MathUtils.smoothstep(t, 0.05, 0.4)
    rise.value = MathUtils.smoothstep(t, 0.15, 1)
    group.current.visible = opacity > 0
    group.current.traverse(({ material }) => {
      if (!material) return
      material.opacity = opacity
      // 새 값이 오거나 항목을 바꾸면 색이 서서히 바뀐다
      if (material.userData.paint) material.color.lerp(target.set(material.userData.paint), 1 - Math.exp(-6 * Math.min(delta, 0.1)))
    })
    // 경계선은 윗면 바로 위에 얹혀 함께 올라간다
    // 대구로 들어가면 시도 경계선을 숨긴다
    const lineOpacity = opacity * (1 - MathUtils.smoothstep(blend.current.city, 0, 0.5))
    lines.current.visible = lineOpacity > 0
    lines.current.traverse(({ material }) => {
      if (material) material.opacity = lineOpacity
    })
    lines.current.scale.setScalar(1 + rise.value * THICKNESS + 0.00012)
  })

  return (
    <group ref={group}>
      {plates.map(({ name, fullName, geometry }) => {
        const value = averages[name]?.[metric]
        const paint = dimmed ? DIM_COLOR : name === '대구' ? DAEGU_COLOR : value == null ? NO_DATA_COLOR : gradeOf(metric, value).color
        return (
          <mesh
            key={name}
            geometry={geometry}
            renderOrder={4}
            onPointerMove={active ? (e) => { e.stopPropagation(); onHover(e.buttons ? null : { name, fullName }) } : undefined}
            onClick={active && name === '대구' ? (e) => { if (e.delta < 6) onEnterDaegu() } : undefined}
            onPointerOut={active ? () => onHover(null) : undefined}
          >
            <meshLambertMaterial userData={{ paint }} transparent onBeforeCompile={lift} />
          </mesh>
        )
      })}
      <group ref={lines}>
        <Line points={edges} segments color={painted ? '#0a1330' : '#7b97dc'} lineWidth={1.5} transparent renderOrder={5} />
      </group>
      {active &&
        Object.entries(SIDO).map(([name, [lon, lat]]) => {
          const value = averages[name]?.[metric]
          const enter = name === '대구'
          const Tag = enter ? 'button' : 'div'
          return (
            <Html key={name} position={onGlobe(lon, lat, 1 + THICKNESS)} center zIndexRange={enter ? [9, 9] : [8, 1]} style={{ pointerEvents: 'none' }}>
              <Tag className="sido" data-enter={enter} onClick={enter ? onEnterDaegu : undefined} type={enter ? 'button' : undefined} onPointerMove={enter ? (e) => { e.stopPropagation(); onHover({ name, fullName: '대구광역시' }) } : undefined} onPointerLeave={enter ? () => onHover(null) : undefined}>
                {name}
                {value != null && <b>{value}</b>}
              </Tag>
            </Html>
          )
        })}
    </group>
  )
}
