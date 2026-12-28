import { useEffect, useMemo } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import { Box3, Color, MathUtils, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import modelUrl from '../model/mercedes-amg_gt3_red_bull_racing.glb?url'
import { BLOCKERS, COLORS, HOTSPOTS } from './content.js'

export const CAR_LENGTH = 2.4 // 화면 속 자동차 길이
const PAINT_SPEED = 4 // 색이 바뀌는 빠르기. 작을수록 천천히 바뀐다(4면 약 1초)
const RAW_LENGTH = 4.645 // 모델 원래 길이
const RAW_HEIGHT = 1.242
export const FLOOR = (-RAW_HEIGHT / RAW_LENGTH / 2) * CAR_LENGTH // 바퀴가 닿는 높이

// 도색 텍스처에서 바탕인 남색만 골라 다른 색으로 바꾼다. 로고와 무늬는 남색이 아니라서 그대로 남는다
function makePaintable(material) {
  const paint = { color: { value: new Color(COLORS.find((item) => item.original).hex) }, amount: { value: 0 } }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paintColor = paint.color
    shader.uniforms.paintAmount = paint.amount
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paintColor;\nuniform float paintAmount;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float navy = 1.0 - smoothstep(0.09, 0.19, distance(sqrt(diffuseColor.rgb), vec3(0.05, 0.08, 0.27)));
        diffuseColor.rgb = mix(diffuseColor.rgb, paintColor, navy * paintAmount);`,
      )
  }
  material.needsUpdate = true
  return paint
}

// 크기를 맞추고, 차체에 광선을 쏴서 핫스팟이 놓일 표면 위치를 찾는다. 모델마다 한 번만 계산한다
function prepare(scene) {
  if (scene.userData.fit) return scene.userData.fit

  scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(scene)
  const center = box.getCenter(new Vector3())
  const scale = CAR_LENGTH / box.getSize(new Vector3()).x

  const raycaster = new Raycaster()
  const anchors = HOTSPOTS.map(({ from, toward }) => {
    raycaster.set(new Vector3(...from), new Vector3(...toward))
    const hit = raycaster.intersectObject(scene, true)[0]
    const point = hit ? hit.point.clone() : new Vector3(...from)
    return point.sub(center).multiplyScalar(scale)
  })

  const toLocal = (point) => new Vector3(...point).sub(center).multiplyScalar(scale)
  const blockers = BLOCKERS.map(({ min, max }) => new Box3(toLocal(min), toLocal(max)))

  let paint = null
  scene.traverse((node) => {
    if (!node.isMesh) return
    if (!paint && node.material.name.endsWith('_Livery')) paint = makePaintable(node.material)
    node.castShadow = !node.material.transparent
    node.receiveShadow = true
  })

  scene.userData.fit = { offset: center.clone().negate(), scale, anchors, blockers, paint }
  return scene.userData.fit
}

// children: 핫스팟 위치와 가림 판정용 상자를 받아 자동차와 함께 도는 요소를 그리는 함수
export default function Car({ color, onProgress, onReady, children }) {
  const { scene } = useLoader(GLTFLoader, modelUrl, undefined, onProgress)
  const { offset, scale, anchors, blockers, paint } = useMemo(() => prepare(scene), [scene])

  const target = useMemo(() => new Color(color.hex), [color])

  useFrame((_, delta) => {
    const t = 1 - Math.exp(-PAINT_SPEED * Math.min(delta, 0.1))
    paint.color.value.lerp(target, t)
    paint.amount.value = MathUtils.lerp(paint.amount.value, color.original ? 0 : 1, t)
  })

  useEffect(() => onReady(), [onReady])

  return (
    <>
      <group scale={scale}>
        <primitive object={scene} position={offset} />
      </group>
      {children(anchors, blockers)}
    </>
  )
}
