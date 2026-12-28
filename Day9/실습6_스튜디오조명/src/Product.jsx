import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Vector3 } from 'three'
import { SECTIONS } from './content.js'

const SHOTS = SECTIONS.map((section) => section.shot)
const FULL_TURN = Math.PI * 2
const DRAG_SPEED = 0.008 // 1px 끌 때 도는 각도(라디안)
// 케이블 때문에 모델 중심이 한쪽으로 치우쳐 있어, 헤드폰의 세로축을 회전 중심으로 쓴다
const AXIS = [0.08, 0, 0.074]

const { lerp, damp, clamp } = MathUtils
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// t가 start ~ end를 지나는 동안 0에서 1로 변한다
const span = (t, start, end) => clamp((t - start) / (end - start), 0, 1)
const easeFast = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2) // 가운데에서 확 빨라진다
const easeSlow = (t) => (1 - Math.cos(Math.PI * t)) / 2 // 처음부터 끝까지 완만하다

// 진행 위치 하나로 카메라 구도를 계산한다. 1이면 두 번째 구역, 1.5면 두 번째와 세 번째의 중간이다.
// 다른 상태를 쓰지 않으므로, 이전 구역으로 갈 때는 같은 길을 그대로 되돌아간다.
function shotAt(at) {
  const from = Math.min(Math.floor(at), SHOTS.length - 2)
  const a = SHOTS[from]
  const b = SHOTS[from + 1]
  const t = at - from

  const turn = easeFast(span(t, 0, 0.7)) // 회전은 앞쪽 70%에서 빠르게 끝낸다
  const approach = easeSlow(span(t, 0.15, 1)) // 접근은 늦게 시작해 끝까지 서서히 이어진다
  const slide = easeSlow(t)
  const wave = Math.sin(Math.PI * t) ** 2 // 넘어가는 동안 커졌다가 0으로 돌아온다

  return {
    orbit: lerp(a.orbit, b.orbit, turn),
    height: lerp(a.height, b.height, slide),
    x: lerp(a.x, b.x, slide),
    zoom: a.zoom * (b.zoom / a.zoom) ** approach, // 비율로 섞어야 확대 속도가 일정하게 느껴진다
    target: a.target.map((value, axis) => lerp(value, b.target[axis], approach)),
    swing: b.swing * wave,
    lift: b.lift * wave,
  }
}

// children: 중심이 원점이고 높이가 1인 3D 모형
export default function Product({ index, stageRef, children }) {
  const product = useRef(null)
  const lookAt = useRef(new Vector3())
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const motion = useRef({ at: index, yaw: 0, tilt: 0, velocity: 0, dragging: false })

  // 드래그와 방향키로 돌리기
  useEffect(() => {
    const el = stageRef.current
    const m = motion.current
    let last = null

    const down = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      el.setPointerCapture(e.pointerId)
      last = { x: e.clientX, y: e.clientY, time: e.timeStamp }
      m.dragging = true
      m.velocity = 0
    }
    const move = (e) => {
      if (!last || !e.isPrimary) return
      const angle = (e.clientX - last.x) * DRAG_SPEED
      const seconds = Math.max(e.timeStamp - last.time, 1) / 1000
      m.yaw += angle
      m.velocity = clamp(lerp(m.velocity, angle / seconds, 0.5), -12, 12)
      // 터치에서는 위아래로 미는 동작을 구역 이동에 쓴다
      if (e.pointerType !== 'touch') {
        m.tilt = clamp(m.tilt + (e.clientY - last.y) * DRAG_SPEED, -1.3, 1.3)
      }
      last = { x: e.clientX, y: e.clientY, time: e.timeStamp }
    }
    const up = (e) => {
      if (!last) return
      // 멈춘 채로 잡고 있다가 놓으면 관성 없이 그 자리에 선다
      if (e.timeStamp - last.time > 80) m.velocity = 0
      last = null
      m.dragging = false
    }
    const key = (e) => {
      if (e.key === 'ArrowLeft') m.yaw -= 0.2
      else if (e.key === 'ArrowRight') m.yaw += 0.2
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('keydown', key)
    }
  }, [stageRef])

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.1)
    const m = motion.current

    // 정해진 시간에 맞춰 목표 구역까지 일정하게 진행한다. 스크롤 세기는 관여하지 않는다
    const calm = reducedMotion.matches
    const before = m.at
    const gap = index - m.at
    if (gap !== 0) {
      const segment = gap > 0 ? Math.floor(m.at) + 1 : Math.ceil(m.at)
      const advance = delta / SHOTS[segment].seconds
      m.at = calm || Math.abs(gap) <= advance ? index : m.at + Math.sign(gap) * advance
    }
    const moved = m.at - before

    if (!m.dragging) {
      m.yaw += m.velocity * delta
      m.velocity = damp(m.velocity, 0, 2.5, delta)
    }
    // 구역을 옮기면 드래그로 돌린 만큼 되돌려 정해진 구도로 맞춘다
    if (moved !== 0) {
      const rest = Math.exp(-Math.abs(moved) * 8)
      m.yaw = (m.yaw - Math.round(m.yaw / FULL_TURN) * FULL_TURN) * rest
      m.tilt *= rest
    }

    const shot = shotAt(m.at)

    product.current.rotation.set(m.tilt, m.yaw, calm ? 0 : shot.swing)
    product.current.position.y = calm ? 0 : shot.lift

    // 세로 화면은 글이 아래에 오므로 제품을 위쪽에 두고 확대를 줄인다
    const aspect = size.width / size.height
    const portrait = aspect < 1
    const fill = portrait ? Math.min(0.42, aspect * 0.9) * (shot.zoom / 0.62) ** 0.65 : shot.zoom * Math.min(1, aspect / 1.45)
    const distance = 1 / (fill * 2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))

    // 카메라를 제품 둘레의 궤도에 올리고 부위를 바라보게 한다
    lookAt.current.fromArray(shot.target)
    camera.position
      .setFromSphericalCoords(distance, Math.PI / 2 - shot.height, shot.orbit)
      .add(lookAt.current)
    camera.lookAt(lookAt.current)

    // 구도는 그대로 두고 화면에서의 위치만 옆으로(세로 화면은 위로) 옮긴다
    const x = portrait ? shot.x * 0.3 : shot.x
    const y = portrait ? 0.3 : 0
    camera.setViewOffset(
      size.width, size.height,
      (-x * size.width) / 2, (y * size.height) / 2,
      size.width, size.height,
    )
  })

  return (
    <group ref={product}>
      <group position={AXIS.map((value) => -value)}>{children}</group>
    </group>
  )
}
