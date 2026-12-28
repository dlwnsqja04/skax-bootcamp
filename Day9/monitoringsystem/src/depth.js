// 로그 깊이 버퍼를 도시 크기에 맞춘다
// three의 기본 계산은 log2(1 + 거리)인데, 지구 반지름이 1이면 도시 안의 거리는 0.00001쯤이라
// 1에 더할 때 1m 안팎의 차이가 사라진다. 거리를 크게 늘린 뒤 로그를 구하면 가까운 곳도 또렷하다
import { ShaderChunk } from 'three'

export const FAR = 60
const SCALE = 1e6

const change = (name, from, to) => {
  if (!ShaderChunk[name].includes(from)) throw new Error(`${name} 셰이더가 바뀌어 깊이를 맞출 수 없습니다`)
  ShaderChunk[name] = ShaderChunk[name].replace(from, to)
}
change('logdepthbuf_vertex', '1.0 + gl_Position.w', `1.0 + gl_Position.w * ${SCALE.toFixed(1)}`)
change('logdepthbuf_fragment', 'log2( vFragDepth ) * logDepthBufFC * 0.5', `log2( vFragDepth ) * ${(1 / Math.log2(1 + FAR * SCALE)).toFixed(8)}`)
