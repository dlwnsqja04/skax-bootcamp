import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Quaternion, Ray, Raycaster, Vector2, Vector3 } from 'three'
import { HOTSPOTS } from './content.js'

// 화면에서의 크기(px). 카메라 거리와 상관없이 일정하게 보이도록 매 프레임 맞춘다
const DOT = 9
const HIT = 24 // 광선이 닿는 범위. 보이는 점보다 넓혀 가리키기 쉽게 한다

const parentTurn = new Quaternion()
const world = new Vector3()
const facing = new Vector3()
const eye = new Vector3()
const hitPoint = new Vector3()
const sight = new Ray()

// anchors: 자동차 표면의 핫스팟 위치
// blockers: 차체를 단순하게 나타낸 상자. 핫스팟이 차 뒤로 가려졌는지 판정한다
// overlayRefs: 핫스팟마다 하나씩 있는 HTML 요소. 여기에 화면 좌표를 넣어 준다
export default function Hotspots({ anchors, blockers, stageRef, overlayRefs, dragging, onHover }) {
  const group = useRef(null)
  const spots = useRef([])
  const pointer = useRef({ position: new Vector2(), inside: false })
  const hovered = useRef(null)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const raycaster = useMemo(() => new Raycaster(), [])
  const normals = useMemo(() => HOTSPOTS.map(({ normal }) => new Vector3(...normal)), [])

  // 마우스 위치를 광선을 쏠 때 쓰는 좌표(-1 ~ 1)로 바꿔 둔다
  useEffect(() => {
    const el = stageRef.current
    const track = (e) => {
      const rect = el.getBoundingClientRect()
      pointer.current.inside = true
      pointer.current.position.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((e.clientY - rect.top) / rect.height) * 2,
      )
    }
    const leave = (e) => {
      // 터치는 손을 떼면 바로 나간 것으로 처리되므로, 다른 곳을 누를 때까지 설명을 남겨 둔다
      if (e.pointerType === 'touch') return
      pointer.current.inside = false
    }
    el.addEventListener('pointermove', track)
    el.addEventListener('pointerdown', track)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', track)
      el.removeEventListener('pointerdown', track)
      el.removeEventListener('pointerleave', leave)
    }
  }, [stageRef])

  useFrame((_, delta) => {
    group.current.updateWorldMatrix(true, true)
    group.current.getWorldQuaternion(parentTurn)
    const perUnit = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2))

    // 카메라 위치를 자동차 기준 좌표로 바꾼다(가림 판정용)
    eye.copy(camera.position)
    group.current.worldToLocal(eye)

    const targets = []
    spots.current.forEach((spot, i) => {
      spot.getWorldPosition(world)
      const distance = world.distanceTo(camera.position)

      // 부위가 카메라를 등지거나, 카메라에서 쏜 광선이 차체에 먼저 막히면 숨긴다
      facing.copy(normals[i]).applyQuaternion(parentTurn)
      const front = facing.dot(camera.position.clone().sub(world).normalize()) > 0.08
      sight.origin.copy(eye)
      sight.direction.copy(anchors[i]).sub(eye).normalize()
      const reach = eye.distanceTo(anchors[i]) - 0.03
      const blocked = blockers.some((box) => {
        const hit = sight.intersectBox(box, hitPoint)
        return hit && eye.distanceTo(hit) < reach
      })
      const visible = front && !blocked
      const [dot, ring, hit] = spot.children
      dot.material.opacity = MathUtils.damp(dot.material.opacity, visible ? 1 : 0, 14, delta)
      ring.material.opacity = dot.material.opacity * 0.55
      if (visible) targets.push(hit)

      // 항상 카메라를 바라보고, 화면에서 같은 크기로 보이게 한다
      spot.quaternion.copy(parentTurn).invert().multiply(camera.quaternion)
      spot.scale.setScalar((distance * perUnit) / size.height)

      // 3D 위치를 화면 좌표로 바꿔 HTML 오버레이를 그 자리에 놓는다
      world.project(camera)
      const x = ((world.x + 1) / 2) * size.width
      const y = ((1 - world.y) / 2) * size.height
      const overlay = overlayRefs.current[i]
      overlay.style.transform = `translate(${x}px, ${y}px)`
      placeCard(overlay.querySelector('.card'), x, y, size)
    })

    // 마우스에서 광선을 쏴 어느 핫스팟에 닿았는지 찾는다
    let next = null
    if (pointer.current.inside && !dragging) {
      group.current.updateWorldMatrix(false, true)
      raycaster.setFromCamera(pointer.current.position, camera)
      next = raycaster.intersectObjects(targets, false)[0]?.object.userData.id ?? null
    }
    if (next !== hovered.current) {
      hovered.current = next
      onHover(next)
    }
  })

  return (
    <group ref={group}>
      {HOTSPOTS.map(({ id }, i) => (
        <group key={id} position={anchors[i]} ref={(el) => { if (el) spots.current[i] = el }}>
          <mesh renderOrder={11}>
            <circleGeometry args={[DOT, 32]} />
            <meshBasicMaterial color="#ffffff" transparent depthTest={false} />
          </mesh>
          <mesh renderOrder={10}>
            <circleGeometry args={[DOT + 6, 32]} />
            <meshBasicMaterial color="#10172b" transparent depthTest={false} />
          </mesh>
          {/* 광선 판정에만 쓰는 보이지 않는 원 */}
          <mesh userData={{ id }} visible={false}>
            <circleGeometry args={[HIT, 24]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// 설명 상자를 핫스팟 바로 위에 두되, 화면 밖으로 나가지 않게 옮긴다
function placeCard(card, x, y, size) {
  const margin = 16
  const gap = 30
  const width = card.offsetWidth
  const height = card.offsetHeight
  const left = MathUtils.clamp(x - width / 2, margin, size.width - width - margin) - x
  const top = y - gap - height < margin ? gap : -gap - height
  card.style.left = `${left}px`
  card.style.top = `${top}px`
}
