import { Icon } from './Icon'
import { useRef, useState } from 'react'
import { useLeave } from './leave'
import './Scoreboard.css'

// Down the right edge: which animals still have a lesson to finish at this level. A round picture of
// each animal that gives a lesson (drawn by the world itself), checked off once it is finished, and
// pulsing when it is the animal to visit next. The level is shown above as a small volcano and a number,
// because the player knows numbers but cannot read words. Tapping a picture takes the player to that animal, which says its name, so
// a child who cannot read can get anywhere, swimmers and fliers too. Until the pictures are ready, each chip shows its first letter.

export function Scoreboard({
  animals,
  finished,
  suggested,
  level,
  portraits,
  canAsk,
  onVisit
}: {
  /** The animals that give a lesson. */
  animals: Array<{ id: string; name: string }>
  /** The folder names of the animals whose lessons are finished. */
  finished: string[]
  /** The folder name of the animal to visit next, or null. */
  suggested: string | null
  /** The game level, 1 to 5. */
  level: number
  /** Each animal's picture as a data URL, by folder name. Null until the world has drawn them. */
  portraits?: Record<string, string> | null
  /** Asked at each tap: false while something is being said that a name must not cut off (a meeting, a hunt, a celebration). */
  canAsk?: () => boolean
  /** A tap that is not ignored: the player is taken to that animal (it says its name as he goes). */
  onVisit: (id: string) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  useLeave(root)
  const [expanded, setExpanded] = useState(false)
  const ask = (id: string): void => {
    if (canAsk && !canAsk()) return
    setExpanded(false)
    onVisit(id)
  }
  return (
    <div ref={root} className="scoreboard" data-open={expanded}>
      <div className="score-level" aria-label={`Level ${level}`}>
        <span className="score-volcano"><Icon name="volcano" /></span>
        {level}
      </div>
      <button className="choose-dino" aria-expanded={expanded} aria-controls="dinosaurs" type="button" onClick={() => setExpanded(!expanded)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {expanded ? (
            <path d="M5 5L19 19M19 5L5 19" fill="none" stroke="currentColor" strokeWidth="3.3" strokeLinecap="round" />
          ) : (
            [1, 13].flatMap(x => [1, 13].map(y => <rect key={x * 24 + y} x={x} y={y} width="10" height="10" rx="3" fill="currentColor" />))
          )}
        </svg>
        {expanded ? 'Close' : 'Dinos'}
      </button>
      <div className="score-chips" id="dinosaurs">
        {animals.map((animal) => {
          const done = finished.includes(animal.id)
          const picture = portraits?.[animal.id]
          return (
            <button
              key={animal.id}
              type="button"
              tabIndex={-1}
              aria-label={animal.name}
              className={`score-chip ${done ? 'done' : ''} ${animal.id === suggested && !done ? 'suggested' : ''}`}
              data-animal={animal.id}
              onClick={() => ask(animal.id)}
            >
              {picture ? <img src={picture} alt="" draggable={false} /> : animal.name.slice(0, 1)}
              {done && <span className="score-check">✔</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
