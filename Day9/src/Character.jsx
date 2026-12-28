import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { Color, MathUtils, MeshStandardMaterial } from 'three'

// 클로드 픽셀 캐릭터. 그림의 픽셀 1칸을 길이 1로 옮겼다.
// 몸통 가로 8 × 세로 6, 양팔 2 × 2, 다리 높이 2 → 전체 가로 12 × 세로 8
export const CHARACTER_WIDTH = 12

const LEG_X = [-3.5, -1.5, 1.5, 3.5]
const LEG_Z = [-1.4, 1.4]

export default function Character({ color }) {
  const eyes = useRef(null)
  const leftArm = useRef(null)
  const rightArm = useRef(null)
  const target = useMemo(() => new Color(color), [color])
  // 몸통, 팔, 다리가 재질 하나를 같이 써서 색이 한꺼번에 바뀐다
  const skin = useMemo(() => new MeshStandardMaterial({ color: target, roughness: 0.6 }), [])

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime
    skin.color.lerp(target, 1 - Math.exp(-8 * Math.min(delta, 0.1)))

    // 4초마다 한 번 눈을 깜빡인다
    const blink = time % 4 > 3.85 ? 0.12 : 1
    eyes.current.scale.y = MathUtils.lerp(eyes.current.scale.y, blink, 0.5)

    // 팔을 번갈아 흔든다
    leftArm.current.rotation.z = Math.sin(time * 2.4) * 0.16
    rightArm.current.rotation.z = Math.sin(time * 2.4) * 0.16
  })

  return (
    <group>
      <RoundedBox args={[8, 6, 5]} radius={0.14} position={[0, 1, 0]} material={skin} />

      {/* 팔: 몸통과 만나는 곳을 축으로 움직인다 */}
      <group ref={leftArm} position={[-3.8, 1, 0]}>
        <RoundedBox args={[2.4, 2, 2]} radius={0.14} position={[-1, 0, 0]} material={skin} />
      </group>
      <group ref={rightArm} position={[3.8, 1, 0]}>
        <RoundedBox args={[2.4, 2, 2]} radius={0.14} position={[1, 0, 0]} material={skin} />
      </group>

      {LEG_X.flatMap((x) =>
        LEG_Z.map((z) => (
          <RoundedBox
            key={`${x},${z}`}
            args={[1, 2.4, 1.2]}
            radius={0.12}
            position={[x, -2.8, z]}
            material={skin}
          />
        )),
      )}

      <group ref={eyes} position={[0, 2.5, 2.5]}>
        {[-2.5, 2.5].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <boxGeometry args={[1, 1, 0.12]} />
            <meshBasicMaterial color="#17120f" />
          </mesh>
        ))}
      </group>
    </group>
  )
}
