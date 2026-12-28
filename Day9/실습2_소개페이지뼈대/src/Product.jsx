import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils } from 'three'
import Character, { CHARACTER_WIDTH } from './Character.jsx'
import { SECTIONS } from './content.js'

const STAGES = SECTIONS.map((section) => section.stage)
const SECONDS_PER_TURN = 8 // 가만히 둘 때 한 바퀴(360도) 도는 시간
const SPIN = (Math.PI * 2) / SECONDS_PER_TURN
const DRAG_SPEED = 0.008 // 1px 끌 때 도는 각도(라디안)
const FULL_TURN = Math.PI * 2

const { lerp, damp, clamp, smoothstep } = MathUtils

// 스크롤 위치를 0 ~ (섹션 수 - 1) 사이 값으로 바꾼다.
// 문구가 고정된 동안에는 멈추고, 다음 섹션으로 넘어가는 동안에만 변한다.
function readStage() {
  const section = document.querySelector('.section')
  if (!section) return 0
  const raw = clamp(window.scrollY / section.offsetHeight, 0, STAGES.length - 1)
  const index = Math.floor(raw)
  const hold = 1 - window.innerHeight / section.offsetHeight
  return index + smoothstep(raw - index, hold, 1)
}

export default function Product({ color, stageRef }) {
  const tiltGroup = useRef(null)
  const turnGroup = useRef(null)
  const viewport = useThree((state) => state.viewport)
  const motion = useRef({ stage: readStage(), yaw: -1.1, velocity: SPIN, tilt: 0, dragging: false, touched: false })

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
      m.touched = true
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
      // 멈춘 채로 잡고 있다가 놓으면 관성 없이 원래 회전으로 돌아간다
      if (e.timeStamp - last.time > 80) m.velocity = 0
      last = null
      m.dragging = false
    }
    const key = (e) => {
      if (e.key === 'ArrowLeft') m.yaw -= 0.2
      else if (e.key === 'ArrowRight') m.yaw += 0.2
      else return
      m.touched = true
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

    const before = m.stage
    m.stage = damp(m.stage, readStage(), 7, delta)
    // 다음 섹션으로 넘어가면 드래그로 준 기울기를 되돌린다
    m.tilt *= Math.exp(-Math.abs(m.stage - before) * 5)

    const index = Math.min(Math.floor(m.stage), STAGES.length - 2)
    const t = m.stage - index
    const from = STAGES[index]
    const to = STAGES[index + 1]
    const mix = (name) => lerp(from[name], to[name], t)

    // face가 있는 섹션에서는 그 각도로 정면을 보여 주고, 없으면 계속 돈다.
    // 직접 돌린 뒤에는 다음 섹션으로 넘어갈 때까지 정면으로 되돌리지 않는다.
    if (Math.abs(m.stage - before) > 0.002) m.touched = false
    const nearest = SECTIONS[Math.round(m.stage)].stage
    const facing = nearest.face !== undefined && !m.touched
    if (!m.dragging) {
      m.velocity = damp(m.velocity, facing ? 0 : SPIN, 2, delta)
      m.yaw += m.velocity * delta
      if (facing) {
        const gap = nearest.face - m.yaw
        m.yaw += (gap - Math.round(gap / FULL_TURN) * FULL_TURN) * (1 - Math.exp(-4 * delta))
      }
    }

    // 세로 화면에서는 문구가 아래에 오므로 제품을 위쪽에 둔다. 첫 화면은 제목 아래에 둔다
    const { width, height } = viewport
    const portrait = width < height
    const size = portrait ? Math.min(width * 0.7, height * 0.36) : Math.min(height * 0.62, width * 0.3)

    tiltGroup.current.position.set(
      portrait ? 0 : (mix('x') * width) / 2,
      height * lerp(-0.09, portrait ? 0.13 : 0.03, Math.min(m.stage, 1)),
      0,
    )
    tiltGroup.current.rotation.x = mix('tilt') + m.tilt
    const zoom = portrait ? 1 + (mix('zoom') - 1) * 0.5 : mix('zoom')
    tiltGroup.current.scale.setScalar((size / CHARACTER_WIDTH) * zoom)
    turnGroup.current.rotation.y = m.yaw + mix('turn') * FULL_TURN
  })

  return (
    <group ref={tiltGroup}>
      <group ref={turnGroup}>
        <Character color={color} />
      </group>
    </group>
  )
}
