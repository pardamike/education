import { say } from '../../voice'
import { Keyboard } from '../Keyboard'
import { pictureOf } from '../pictures'
import { range, typingTargets } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { defineLesson, type QuestionProps } from '../types'
import { useTyping } from '../useTyping'
import './style.css'

// "Type it": the dinosaur asks for a short word or a number, shown on a card as a picture (for a
// word) and faint letters to copy. The player types them in order on the real keyboard. Each right
// key fills its slot and the dinosaur says its name. A wrong key shakes, and the dinosaur says
// "try again". After two wrong keys on one slot, the right key glows.
// The clips are named for the word or number: ask-cat, yes-cat, ask-12, yes-12. The names of the
// letters and digits are the clips A to Z and 0 to 9.

/** How many wrong keys on one slot it takes before the right key starts to glow. */
const WRONG_BEFORE_GLOW = 2

/** One level in dino.json. */
type Level =
  /** Words to choose from. Each needs content/pictures/<word>.svg. */
  | { words: string[] }
  /** Or numbers: [from, to], both included. */
  | { numbers: [number, number] }

/** One question about typing: write this word or number. */
interface TypeQuestion {
  kind: 'type'
  /** What to type: a lowercase word like "cat", or the digits of a number like "12". */
  text: string
  /** Whether a picture of the word goes on the card. A number has none. */
  picture: boolean
  /** The clip that asks it, and the clip that says "yes!". */
  ask: string
  yes: string
}

/** The questions for one level. Each asks for a different word or number. */
function typeQuestions(level: Level, count: number): TypeQuestion[] {
  const picture = 'words' in level
  const texts = 'words' in level ? level.words : range(...level.numbers).map(String)
  return typingTargets(texts, count).map((text) => ({
    kind: 'type',
    text,
    picture,
    ask: `ask-${text}`,
    yes: `yes-${text}`
  }))
}

function TypeIt({ dinosaur, question, locked, onRight }: QuestionProps<TypeQuestion>) {
  const { text } = question
  const typing = useTyping({
    dinosaur,
    ask: question.ask,
    letters: text.toUpperCase().split(''),
    glowAfter: WRONG_BEFORE_GLOW,
    locked,
    onRight
  })
  const { typed, done } = typing

  const picture = question.picture ? pictureOf(text) : undefined
  return (
    <div className="choices keyboard-choices" data-type={text.toUpperCase()}>
      <SpeakerButton disabled={locked || done} onClick={() => say(dinosaur, question.ask)} />
      <div className="card-shell type-card" data-word={text}>
        {picture && <img className="type-picture" src={picture} alt="" draggable={false} />}
        <div className="slots">
          {[...text].map((letter, i) => (
            <span key={i} data-slot={i} className={`slot ${i < typed ? 'slot-filled' : i === typed ? 'slot-next' : ''} ${done ? 'slot-done' : ''}`}>
              {letter}
              {done && <StarBurst kind="slot" place={i} />}
            </span>
          ))}
        </div>
      </div>
      <Keyboard marks={typing.marks} disabled={locked || done} onKey={typing.press} />
    </div>
  )
}

export default defineLesson<Level, TypeQuestion>({ type: 'type-it', keyboard: true, questions: typeQuestions, Question: TypeIt })
