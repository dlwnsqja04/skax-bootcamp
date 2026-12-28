// 공공데이터 API를 대신 호출하는 서버. 인증키는 여기서만 쓰고 브라우저로 보내지 않는다
import { readFile } from 'node:fs/promises'

const AIR_URL = 'https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty'
const CCTV_URL = 'https://openapi.its.go.kr:9443/cctvInfo'
const DISTRICTS = new URL('../public/data/daegu-districts.geojson', import.meta.url)
const DAEGU = { minX: 128.35, maxX: 128.9, minY: 35.6, maxY: 36.33 }

const toNumber = (text) => {
  const value = Number.parseFloat(text)
  return Number.isFinite(value) ? value : null
}

const TIMEOUT = 6000 // 응답을 기다리는 시간. 넘으면 다시 요청한다
const TRIES = 3

async function request(url, tries = TRIES) {
  for (let count = 1; ; count++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })
      return { status: response.status, text: await response.text() }
    } catch (error) {
      if (count < tries) continue
      const reason = error.name === 'TimeoutError' ? `${TIMEOUT / 1000}초 안에 응답이 없습니다` : '서버에 연결하지 못했습니다'
      throw new Error(tries > 1 ? `${reason}(${tries}번 요청)` : reason)
    }
  }
}

async function getJson(url, tries) {
  const { status, text } = await request(url, tries)
  try {
    return JSON.parse(text)
  } catch {
    // 오류가 나면 JSON 대신 XML이나 일반 글을 보내기도 한다
    const message = text.match(/<(?:returnAuthMsg|errMsg)>([^<]+)/)?.[1]
    throw new Error(message ?? `응답을 읽지 못했습니다(${status})`)
  }
}

// 전국 측정소의 실시간 대기질
export async function fetchAir(key) {
  // 포털이 주는 두 가지 키(인코딩, 디코딩) 중 어느 것을 넣어도 되게 한다
  const serviceKey = key.includes('%') ? key : encodeURIComponent(key)
  const query = new URLSearchParams({ returnType: 'json', numOfRows: '1000', pageNo: '1', sidoName: '전국', ver: '1.3' })
  const data = await getJson(`${AIR_URL}?serviceKey=${serviceKey}&${query}`)
  const fault = data.OpenAPI_ServiceResponse?.cmmMsgHeader
  if (fault) throw new Error(fault.returnAuthMsg ?? fault.errMsg)
  if (data.response?.header?.resultCode !== '00') throw new Error(data.response?.header?.resultMsg ?? '대기질 응답 형식이 다릅니다')
  return data.response.body.items.map((item) => ({
    sido: item.sidoName,
    station: item.stationName,
    time: item.dataTime,
    pm10: toNumber(item.pm10Value),
    pm25: toNumber(item.pm25Value),
    o3: toNumber(item.o3Value),
  }))
}

function contains(ring, x, y) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

// 대구 안에 있는 CCTV. 한 달에 100번만 부를 수 있어서 한 번에 모두 받고, 실패해도 스스로 다시 부르지 않는다
export async function fetchCctv(key) {
  const { features } = JSON.parse(await readFile(DISTRICTS, 'utf8'))
  const districtOf = (lon, lat) =>
    features.find(({ geometry }) => {
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
      return polygons.some(([outer]) => contains(outer, lon, lat))
    })?.properties.name

  const query = new URLSearchParams({ apiKey: key, type: 'all', cctvType: '4', ...DAEGU, getType: 'json' })
  const data = await getJson(`${CCTV_URL}?${query}`, 1)
  if (data.header?.resultCode && Number(data.header.resultCode) !== 0) throw new Error(data.header.resultMsg)
  if (!data.response) throw new Error('CCTV 응답 형식이 다릅니다')
  const list = data.response.data ?? []
  const found = new Map()
  for (const item of Array.isArray(list) ? list : [list]) {
    const lon = Number(item.coordx)
    const lat = Number(item.coordy)
    const district = districtOf(lon, lat)
    if (!district || !item.cctvurl) continue
    const id = `${item.cctvname}-${lon.toFixed(5)}-${lat.toFixed(5)}`
    found.set(id, { id, name: item.cctvname, lon, lat, district, url: item.cctvurl })
  }
  return [...found.values()]
}

const MINUTE = 60000

// 같은 요청을 되풀이하지 않도록 결과를 기억한다
// keep: 기억하는 시간(분), refresh: 새로 달라고 해도 이 시간(분) 안에 받은 것이면 그대로 준다
function remember(load, keep, refresh = keep) {
  let saved = null
  return (fresh) => {
    if (!saved || Date.now() > saved.time + (saved.failed ? 0.5 : fresh ? refresh : keep) * MINUTE) {
      const entry = { time: Date.now() }
      entry.result = load().then(
        (items) => ({ status: 'ok', items }),
        (error) => {
          entry.failed = true
          entry.time = Date.now()
          return { status: 'error', message: error.message }
        },
      )
      saved = entry
    }
    return saved.result
  }
}

export function publicDataApi({ airKey, itsKey }) {
  const noKey = async () => ({ status: 'no-key' })
  const routes = {
    '/api/air': airKey ? remember(() => fetchAir(airKey), 9) : noKey,
    '/api/cctv': itsKey ? remember(() => fetchCctv(itsKey), 24 * 60, 5) : noKey,
  }
  const attach = (server) => {
    server.middlewares.use(async (request, response, next) => {
      const [path, query] = request.url.split('?')
      const route = routes[path]
      if (!route) return next()
      const result = await route(query === 'fresh=1')
      response.setHeader('Content-Type', 'application/json; charset=utf-8')
      response.setHeader('Cache-Control', 'no-store')
      response.end(JSON.stringify(result))
    })
  }
  return { name: 'public-data-api', configureServer: attach, configurePreviewServer: attach }
}
