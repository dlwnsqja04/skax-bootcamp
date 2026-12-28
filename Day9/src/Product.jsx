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

// 스크롤 위치를 섹션 단위로 바꾼다. 2.3이면 세 번째 섹션이 30% 지나간 상태다.
// hold: 글이 화면에 고정된 구간의 비율. 이 구간이 지나면 다음 섹션으로 넘어가기 시작한다
function readScroll() {
  const section = document.querySelector('.section')
  if (!section) return { at: 0, hold: 0.5 }
  return {
    at: clamp(window.scrollY / section.offsetHeight, 0, SHOTS.length - 1),
    hold: 1 - window.innerHeight / section.offsetHeight,
  }
}

// 스크롤 위치 하나로 카메라 구도를 계산한다.
// 시간이나 이전 상태를 쓰지 않으므로, 위로 올리면 같은 길을 그대로 되돌아간다.
function shotAt(at, hold) {
  const shot = { ...SHOTS[0], target: [...SHOTS[0].target], swing: 0, lift: 0 }

  for (let i = 1; i < SHOTS.length; i++) {
    const next = SHOTS[i]
    const start = i - 1 + hold
    if (at <= start) break
    const length = i - start

    // 회전은 전환 구간의 앞쪽 70%에서 빠르게 끝낸다
    const turn = easeFast(span(at, start, start + length * 0.7))
    // 접근은 늦게 시작해서, linger만큼 다음 섹션의 글을 읽는 동안에도 서서히 이어진다
    const approach = easeSlow(span(at, start + length * 0.15, i + next.linger))
    const slide = easeSlow(span(at, start, i))

    shot.orbit = lerp(shot.orbit, next.orbit, turn)
    shot.height = lerp(shot.height, next.height, slide)
    shot.x = lerp(shot.x, next.x, slide)
    // 배율은 비율로 섞어야 확대 속도가 일정하게 느껴진다
    shot.zoom *= (next.zoom / shot.zoom) ** approach
    shot.target = shot.target.map((value, axis) => lerp(value, next.target[axis], approach))

    // 넘어가는 동안 제품이 기울며 떠올랐다가 제자리로 돌아온다
    const wave = Math.sin(Math.PI * span(at, start, i))
    shot.swing += next.swing * wave
    shot.lift += next.lift * wave
  }
  return shot
}

// children: 중심이 원점이고 높이가 1인 3D 모형
export default function Product({ stageRef, children }) {
  const product = useRef(null)
  const lookAt = useRef(new Vector3())
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const motion = useRef({ at: readScroll().at, yaw: 0, tilt: 0, velocity: 0, lean: 0, dragging: false })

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
      // 터치에서는 위아래로 미는 동작을 스크롤로 쓴다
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

    // 휠이 한 칸씩 튀어도 부드럽게 따라가게 한다
    const { at, hold } = readScroll()
    const before = m.at
    m.at = damp(m.at, at, 6, delta)
    const moved = m.at - before

    if (!m.dragging) {
      m.yaw += m.velocity * delta
      m.velocity = damp(m.velocity, 0, 2.5, delta)
    }
    // 스크롤하면 드래그로 돌린 만큼 되돌려 정해진 구도로 맞춘다
    if (Math.abs(moved) > 0.0002) {
      const rest = Math.exp(-Math.abs(moved) * 8)
      m.yaw = (m.yaw - Math.round(m.yaw / FULL_TURN) * FULL_TURN) * rest
      m.tilt *= rest
    }

    const shot = shotAt(m.at, hold)
    const calm = reducedMotion.matches

    // 빠르게 스크롤할수록 제품이 진행 방향으로 더 기운다
    m.lean = damp(m.lean, calm ? 0 : clamp((moved / delta) * 0.12, -0.2, 0.2), 5, delta)
    product.current.rotation.set(m.tilt + m.lean, m.yaw, calm ? 0 : shot.swing)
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
