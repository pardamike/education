import { useState, type ReactNode } from 'react'
import { pictureOf } from './pictures'
import { shuffled } from './random'
import { StarBurst } from './StarBurst'
import { useTries } from './useTries'
import './Tiles.css'

// A row of big tiles to choose from, one of them right. Every game uses them.
// There is no way to fail: a wrong tile fades away, and once only the right one is left it glows.

/** A capital with its small letter, like "Ww": wider than two digits, so it is written a little smaller. */
const pair = (choice: string | number): boolean => /^[A-Z][a-z]$/.test(String(choice))

export function Tiles<Choice extends string | number>({
  right,
  others,
  waiting = false,
  pictures = false,
  renderChoice,
  onWrong,
  onRight
}: {
  right: Choice
  others: Choice[]
  /** True while the dinosaur is still telling the question: the tiles are there but cannot be picked yet. */
  waiting?: boolean
  /** True when the choices are words, shown as their pictures. `data-choice` still holds the word. */
  pictures?: boolean
  /** Custom tile contents, for example a nest with a given number of eggs. */
  renderChoice?: (choice: Choice) => ReactNode
  /** A wrong tile was picked. `lastOne` is true when that leaves only the right tile. */
  onWrong: (lastOne: boolean) => void
  /** A right tile was picked. The lesson can animate from the tile's position. */
  onRight: (tile: HTMLButtonElement) => void
}) {
  // The order is mixed up once and then kept, so tiles do not jump about mid-lesson.
  const [choices] = useState(() => shuffled([right, ...others]))
  // With every wrong tile tried, only the right one is left, and it is pointed out.
  const tries = useTries<Choice>(others.length)

  const pick = (choice: Choice, tile: HTMLButtonElement): void => {
    if (tries.found || waiting) return
    if (choice === right) {
      tries.markFound()
      onRight(tile)
      return
    }
    onWrong(tries.tryWrong(choice) >= others.length)
  }

  return (
    <>
      {choices.map((choice, place) => {
        const isRight = choice === right
        return (
          <button
            key={choice}
            className={`card-shell tile tile-${place % 3} ${String(choice).length > 1 && !pictures ? 'long' : ''} ${pair(choice) ? 'pair' : ''} ${pictures ? 'picture' : ''} ${tries.stateOf(choice, isRight)}`}
            data-choice={choice}
            data-right={isRight ? 'true' : undefined}
            disabled={waiting || tries.isOut(choice, isRight)}
            onClick={(event) => pick(choice, event.currentTarget)}
          >
            {renderChoice ? renderChoice(choice) : pictures ? <img className="tile-picture" src={pictureOf(String(choice))} alt="" draggable={false} /> : choice}
            {isRight && tries.found && <StarBurst kind="tile" />}
          </button>
        )
      })}
    </>
  )
}
