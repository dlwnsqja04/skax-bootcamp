// 화면 전체에서 함께 쓰는 값

export const EARTH_KM = 6371 // 지구 반지름(km). 화면에서는 1이다
export const PLATE_THICKNESS = 0.0055 // 한반도 판의 두께

// 대구 지도의 가운데. 대구시 행정구역 전체의 지형과 건물을 보여 준다
export const CITY = { lon: 128.588, lat: 35.843 }

// 카메라가 멈추는 곳. 지표면의 한 점(lon, lat)을 바라본다
// altitude: 그 점에서 떨어진 거리(지구 반지름이 1), turn: 옆으로 돈 각도, tilt: 눕힌 각도(0이면 바로 위에서 내려다봄)
// lift: 바라보는 점의 높이, model: 0이면 지구본, 1이면 한반도 모형, city: 1이면 대구 도심이 보인다
export const VIEWS = {
  earth: { lon: 127.8, lat: 36, altitude: 2.4, turn: 0, tilt: 0, lift: 0, model: 0, city: 0 },
  korea: { lon: 127.75, lat: 35.85, altitude: 0.152, turn: 0, tilt: 24, lift: 0, model: 1, city: 0 },
  daegu: { lon: CITY.lon, lat: CITY.lat, altitude: 10 / EARTH_KM, turn: 0, tilt: 45, lift: PLATE_THICKNESS, model: 1, city: 1 },
}

export const ZOOM_SECONDS = 2 // 지구본, 한반도, 대구 사이를 이동하는 시간

// 한반도 모형에서 움직일 수 있는 범위. 각도를 제한해서 뒤집히지 않는다
export const MODEL_LIMITS = { turn: [-50, 50], tilt: [0, 62], altitude: [0.045, 0.3] }

// 대구 도심에서 움직일 수 있는 범위. altitude: km, pan: 바라볼 수 있는 범위(km). 대구시를 둘러싼 네모다
export const CITY_LIMITS = { tilt: [0, 80], altitude: [0.3, 120], pan: { x: [-21, 28], z: [-53, 26] } }

// CCTV를 켰을 때 대구시 전체를 보는 자리. 도시 화면(10km)보다 20km 더 물러난다
export const OVERVIEW = { ...VIEWS.daegu, altitude: 30 / EARTH_KM, tilt: 30 }

export const STAGES = [
  { id: 'earth', label: '지구' },
  { id: 'korea', label: '대한민국' },
  { id: 'daegu', label: '대구' },
]

// 에어코리아가 쓰는 시도 이름과 지도에 표시할 위치 [경도, 위도]
export const SIDO = {
  서울: [126.99, 37.6],
  인천: [126.45, 37.4],
  경기: [127.35, 37.2],
  강원: [128.35, 37.75],
  충북: [127.85, 36.85],
  세종: [127.2, 36.59],
  충남: [126.75, 36.38],
  대전: [127.4, 36.3],
  경북: [128.8, 36.45],
  대구: [128.58, 35.88],
  전북: [127.1, 35.75],
  울산: [129.25, 35.55],
  경남: [128.15, 35.35],
  부산: [129.05, 35.17],
  광주: [126.93, 35.2],
  전남: [126.95, 34.8],
  제주: [126.55, 33.38],
}

// 에어코리아가 하나로 묶어 보내는 시도. 묶음의 평균을 두 곳에 똑같이 쓴다
export const MERGED_SIDO = { 전남: '전남광주', 광주: '전남광주' }

// 시도 경계 파일의 이름을 에어코리아 이름으로 바꾼다
const SHORT = { 충청북도: '충북', 충청남도: '충남', 전라남도: '전남', 전북특별자치도: '전북', 경상북도: '경북', 경상남도: '경남' }
export const shortName = (name) => SHORT[name] ?? name.slice(0, 2)

export const DAEGU_COLOR = '#ff6fb5' // 대구는 공기질과 상관없이 분홍색으로 칠한다

// 등급 기준(㎍/㎥)은 에어코리아 예보 등급과 같다. limits: 좋음, 보통, 주의의 최댓값
export const METRICS = {
  pm25: { label: '초미세먼지', limits: [15, 35, 75] },
  pm10: { label: '미세먼지', limits: [30, 80, 150] },
}

export const GRADES = [
  { label: '좋음', color: '#62c6f7' },
  { label: '보통', color: '#35b566' },
  { label: '주의', color: '#cf9430' },
  { label: '나쁨', color: '#e5413b' },
]
const NO_VALUE = { label: '측정값 없음', color: '#8695a5' }

export function gradeOf(metric, value) {
  if (value == null) return NO_VALUE
  const index = METRICS[metric].limits.findIndex((limit) => value <= limit)
  return GRADES[index === -1 ? 3 : index]
}
