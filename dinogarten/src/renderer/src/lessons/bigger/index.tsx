import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pictureOf } from '../pictures'
import { range, pickSome, shuffled, varyPositions } from '../random'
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

/** Each size group lists the picture heights in vh. Count levels specify how far apart the groups can be. */
type Level =
  | { compare: 'size'; sizes: number[][]; asks: Ask[] }
  | { compare: 'count'; max: number; gap: [number, number]; asks: Ask[] }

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

function biggerQuestions(level: Level, count: number): BiggerQuestion[] {
  return varyPositions(comparisons(level, count), (q) => q.items)
}

/** Alternate comparison directions and use a different picture and comparison for each turn. */
function comparisons(level: Level, count: number): BiggerQuestion[] {
  const asks = shuffled(level.asks)
  if (level.compare === 'size') {
    const groups = pickSome(level.sizes, count)
    return pickSome(FOR_SIZES, count).map((picture, turn) => {
      const items = shuffled(groups[turn]!).map((size) => ({ size }))
      return finish(picture, items, asks[turn % asks.length]!, 'dice', (item) => item.size!)
    })
  }

  const [least, most] = level.gap
  const pairs: Array<[number, number]> = []
  for (const a of range(1, level.max)) {
    for (let b = a + least; b <= Math.min(level.max, a + most); b++) pairs.push([a, b])
  }
  const available = shuffled(pairs)
  const targets = new Set<number>()
  return pickSome(FOR_GROUPS, count).map((picture, turn) => {
    const ask = asks[turn % asks.length]!
    const target = wantsLeast(ask) ? 0 : 1
    const index = available.findIndex((pair) => !targets.has(pair[target]))
    if (index < 0) throw new Error('Not enough distinct comparison targets for this level')
    const pair = available.splice(index, 1)[0]!
    targets.add(pair[target])
    const items = shuffled(pair).map((value) => ({ count: value }))
    return finish(picture, items, ask, level.max > 5 ? 'frame' : 'dice', (item) => item.count!)
  })
}

/** The inside of one tile: a picture of a size, or a tidy group. */
function Contents({ picture, item, layout }: { picture: string; item: Item; layout: 'dice' | 'frame' }) {
  const src = pictureOf(picture)
  if (item.size !== undefined) {
    return <img className="bigger-single" src={src} alt="" draggable={false} style={{ width: `${item.size}dvh`, height: `${item.size}dvh` }} />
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
