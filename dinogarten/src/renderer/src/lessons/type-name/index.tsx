import type { CSSProperties, ReactNode } from 'react'
import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { Keyboard } from '../Keyboard'
import { pickSome, range } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { Tiles } from '../Tiles'
import { defineLesson, type LessonContext, type QuestionProps } from '../types'
import { useTyping } from '../useTyping'
import './style.css'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const MAX_LETTERS = 14

interface Level {
  /** Wrong keys on one letter before the right key glows. 0 means it always glows. */
  glowAfter: number
  show: 'full' | 'faint' | 'hidden'
}

interface Turn {
  letters: string
  ask: string
  yes: string
}

interface TileTurn extends Turn {
  kind: 'pick'
  right: string | number
  others: Array<string | number>
}

interface TypingTurn extends Turn, Level {
  kind: 'type'
  /** A single gap to fill, or the whole name when omitted. */
  gap?: number
}

type NameQuestion = TileTurn | TypingTurn

function nameQuestions(level: Level, count: number, context: LessonContext): NameQuestion[] {
  const name = context.playerName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, MAX_LETTERS)
  // The keyboard has A–Z. Give a child whose name uses another script an explicitly named practice word.
  const letters = name || 'DINO'
  const first = letters[0]!
  const initial: TileTurn = {
    kind: 'pick',
    letters,
    right: first,
    others: pickSome([...ALPHABET].filter(letter => letter !== first), 2),
    ask: name ? 'ask-first' : 'ask-first-word',
    yes: 'yes-first'
  }

  let middle: NameQuestion
  if (letters.length === 1) {
    middle = { kind: 'pick', letters, right: 1, others: [2, 3], ask: 'ask-count', yes: 'yes-count' }
  } else {
    // Practice a different letter if possible. A repeated-letter name can still have a gap.
    const different = range(1, letters.length - 1).filter(i => letters[i] !== first)
    const gap = pickSome(different, 1)[0] ?? letters.length - 1
    middle = { kind: 'type', letters, gap, ...level, ask: 'ask-missing', yes: 'yes-missing' }
  }
  const whole: TypingTurn = { kind: 'type', letters, ...level, ask: name ? 'ask' : 'ask-word', yes: name ? 'yes' : 'yes-word' }
  return [initial, middle, whole].slice(0, count)
}

function NameCard({ letters, children }: { letters: string; children: ReactNode }) {
  return (
    <div className="card-shell name-card" data-name={letters} style={{ '--n': Math.max(letters.length, 6) } as CSSProperties}>
      <div className="name-slots">{children}</div>
    </div>
  )
}

function PickNameTile({ dinosaur, question, locked, onRight }: QuestionProps<TileTurn>) {
  const here = useAsk(dinosaur, question.ask)
  const reask = () => say(dinosaur, question.ask)
  return (
    <div className="choices name-choices">
      <SpeakerButton disabled={locked} onClick={reask} />
      <div className="name-lesson">
        <NameCard letters={question.letters}>
          {[...question.letters].map((letter, i) => (
            <span key={i} data-slot={i} className={i === 0 && question.right === letter ? 'name-slot name-first' : 'name-slot'}>
              {letter}
            </span>
          ))}
        </NameCard>
        <div className="name-tiles">
          <Tiles right={question.right} others={question.others} waiting={locked}
            onWrong={last => void answerWrong({ dinosaur, last, here, reask })} onRight={onRight} />
        </div>
      </div>
    </div>
  )
}

function TypeName({ dinosaur, question, locked, onRight }: QuestionProps<TypingTurn>) {
  const { letters, gap } = question
  const keys = gap === undefined ? letters : letters[gap]!
  const typing = useTyping({ dinosaur, ask: question.ask, letters: [...keys], glowAfter: question.glowAfter, locked, onRight })
  const { typed, done } = typing

  return (
    <div className="choices keyboard-choices" data-type={keys}>
      <SpeakerButton disabled={locked || done} onClick={() => say(dinosaur, question.ask)} />
      <div className="name-lesson">
        <NameCard letters={letters}>
          {[...letters].map((letter, i) => {
            const next = !done && i === (gap ?? typed)
            const filled = gap === undefined ? i < typed : i === gap && done
            const blank = next && gap !== undefined
            const hint = gap === undefined && !filled ? question.show : 'full'
            return (
              <span
                key={i}
                data-slot={i}
                className={`name-slot name-${hint} ${next ? 'name-next' : ''} ${filled ? 'name-filled' : ''} ${done ? 'name-done' : ''}`}
              >
                {blank || hint === 'hidden' ? <span className="name-blank">Blank</span> : letter}
                {done && <StarBurst kind="slot" place={i} />}
              </span>
            )
          })}
        </NameCard>
        <Keyboard marks={typing.marks} disabled={locked || done} onKey={typing.press} />
      </div>
    </div>
  )
}

export default defineLesson<Level, NameQuestion>({
  type: 'type-name', keyboard: true, questions: nameQuestions,
  Question(props) {
    const { question } = props
    return question.kind === 'pick'
      ? <PickNameTile {...props} question={question} />
      : <TypeName {...props} question={question} />
  }
})
