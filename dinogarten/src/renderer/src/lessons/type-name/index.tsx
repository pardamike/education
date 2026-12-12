import { say } from '../../voice'
import { Keyboard } from '../Keyboard'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { defineLesson, type LessonContext, type QuestionProps } from '../types'
import { useTyping } from '../useTyping'
import './style.css'

// "Write your name": the player types his own name on the real keyboard, a slot for each letter.
// Each right key fills its slot and the dinosaur says the letter. A wrong key shakes and the
// dinosaur says "try again". What changes by level is how much help there is: how soon the right
// key glows, and how much of the name the card shows.
// The clips are ask, yes, and the letters A to Z. The name itself cannot be spoken: clips are made
// ahead of time.

/** The longest name we ask for, so the card always fits. A longer name is cut off. */
const MAX_LETTERS = 14

/** The name used when the player's name has no letters at all. */
const FALLBACK = 'REX'

/** One level in dino.json. */
interface Level {
  /** Wrong keys on one letter before the right key glows. 0 means it always glows. */
  glowAfter: number
  /** How the name looks on the card before it is typed: all there, faint, or not there at all. */
  show: 'full' | 'faint' | 'hidden'
}

/** One question: write the name. */
interface NameQuestion {
  kind: 'name'
  /** The letters to type, capitals A to Z. */
  letters: string
  glowAfter: number
  show: Level['show']
  ask: string
  yes: string
}

/** The letters A to Z of a name, in capitals. Accents become their plain letter; the rest is dropped. */
function cleanName(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, MAX_LETTERS)
  return letters || FALLBACK
}

/** Every turn is the same name. */
function nameQuestions(level: Level, count: number, context: LessonContext): NameQuestion[] {
  const letters = cleanName(context.playerName)
  return Array.from({ length: count }, () => ({
    kind: 'name',
    letters,
    glowAfter: level.glowAfter,
    show: level.show,
    ask: 'ask',
    yes: 'yes'
  }))
}

function TypeName({ dinosaur, question, locked, onRight }: QuestionProps<NameQuestion>) {
  const letters = question.letters.split('')
  const typing = useTyping({ dinosaur, ask: question.ask, letters, glowAfter: question.glowAfter, locked, onRight })
  const { typed, done } = typing

  return (
    <div className="choices" data-type={question.letters}>
      <SpeakerButton disabled={locked || done} onClick={() => say(dinosaur, question.ask)} />
      <div className="name-lesson">
        <div className="card-shell name-card" data-name={question.letters} style={{ '--n': Math.max(letters.length, 6) } as React.CSSProperties}>
          <div className="name-slots">
            {letters.map((letter, i) => {
              // Letters already typed always show; the rest show as the level says.
              const look = i < typed || question.show === 'full' ? '' : `name-${question.show}`
              return (
                <span
                  key={i}
                  data-slot={i}
                  className={`name-slot ${look} ${i < typed ? 'name-filled' : i === typed ? 'name-next' : ''} ${done ? 'name-done' : ''}`}
                >
                  {letter}
                  {done && <StarBurst kind="slot" place={i} />}
                </span>
              )
            })}
          </div>
        </div>
        <Keyboard marks={typing.marks} disabled={locked || done} onKey={typing.press} />
      </div>
    </div>
  )
}

export default defineLesson<Level, NameQuestion>({ type: 'type-name', keyboard: true, questions: nameQuestions, Question: TypeName })
