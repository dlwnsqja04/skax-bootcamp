import { useEffect, useRef, useState } from 'react'

const QUIET = 150 // 휠 신호가 이만큼(ms) 끊기면 스크롤 한 번이 끝난 것으로 본다
const MIN_WHEEL = 3 // 손가락이 살짝 닿은 정도는 무시한다(px)
const MIN_SWIPE = 40 // 터치로 이만큼 밀면 한 구역 이동한다(px)

const KEYS = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }

// 스크롤의 양과 세기는 버리고 방향만 읽어서, 한 번에 한 구역씩만 이동한다.
// durations[i]: i-1번과 i번 구역 사이를 이동하는 시간(초)
export default function useSectionStep(durations) {
  const [index, setIndex] = useState(0)
  const current = useRef(0)

  useEffect(() => {
    let lockedUntil = 0

    const step = (direction) => {
      const now = performance.now()
      const next = current.current + direction
      if (now < lockedUntil || next < 0 || next >= durations.length) return
      // 전환이 끝날 때까지 다음 입력을 받지 않는다
      lockedUntil = now + durations[Math.max(current.current, next)] * 1000
      current.current = next
      setIndex(next)
    }

    // 휠과 트랙패드: 트랙패드는 손을 뗀 뒤에도 관성 신호가 이어지므로, 이어진 신호 전체를 한 번으로 센다
    let gesture = null
    const wheel = (e) => {
      if (e.ctrlKey) return // 확대/축소 동작
      e.preventDefault()
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return

      const now = performance.now()
      const amount = Math.abs(e.deltaY) * (e.deltaMode === 0 ? 1 : 16)
      const direction = Math.sign(e.deltaY)

      // 관성이 거의 사라진 뒤 갑자기 커지면 손으로 다시 민 것이다
      const pushedAgain =
        gesture && gesture.low < gesture.peak * 0.2 && amount > 25 && amount > gesture.low * 5
      if (!gesture || now - gesture.time > QUIET || direction !== gesture.direction || pushedAgain) {
        gesture = { direction, total: 0, peak: 0, low: Infinity, used: false }
      }
      gesture.time = now
      gesture.total += amount
      if (amount > gesture.peak) {
        gesture.peak = amount
        gesture.low = amount
      }
      gesture.low = Math.min(gesture.low, amount)

      if (!gesture.used && gesture.total >= MIN_WHEEL) {
        gesture.used = true
        step(direction)
      }
    }

    // 터치: 손가락을 한 번 댔다 뗄 때까지 한 번만 이동한다. 옆으로 미는 동작은 제품 회전에 쓴다
    let touch = null
    const touchStart = (e) => {
      touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
    }
    const touchMove = (e) => {
      if (!touch) return
      const dx = e.touches[0].clientX - touch.x
      const dy = e.touches[0].clientY - touch.y
      if (Math.abs(dx) > MIN_SWIPE && Math.abs(dx) > Math.abs(dy)) touch = null
      else if (Math.abs(dy) > MIN_SWIPE && Math.abs(dy) > Math.abs(dx)) {
        touch = null
        step(dy < 0 ? 1 : -1)
      }
    }

    const key = (e) => {
      if (!KEYS[e.key]) return
      e.preventDefault()
      if (!e.repeat) step(KEYS[e.key])
    }

    window.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('touchstart', touchStart, { passive: true })
    window.addEventListener('touchmove', touchMove, { passive: true })
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('touchstart', touchStart)
      window.removeEventListener('touchmove', touchMove)
      window.removeEventListener('keydown', key)
    }
  }, [durations])

  return index
}
