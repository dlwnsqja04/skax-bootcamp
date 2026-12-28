import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { SECTIONS } from './content.js'

const SHOTS = SECTIONS.map((section) => section.shot)
const FULL_TURN = Math.PI * 2
const DRAG_SPEED = 0.008 // 1px 끌 때 도는 각도(라디안)
const MAX_TILT = 1.2 // 위아래로 기울일 수 있는 최대 각도(라디안)
const RETURN_SPEED = 11 // 손을 뗐을 때 돌아오는 빠르기. 클수록 빠르다(11이면 약 0.4초)
const UP = new Vector3(0, 1, 0)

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

// 구역에 맞춰 카메라를 움직이고, 드래그하면 자동차를 돌렸다가 손을 떼면 원래 각도로 되돌린다
export default function Product({ index, stageRef, onDragChange, children }) {
  const product = useRef(null)
  const lookAt = useRef(new Vector3())
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const motion = useRef({ at: index, yaw: 0, tilt: 0, dragging: false })

  const turn = useRef({ yaw: new Quaternion(), tilt: new Quaternion(), roll: new Quaternion(), axis: new Vector3() })

  useEffect(() => {
    const el = stageRef.current
    const m = motion.current
    let last = null

    const down = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      el.setPointerCapture(e.pointerId)
      last = { x: e.clientX, y: e.clientY }
      m.dragging = true
      onDragChange(true)
    }
    const move = (e) => {
      if (!last || !e.isPrimary) return
      m.yaw += (e.clientX - last.x) * DRAG_SPEED
      // 터치에서는 위아래로 미는 동작을 구역 이동에 쓴다
      if (e.pointerType !== 'touch') {
        m.tilt = clamp(m.tilt + (e.clientY - last.y) * DRAG_SPEED, -MAX_TILT, MAX_TILT)
      }
      last = { x: e.clientX, y: e.clientY }
    }
    const up = () => {
      if (!last) return
      last = null
      m.dragging = false
      // 여러 바퀴 돌렸어도 가까운 쪽으로 돌아오게 한다
      m.yaw -= Math.round(m.yaw / FULL_TURN) * FULL_TURN
      onDragChange(false)
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('lostpointercapture', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('lostpointercapture', up)
    }
  }, [stageRef, onDragChange])

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.1)
    const m = motion.current

    // 정해진 시간에 맞춰 목표 구역까지 일정하게 진행한다. 스크롤 세기는 관여하지 않는다
    const calm = reducedMotion.matches
    const gap = index - m.at
    if (gap !== 0) {
      const segment = gap > 0 ? Math.floor(m.at) + 1 : Math.ceil(m.at)
      const advance = delta / SHOTS[segment].seconds
      m.at = calm || Math.abs(gap) <= advance ? index : m.at + Math.sign(gap) * advance
    }

    if (!m.dragging) {
      m.yaw = damp(m.yaw, 0, RETURN_SPEED, delta)
      m.tilt = damp(m.tilt, 0, RETURN_SPEED, delta)
    }

    const shot = shotAt(m.at)

    // 카메라가 어느 쪽에 있든, 위아래로 끌면 화면에서 위아래로 기울게 한다
    const { yaw, tilt, roll, axis } = turn.current
    yaw.setFromAxisAngle(UP, m.yaw)
    tilt.setFromAxisAngle(axis.set(Math.cos(shot.orbit), 0, -Math.sin(shot.orbit)), m.tilt)
    roll.setFromAxisAngle(axis.set(Math.sin(shot.orbit), 0, Math.cos(shot.orbit)), calm ? 0 : shot.swing)
    product.current.quaternion.copy(roll).multiply(tilt).multiply(yaw)
    product.current.position.y = calm ? 0 : shot.lift

    // 세로 화면은 글이 아래에 오므로 제품을 위쪽에 두고 확대를 줄인다
    const aspect = size.width / size.height
    const portrait = aspect < 1
    const fill = portrait ? shot.zoom * aspect : shot.zoom * Math.min(1, aspect / 1.6)
    const distance = 1 / (fill * 2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))

    // 카메라를 제품 둘레의 궤도에 올리고 부위를 바라보게 한다
    lookAt.current.fromArray(shot.target)
    camera.position
      .setFromSphericalCoords(distance, Math.PI / 2 - shot.height, shot.orbit)
      .add(lookAt.current)
    camera.lookAt(lookAt.current)
    camera.updateMatrixWorld()

    // 구도는 그대로 두고 화면에서의 위치만 옆으로(세로 화면은 위로) 옮긴다
    const x = portrait ? shot.x * 0.12 : shot.x
    const y = portrait ? 0.3 : 0
    camera.setViewOffset(
      size.width, size.height,
      (-x * size.width) / 2, (y * size.height) / 2,
      size.width, size.height,
    )
  })

  return <group ref={product}>{children}</group>
}
