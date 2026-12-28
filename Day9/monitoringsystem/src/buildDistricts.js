// 구 경계 자료를 읽고 테두리를 만든다. 길이는 모두 km다
import { toMap } from './geo.js'

const LINE_LIFT = 0.009
const LINE_STEP = 0.025 // 테두리가 땅의 굴곡을 따라가게 끊는 간격

const ROW = 0.1 // 경계선을 가로줄로 나눠 담는 간격. 한 점을 찾을 때 그 줄의 선만 본다

// 경계선을 지나는 가로줄마다 나눠 담는다
function sortEdges(rings) {
  const rows = new Map()
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const edge = [...ring[i - 1], ...ring[i]]
      const [low, high] = [Math.min(edge[1], edge[3]), Math.max(edge[1], edge[3])].map((z) => Math.floor(z / ROW))
      for (let row = low; row <= high; row++) {
        if (!rows.has(row)) rows.set(row, [])
        rows.get(row).push(edge)
      }
    }
  }
  return rows
}

// 점에서 한쪽으로 그은 선이 경계를 홀수 번 지나면 안쪽이다. 구멍까지 함께 세어도 맞는다
function isInside(rows, x, z) {
  let inside = false
  for (const [ax, az, bx, bz] of rows.get(Math.floor(z / ROW)) ?? []) {
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
  }
  return inside
}

// 구 경계를 지도 좌표로 바꾸고, 한 점이 어느 구인지 찾는 함수를 만든다
export function readDistricts(features) {
  const areas = features.map(({ properties, geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    const rings = polygons.flat().map((ring) => ring.map(([lon, lat]) => toMap(lon, lat)))
    const points = rings.flat()
    const xs = points.map(([x]) => x)
    const zs = points.map(([, z]) => z)
    return { name: properties.name, rings, rows: sortEdges(rings), box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }
  })
  const districtAt = (x, z) => areas.findIndex(({ rows, box }) => x >= box[0] && x <= box[1] && z >= box[2] && z <= box[3] && isInside(rows, x, z))
  return { areas, districtAt }
}

// 구 테두리를 짧은 선분으로 끊어 땅에 붙인다
export function traceOutline(rings, heightAt) {
  const points = []
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [ax, az] = ring[i - 1]
      const [bx, bz] = ring[i]
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / LINE_STEP)
      const at = (s) => {
        const [x, z] = [ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]
        return [x, heightAt(x, z) + LINE_LIFT, z]
      }
      for (let s = 0; s < steps; s++) points.push(at(s), at(s + 1))
    }
  }
  return points
}
