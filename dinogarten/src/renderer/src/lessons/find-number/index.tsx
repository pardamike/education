import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { PickTile } from '../PickTile'
import type { PickQuestion } from '../questions'
import { isCountingRun, pickNear, pickSome, range, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { Tiles } from '../Tiles'
import { defineLesson, type QuestionProps } from '../types'
import './style.css'

// "Find the number": find a spoken number, count the spots, then find another spoken number.

/** One level in dino.json. */
interface Level {
  /** The numbers the questions and choices are made from: [from, to], both included. */
  numbers: [number, number]
}

interface NumberQuestion extends PickQuestion {
  right: number
  others: number[]
  showSpots: boolean
}

function numberQuestions(level: Level, count: number): NumberQuestion[] {
  const numbers = range(...level.numbers)
  const [spots] = pickSome(numbers.filter((number) => number > 0), 1)
  const [first, ...endings] = shuffled(numbers.filter((number) => number !== spots))
  if (spots === undefined || first === undefined) return []

  // Avoid a round that can be answered by simply counting up or down from the first number.
  const last = endings.find((number) => !isCountingRun(first, spots, number))
  if (last === undefined) return []

  return [first, spots, last].slice(0, count).map((right, turn) => ({
    right,
    others: turn === 0 ? pickSome(numbers.filter((number) => number !== right), 1) : pickNear(right, ...level.numbers),
    showSpots: turn === 1,
    ask: turn === 1 ? 'ask-spots' : `ask-${right}`,
    yes: `yes-${right}`
  }))
}

function SpotCount({ dinosaur, question, locked, onRight }: QuestionProps<NumberQuestion>) {
  const here = useAsk(dinosaur, question.ask)
  const hearIt = (): Promise<boolean> => say(dinosaur, question.ask)
  const frameCount = Math.ceil(question.right / 10)
  const cells = question.right <= 5 ? 5 : 10

  return (
    <div className="spot-count">
      <div className="card-shell spot-frames" role="img" aria-label="Spots to count">
        {Array.from({ length: frameCount }, (_, frame) => (
          <div className="spot-frame" key={frame}>
            {Array.from({ length: cells }, (_, cell) => {
              const filled = frame * 10 + cell < question.right
              return <span className="spot-cell" data-spot={filled ? '' : undefined} key={cell} />
            })}
          </div>
        ))}
      </div>
      <div className="choices spot-choices">
        <SpeakerButton disabled={locked} onClick={hearIt} />
        <Tiles
          right={question.right}
          others={question.others}
          onWrong={(last) => void answerWrong({ dinosaur, last, here, reask: hearIt })}
          onRight={onRight}
        />
      </div>
    </div>
  )
}

function FindNumber(props: QuestionProps<NumberQuestion>) {
  return props.question.showSpots ? <SpotCount {...props} /> : <PickTile {...props} />
}

export default defineLesson<Level, NumberQuestion>({
  type: 'find-number',
  questions: numberQuestions,
  Question: FindNumber
})
