import { useEffect, useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useHere } from '../feedback'
import { pictureOf } from '../pictures'
import { range, pickNear, pickSome } from '../random'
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

/**
 * One level in dino.json: either `takeAway: N`, where he starts with 2 to N fish, eats some and has
 * at least 1 left, or `add: N`, where he starts with at least 1, catches some more, and has N at the most.
 */
type Level = { takeAway: number } | { add: number }

/** One question with fish: he had some, ate or caught some, and the tiles ask how many he has now. */
interface FishQuestion {
  kind: 'fish'
  /** How many fish he starts with, and how many he eats (`ate`) or catches (`more`). */
  start: number
  change: 'ate' | 'more'
  amount: number
  /** How many he has at the end: the right tile. */
  left: number
  others: number[]
  /** The clips that tell the story, and the one that says "yes!". */
  had: string
  happened: string
  yes: string
}

/** The questions for one level. Each is a different sum. */
function fishQuestions(level: Level, count: number): FishQuestion[] {
  // Every sum the level allows, as [start, amount], so each question in a round is different.
  const sums: Array<[number, number]> = []
  if ('takeAway' in level) {
    for (const start of range(2, level.takeAway)) for (const eaten of range(1, start - 1)) sums.push([start, eaten])
  } else {
    for (const start of range(1, level.add - 1)) for (const caught of range(1, level.add - start)) sums.push([start, caught])
  }
  return pickSome(sums, count).map(([start, amount]) => {
    const take = 'takeAway' in level
    const left = take ? start - amount : start + amount
    return {
      kind: 'fish',
      start,
      change: take ? 'ate' : 'more',
      amount,
      left,
      // Wrong tiles that are close, so he has to work it out. A tile never goes below 0 or above 10.
      others: pickNear(left, 0, 10),
      had: `had-${start}`,
      happened: `${take ? 'ate' : 'more'}-${amount}`,
      yes: `yes-${left}`
    }
  })
}

function HowMany({ dinosaur, question, locked, onRight }: QuestionProps<FishQuestion>) {
  const { start, change, amount, left } = question
  const taking = change === 'ate'
  const total = taking ? start : start + amount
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
