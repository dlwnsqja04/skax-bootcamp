import { Suspense, useCallback, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import Car from './Car.jsx'
import Hotspots from './Hotspots.jsx'
import LoadBoundary from './LoadBoundary.jsx'
import Loading from './Loading.jsx'
import Product from './Product.jsx'
import Studio from './Studio.jsx'
import useSectionStep from './useSectionStep.js'
import { COLORS, CREDIT, HOTSPOTS, SECTIONS } from './content.js'

const DURATIONS = SECTIONS.map((section) => section.shot.seconds)

export default function App() {
  const stageRef = useRef(null)
  const overlayRefs = useRef([])
  const current = useSectionStep(DURATIONS)
  const [color, setColor] = useState(COLORS.find((item) => item.original))
  const [hovered, setHovered] = useState(null)
  const [dragging, setDragging] = useState(false)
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
      <div ref={stageRef} className="stage" data-dragging={dragging} data-hovering={hovered !== null}>
        <Canvas flat shadows="percentage" dpr={[1, 2]}>
          <PerspectiveCamera makeDefault fov={32} near={0.1} position={[0, 1, 4]} />
          <Studio />
          <LoadBoundary onError={onError}>
            <Suspense fallback={null}>
              <Product index={current} stageRef={stageRef} onDragChange={setDragging}>
                <Car color={color} onProgress={onProgress} onReady={onReady}>
                  {(anchors, blockers) => (
                    <Hotspots
                      anchors={anchors}
                      blockers={blockers}
                      stageRef={stageRef}
                      overlayRefs={overlayRefs}
                      dragging={dragging}
                      onHover={setHovered}
                    />
                  )}
                </Car>
              </Product>
            </Suspense>
          </LoadBoundary>
        </Canvas>
      </div>

      <main>
        {SECTIONS.map(({ id, title, body, credit, colors }, index) => (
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
              {colors && (
                <div className="colors" role="group" aria-label="자동차 색상">
                  {COLORS.map((item) => (
                    <button
                      key={item.hex}
                      type="button"
                      aria-pressed={item === color}
                      style={{ '--swatch': item.hex }}
                      onClick={() => setColor(item)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              )}
              {credit && (
                <small>
                  <a href={CREDIT.href} target="_blank" rel="noreferrer">
                    {CREDIT.label}
                  </a>
                </small>
              )}
            </div>
          </section>
        ))}
      </main>

      {/* HTML 오버레이: 핫스팟의 화면 좌표를 따라다니는 물결과 설명 상자 */}
      <div className="overlay">
        {HOTSPOTS.map(({ id, title, body }, i) => (
          <div
            key={id}
            className="spot"
            data-active={hovered === id}
            ref={(el) => {
              overlayRefs.current[i] = el
            }}
          >
            <div className="ripples">
              <span />
              <span />
              <span />
            </div>
            <div className="card" role="tooltip">
              <h2>{title}</h2>
              <p>{body}</p>
            </div>
          </div>
        ))}
      </div>

      {status !== 'ready' && <Loading progress={progress} failed={status === 'failed'} />}
    </>
  )
}
