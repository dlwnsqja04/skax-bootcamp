import { Vector3 } from 'three'
import { CITY, EARTH_KM } from './config.js'

const RAD = Math.PI / 180

// 경도·위도를 지구본 표면의 위치로 바꾼다. SphereGeometry가 사진을 입히는 방향과 같다
export function onGlobe(lon, lat, radius = 1, target = new Vector3()) {
  const phi = (90 - lat) * RAD
  const theta = (lon + 180) * RAD
  return target.set(-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta))
}

export function fromGlobe({ x, y, z }) {
  const lon = Math.atan2(z, -x) / RAD - 180
  return [lon < -180 ? lon + 360 : lon, Math.asin(y / Math.hypot(x, y, z)) / RAD]
}

// 대구 도심 지도: 1 = 1km. x는 동쪽, y는 위쪽, z는 남쪽이고 가운데가 CITY다
export const KM_PER_LAT = RAD * EARTH_KM
export const KM_PER_LON = KM_PER_LAT * Math.cos(CITY.lat * RAD)
export const toMap = (lon, lat) => [(lon - CITY.lon) * KM_PER_LON, (CITY.lat - lat) * KM_PER_LAT]
