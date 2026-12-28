import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

const SECONDS_PER_TURN = 8 // 한 바퀴(360도) 도는 데 걸리는 시간
const SPEED = (Math.PI * 2) / SECONDS_PER_TURN

export default function RotatingCube() {
  const cube = useRef(null)

  // delta(직전 프레임부터 지난 시간)를 곱해 주사율과 상관없이 같은 속도로 돈다
  useFrame((_, delta) => {
    cube.current.rotation.y += SPEED * delta
  })

  return (
    <mesh ref={cube}>
      <boxGeometry args={[1.6, 1.6, 1.6]} />
      <meshStandardMaterial color="#1d5cff" roughness={0.5} />
    </mesh>
  )
}
