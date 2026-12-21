import { useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { isCountingRun, range, pickSome } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { Tiles } from '../Tiles'
import { defineLesson, type QuestionProps } from '../types'
import { Hatchling } from './Hatchling'
import './style.css'

// Count together, find a nest by its number, then count independently to hatch a baby.

/** One level in dino.json. */
interface Level {
  /** The nest has between `eggs[0]` and `eggs[1]` eggs, both included, from 1 to 14. */
  eggs: [number, number]
}

interface EggQuestion {
  kind: 'guided' | 'nest' | 'total'
  count: number
  others: number[]
  ask: string
  yes: string
}

function eggQuestions(level: Level, count: number): EggQuestion[] {
  const sizes = range(...level.eggs)
  const targets = pickSome(sizes, 3)
  // The independent nest is larger than the guided one. Break a straight 1, 2, 3 run too.
  if (targets[0]! > targets[2]!) targets.reverse()
  if (isCountingRun(targets[0]!, targets[1]!, targets[2]!)) {
    ;[targets[0], targets[1]] = [targets[1]!, targets[0]!]
  }
  const stages = ['guided', 'nest', 'total'] as const
  return targets.slice(0, count).map((eggs, turn) => {
    const kind = stages[turn]!
    return {
      kind,
      count: eggs,
      others: pickSome(sizes.filter((other) => other !== eggs && Math.abs(other - eggs) <= 3), 2),
      ask: kind === 'guided' ? 'ask' : kind === 'nest' ? `ask-nest-${eggs}` : 'ask-total',
      yes: kind === 'nest' ? 'yes-nest' : `yes-${eggs}`
    }
  })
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

/** In the middle turn the entire nest is one choice. Keep all eggs the same size across the three tiles. */
function NestChoices({ dinosaur, question, locked, onRight }: QuestionProps<EggQuestion>) {
  const { ask, count, others } = question
  const here = useAsk(dinosaur, ask)
  const largest = Math.max(count, ...others)
  const columns = largest <= 6 ? 3 : 5
  return (
    <div className="choices nest-choices">
      <SpeakerButton disabled={locked} onClick={() => say(dinosaur, ask)} />
      <span className="nest-target">{count}</span>
      <Tiles
        right={count}
        others={others}
        renderChoice={(size) => (
          <span
            className="nest nest-small"
            role="img"
            aria-label={size === 1 ? '1 egg' : `${size} eggs`}
            style={{ '--columns': Math.min(columns, size), '--egg': columns === 3 ? '6dvh' : '4dvh' } as React.CSSProperties}
          >
            {Array.from({ length: size }, (_, i) => <span key={i} className="nest-egg" />)}
          </span>
        )}
        onWrong={(last) => void answerWrong({ dinosaur, last, here, reask: () => say(dinosaur, ask) })}
        onRight={onRight}
      />
    </div>
  )
}

function CountNest({ dinosaur, question, finalTurn, locked, onRight }: QuestionProps<EggQuestion>) {
  /** The eggs touched so far, in the order they were touched. */
  const [counted, setCounted] = useState<number[]>([])
  // In the final challenge the number tiles are available straight away. Counting aloud is optional.
  const guided = question.kind === 'guided'
  const [asking, setAsking] = useState(!guided)
  const { count } = question
  const allCounted = counted.length >= count
  // Finish labeling any eggs counted by sight, keeping the order of the child's taps.
  const numbered = locked && !allCounted ? [...counted, ...range(0, count - 1).filter((i) => !counted.includes(i))] : counted
  const { columns, egg: eggSize } = nestShape(count, asking)
  // A front-row hatchling could cover a number behind it, so hatch the rightmost egg in the back row.
  const hatchEgg = Math.min(columns, count) - 1

  const here = useAsk(dinosaur, question.ask)
  const repeat = () => say(dinosaur, guided && allCounted ? `find-${count}` : question.ask)

  const touch = async (egg: number): Promise<void> => {
    const number = counted.length + 1
    setCounted([...counted, egg])
    const heard = await say(dinosaur, String(number))
    if (!guided || number < count || !here.current) return
    setAsking(true)
    // Cut short, he has either walked off or pressed the speaker, which asks the question itself.
    if (heard) void say(dinosaur, `find-${count}`)
  }

  return (
    <div className="choices">
      <SpeakerButton disabled={locked} onClick={repeat} />
      <div
        className={`nest ${asking ? 'tucked' : ''}`}
        style={{ '--egg': `${eggSize}dvh`, '--columns': columns } as React.CSSProperties}
      >
        {Array.from({ length: count }, (_, egg) => {
          const number = numbered.indexOf(egg) + 1
          return (
            <button
              key={egg}
              className={`nest-egg ${number ? 'counted' : ''} ${number > 9 ? 'long' : ''}`}
              data-egg={egg}
              aria-label={`Egg ${egg + 1}`}
              disabled={locked || number > 0}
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
          onWrong={(last) => void answerWrong({ dinosaur, last, here, reask: repeat })}
          onRight={onRight}
        />
      )}
    </div>
  )
}

function CountEggs(props: QuestionProps<EggQuestion>) {
  return props.question.kind === 'nest' ? <NestChoices {...props} /> : <CountNest {...props} />
}

export default defineLesson<Level, EggQuestion>({ type: 'count-eggs', questions: eggQuestions, Question: CountEggs })
