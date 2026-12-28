import { Canvas } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import RotatingCube from './RotatingCube.jsx'

export default function App() {
  return (
    <Canvas aria-label="회전하는 파란색 정육면체" role="img">
      <color attach="background" args={['#ffffff']} />

      {/* 살짝 위에서 내려다봐서 윗면까지 보이게 한다 */}
      <PerspectiveCamera
        makeDefault
        fov={45}
        position={[0, 2, 5]}
        onUpdate={(camera) => camera.lookAt(0, 0, 0)}
      />

      <ambientLight intensity={1.2} />
      <directionalLight position={[3, 5, 4]} intensity={2.5} />

      <RotatingCube />
    </Canvas>
  )
}
