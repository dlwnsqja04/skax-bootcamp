import { useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer, PerspectiveCamera } from '@react-three/drei'
import Product from './Product.jsx'
import { COLORS, SECTIONS } from './content.js'

export default function App() {
  const stageRef = useRef(null)
  const [color, setColor] = useState(COLORS[0])

  return (
    <>
      <div
        ref={stageRef}
        className="stage"
        tabIndex={0}
        role="group"
        aria-label={`${color.name} 클로드 캐릭터 3D 모형. 드래그하거나 좌우 방향키를 눌러 돌릴 수 있습니다.`}
      >
        <Canvas flat dpr={[1, 2]}>
          <PerspectiveCamera makeDefault fov={32} position={[0, 0, 9]} />
          <ambientLight intensity={1.3} />
          <directionalLight position={[2, 2.5, 8]} intensity={2} />
          <Environment resolution={128} frames={1}>
            <Lightformer intensity={1.2} position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
            <Lightformer intensity={1} position={[-5, 1, 3]} rotation-y={Math.PI / 2} scale={[6, 4, 1]} />
          </Environment>
          <Product color={color.hex} stageRef={stageRef} />
        </Canvas>
      </div>

      <main>
        {SECTIONS.map(({ id, title, body, side, link, note }, index) => (
          <section className="section" id={id} key={id}>
            <div className={`pin ${side}`}>
              {index === 0 ? <h1>{title}</h1> : <h2>{title.replace('{color}', color.name)}</h2>}
              <p>{body}</p>
              {link && (
                <a href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              )}
              {note && <small>{note}</small>}
            </div>
          </section>
        ))}
      </main>

      <div className="colors" role="group" aria-label="캐릭터 색상">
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
