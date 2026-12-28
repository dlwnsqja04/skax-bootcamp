import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { CanvasTexture, MathUtils, SRGBColorSpace } from 'three'
import { EARTH_KM } from './config.js'

const YELLOW = '#ffd93b'
const DARK = '#10161e'
const PIXELS = 30 // 화면에 보이는 크기
const PIXELS_SELECTED = 42

// 노란 테두리 안에 카메라를 그린다. 고른 CCTV는 색을 뒤집는다
function drawIcon(back, front) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')
  context.beginPath()
  context.roundRect(8, 8, 112, 112, 26)
  context.fillStyle = back
  context.fill()
  context.lineWidth = 10
  context.strokeStyle = YELLOW
  context.stroke()
  context.fillStyle = front
  context.beginPath()
  context.roundRect(28, 42, 48, 44, 9)
  context.fill()
  context.beginPath()
  context.moveTo(80, 60)
  context.lineTo(101, 46)
  context.lineTo(101, 82)
  context.lineTo(80, 68)
  context.closePath()
  context.fill()
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// CCTV 아이콘: 멀어져도 화면에서 같은 크기이고 땅이나 건물에 가려지지 않는다
export default function CctvIcons({ items, selected, onSelect, place }) {
  const gl = useThree((state) => state.gl)
  const height = useThree((state) => state.size.height)
  const fov = useThree((state) => state.camera.fov)
  const [icon, iconSelected] = useMemo(() => [drawIcon(DARK, '#ffffff'), drawIcon(YELLOW, DARK)], [])
  useEffect(() => () => {
    gl.domElement.style.cursor = ''
  }, [gl])

  const places = useMemo(() => items.map((item) => ({ item, position: place(item.lon, item.lat) })), [items, place])

  // 거리에 상관없는 크기: 화면 높이에 대한 비율로 정한다. 부모가 1/EARTH_KM로 줄어 있어 되돌린다
  const scaleOf = (pixels) => (pixels / height) * 2 * Math.tan(MathUtils.degToRad(fov / 2)) * EARTH_KM

  return places.map(({ item, position }) => {
    const on = item.id === selected?.id
    return (
      <sprite
        key={item.id}
        position={position}
        scale={scaleOf(on ? PIXELS_SELECTED : PIXELS)}
        renderOrder={on ? 11 : 10}
        onClick={(e) => {
          if (e.delta >= 6) return
          e.stopPropagation()
          onSelect(item)
        }}
        onPointerOver={() => { gl.domElement.style.cursor = 'pointer' }}
        onPointerOut={() => { gl.domElement.style.cursor = '' }}
      >
        <spriteMaterial map={on ? iconSelected : icon} sizeAttenuation={false} depthTest={false} depthWrite={false} transparent />
      </sprite>
    )
  })
}
