// 대구시 자료를 3D 모형으로 바꾸는 파일. 길이는 모두 km다
import { BufferAttribute, BufferGeometry, CanvasTexture, ShapeUtils, SRGBColorSpace, Vector2 } from 'three'
import { toMap } from './geo.js'
import { readDistricts, traceOutline } from './buildDistricts.js'
import { buildGround, buildWalls, dropAt, loadHeights, TILE_KM } from './buildGround.js'

const COLORS = {
  ground: '#4d545c',
  green: '#a3cf86',
  water: '#2f80dc',
  road: '#dfe2e5',
}
// 도로 등급별 굵기(m). 뒤에 있는 큰 도로를 나중에 그려 위로 올린다
const ROADS = {
  living_street: 5, residential: 6, unclassified: 7,
  tertiary: 12, secondary: 18, primary: 25, trunk: 30, motorway: 32,
}
const STREAMS = { stream: 5, canal: 6, river: 14 }
const FLOOR_HEIGHT = 0.003 // 한 층은 3m
const DEFAULT_FLOORS = 2 // OSM에 층수가 없는 건물

// 바닥 그림 한 장의 크기. 도심은 4096이고, 나머지는 길이 많은 곳일수록 크게 그린다
// 휴대폰처럼 메모리가 적은 기기에서는 절반으로 줄인다
const SHRINK = matchMedia('(pointer: coarse)').matches ? 2 : 1
const textureSize = (column, row, roads) => (column === 0 && row === 0 ? 4096 : roads > 150 ? 2048 : 1024) / SHRINK

const getJson = (name) => fetch(`/data/${name}`).then((response) => {
  if (!response.ok) throw new Error(name)
  return response.json()
})
const rest = () => new Promise((resolve) => setTimeout(resolve)) // 긴 계산 사이에 화면이 멈추지 않게 쉰다

// 도로, 숲, 하천을 지도 위치로 바꾸고 차지하는 네모를 적어 둔다
function readMap(features) {
  return features.map(({ properties, geometry }) => {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
    const box = [Infinity, -Infinity, Infinity, -Infinity]
    const paths = lines.map((line) => line.map(([lon, lat]) => {
      const [x, z] = toMap(lon, lat)
      if (x < box[0]) box[0] = x
      if (x > box[1]) box[1] = x
      if (z < box[2]) box[2] = z
      if (z > box[3]) box[3] = z
      return [x, z]
    }))
    return { ...properties, paths, box }
  })
}

// 도로, 숲과 공원, 하천을 10km 조각 한 장에 그린다
function paintTile(features, column, row) {
  const left = (column - 0.5) * TILE_KM
  const top = (row - 0.5) * TILE_KM
  const margin = 0.05
  const inside = features.filter(({ box }) => box[1] > left - margin && box[0] < left + TILE_KM + margin && box[3] > top - margin && box[2] < top + TILE_KM + margin)
  const size = textureSize(column, row, inside.filter(({ kind }) => kind === 'road').length)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  const scale = size / TILE_KM
  const trace = (path) => path.forEach(([x, z], i) => context[i ? 'lineTo' : 'moveTo']((x - left) * scale, (z - top) * scale))
  const fill = (wanted) => {
    context.fillStyle = COLORS[wanted]
    for (const { kind, paths } of inside) {
      if (kind !== wanted) continue
      context.beginPath()
      paths.forEach(trace)
      context.fill('evenodd')
    }
  }
  const stroke = (wanted, wantedLevel, meters) => {
    for (const { kind, level, link, paths } of inside) {
      if (kind !== wanted || level !== wantedLevel) continue
      context.lineWidth = (meters / 1000) * (link ? 0.5 : 1) * scale
      context.beginPath()
      trace(paths[0])
      context.stroke()
    }
  }
  context.lineCap = context.lineJoin = 'round'
  context.fillStyle = COLORS.ground
  context.fillRect(0, 0, size, size)
  fill('green')
  fill('water')
  context.strokeStyle = COLORS.water
  for (const [level, meters] of Object.entries(STREAMS)) stroke('stream', level, meters)
  context.strokeStyle = COLORS.road
  for (const [level, meters] of Object.entries(ROADS)) stroke('road', level, meters)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 16
  texture.offset.set(-column, row) // 지형의 uv는 가운데 조각이 0~1이다
  // 그래픽 카드로 넘긴 뒤에는 그림 원본의 메모리를 비운다
  texture.onUpdate = () => {
    canvas.width = canvas.height = 1
    texture.onUpdate = null
  }
  return texture
}

// 건물을 구마다 하나의 모형으로 합친다
async function buildBuildings(features, heightAt, { areas, districtAt }) {
  const groups = areas.map(({ name }) => ({ name, positions: [], indices: [] }))
  let count = 0
  for (let n = 0; n < features.length; n++) {
    if (n % 5000 === 4999) await rest()
    const { properties, geometry } = features[n]
    const outlines = geometry.coordinates.map((ring) => ring.slice(0, -1).map(([lon, lat]) => new Vector2(...toMap(lon, lat))))
    const [outer, ...holes] = outlines
    if (outer.length < 3) continue
    if (ShapeUtils.isClockWise(outer)) outer.reverse()
    for (const hole of holes) if (!ShapeUtils.isClockWise(hole)) hole.reverse()

    const { positions, indices } = groups[Math.max(districtAt(outer[0].x, outer[0].y), 0)]

    // 비탈에서도 뜨지 않게 가장 낮은 땅에서 시작하고, 높이는 가장 높은 땅에서 잰다
    const grounds = outer.map(({ x, y }) => heightAt(x, y))
    const bottom = Math.min(...grounds) - 0.003
    const top = Math.max(...grounds) + (properties.levels || DEFAULT_FLOORS) * FLOOR_HEIGHT
    const start = positions.length / 3
    for (const outline of outlines) {
      const first = positions.length / 3
      outline.forEach(({ x, y }, i) => {
        positions.push(x, bottom, y, x, top, y)
        const a = first + i * 2
        const b = first + ((i + 1) % outline.length) * 2
        indices.push(a, a + 1, b, b, a + 1, b + 1)
      })
    }
    for (const [a, b, c] of ShapeUtils.triangulateShape(outer, holes)) {
      indices.push(start + a * 2 + 1, start + c * 2 + 1, start + b * 2 + 1)
    }
    count++
  }
  const buildings = groups.filter(({ indices }) => indices.length > 0).map(({ name, positions, indices }) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1))
    return { name, geometry }
  })
  return { buildings, count }
}

async function build() {
  const [info, blob, map, blocks, { features: borders }, places] = await Promise.all([
    getJson('daegu-terrain.json'),
    fetch('/data/daegu-terrain.png').then((response) => response.blob()),
    getJson('daegu-map.geojson'),
    getJson('daegu-buildings.geojson'),
    getJson('daegu-districts.geojson'),
    getJson('daegu-places.json'),
  ])
  const terrain = await loadHeights(info, blob)
  const { heightAt } = terrain
  const borderMap = readDistricts(borders)
  const { areas, districtAt } = borderMap
  await rest()
  const { tiles, zones } = buildGround(terrain, borderMap)
  await rest()
  const features = readMap(map.features)
  const ground = []
  for (const { column, row, geometry } of tiles) {
    await rest()
    ground.push({ key: `${column},${row}`, geometry, texture: paintTile(features, column, row) })
  }
  const { buildings, count } = await buildBuildings(blocks.features, heightAt, borderMap)
  await rest()
  const districts = zones.map((zone, n) => ({ ...zone, name: areas[n].name, outline: traceOutline(areas[n].rings, heightAt) }))

  // 땅 높이. 대구 밖은 한반도 판의 윗면으로 본다
  const groundAt = (x, z) => (districtAt(x, z) >= 0 ? heightAt(x, z) : -dropAt(x, z))
  return {
    groundAt, places, districts, ground, buildings, count,
    walls: buildWalls(borderMap, heightAt),
    // 경도와 위도를 지도 위치로 바꾼다
    place: (lon, lat) => {
      const [x, z] = toMap(lon, lat)
      return [x, groundAt(x, z), z]
    },
    districtOf: (lon, lat) => areas[districtAt(...toMap(lon, lat))]?.name,
  }
}

// 같은 자료를 두 번 만들지 않도록 결과를 기억한다
let saved = null
export function buildCity() {
  saved ??= build().catch((error) => {
    saved = null
    throw error
  })
  return saved
}
