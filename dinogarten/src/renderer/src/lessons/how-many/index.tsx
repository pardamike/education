import { useEffect, useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useHere } from '../feedback'
import { pictureOf } from '../pictures'
import { isCountingRun, range, pickNear, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { Tiles } from '../Tiles'
import { defineLesson, type QuestionProps } from '../types'
import './style.css'

// "How many now?": the dinosaur tells a little story with fish. "I had five fish. I ate three. How
// many do I have now?" Taking away, the eaten fish fade to ghosts, so the player can see what was
// taken. Adding, the new fish pop in. Then the tiles come out. The fish that are left can be
// touched to count them, one by one, just like the eggs, but the tiles work with or without that.

/** How many fish in a row of the pool. */
const PER_ROW = 5

/** One level in dino.json. The limits are the most fish in the pool before eating or after catching. */
type Level = { takeAway: number; add: number }

interface FishStory {
  /** How many fish he starts with, and how many he eats (`ate`) or catches (`more`). */
  start: number
  change: 'ate' | 'more'
  amount: number
  /** How many he has at the end: the right tile. */
  left: number
}

/** One question with fish: he had some, ate or caught some, and the tiles ask how many he has now. */
interface FishQuestion extends FishStory {
  kind: 'fish'
  others: number[]
  /** The clips that tell the story, and the one that says "yes!". */
  had: string
  happened: string
  yes: string
}

/** The most fish visible in the story, including fish that will be eaten. */
function poolSize({ start, left }: FishStory): number {
  return Math.max(start, left)
}

function orderStories(stories: FishStory[]): FishStory[] {
  const order = shuffled(stories)
  const [first, middle, last] = order
  if (order.length !== 3 || !first || !middle || !last) return order

  // Start with the gentler of the two end stories, based on how many fish the player sees.
  const [opening, ending] = poolSize(first) <= poolSize(last) ? [first, last] : [last, first]
  if (isCountingRun(opening.left, middle.left, ending.left)) {
    // Break a run while keeping the last pool at least as large as the first.
    return poolSize(opening) <= poolSize(middle) ? [opening, ending, middle] : [middle, opening, ending]
  }
  return [opening, middle, ending]
}

/** The questions for one level. A round mixes catching and eating, with a different answer each turn. */
function fishQuestions(level: Level, count: number): FishQuestion[] {
  const stories: FishStory[] = []
  for (const start of range(2, level.takeAway)) {
    for (const amount of range(1, start - 1)) stories.push({ start, change: 'ate', amount, left: start - amount })
  }
  for (const start of range(1, level.add - 1)) {
    for (const amount of range(1, level.add - start)) stories.push({ start, change: 'more', amount, left: start + amount })
  }

  const pool = shuffled(stories)
  const [first] = pool
  if (!first || count < 1) return []

  const chosen = [first]
  const opposite = pool.find((story) => story.change !== first.change && story.left !== first.left)
  if (count > 1 && opposite) chosen.push(opposite)
  for (const story of pool) {
    if (chosen.length === count) break
    if (chosen.every((other) => story.left !== other.left)) chosen.push(story)
  }

  const maxFish = Math.max(level.takeAway, level.add)
  return orderStories(chosen).map((story) => ({
    ...story,
    kind: 'fish',
    // Wrong tiles stay close to the answer and within the level's range.
    others: pickNear(story.left, 0, maxFish),
    had: `had-${story.start}`,
    happened: `${story.change}-${story.amount}`,
    yes: `yes-${story.left}`
  }))
}

function HowMany({ dinosaur, question, locked, onRight }: QuestionProps<FishQuestion>) {
  const { start, change, left } = question
  const taking = change === 'ate'
  const total = poolSize(question)
  /** 0: the fish he started with. 1: the eaten ones are ghosts, or the new ones have come. 2: the tiles are out. */
  const [step, setStep] = useState(0)
  /** True once the story has been told, or cut short by the speaker: only then can the tiles be picked. */
  const [told, setTold] = useState(false)
  /** The fish touched so far, in the order they were touched. */
  const [counted, setCounted] = useState<number[]>([])
  const picture = pictureOf('fish')
  // The story is told by hand below, so this only keeps track of him and hushes when he leaves.
  const here = useHere()

  /**
   * Tells the story, each line only if the one before it was heard to the end. With `animate`, the
   * screen moves on with it. The speaker tells it again with nothing moving, since the screen is
   * already at the end by then.
   */
  const tell = async (animate: boolean): Promise<void> => {
    if (!(await say(dinosaur, question.had))) return
    if (animate) setStep(1)
    if (!(await say(dinosaur, question.happened))) return
    if (animate) setStep(2)
    // Cut short, he has either walked off or pressed the speaker, which took over the telling.
    if ((await say(dinosaur, 'now')) && animate) setTold(true)
  }

  useEffect(() => {
    void tell(true)
    // The story is told once, when the question appears.
  }, [])

  const again = (): void => {
    setStep(2)
    setTold(true)
    void tell(false)
  }

  const touch = (fish: number): void => {
    setCounted([...counted, fish])
    void say(dinosaur, String(counted.length + 1))
  }

  // Fish he has now are there; eaten ones are ghosts once step 1 is reached; new ones come at step 1.
  const arrived = taking || step >= 1 ? total : start
  const columns = Math.min(total, PER_ROW)
  return (
    <div className="choices">
      <SpeakerButton disabled={locked} onClick={again} />
      <div className="pool" style={{ '--columns': columns } as React.CSSProperties}>
        {Array.from({ length: total }, (_, fish) => {
          if (fish >= arrived) return <span key={fish} className="fish-slot" />
          const gone = taking && step >= 1 && fish >= left
          // The fish that change do so one after another, counting from the first of them.
          const order = fish - (taking ? left : start)
          const number = counted.indexOf(fish) + 1
          return (
            <button
              key={fish}
              className={`fish ${gone ? 'gone' : ''} ${!taking && fish >= start ? 'arriving' : ''} ${number ? 'counted' : ''}`}
              style={{ '--i': fish, '--n': order } as React.CSSProperties}
              data-fish={fish}
              data-gone={gone ? '' : undefined}
              disabled={gone || number > 0 || !told || locked}
              onClick={() => touch(fish)}
            >
              {picture && <img src={picture} alt="" draggable={false} />}
              {number > 0 && <span className={`fish-number ${number > 9 ? 'long' : ''}`}>{number}</span>}
            </button>
          )
        })}
      </div>
      {step >= 2 && (
        <Tiles
          right={left}
          others={question.others}
          waiting={!told}
          onWrong={(lastOne) =>
            void answerWrong({ dinosaur, last: lastOne, here, reask: () => say(dinosaur, 'now') })
          }
          onRight={onRight}
        />
      )}
    </div>
  )
}

export default defineLesson<Level, FishQuestion>({ type: 'how-many', questions: fishQuestions, Question: HowMany })
