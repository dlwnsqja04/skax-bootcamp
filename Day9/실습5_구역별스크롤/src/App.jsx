import { Suspense, useCallback, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer, PerspectiveCamera } from '@react-three/drei'
import Headphone from './Headphone.jsx'
import LoadBoundary from './LoadBoundary.jsx'
import Loading from './Loading.jsx'
import Product from './Product.jsx'
import useSectionStep from './useSectionStep.js'
import { COLORS, SECTIONS } from './content.js'

const DURATIONS = SECTIONS.map((section) => section.shot.seconds)

export default function App() {
  const stageRef = useRef(null)
  const current = useSectionStep(DURATIONS)
  const [color, setColor] = useState(COLORS[0])
  const [progress, setProgress] = useState({ loaded: 0, total: 0 })
  const [status, setStatus] = useState('loading') // loading | ready | failed

  const onProgress = useCallback(
    (e) => setProgress({ loaded: e.loaded, total: e.lengthComputable ? e.total : 0 }),
    [],
  )
  const onReady = useCallback(() => setStatus('ready'), [])
  const onError = useCallback(() => setStatus('failed'), [])

  return (
    <>
      <div
        ref={stageRef}
        className="stage"
        tabIndex={0}
        role="group"
        aria-label={`${color.name} 헤드폰 3D 모형. 드래그하거나 좌우 방향키를 눌러 돌릴 수 있습니다.`}
      >
        <Canvas flat dpr={[1, 2]}>
          {/* 조명을 카메라에 달아, 어느 쪽에서 보든 보이는 면이 밝게 한다 */}
          <PerspectiveCamera makeDefault fov={32} near={0.05} position={[0, 0, 3]}>
            <directionalLight position={[1, 1.2, 0.5]} intensity={2} />
          </PerspectiveCamera>
          <ambientLight intensity={1.3} />
          <Environment resolution={128} frames={1}>
            <Lightformer intensity={1.2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
            <Lightformer intensity={1} position={[-5, 1, 3]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
          </Environment>
          <LoadBoundary onError={onError}>
            <Suspense fallback={null}>
              <Product index={current} stageRef={stageRef}>
                <Headphone color={color} onProgress={onProgress} onReady={onReady} />
              </Product>
            </Suspense>
          </LoadBoundary>
        </Canvas>
      </div>

      <main>
        {SECTIONS.map(({ id, title, body, credit }, index) => (
          <section
            className="section"
            id={id}
            key={id}
            data-place={index === current ? 'current' : index < current ? 'before' : 'after'}
            inert={index !== current}
          >
            <div className="pin">
              {index === 0 ? <h1>{title}</h1> : <h2>{title.replace('{color}', color.name)}</h2>}
              <p>{body}</p>
              {credit && (
                <small>
                  <a href={credit.href} target="_blank" rel="noreferrer">
                    {credit.label}
                  </a>
                </small>
              )}
            </div>
          </section>
        ))}
      </main>

      {status !== 'ready' && <Loading progress={progress} failed={status === 'failed'} />}

      <div className="colors" role="group" aria-label="헤드폰 색상">
        {COLORS.map((item) => (
          <button
            key={item.hex}
            type="button"
            title={item.name}
            aria-label={item.name}
            aria-pressed={item === color}
            style={{ '--swatch': item.hex }}
            onClick={() => setColor(item)}
          />
        ))}
      </div>
    </>
  )
}
