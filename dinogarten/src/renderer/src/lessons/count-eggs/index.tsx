import { useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { range, pickNear, pickSome } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { Tiles } from '../Tiles'
import { defineLesson, type QuestionProps } from '../types'
import { Hatchling } from './Hatchling'
import './style.css'

// "Count the eggs": a nest of eggs to touch one at a time. Each egg touched shows its number and the
// dinosaur says it aloud. With them all counted, the eggs tuck themselves away to one side and the
// dinosaur asks for that number, shown among a few others on big tiles.

/** One level in dino.json. */
interface Level {
  /** The nest has between `eggs[0]` and `eggs[1]` eggs, both included, from 1 to 20. */
  eggs: [number, number]
}

/** One question with a nest of eggs to count, then the tiles to find that number. */
interface EggQuestion {
  kind: 'eggs'
  count: number
  others: number[]
  yes: string
}

/** The questions for one level. Each has a different number of eggs. */
function eggQuestions(level: Level, count: number): EggQuestion[] {
  return pickSome(range(...level.eggs), count).map((eggs) => ({
    kind: 'eggs',
    count: eggs,
    // Wrong tiles that are close, so he has to count properly and cannot just guess a far-off number.
    others: pickNear(eggs, 1, 20),
    yes: `yes-${eggs}`
  }))
}

/**
 * How the nest is laid out: one row up to five eggs, then two rows of five up to ten, then two rows
 * of seven up to fourteen, with smaller eggs as the count grows. Two rows are the most the bowl holds
 * and the screen has room for, even in a small window. Tucked away it is no taller than the tiles
 * beside it, and two rows still do.
 */
function nestShape(count: number, tucked: boolean): { columns: number; egg: number } {
  if (!tucked) return count <= 5 ? { columns: count, egg: 12 } : count <= 10 ? { columns: 5, egg: 11 } : { columns: 7, egg: 9 }
  if (count <= 4) return { columns: count, egg: 6.4 }
  return count <= 10 ? { columns: Math.ceil(count / 2), egg: 6.4 } : { columns: 7, egg: 5 }
}

function CountEggs({ dinosaur, question, finalTurn, locked, onRight }: QuestionProps<EggQuestion>) {
  /** The eggs touched so far, in the order they were touched. */
  const [counted, setCounted] = useState<number[]>([])
  /** True once the last number has been said: the tiles come out. */
  const [asking, setAsking] = useState(false)
  const { count } = question
  const allCounted = counted.length >= count
  const { columns, egg: eggSize } = nestShape(count, asking)
  // A front-row hatchling could cover a number behind it, so hatch the rightmost egg in the back row.
  const hatchEgg = Math.min(columns, count) - 1

  const here = useAsk(dinosaur, 'ask')

  const touch = async (egg: number): Promise<void> => {
    const number = counted.length + 1
    setCounted([...counted, egg])
    const heard = await say(dinosaur, String(number))
    if (number < count) return
    setAsking(true)
    // Cut short, he has either walked off or pressed the speaker, which asks the question itself.
    if (heard) void say(dinosaur, `find-${count}`)
  }

  return (
    <div className="choices">
      <SpeakerButton disabled={locked} onClick={() => say(dinosaur, allCounted ? `find-${count}` : 'ask')} />
      <div
        className={`nest ${asking ? 'tucked' : ''}`}
        style={{ '--egg': `${eggSize}vh`, '--columns': columns } as React.CSSProperties}
      >
        {Array.from({ length: count }, (_, egg) => {
          const number = counted.indexOf(egg) + 1
          return (
            <button
              key={egg}
              className={`nest-egg ${number ? 'counted' : ''} ${number > 9 ? 'long' : ''}`}
              data-egg={egg}
              disabled={number > 0}
              onClick={() => void touch(egg)}
            >
              {finalTurn && locked && egg === hatchEgg && <Hatchling />}
              <span className="egg-number">{number || ''}</span>
            </button>
          )
        })}
      </div>
      {asking && (
        <Tiles
          right={count}
          others={question.others}
          onWrong={(lastOne) =>
            void answerWrong({ dinosaur, last: lastOne, here, reask: () => say(dinosaur, `find-${count}`) })
          }
          onRight={onRight}
        />
      )}
    </div>
  )
}

export default defineLesson<Level, EggQuestion>({ type: 'count-eggs', questions: eggQuestions, Question: CountEggs })
