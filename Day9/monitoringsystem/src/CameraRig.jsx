import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, Matrix4, Quaternion, Raycaster, Vector2, Vector3 } from 'three'
import { CITY, CITY_LIMITS, EARTH_KM, MODEL_LIMITS, OVERVIEW, PLATE_THICKNESS, VIEWS, ZOOM_SECONDS } from './config.js'
import { KM_PER_LAT, KM_PER_LON, onGlobe } from './geo.js'

const { clamp, lerp, degToRad } = MathUtils
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10)
const wrap = (degrees) => MathUtils.euclideanModulo(degrees + 180, 360) - 180

const EARTH_LIMITS = [0.05, 4] // 지구본에서 휠로 다가가고 물러나는 한계(지표면에서의 거리)
const MODEL_SPEED = 0.22 // 한반도 모형을 1px 끌 때 도는 각도(도)
const CITY_TURN_SPEED = 0.3 // 대구에서 오른쪽 드래그 1px에 도는 각도(도)
const DRAG_START = 4 // 이만큼(px) 움직이면 클릭이 아니라 드래그로 본다
const CITY_EYE = 0.03 // 카메라가 땅에 파묻히지 않게 두는 최소 높이(km)

// stage: 가려는 곳, blend: 지금 보이는 정도를 적어 두는 ref { model, city }
// ground: 대구의 땅 높이를 알려 주는 함수, onArrive: 이동을 마친 단계를 알린다
// focus: 대구 안에서 다가갈 곳 { position, distance(km), seconds, tilt } 또는 도시 전체로 돌아가는 { home: true },
// 대구시 전체로 물러나는 { overview: true }, 물러나기 전 자리로 돌아가는 { restore: true }
export default function CameraRig({ stage, focus, stageRef, blend, ground, onArrive }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const current = useRef({ ...VIEWS.earth }) // 처음부터 대한민국이 정면 가운데에 온다
  const zoom = useRef(null) // 휠로 가려는 거리 { altitude, anchor }. anchor는 대구에서 마우스가 가리킨 곳
  const move = useRef(null)
  const before = useRef(null) // CCTV를 켜기 전 자리

  // 지구본: 드래그로 지구를 돌린다. 한반도: 모형을 살짝 돌려 본다. 휠은 확대·축소다
  // 대구: 왼쪽 드래그로 이동, 오른쪽 드래그로 회전, 휠은 마우스가 가리키는 곳으로 확대·축소
  useEffect(() => {
    const el = stageRef.current
    const view = current.current
    const [closest, farthest] = { earth: EARTH_LIMITS, korea: MODEL_LIMITS.altitude, daegu: CITY_LIMITS.altitude.map((km) => km / EARTH_KM) }[stage]
    const fingers = new Map()
    let pinch = null

    const pointAt = (e) => (stage === 'daegu' ? groundPoint(camera, el, view, e.clientX, e.clientY) : null)
    const zoomBy = (ratio, anchor) => {
      zoom.current = { altitude: clamp((zoom.current?.altitude ?? view.altitude) * ratio, closest, farthest), anchor }
    }
    const down = (e) => {
      // 지도 위 이름표를 누른 것은 드래그로 보지 않는다
      if (move.current || e.target.closest('button')) return
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, held: false })
      pinch = null
      zoom.current = null
    }
    const drag = (e) => {
      const last = fingers.get(e.pointerId)
      if (!last || move.current) return
      const dx = e.clientX - last.x
      const dy = e.clientY - last.y
      // 누르자마자 붙잡으면 판이나 CCTV 핀이 클릭을 받지 못하므로 끌기 시작할 때 붙잡는다
      if (!last.held) {
        if (Math.hypot(dx, dy) < DRAG_START) return
        el.setPointerCapture(e.pointerId)
        el.dataset.dragging = 'true'
      }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, held: true })
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()]
        const gap = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) zoomBy(pinch / gap, pointAt({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }))
        pinch = gap
      } else if (stage === 'korea') {
        view.turn = clamp(view.turn - dx * MODEL_SPEED, ...MODEL_LIMITS.turn)
        view.tilt = clamp(view.tilt - dy * MODEL_SPEED, ...MODEL_LIMITS.tilt)
      } else if (stage === 'daegu' && e.buttons & 2) {
        view.turn = wrap(view.turn - dx * CITY_TURN_SPEED)
        view.tilt = clamp(view.tilt - dy * CITY_TURN_SPEED, ...CITY_LIMITS.tilt)
      } else if (stage === 'daegu') {
        // 잡은 땅이 마우스를 그대로 따라오게 한다
        const from = groundPoint(camera, el, view, last.x, last.y)
        const to = pointAt(e)
        if (from && to) panTo(view, from.x - to.x, from.z - to.z)
        placeCamera(camera, view, view.altitude)
      } else {
        // 1px에 도는 각도가 지표면과의 거리에 비례한다. 두 배로 확대하면 절반만 돈다
        const speed = (2 * Math.tan(degToRad(camera.fov / 2)) * view.altitude * 57.3) / el.clientHeight
        view.lon = wrap(view.lon - (dx * speed) / Math.max(Math.cos(degToRad(view.lat)), 0.3))
        view.lat = clamp(view.lat + dy * speed, -85, 85)
      }
    }
    const up = (e) => {
      fingers.delete(e.pointerId)
      pinch = null
      if (fingers.size === 0) el.dataset.dragging = 'false'
    }
    const wheel = (e) => {
      e.preventDefault()
      if (move.current) return
      const pixels = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      zoomBy(Math.exp(clamp(pixels, -120, 120) * 0.0018), pointAt(e))
    }
    const menu = (e) => e.preventDefault()

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', drag)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', menu)
    return () => {
      el.dataset.dragging = 'false'
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', drag)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', menu)
    }
  }, [stage, stageRef, camera])

  const startMove = useRef((to, seconds, done) => {
    const from = { ...current.current }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    zoom.current = null
    // 날아가는 도중에 다른 곳을 골라도 도착했다는 알림은 이어받는다
    done ??= move.current?.done
    move.current = { from, to, swing: wrap(to.lon - from.lon), spin: wrap(to.turn - from.turn), time: 0, seconds: calm ? 0.1 : seconds, done }
  }).current

  // 단계가 바뀌면 그곳으로 이동한다
  const started = useRef(false)
  useEffect(() => {
    if (!started.current && stage === 'earth') {
      started.current = true
      return
    }
    before.current = null
    onArrive(null)
    startMove(VIEWS[stage], ZOOM_SECONDS, () => onArrive(stage))
  }, [stage, onArrive, startMove])

  // 대구 안에서 고른 곳으로 다가간다
  useEffect(() => {
    if (!focus) return
    if (focus.overview) {
      // 처음 물러날 때의 자리를 기억한다. 날아가던 중이면 가려던 자리를 기억한다
      before.current ??= { ...(move.current?.to ?? current.current) }
      const wide = Math.max(1, size.height / size.width)
      startMove({ ...OVERVIEW, altitude: Math.min(OVERVIEW.altitude * wide, CITY_LIMITS.altitude[1] / EARTH_KM) }, ZOOM_SECONDS)
      return
    }
    if (focus.restore) {
      startMove(before.current ?? VIEWS.daegu, ZOOM_SECONDS)
      before.current = null
      return
    }
    if (focus.home) {
      startMove(VIEWS.daegu, ZOOM_SECONDS)
      return
    }
    const view = current.current
    const target = { lon: view.lon, lat: view.lat }
    const [x, , z] = focus.position
    target.lon = CITY.lon + x / KM_PER_LON
    target.lat = CITY.lat - z / KM_PER_LAT
    startMove({ ...VIEWS.daegu, turn: view.turn, ...target, altitude: focus.distance / EARTH_KM, tilt: focus.tilt ?? Math.min(view.tilt, 60) }, focus.seconds ?? 1.2)
  }, [focus, startMove]) // eslint-disable-line -- 창 크기가 바뀌었다고 다시 날아가지는 않는다

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.05)
    const view = current.current
    const m = move.current
    let finished = null
    // 대구에서는 바라보는 점을 땅 높이에 맞춘다
    const groundLift = () => {
      const { x, z } = offsetOf(view)
      return PLATE_THICKNESS + (ground?.(x, z) ?? 0.05) / EARTH_KM
    }

    if (m) {
      m.time += delta
      const t = Math.min(m.time / m.seconds, 1)
      const k = ease(t)
      view.lon = wrap(m.from.lon + m.swing * k)
      view.lat = lerp(m.from.lat, m.to.lat, k)
      view.turn = wrap(m.from.turn + m.spin * k)
      view.altitude = m.from.altitude * (m.to.altitude / m.from.altitude) ** k
      for (const key of ['tilt', 'model', 'city']) view[key] = lerp(m.from[key], m.to[key], k)
      view.lift = lerp(m.from.lift, m.to.city ? groundLift() : m.to.lift, k)
      if (t === 1) {
        finished = m.done
        move.current = null
      }
    } else {
      if (zoom.current) {
        const { altitude, anchor } = zoom.current
        const before = view.altitude
        view.altitude = MathUtils.damp(before, altitude, 9, delta)
        // 거리가 줄어든 만큼 마우스가 가리킨 곳으로 다가간다
        if (anchor) {
          const { x, z } = offsetOf(view)
          const ratio = 1 - view.altitude / before
          panTo(view, (anchor.x - x) * ratio, (anchor.z - z) * ratio)
        }
        if (Math.abs(view.altitude / altitude - 1) < 0.001) zoom.current = null
      }
      if (view.city === 1) view.lift = MathUtils.damp(view.lift, groundLift(), 8, delta)
    }
    blend.current.model = view.model
    blend.current.city = view.city

    // 세로로 긴 화면에서는 양옆이 잘리지 않게 더 물러난다
    const aspect = size.width / size.height
    const room = lerp(lerp(Math.max(1, 0.66 / aspect), Math.max(1, 1.05 / aspect), clamp(view.altitude, 0, 1)), 1, view.city)
    placeCamera(camera, view, view.altitude * room)
    if (view.city === 1 && ground) keepAbove(camera, ground)
    finished?.()
  })
  return null
}

const X = new Vector3(1, 0, 0)
const Z = new Vector3(0, 0, 1)
const north = new Vector3(0, 1, 0)
const [east, up, normal] = [new Vector3(), new Vector3(), new Vector3()]
const axes = new Matrix4()
const spin = new Quaternion()

// 지표면의 한 점을 가운데 두고, turn만큼 돌고 tilt만큼 눕힌 자리에 카메라를 놓는다
function placeCamera(camera, { lon, lat, turn, tilt, lift }, distance) {
  onGlobe(lon, lat, 1, normal)
  east.crossVectors(north, normal).normalize()
  up.crossVectors(normal, east)
  camera.quaternion.setFromRotationMatrix(axes.makeBasis(east, up, normal))
  camera.quaternion.multiply(spin.setFromAxisAngle(Z, degToRad(turn))).multiply(spin.setFromAxisAngle(X, degToRad(tilt)))
  camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion).addScaledVector(normal, 1 + lift)
  camera.updateMatrixWorld()
}

// 대구 중심에서 바라보는 점까지의 거리(km)
const offsetOf = ({ lon, lat }) => ({ x: (lon - CITY.lon) * KM_PER_LON, z: (CITY.lat - lat) * KM_PER_LAT })

// 바라보는 점을 옮긴다. 대구시 둘레를 벗어나지 않는다
function panTo(view, dx, dz) {
  const { x, z } = offsetOf(view)
  const next = { x: clamp(x + dx, ...CITY_LIMITS.pan.x), z: clamp(z + dz, ...CITY_LIMITS.pan.z) }
  view.lon = CITY.lon + next.x / KM_PER_LON
  view.lat = CITY.lat - next.z / KM_PER_LAT
}

const raycaster = new Raycaster()
const [cityUp, cityEast, cityNorth] = [onGlobe(CITY.lon, CITY.lat), new Vector3(), new Vector3()]
cityEast.crossVectors(north, cityUp).normalize()
cityNorth.crossVectors(cityUp, cityEast)
const cityCenter = cityUp.clone().multiplyScalar(1 + PLATE_THICKNESS)
const toCity = (point) => {
  const p = point.clone().sub(cityCenter)
  return { x: p.dot(cityEast) * EARTH_KM, y: p.dot(cityUp) * EARTH_KM, z: -p.dot(cityNorth) * EARTH_KM }
}

// 화면의 한 점이 가리키는 땅의 위치(km). 바라보는 점과 같은 높이의 평면에서 찾는다
function groundPoint(camera, el, view, clientX, clientY) {
  const rect = el.getBoundingClientRect()
  raycaster.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), camera)
  const { origin, direction } = raycaster.ray
  const fall = -direction.dot(cityUp)
  if (fall < 0.06) return null // 지평선 가까이는 너무 멀다
  const drop = toCity(origin).y / EARTH_KM - (view.lift - PLATE_THICKNESS)
  return toCity(origin.clone().addScaledVector(direction, drop / fall))
}

function keepAbove(camera, ground) {
  const { x, y, z } = toCity(camera.position)
  const lowest = ground(x, z) + CITY_EYE
  if (y >= lowest) return
  camera.position.addScaledVector(cityUp, (lowest - y) / EARTH_KM)
  camera.updateMatrixWorld()
}
