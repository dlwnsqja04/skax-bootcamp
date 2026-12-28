import { useEffect, useMemo } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { Box3, Color, MathUtils, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from '../model/headphone_with_stand.glb?url'

// 색을 바꿀 부분의 재질 이름(헤드밴드, 왼쪽·오른쪽 드라이버). 스탠드와 케이블은 원래 색을 유지한다
const PAINTED = ['header', 'driverL', 'driverR']

// 원본이 거의 검은색이라 색을 곱해서는 티가 나지 않는다.
// 텍스처의 명암만 남기고 고른 색을 입히도록 셰이더에 한 줄을 더한다.
function makePaintable(material, paint) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paintColor = paint.color
    shader.uniforms.paintAmount = paint.amount
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paintColor;\nuniform float paintAmount;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float shade = dot(diffuseColor.rgb, vec3(0.3333));
        diffuseColor.rgb = mix(diffuseColor.rgb, paintColor * (0.8 + shade * 1.2), paintAmount);`,
      )
  }
  material.needsUpdate = true
}

// 색상 값은 모델에 하나만 만들어 붙여 둔다.
// 컴포넌트가 다시 만들어져도 셰이더와 같은 값을 계속 쓰게 하기 위해서다.
function getPaint(scene) {
  if (scene.userData.paint) return scene.userData.paint
  const paint = { color: { value: new Color('#ffffff') }, amount: { value: 0 } }
  const materials = new Set()
  scene.traverse((node) => {
    if (node.isMesh && PAINTED.includes(node.material.name)) materials.add(node.material)
  })
  materials.forEach((material) => makePaintable(material, paint))
  scene.userData.paint = paint
  return paint
}

export default function Headphone({ color, onProgress, onReady }) {
  const { scene } = useLoader(GLTFLoader, modelUrl, undefined, onProgress)

  // 모델마다 크기와 중심이 다르므로, 중심을 원점에 두고 높이를 1로 맞춘다
  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(scene)
    return {
      center: box.getCenter(new Vector3()).negate(),
      scale: 1 / box.getSize(new Vector3()).y,
    }
  }, [scene])

  // 제품이 그림자를 만들고, 자기 몸에 진 그림자도 받게 한다
  useMemo(() => {
    scene.traverse((node) => {
      if (node.isMesh) node.castShadow = node.receiveShadow = true
    })
  }, [scene])

  const paint = useMemo(() => getPaint(scene), [scene])
  const target = useMemo(() => new Color(color.hex), [color])

  useFrame((_, delta) => {
    const t = 1 - Math.exp(-8 * Math.min(delta, 0.1))
    paint.color.value.lerp(target, t)
    paint.amount.value = MathUtils.lerp(paint.amount.value, color.original ? 0 : 1, t)
  })

  useEffect(() => onReady(), [onReady])

  return (
    <group scale={scale}>
      <primitive object={scene} position={center} />
    </group>
  )
}
