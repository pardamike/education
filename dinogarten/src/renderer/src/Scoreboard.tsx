// Down the right edge: which animals still have a lesson to finish at this level. One small round chip
// for each animal that gives a lesson, crossed off once it is finished, and pulsing when it is the
// animal to visit next. "Level N" is written above. A later version will draw each animal's picture
// in its chip, so the props stay simple.

export function Scoreboard({
  animals,
  finished,
  suggested,
  level
}: {
  /** The animals that give a lesson. */
  animals: Array<{ id: string; name: string }>
  /** The folder names of the animals whose lessons are finished. */
  finished: string[]
  /** The folder name of the animal to visit next, or null. */
  suggested: string | null
  /** The game level, 1 to 5. */
  level: number
}) {
  return (
    <div className="scoreboard" aria-hidden="true">
      <div className="score-level">Level {level}</div>
      <div className="score-chips">
        {animals.map((animal) => {
          const done = finished.includes(animal.id)
          return (
            <span
              key={animal.id}
              className={`score-chip ${done ? 'done' : ''} ${animal.id === suggested && !done ? 'suggested' : ''}`}
              data-animal={animal.id}
            >
              {animal.name.slice(0, 1)}
            </span>
          )
        })}
      </div>
    </div>
  )
}
