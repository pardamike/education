import { say, sound } from '../voice'
import { answerWrong, useAsk } from './feedback'
import { pictureOf } from './pictures'
import { SpeakerButton } from './SpeakerButton'
import { Tiles } from './Tiles'
import type { PickQuestion } from './questions'
import { useAnswerFlight } from './useAnswerFlight'
import './PickTile.css'

// One "pick the right tile" question, for finding a letter, finding a number, finding what comes next
// and finding a first letter. The dinosaur asks, and the tiles are shown. A wrong tile fades away with
// a "try again", and when only the right one is left the dinosaur points it out. It is built on the
// lesson kit (feedback.ts, SpeakerButton.tsx) and so shows how a lesson reads.

export function PickTile({
  dinosaur,
  question,
  locked,
  onRight
}: {
  /** The dinosaur asking, by its folder name. Its voice says the lines. */
  dinosaur: string
  question: PickQuestion
  /** True while the right answer is being celebrated: the speaker must not cut that short. */
  locked: boolean
  onRight: () => void
}) {
  /** Says the letter's sound, if the question has one, and otherwise the ask line: what "again" and the speaker repeat. */
  const hearIt = (): Promise<boolean> => (question.sound ? sound(question.sound) : say(dinosaur, question.ask))

  // A question with a letter sound plays it after the ask line, but only if the line was heard to the end.
  const here = useAsk(dinosaur, question.ask, question.sound ? () => sound(question.sound!) : undefined)

  const picture = question.picture ? pictureOf(question.picture) : undefined
  const flight = useAnswerFlight<HTMLSpanElement>()
  const right = (tile: HTMLButtonElement): void => {
    if (question.sequence) flight.from(tile)
    onRight()
  }

  return (
    <div className={`choices${question.sequence ? ' sequence-pick' : ''}`}>
      <SpeakerButton disabled={locked} onClick={hearIt} />
      {question.prompt && <div className="prompt">{question.prompt}</div>}
      {picture && (
        <div className="card-shell word-card" data-word={question.picture}>
          <img className="word-picture" src={picture} alt="" draggable={false} />
        </div>
      )}
      {question.sequence && (
        <div className={`sequence answer-sequence${locked ? ' complete' : ''}`} data-sequence={question.sequence.join('')}>
          {question.sequence.map((letter, place) => (
            <span key={letter} className="seq-card" style={{ animationDelay: `${place * 0.08}s` }}>
              {letter}
            </span>
          ))}
          <span className="answer-slot">
            <span className="seq-card seq-empty answer-placeholder" aria-hidden={locked} style={locked ? undefined : { animationDelay: `${question.sequence.length * 0.08}s` }}>
              ?
            </span>
            {locked && (
              <span ref={flight.destination} className="seq-card seq-answer">
                {question.right}
              </span>
            )}
          </span>
        </div>
      )}
      <Tiles right={question.right} others={question.others} onWrong={(last) => void answerWrong({ dinosaur, last, here, reask: hearIt })} onRight={right} />
    </div>
  )
}
