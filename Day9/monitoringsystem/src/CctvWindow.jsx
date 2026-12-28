import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'

const PATIENCE = 15000 // 첫 화면을 기다리는 시간

// CCTV 실시간 영상 창. onRefresh: 영상 주소를 새로 받아 목록을 돌려준다
export default function CctvWindow({ camera, onRefresh, onClose }) {
  const video = useRef(null)
  const [state, setState] = useState({ status: 'connecting' })

  useEffect(() => {
    const element = video.current
    let alive = true
    let hls = null
    let timer = null
    let refreshed = false
    const stop = () => {
      clearTimeout(timer)
      hls?.destroy()
      hls = null
      element.onerror = null
    }

    const play = (url) => {
      stop()
      timer = setTimeout(() => fail('영상이 시간 안에 오지 않았습니다'), PATIENCE)
      if (Hls.isSupported()) {
        hls = new Hls({ liveSyncDurationCount: 2 })
        hls.on(Hls.Events.ERROR, (_, { fatal, details }) => fatal && fail(`영상 서버 오류(${details})`))
        hls.loadSource(url)
        hls.attachMedia(element)
      } else {
        // 사파리처럼 HLS를 바로 재생하는 브라우저
        element.onerror = () => fail('브라우저가 영상을 열지 못했습니다')
        element.src = url
      }
      element.play().catch(() => {}) // 자동 재생이 막히면 재생 버튼으로 시작한다
    }

    // 재생되지 않으면 주소가 오래된 것일 수 있어 한 번만 새로 받아 다시 연결한다
    const fail = async (reason) => {
      if (!alive) return
      stop()
      if (refreshed) {
        setState({ status: 'failed', reason })
        return
      }
      refreshed = true
      setState({ status: 'connecting' })
      try {
        const url = (await onRefresh()).find(({ id }) => id === camera.id)?.url
        if (!alive) return
        if (url) play(url)
        else setState({ status: 'failed', reason: '이 CCTV가 새 목록에 없습니다' })
      } catch (error) {
        if (alive) setState({ status: 'failed', reason: error.message })
      }
    }

    const show = () => {
      clearTimeout(timer)
      setState({ status: 'playing' })
    }
    element.addEventListener('loadeddata', show)
    play(camera.url)
    return () => {
      alive = false
      element.removeEventListener('loadeddata', show)
      stop()
    }
    // 목록이 새로 와도 창은 처음 고른 CCTV를 그대로 쓴다. 다른 CCTV를 고르면 key가 바뀌어 새로 열린다
  }, []) // eslint-disable-line

  useEffect(() => {
    const close = (e) => e.key === 'Escape' && onClose()
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [onClose])

  return (
    <section className="cctv-window" role="dialog" aria-label="CCTV 영상">
      <header>
        <div>
          <h2>{camera.name}</h2>
          <p>대구광역시 {camera.district} (위도 {camera.lat.toFixed(4)}, 경도 {camera.lon.toFixed(4)})</p>
        </div>
        <button className="close" type="button" aria-label="영상 닫기" onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" /></svg>
        </button>
      </header>
      <div className="screen">
        <video ref={video} muted autoPlay playsInline controls={state.status === 'playing'} />
        {state.status === 'connecting' && <p role="status">영상 연결 중..</p>}
        {state.status === 'failed' && <p role="alert">영상을 재생하지 못했습니다.<br />{state.reason}</p>}
      </div>
    </section>
  )
}
