import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pictureOf } from '../pictures'
import { range, pickSome, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { defineLesson, type QuestionProps } from '../types'
import { useTries } from '../useTries'
import './style.css'

// "Which is bigger?": the Giganotosaurus is a giant, so he teaches comparing. The tiles are always
// the same size; only what is inside changes. Either one picture in different sizes, or tidy groups
// of the same small picture with different counts. The player taps the one that is asked for.

/** What can be asked. Each has two clips: `ask-<ask>` and `yes-<ask>`. */
type Ask = 'bigger' | 'smaller' | 'biggest' | 'smallest' | 'more' | 'fewer'

/**
 * One level in dino.json.
 * `compare: "size"`: one picture in `tiles` different sizes (2 or 3). `compare: "count"`: two groups of
 * a picture, up to `max` each, whose counts differ by `gap` ([least, most]).
 * `asks` lists the questions this level may ask; each turn picks one.
 */
interface Level {
  compare: 'size' | 'count'
  tiles: number
  asks: Ask[]
  max?: number
  gap?: [number, number]
}

/** What is inside one tile: a single picture of a size (in vh), or a group of that many small pictures. */
interface Item {
  size?: number
  count?: number
}

interface BiggerQuestion {
  picture: string
  items: Item[]
  /** Which tile is the right one. */
  right: number
  /** Groups up to 5 are laid out like the dots on dice, bigger ones like a ten-frame (two rows of five). */
  layout: 'dice' | 'frame'
  ask: string
  yes: string
}

/** Pictures that read well at any size. The volcano has too much detail for a tiny group, so it is only for sizes. */
const FOR_SIZES = ['egg', 'leaf', 'rock', 'bone', 'shell', 'volcano']
const FOR_GROUPS = ['egg', 'leaf', 'rock', 'bone', 'shell']

/** The sizes of the picture in vh. Two tiles get a very small one and a very big one; three get small, middle, big. */
const SMALL = [4, 5, 6]
const BIG = [15, 17, 19]
const THREE = [5, 11, 18]

/** Where the pictures go in a 3 by 3 grid, like the dots on a die, counted from the top left. */
const DICE: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8]
}

/** How many wrong taps there are before the right tile glows and the dinosaur says `show`. */
const WRONGS_BEFORE_SHOW = 2

const wantsLeast = (ask: Ask): boolean => ask === 'smaller' || ask === 'smallest' || ask === 'fewer'

function finish(
  picture: string,
  items: Item[],
  ask: Ask,
  layout: 'dice' | 'frame',
  measure: (item: Item) => number
): BiggerQuestion {
  const values = items.map(measure)
  const target = wantsLeast(ask) ? Math.min(...values) : Math.max(...values)
  return { picture, items, right: values.indexOf(target), layout, ask: `ask-${ask}`, yes: `yes-${ask}` }
}

function sizeQuestion(level: Level, picture: string, ask: Ask): BiggerQuestion {
  const sizes = level.tiles === 3 ? THREE : [pickSome(SMALL, 1)[0]!, pickSome(BIG, 1)[0]!]
  const items = shuffled(sizes).map((size) => ({ size }))
  return finish(picture, items, ask, 'dice', (item) => item.size!)
}

function countQuestion(level: Level, picture: string, ask: Ask): BiggerQuestion {
  const max = level.max ?? 5
  const [least, most] = level.gap ?? [1, 1]
  // Every pair of counts that is far enough apart, and not too far.
  const pairs: Array<[number, number]> = []
  for (const a of range(1, max)) {
    for (let b = a + least; b <= Math.min(max, a + most); b++) pairs.push([a, b])
  }
  const items = shuffled(pickSome(pairs, 1)[0]!).map((count) => ({ count }))
  return finish(picture, items, ask, max > 5 ? 'frame' : 'dice', (item) => item.count!)
}

/** The questions for one level. Each has its own picture and a wording picked from the level's list. */
function biggerQuestions(level: Level, count: number): BiggerQuestion[] {
  const pool = level.compare === 'size' ? FOR_SIZES : FOR_GROUPS
  return pickSome(pool, count).map((picture) => {
    const ask = pickSome(level.asks, 1)[0]!
    return level.compare === 'size' ? sizeQuestion(level, picture, ask) : countQuestion(level, picture, ask)
  })
}

/** The inside of one tile: a picture of a size, or a tidy group. */
function Contents({ picture, item, layout }: { picture: string; item: Item; layout: 'dice' | 'frame' }) {
  const src = pictureOf(picture)
  if (item.size !== undefined) {
    return <img className="bigger-single" src={src} alt="" draggable={false} style={{ width: `${item.size}vh`, height: `${item.size}vh` }} />
  }
  const filled = layout === 'dice' ? DICE[item.count!]! : range(0, item.count! - 1)
  return (
    <div className={`bigger-group ${layout}`} data-count={item.count}>
      {Array.from({ length: layout === 'dice' ? 9 : 10 }, (_, cell) => (
        <span key={cell} className="bigger-cell">
          {filled.includes(cell) && <img src={src} alt="" draggable={false} />}
        </span>
      ))}
    </div>
  )
}

function Bigger({ dinosaur, question, locked, onRight }: QuestionProps<BiggerQuestion>) {
  const tries = useTries<number>(WRONGS_BEFORE_SHOW)
  const here = useAsk(dinosaur, question.ask)
  const ask = (): Promise<boolean> => say(dinosaur, question.ask)

  const pick = (place: number): void => {
    if (tries.found) return
    if (place === question.right) {
      tries.markFound()
      onRight()
      return
    }
    const last = tries.tryWrong(place) >= WRONGS_BEFORE_SHOW
    void answerWrong({ dinosaur, last, here, reask: ask })
  }

  return (
    <div className="choices">
      <SpeakerButton disabled={locked} onClick={ask} />
      {question.items.map((item, place) => {
        const isRight = place === question.right
        return (
          <button
            key={place}
            className={`card-shell tile tile-${place % 3} bigger-tile ${question.layout === 'frame' ? 'wide' : ''} ${tries.stateOf(place, isRight)}`}
            data-right={isRight ? 'true' : undefined}
            // A wrong tile stays tappable until the right one glows, so two wrong taps are possible even with two tiles.
            // That is not what `tries.isOut` says (it shuts each wrong tile once tried), so this lesson spells it out.
            disabled={tries.found || (!isRight && tries.tried.length >= WRONGS_BEFORE_SHOW)}
            onClick={() => pick(place)}
          >
            <Contents picture={question.picture} item={item} layout={question.layout} />
            {isRight && tries.found && <StarBurst kind="tile" />}
          </button>
        )
      })}
    </div>
  )
}

export default defineLesson<Level, BiggerQuestion>({ type: 'bigger', questions: biggerQuestions, Question: Bigger })
