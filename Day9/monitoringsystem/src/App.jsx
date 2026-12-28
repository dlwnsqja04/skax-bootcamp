import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import CameraRig from './CameraRig.jsx'
import { FAR } from './depth.js'
import City, { useStations } from './City.jsx'
import Globe, { Sun } from './Globe.jsx'
import KoreaModel from './KoreaModel.jsx'
import { AirAlert, AirPanel, CctvPanel, Clock, Legend, SidoTip } from './Panels.jsx'
import { buildCity } from './buildCity.js'
import { STAGES, ZOOM_SECONDS } from './config.js'
import DistrictPanel from './DistrictPanel.jsx'
import { averageBySido, useAir } from './usePublicData.js'
import { useCctv } from './useCctv.js'
import CctvWindow from './CctvWindow.jsx'

const LAYERS = { buildings: '건물', air: '대기질' }

const NONE = []

export default function App() {
  const stageRef = useRef(null)
  const [stage, setStage] = useState('earth') // 가려는 곳
  const [arrived, setArrived] = useState('earth') // 이동을 마치고 서 있는 단계. 이동 중에는 null
  const blend = useRef({ model: 0, city: 0 })
  const [globeReady, setGlobeReady] = useState(false)
  const [map, setMap] = useState(null)
  const [mapError, setMapError] = useState(false)
  const [metric, setMetric] = useState('pm25')
  const [layers, setLayers] = useState({ buildings: true, air: true })
  const [selected, setSelected] = useState(null)
  const [focus, setFocus] = useState(null)
  const [hovered, setHovered] = useState(null) // 마우스가 올라간 시도
  const [tab, setTab] = useState('air')
  const [zones, setZones] = useState(false) // 구 영역을 켰는지
  const [cctvOn, setCctvOn] = useState(false)
  const [camera, setCamera] = useState(null) // 영상을 보고 있는 CCTV
  const [zone, setZone] = useState(null) // 고른 구의 이름

  const air = useAir()
  const averages = useMemo(() => averageBySido(air.items), [air])
  const stations = useStations(air, map)
  const cctv = useCctv()

  // 지구본이 나온 다음 대구 지도를 미리 만들어 둔다
  const loadMap = useCallback(() => {
    setMapError(false)
    buildCity().then(setMap, () => setMapError(true))
  }, [])
  useEffect(() => {
    if (!globeReady) return
    const timer = setTimeout(loadMap, 600)
    return () => clearTimeout(timer)
  }, [globeReady, loadMap])

  const go = useCallback((next) => {
    setSelected(null)
    setFocus(null)
    setZones(false)
    setZone(null)
    setCctvOn(false)
    setCamera(null)
    setStage(next)
  }, [])
  // 고른 구가 화면에 차도록 크기에 맞춰 다가간다(중구 약 2km, 가장 큰 군위군 약 17km)
  const openZone = useCallback((name) => {
    const { center, size } = map.districts.find((item) => item.name === name)
    setSelected(null)
    setZone(name)
    setFocus({ position: center, distance: Math.max(size * 0.5, 1), tilt: 45, seconds: ZOOM_SECONDS })
  }, [map])
  const closeZone = useCallback(() => {
    setZone(null)
    setSelected(null)
    setFocus(cctvOn ? { overview: true } : { home: true })
  }, [cctvOn])
  // 켜면 대구시 전체로 물러나고, 끄면 있던 자리로 돌아온다
  const toggleCctv = () => {
    setZone(null)
    setSelected(null)
    setCamera(null)
    setTab(cctvOn ? 'air' : 'cctv')
    setFocus(cctvOn ? { restore: true } : { overview: true })
    setCctvOn(!cctvOn)
    if (!cctvOn) cctv.load()
  }
  const closeCamera = useCallback(() => setCamera(null), [])
  const toggleZones = () => {
    if (zones) closeZone()
    setZones(!zones)
  }
  // 측정소를 고르면 그 자리로 가고, 속한 구의 정보도 함께 연다
  const select = useCallback((item) => {
    setZones(true)
    setZone(item.district)
    setSelected(item)
    setTab('air')
    setFocus({ position: item.position, distance: 3 })
  }, [])
  const enterDaegu = useCallback(() => go('daegu'), [go])
  const enterKorea = useCallback(() => go('korea'), [go])

  return (
    <>
      <div ref={stageRef} className="stage">
        <Canvas flat dpr={[1, 2]} camera={{ fov: 40, near: 1e-6, far: FAR }} gl={{ antialias: true, logarithmicDepthBuffer: true }}>
          <CameraRig stage={stage} focus={focus} stageRef={stageRef} blend={blend} ground={map?.groundAt} onArrive={setArrived} />
          <ambientLight intensity={2.1} color="#dfe9ff" />
          <Sun />
          <Suspense fallback={null}>
            <Globe blend={blend} active={arrived === 'earth'} stageRef={stageRef} onEnterKorea={enterKorea} />
            <KoreaModel blend={blend} dimmed={stage === 'daegu'} active={arrived === 'korea'} averages={averages} metric={metric} onHover={setHovered} onEnterDaegu={enterDaegu} />
            <Ready onReady={setGlobeReady} />
          </Suspense>
          {map && <City map={map} blend={blend} active={arrived === 'daegu'} stations={stations} cameras={cctvOn ? cctv.items ?? NONE : NONE} camera={camera} onCamera={setCamera} metric={metric} layers={layers} zones={zones} onZone={openZone} selected={selected} onSelect={select} />}
        </Canvas>
      </div>

      {!globeReady && <EarthLoading />}
      {stage === 'daegu' && !map && (
        <div className="city-loading" role="status">
          {mapError ? <>대구 지형과 건물을 불러오지 못했습니다. <button type="button" onClick={loadMap}>다시 시도</button></> : '대구 지형과 건물 불러오는 중'}
        </div>
      )}

      <header className="top" data-stage={stage}>
        <h1>대한민국 실시간 관제</h1>
        <nav aria-label="보는 곳">
          {STAGES.map(({ id, label }) => (
            <button key={id} type="button" aria-current={id === stage} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
        <Clock />
      </header>

      {stage === 'korea' && <button className="back" type="button" onClick={() => go('earth')}>지구본으로</button>}
      {stage === 'daegu' && <button className="back" type="button" onClick={() => go('korea')}>한반도로</button>}
      {stage === 'daegu' && (
        <div className="toggles">
          <button type="button" aria-pressed={zones} disabled={!map} onClick={toggleZones}>구 영역</button>
          <button type="button" aria-pressed={cctvOn} disabled={!map} onClick={toggleCctv}>CCTV</button>
        </div>
      )}
      {camera && <CctvWindow key={camera.id} camera={camera} onRefresh={cctv.refresh} onClose={closeCamera} />}

      {globeReady && stage !== 'earth' && (
        <div className="panels" data-tab={tab} data-daegu={stage === 'daegu'} data-zone={Boolean(zone)}>
          {stage === 'daegu' && cctvOn && (
            <div className="tabs" role="group" aria-label="패널">
              <button type="button" aria-pressed={tab === 'air'} onClick={() => setTab('air')}>대기질</button>
              <button type="button" aria-pressed={tab === 'cctv'} onClick={() => setTab('cctv')}>CCTV</button>
            </div>
          )}
          <AirPanel air={air} averages={averages} stations={stations} stage={stage} metric={metric} onMetric={setMetric} selected={selected} onSelect={select} />
          {stage === 'daegu' && (zone
            ? <DistrictPanel key={zone} name={zone} stations={stations} onClose={closeZone} />
            : cctvOn && <CctvPanel cctv={cctv} current={camera} onSelect={setCamera} />)}
        </div>
      )}

      {globeReady && <AirAlert air={air} />}
      {stage === 'korea' && <Legend metric={metric} />}
      <SidoTip target={hovered} averages={averages} metric={metric} />

      <footer data-stage={stage}>
        {stage === 'daegu' && (
          <div className="layers" role="group" aria-label="지도에 표시할 자료">
            {Object.entries(LAYERS).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={layers[id]} onClick={() => setLayers((now) => ({ ...now, [id]: !now[id] }))}>{label}</button>
            ))}
          </div>
        )}
        <small>
          {stage === 'daegu'
            ? '© OpenStreetMap contributors, 지형 Mapzen Terrain Tiles(AWS), 대기질 한국환경공단 에어코리아, CCTV 국가교통정보센터. 층수 자료가 없는 건물은 2층으로 표시'
            : '지구 사진 NASA Blue Marble(7월), 경계 Natural Earth, 대기질 한국환경공단 에어코리아'}
        </small>
      </footer>
    </>
  )
}

// 지구 사진이 다 준비되어 Suspense가 풀리면 알린다
function Ready({ onReady }) {
  useEffect(() => onReady(true), [onReady])
  return null
}

function EarthLoading() {
  const progress = useProgress((state) => state.progress)
  return <div className="loading" role="status">지구 불러오는 중 {Math.round(progress)}%</div>
}
