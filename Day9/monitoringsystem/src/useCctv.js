import { useCallback, useRef, useState } from 'react'

const SAVED = 'cctv-daegu' // 받은 목록을 저장하는 localStorage 이름 { time, items }
const DAY = 24 * 60 * 60 * 1000

function readSaved() {
  try {
    const { time, items } = JSON.parse(localStorage.getItem(SAVED))
    return Date.now() - time < DAY && Array.isArray(items) ? items : null
  } catch {
    return null
  }
}

function save(items) {
  try {
    localStorage.setItem(SAVED, JSON.stringify({ time: Date.now(), items }))
  } catch {
    // 저장 공간이 막혀 있어도 화면은 그대로 쓸 수 있다
  }
}

// 대구 CCTV 목록. 한 달에 100번만 부를 수 있어서 스스로 부르지 않는다
// load: CCTV 버튼을 누를 때 부른다. 하루 안에 받은 목록이 있으면 그것을 쓴다
// refresh: 영상이 재생되지 않을 때 새 주소를 받는다. 새 목록을 돌려준다
export function useCctv() {
  const [cctv, setCctv] = useState({ status: 'idle' })
  const waiting = useRef(null)

  const request = useCallback((url) => {
    // 이미 부르는 중이면 그 결과를 함께 쓴다
    waiting.current ??= fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`서버 응답 ${response.status}`)
        return response.json()
      })
      .catch((error) => ({ status: 'error', message: error.message }))
      .then((result) => {
        waiting.current = null
        if (result.status === 'ok') save(result.items)
        return result.status === 'no-key' ? { status: 'error', message: '.env.local 파일에 ITS_KEY가 없습니다' } : result
      })
    return waiting.current
  }, [])

  const load = useCallback(async () => {
    const items = readSaved()
    if (items) {
      setCctv({ status: 'ok', items })
      return
    }
    setCctv({ status: 'loading' })
    setCctv(await request('/api/cctv'))
  }, [request])

  const refresh = useCallback(async () => {
    const result = await request('/api/cctv?fresh=1')
    if (result.status !== 'ok') throw new Error(result.message)
    setCctv(result)
    return result.items
  }, [request])

  return { ...cctv, load, refresh }
}
