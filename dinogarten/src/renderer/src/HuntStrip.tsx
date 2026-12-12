import { useRef, type CSSProperties } from 'react'
import { useLeave } from './leave'
import { letterColour, type HuntView } from './world/Hunt'
import './HuntStrip.css'

// While an ABC hunt is on, this strip at the top of the screen shows the letters being hunted, dim
// until each is found. The cross ends the hunt early.

export function HuntStrip({ hunt, onStop }: { hunt: HuntView; onStop: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useLeave(root, 0.94)
  return (
    <div ref={root} className="hunt">
      {[...hunt.letters].map((letter) => (
        <span
          key={letter}
          className={hunt.found.includes(letter) ? 'found' : ''}
          style={{ '--tint': letterColour(letter) } as CSSProperties}
        >
          {letter}
        </span>
      ))}
      <button className="hunt-stop" aria-label="Stop the hunt" onClick={onStop}>
        ✕
      </button>
    </div>
  )
}
