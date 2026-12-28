import { useEffect, useState } from 'react'
import { MERGED_SIDO } from './config.js'

const AIR_REFRESH = 10 * 60 * 1000 // 대기질을 새로 받는 간격

const AIR_SAVED = 'air-last' // 마지막으로 받은 대기질을 저장하는 localStorage 이름

const getJson = (url) => fetch(url).then((response) => {
  if (!response.ok) throw new Error(`서버 응답 ${response.status}`)
  return response.json()
})

function readSaved() {
  try {
    const items = JSON.parse(localStorage.getItem(AIR_SAVED))
    return Array.isArray(items) ? items : undefined
  } catch {
    return undefined
  }
}

function save(items) {
  try {
    localStorage.setItem(AIR_SAVED, JSON.stringify(items))
  } catch {
    // 저장 공간이 막혀 있어도 화면은 그대로 쓸 수 있다
  }
}

// 전국 대기질. status: loading | ok | no-key | error
// 저장해 둔 마지막 값을 먼저 보여 주고, 새 값이 오면 바꾼다
export function useAir() {
  const [air, setAir] = useState(() => ({ status: 'loading', items: readSaved() }))
  useEffect(() => {
    let alive = true
    const load = () =>
      getJson('/api/air')
        .catch((error) => ({ status: 'error', message: error.message }))
        // 새로 받지 못하면 직전 값을 남기고 오류만 알린다
        .then((next) => {
          if (!alive) return
          if (next.status === 'ok') save(next.items)
          setAir((last) => (next.status === 'ok' ? next : { ...next, items: last.items }))
        })
    load()
    const timer = setInterval(load, AIR_REFRESH)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])
  return air
}

// 시도별 평균과 측정 시각. 값이 없는 측정소는 뺀다
export function averageBySido(items = []) {
  const result = {}
  for (const metric of ['pm25', 'pm10']) {
    const sums = {}
    for (const item of items) {
      if (item[metric] == null) continue
      sums[item.sido] ??= [0, 0]
      sums[item.sido][0] += item[metric]
      sums[item.sido][1] += 1
    }
    for (const [sido, [sum, count]] of Object.entries(sums)) (result[sido] ??= {})[metric] = Math.round(sum / count)
  }
  for (const item of items) {
    const sido = result[item.sido]
    if (sido && (!sido.time || item.time > sido.time)) sido.time = item.time
  }
  for (const [sido, merged] of Object.entries(MERGED_SIDO)) {
    if (!result[sido] && result[merged]) result[sido] = { ...result[merged], merged: true }
  }
  return result
}
