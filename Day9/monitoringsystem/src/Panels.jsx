import { useEffect, useMemo, useRef, useState } from 'react'
import { DAEGU_COLOR, gradeOf, GRADES, METRICS, SIDO } from './config.js'

const clockFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

export function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <time>{clockFormat.format(now)}</time>
}

export function AirPanel({ air, averages, stations, stage, metric, onMetric, selected, onSelect }) {
  const inDaegu = stage === 'daegu'
  const rows = useMemo(() => {
    const list = inDaegu
      ? stations.map((item) => ({ id: item.id, name: item.station, value: item[metric], item }))
      : Object.keys(SIDO).map((name) => ({ id: name, name, value: averages[name]?.[metric] ?? null }))
    return list.sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
  }, [inDaegu, stations, averages, metric])
  const time = air.items?.find((item) => item.time)?.time

  return (
    <section className="panel" aria-label="대기질">
      <header>
        <h2>{inDaegu ? '대구 측정소별 대기질' : '시도별 대기질'}</h2>
        <div className="switch" role="group" aria-label="측정 항목">
          {Object.entries(METRICS).map(([id, { label }]) => (
            <button key={id} type="button" aria-pressed={id === metric} onClick={() => onMetric(id)}>{label}</button>
          ))}
        </div>
        {time && <p className="meta">{time} 측정, 단위 ㎍/㎥{inDaegu ? '' : ', 측정소 평균'}</p>}
      </header>
      {!air.items && <p className="notice">{air.status === 'loading' ? '불러오는 중' : '표시할 값이 없습니다.'}</p>}
      {air.items && (
        <ul className="rows">
          {rows.map(({ id, name, value, item }) => {
            const grade = gradeOf(metric, value)
            const content = (
              <>
                <i style={{ background: grade.color }} />
                <span>{name}{item && <small>{item.district}</small>}</span>
                <b>{value ?? '–'}</b>
                <em>{grade.label}</em>
              </>
            )
            if (!item) return <li key={id}><div>{content}</div></li>
            return (
              <li key={id}>
                <button type="button" aria-pressed={selected?.id === id} disabled={!item.position} onClick={() => onSelect(item)}>{content}</button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// 실패한 이유를 화면 위에 알린다
export function AirAlert({ air }) {
  if (air.status !== 'error' && air.status !== 'no-key') return null
  const reason = air.status === 'no-key' ? '.env.local 파일에 DATA_GO_KR_KEY가 없습니다' : air.message
  const time = air.items?.find((item) => item.time)?.time
  return (
    <p className="alert" role="alert">
      <b>대기질을 새로 받지 못했습니다.</b> {reason}. {time ? `${time}에 측정한 마지막 값을 보여 줍니다.` : ''}
    </p>
  )
}

// 마우스를 따라다니는 시도 정보
export function SidoTip({ target, averages, metric }) {
  const tip = useRef(null)
  useEffect(() => {
    const follow = (e) => {
      const { offsetWidth: width, offsetHeight: height } = tip.current
      const x = e.clientX + 18 + width > innerWidth ? e.clientX - 18 - width : e.clientX + 18
      const y = Math.min(e.clientY + 18, innerHeight - height - 8)
      tip.current.style.transform = `translate(${Math.max(x, 8)}px, ${y}px)`
    }
    // 이름표가 이벤트를 막아도 따라가도록 먼저 받는다
    addEventListener('pointermove', follow, true)
    addEventListener('pointerdown', follow, true)
    return () => {
      removeEventListener('pointermove', follow, true)
      removeEventListener('pointerdown', follow, true)
    }
  }, [])
  const sido = target && averages[target.name]
  const grade = gradeOf(metric, sido?.[metric])
  return (
    <div ref={tip} className="tip" data-on={Boolean(target)} role="tooltip">
      {target && (
        <>
          <h3>{target.fullName}</h3>
          <p className="grade"><i style={{ background: grade.color }} />{grade.label}</p>
          <dl>
            {Object.entries(METRICS).map(([id, { label }]) => (
              <div key={id} data-current={id === metric}><dt>{label}</dt><dd>{sido?.[id] ?? '–'} ㎍/㎥</dd></div>
            ))}
            <div><dt>측정 시각</dt><dd>{sido?.time ?? '–'}</dd></div>
          </dl>
          {sido?.merged && <p className="meta">에어코리아가 전남과 광주를 합쳐 제공하는 값입니다.</p>}
        </>
      )}
    </div>
  )
}

export function Legend({ metric }) {
  const { label, limits } = METRICS[metric]
  const ranges = [`0~${limits[0]}`, `${limits[0] + 1}~${limits[1]}`, `${limits[1] + 1}~${limits[2]}`, `${limits[2] + 1} 이상`]
  return (
    <section className="legend" aria-label="범례">
      <h2>{label} (㎍/㎥)</h2>
      <ul>
        {GRADES.map((grade, i) => (
          <li key={grade.label}><i style={{ background: grade.color }} />{grade.label}<span>{ranges[i]}</span></li>
        ))}
        <li><i style={{ background: DAEGU_COLOR }} />대구광역시</li>
      </ul>
    </section>
  )
}

export function CctvPanel({ cctv, current, onSelect }) {
  return (
    <section className="panel" aria-label="CCTV">
      <header>
        <h2>대구 CCTV{cctv.items && ` ${cctv.items.length}대`}</h2>
        <p className="meta">국가교통정보센터 제공. 누르면 실시간 영상이 열립니다.</p>
      </header>
      {cctv.status === 'loading' && <p className="notice">CCTV 목록 불러오는 중</p>}
      {cctv.status === 'error' && <p className="notice">CCTV 목록을 받지 못했습니다. {cctv.message}</p>}
      {cctv.items && (
        <ul className="rows">
          {cctv.items.map((item) => (
            <li key={item.id}>
              <button type="button" aria-pressed={item.id === current?.id} onClick={() => onSelect(item)}>
                <span>{item.name}</span>
                <em>{item.district}</em>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
