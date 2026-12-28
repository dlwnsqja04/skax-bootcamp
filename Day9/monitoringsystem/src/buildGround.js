// 대구시 행정구역 모양의 지형을 만든다. 길이는 모두 km다
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three'
import { EARTH_KM } from './config.js'

export const TILE_KM = 10 // 바닥 그림 한 장이 덮는 크기. 가운데 조각은 중심에서 사방 5km다
const SPLITS = 3 // 경계에 걸친 지형 조각을 반씩 나누는 횟수
const LOWEST = 0.002 // 높이 자료에서 바다보다 낮게 나온 곳을 끌어올리는 높이
const WALL_STEP = 0.06
const WALL_DEPTH = 0.05 // 옆면이 한반도 판 아래로 내려가는 깊이

// 둥근 지구를 따라 중심에서 멀수록 내려가는 정도
export const dropAt = (x, z) => (x * x + z * z) / (2 * EARTH_KM)

// 높이 지도를 지형 모형의 점으로 읽는다. 높이(m) = R * 256 + G + B / 256 - 32768
export async function loadHeights(info, blob) {
  // 색을 그대로 높이로 쓰므로 브라우저가 색을 보정하지 않게 한다
  const image = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const { cellKm: cell, x0, z0, width, height } = info
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0)
  const pixels = context.getImageData(0, 0, width, height).data
  const heights = new Float32Array(width * height)
  for (let i = 0; i < heights.length; i++) {
    const land = (pixels[i * 4] * 256 + pixels[i * 4 + 1] + pixels[i * 4 + 2] / 256 - 32768) / 1000
    heights[i] = Math.max(land, LOWEST) - dropAt((x0 + (i % width)) * cell, (z0 + Math.floor(i / width)) * cell)
  }

  // 지형 모형의 삼각형 위에서 잰 땅 높이. 건물과 선이 모형에서 뜨거나 파묻히지 않는다
  const heightAt = (x, z) => {
    const u = Math.min(Math.max(x / cell - x0, 0), width - 1.001)
    const v = Math.min(Math.max(z / cell - z0, 0), height - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const [a, b] = [u - i, v - j]
    const at = j * width + i
    const [east, south] = [heights[at + 1], heights[at + width]]
    if (a + b <= 1) return heights[at] + (east - heights[at]) * a + (south - heights[at]) * b
    const far = heights[at + width + 1]
    return far + (south - far) * (1 - a) + (east - far) * (1 - b)
  }
  return { cell, x0, z0, width, height, heights, heightAt }
}

// 대구 안의 땅만 삼각형으로 만들고, 바닥 그림 조각과 구로 나눈다. 점은 모두가 함께 쓴다
export function buildGround({ cell, x0, z0, width, height, heights }, { areas, districtAt }) {
  const owner = findOwners({ cell, x0, z0, width, height }, areas)
  const positions = []
  const normals = []
  const uvs = []
  const owners = [] // 점마다 어느 구인지
  const vertexOf = new Int32Array(width * height).fill(-1)
  const add = (x, y, z, nx, ny, nz, who) => {
    positions.push(x, y, z)
    const size = Math.hypot(nx, ny, nz)
    normals.push(nx / size, ny / size, nz / size)
    uvs.push(x / TILE_KM + 0.5, 0.5 - z / TILE_KM)
    return owners.push(who) - 1
  }
  const node = (at) => {
    if (vertexOf[at] < 0) {
      const slope = (step) => ((heights[at + step] ?? heights[at]) - (heights[at - step] ?? heights[at])) / (2 * cell)
      vertexOf[at] = add((x0 + (at % width)) * cell, heights[at], (z0 + Math.floor(at / width)) * cell, -slope(1), 1, -slope(width), owner[at])
    }
    return vertexOf[at]
  }
  const middles = new Map()
  const middle = (a, b) => {
    const key = a < b ? a * 1e7 + b : b * 1e7 + a
    let found = middles.get(key)
    if (found === undefined) {
      const half = (list, k) => (list[a * 3 + k] + list[b * 3 + k]) / 2
      const [x, z] = [half(positions, 0), half(positions, 2)]
      found = add(x, half(positions, 1), z, half(normals, 0), half(normals, 1), half(normals, 2), districtAt(x, z))
      middles.set(key, found)
    }
    return found
  }

  const tiles = new Map()
  const zones = areas.map(() => [])
  let tile = null
  const put = (a, b, c, depth) => {
    const sum = (k) => (positions[a * 3 + k] + positions[b * 3 + k] + positions[c * 3 + k]) / 3
    const [x, z] = [sum(0), sum(2)]
    let who = districtAt(x, z)
    const same = owners[a] === who && owners[b] === who && owners[c] === who
    if (!same && depth > 0) {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)]
      put(a, ab, ca, depth - 1)
      put(ab, b, bc, depth - 1)
      put(ca, bc, c, depth - 1)
      put(ab, bc, ca, depth - 1)
      return
    }
    // 구와 구 사이의 아주 가는 틈은 바로 옆 구로 메운다
    if (who < 0) who = [[0.004, 0], [-0.004, 0], [0, 0.004], [0, -0.004]].map(([dx, dz]) => districtAt(x + dx, z + dz)).find((n) => n >= 0) ?? -1
    if (who < 0) return
    zones[who].push(a, b, c)
    tile.push(a, b, c)
  }

  const perTile = Math.round(TILE_KM / cell)
  for (let j = 0; j < height - 1; j++) {
    for (let i = 0; i < width - 1; i++) {
      const at = j * width + i
      const who = owner[at]
      const plain = who === owner[at + 1] && who === owner[at + width] && who === owner[at + width + 1]
      if (plain && who < 0) continue
      const [column, row] = [Math.floor((x0 + i) / perTile + 0.5), Math.floor((z0 + j) / perTile + 0.5)]
      const key = `${column},${row}`
      if (!tiles.has(key)) tiles.set(key, { column, row, indices: [] })
      tile = tiles.get(key).indices
      const [a, b, c, d] = [node(at), node(at + 1), node(at + width), node(at + width + 1)]
      if (plain) {
        tile.push(a, c, b, b, c, d)
        zones[who].push(a, c, b, b, c, d)
      } else {
        put(a, c, b, SPLITS)
        put(b, c, d, SPLITS)
      }
    }
  }

  const shared = {
    position: new BufferAttribute(new Float32Array(positions), 3),
    normal: new BufferAttribute(new Float32Array(normals), 3),
    uv: new BufferAttribute(new Float32Array(uvs), 2),
  }
  const geometryOf = (indices) => {
    const geometry = new BufferGeometry()
    for (const [name, attribute] of Object.entries(shared)) geometry.setAttribute(name, attribute)
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1))
    geometry.boundingSphere = sphereOf(positions, indices)
    return geometry
  }
  return {
    tiles: [...tiles.values()].filter(({ indices }) => indices.length > 0).map(({ column, row, indices }) => ({ column, row, geometry: geometryOf(indices) })),
    zones: zones.map((indices) => ({ geometry: geometryOf(indices), ...measure(positions, indices) })),
  }
}

// 지형 점마다 어느 구에 있는지 가로줄 단위로 한꺼번에 찾는다. 대구 밖은 -1
function findOwners({ cell, x0, z0, width, height }, areas) {
  const owner = new Int8Array(width * height).fill(-1)
  areas.forEach(({ rings }, n) => {
    for (let j = 0; j < height; j++) {
      const z = (z0 + j) * cell
      const crossings = []
      for (const ring of rings) {
        for (let k = 1; k < ring.length; k++) {
          const [ax, az] = ring[k - 1]
          const [bx, bz] = ring[k]
          if (az > z !== bz > z) crossings.push(((bx - ax) * (z - az)) / (bz - az) + ax)
        }
      }
      crossings.sort((a, b) => a - b)
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const last = Math.floor(crossings[k + 1] / cell) - x0
        for (let i = Math.ceil(crossings[k] / cell) - x0; i <= last; i++) owner[j * width + i] = n
      }
    }
  })
  return owner
}

function boxOf(positions, indices) {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const i of indices) {
    for (let k = 0; k < 3; k++) {
      const value = positions[i * 3 + k]
      if (value < low[k]) low[k] = value
      if (value > high[k]) high[k] = value
    }
  }
  return [low, high]
}

function sphereOf(positions, indices) {
  const [low, high] = boxOf(positions, indices).map((point) => new Vector3(...point))
  return new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2)
}

// 구의 크기(가로와 세로 중 긴 쪽)와 가운데 점. 가운데가 구 밖이면 구 안에서 가장 가까운 곳을 쓴다
function measure(positions, indices) {
  let [area, sumX, sumZ] = [0, 0, 0]
  const each = (visit) => {
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3]
      visit((positions[a] + positions[b] + positions[c]) / 3, (positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3, a, b, c)
    }
  }
  each((x, z, a, b, c) => {
    const size = Math.abs((positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]) - (positions[c] - positions[a]) * (positions[b + 2] - positions[a + 2]))
    area += size
    sumX += x * size
    sumZ += z * size
  })
  let nearest = Infinity
  let center = null
  each((x, z, a) => {
    const far = Math.hypot(x - sumX / area, z - sumZ / area)
    if (far < nearest) [nearest, center] = [far, [x, positions[a + 1], z]]
  })
  const [low, high] = boxOf(positions, indices)
  return { center, size: Math.max(high[0] - low[0], high[2] - low[2]) }
}

// 대구시 바깥 테두리의 옆면. 구와 구가 맞닿은 곳에는 만들지 않는다
export function buildWalls({ areas, districtAt }, heightAt) {
  const positions = []
  for (const { rings } of areas) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [ax, az] = ring[i - 1]
        const [dx, dz] = [ring[i][0] - ax, ring[i][1] - az]
        const length = Math.hypot(dx, dz)
        if (length === 0) continue
        const steps = Math.ceil(length / WALL_STEP)
        const [sideX, sideZ] = [(-dz / length) * 0.01, (dx / length) * 0.01]
        for (let s = 0; s < steps; s++) {
          const [mx, mz] = [ax + (dx * (s + 0.5)) / steps, az + (dz * (s + 0.5)) / steps]
          if (districtAt(mx + sideX, mz + sideZ) >= 0 && districtAt(mx - sideX, mz - sideZ) >= 0) continue
          const [[px, pz], [qx, qz]] = [s, s + 1].map((k) => [ax + (dx * k) / steps, az + (dz * k) / steps])
          const [pTop, qTop] = [heightAt(px, pz), heightAt(qx, qz)]
          const [pLow, qLow] = [-dropAt(px, pz) - WALL_DEPTH, -dropAt(qx, qz) - WALL_DEPTH]
          positions.push(px, pTop, pz, px, pLow, pz, qx, qTop, qz, qx, qTop, qz, px, pLow, pz, qx, qLow, qz)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  return geometry
}
