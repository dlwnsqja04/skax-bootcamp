import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { CAR_LENGTH, FLOOR } from './Car.jsx'

// 제품 사진 스튜디오 조명. 자동차 가운데가 원점이고, 바닥은 바퀴가 닿는 높이(FLOOR)다.
// 조명은 고정되어 있고 자동차만 돈다.
// position은 [오른쪽, 위, 앞] 방향이고, decay={0}은 거리와 상관없이 같은 밝기로 비춘다는 뜻이다

export default function Studio() {
  return (
    <>
      {/* 1. 주 조명: 오른쪽 앞 위에서 형태와 명암을 만든다. 제품 자신의 그림자도 이 조명이 만든다 */}
      <spotLight
        position={[1.4, 2.7, 2.5]}
        angle={0.45}
        penumbra={1}
        decay={0}
        intensity={2.8}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={10}
        shadow-bias={-0.0004}
        shadow-normalBias={0.004}
        shadow-camera-near={1.5}
        shadow-camera-far={6}
      />

      {/* 2. 보조 조명: 반대쪽 앞에서 약하게 비춰 어두운 면을 살린다 */}
      <directionalLight position={[-2.6, 0.8, 2]} intensity={0.9} color="#eef3ff" />

      {/* 3. 윤곽 조명: 뒤쪽 위에서 비춰 가장자리에 밝은 선을 만든다 */}
      <spotLight
        position={[-1.6, 2.2, -2.4]}
        angle={0.4}
        penumbra={0.6}
        decay={0}
        intensity={4.5}
        color="#e3edff"
      />

      {/* 환경 반사: 외부 이미지 없이 흰 조명판을 둘러 세워, 표면에 은은하게 비치게 한다 */}
      <Environment resolution={256} frames={1} environmentIntensity={0.95}>
        <color attach="background" args={['#6f7278']} />
        <Lightformer intensity={2.4} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[5, 5, 1]} />
        <Lightformer intensity={2} position={[4, 1, 2]} target={[0, 0, 0]} scale={[2, 5, 1]} />
        <Lightformer intensity={1.2} position={[-4, 1, 1]} target={[0, 0, 0]} scale={[2, 5, 1]} />
        <Lightformer intensity={1.6} position={[0, 1.5, -4]} target={[0, 0, 0]} scale={[6, 1.5, 1]} />
      </Environment>

      {/* 바닥 그림자: 바닥에 가까울수록 진하고 멀수록 퍼진다 */}
      <ContactShadows
        position={[0, FLOOR, 0]}
        scale={CAR_LENGTH * 1.6}
        far={0.5}
        blur={1.8}
        opacity={0.55}
        resolution={512}
        color="#141821"
      />

      {/* 주 조명 방향으로 옅게 드리우는 그림자 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <shadowMaterial opacity={0.07} depthWrite={false} />
      </mesh>
    </>
  )
}
