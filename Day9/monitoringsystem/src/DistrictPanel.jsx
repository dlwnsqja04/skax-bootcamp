import { useState } from 'react'
import { gradeOf, METRICS } from './config.js'
import { DISTRICT_INFO, YEARS } from './districtInfo.js'

// 구 정보: 이름, 날씨, 온도, 미세먼지, 연도별 인구
export default function DistrictPanel({ name, stations, onClose }) {
  const info = DISTRICT_INFO[name]
  // 이미 받아 둔 측정소 값이 있으면 구 평균을 내고, 없으면 예시 값을 쓴다
  const dust = Object.entries(METRICS).map(([id, { label }]) => {
    const values = stations.filter((item) => item.district === name && item[id] != null).map((item) => item[id])
    const value = values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : info[id]
    return { id, label, value, grade: gradeOf(id, value), source: values.length ? `측정소 ${values.length}곳` : '예시' }
  })

  return (
    <section className="panel zone-panel" aria-label="구 정보">
      <header>
        <h2>{name}</h2>
        <button className="close" type="button" aria-label="닫고 도시 전체 보기" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" /></svg>
        </button>
      </header>
      <dl className="facts">
        <div><dt>날씨</dt><dd>{info.weather} <small>예시</small></dd></div>
        <div><dt>온도</dt><dd>{info.temperature.toFixed(1)}℃ <small>예시</small></dd></div>
        {dust.map(({ id, label, value, grade, source }) => (
          <div key={id}><dt>{label}</dt><dd><i style={{ background: grade.color }} />{value} ㎍/㎥ {grade.label} <small>{source}</small></dd></div>
        ))}
      </dl>
      <h3>연도별 인구</h3>
      <p className="meta">단위 만 명, 예시 데이터</p>
      <Trend values={info.population} />
    </section>
  )
}

const [WIDTH, HEIGHT] = [268, 150]
const [LEFT, RIGHT, TOP, BOTTOM] = [34, 256, 22, 124]
const LINE = '#ffd93b'

// 인구 추이 선 그래프. 마우스를 올리면 그 해의 값을 보여 준다
function Trend({ values }) {
  const last = values.length - 1
  const [hovered, setHovered] = useState(null)
  const at = hovered ?? last

  // 변화가 보이도록 값 주변만 확대하고, 눈금은 딱 떨어지는 수로 둔다
  const spread = Math.max(...values) - Math.min(...values)
  const step = [0.2, 0.5, 1, 2, 5].find((size) => spread / size <= 3) ?? 10
  const low = Math.floor(Math.min(...values) / step) * step
  const high = Math.max(Math.ceil(Math.max(...values) / step) * step, low + step)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const x = (i) => LEFT + 8 + ((RIGHT - LEFT - 8) * i) / last
  const y = (value) => BOTTOM - ((BOTTOM - TOP) * (value - low)) / (high - low)

  // 값 글씨가 양옆의 선과 겹치지 않게 가장 높은 곳 위에 쓴다
  const labelY = Math.min(...values.slice(Math.max(at - 1, 0), at + 2).map(y)) - 11

  const follow = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const i = Math.round((((e.clientX - rect.left) / rect.width) * WIDTH - x(0)) / (x(1) - x(0)))
    setHovered(Math.min(Math.max(i, 0), last))
  }

  return (
    <>
      <svg className="trend" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setHovered(null)}>
        <rect width={WIDTH} height={HEIGHT} fill="transparent" />
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} stroke="rgb(255 255 255 / 0.12)" />
            <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end">{tick.toFixed(step < 1 ? 1 : 0)}</text>
          </g>
        ))}
        {YEARS.map((year, i) => i % 2 === 0 && <text key={year} x={x(i)} y={HEIGHT - 8} textAnchor="middle">{year}</text>)}
        {hovered !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={BOTTOM} stroke="rgb(255 255 255 / 0.4)" />}
        <polyline points={values.map((value, i) => `${x(i)},${y(value)}`).join(' ')} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(at)} cy={y(values[at])} r="4.5" fill={LINE} stroke="#0d131a" strokeWidth="2" />
        <text className="mark" x={Math.min(Math.max(x(at), LEFT + 34), RIGHT - 30)} y={labelY} textAnchor="middle">{YEARS[at]}년 {values[at].toFixed(1)}</text>
      </svg>
      <table className="sr-only">
        <caption>연도별 인구(만 명, 예시)</caption>
        <tbody>{YEARS.map((year, i) => <tr key={year}><th>{year}년</th><td>{values[i]}</td></tr>)}</tbody>
      </table>
    </>
  )
}
