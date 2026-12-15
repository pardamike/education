import { say } from '../../voice'
import { useAsk } from '../feedback'
import { Keyboard, type KeyMark } from '../Keyboard'
import { typingTargets } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { defineLesson, type QuestionProps } from '../types'
import { useTries } from '../useTries'
import { useFlash } from '../useTyping'
import './style.css'

// "Find the key": the dinosaur asks for one letter or number, shown on a big card, and the player
// presses it on the real keyboard. A picture of the keyboard shows what was pressed. A wrong key
// shakes, and the dinosaur says what it was and asks again. After two wrong ones the right key glows.
// The clips are named for the key: ask-T, yes-T, and is-G for a key pressed by mistake.

/** How many wrong keys it takes before the right one starts to glow. */
const WRONG_BEFORE_GLOW = 2

/** How long a wrong key shakes, in milliseconds. */
const SHAKE_MS = 450

/** One level in dino.json. */
interface Level {
  /** The keys a level asks for: letters and digits, written together like "SATPINMD". */
  keys: string
}

/** One question about the keyboard: press this key. */
interface KeyQuestion {
  kind: 'key'
  /** The key to press: a capital letter or a digit. */
  key: string
  /** The clip that asks it, and the clip that says "yes!". */
  ask: string
  yes: string
}

/** The questions for one level. Each asks for a different key. */
function keyQuestions(level: Level, count: number): KeyQuestion[] {
  return typingTargets([...new Set(level.keys.toUpperCase().split(''))], count).map((key) => ({
    kind: 'key',
    key,
    ask: `ask-${key}`,
    yes: `yes-${key}`
  }))
}

function FindKey({ dinosaur, question, locked, onRight }: QuestionProps<KeyQuestion>) {
  const { key } = question
  useAsk(dinosaur, question.ask)
  const tries = useTries<string>(WRONG_BEFORE_GLOW)
  /** The wrong key that is shaking right now, if any. */
  const [shaking, shake] = useFlash(SHAKE_MS)

  const pressed = async (pressedKey: string): Promise<void> => {
    if (tries.found || locked) return
    if (pressedKey === key) {
      tries.markFound()
      onRight()
      return
    }
    const count = tries.tryWrong(pressedKey)
    shake(pressedKey)
    // Said to the end, it goes on to ask again. Cut short, he has walked off or pressed something else.
    if (!(await say(dinosaur, `is-${pressedKey}`))) return
    void say(dinosaur, count === WRONG_BEFORE_GLOW ? 'show' : question.ask)
  }

  const marks: Partial<Record<string, KeyMark>> = {}
  if (shaking) marks[shaking] = 'wrong'
  if (tries.found) marks[key] = 'right'
  else if (tries.pointedOut) marks[key] = 'glow'

  const isLetter = /[A-Z]/.test(key)
  return (
    <div className="choices keyboard-choices find-key" data-type={key}>
      <SpeakerButton disabled={locked} onClick={() => say(dinosaur, question.ask)} />
      <div className="card-shell key-card" data-target={key}>
        {key}
        {isLetter && <span className="key-small">{key.toLowerCase()}</span>}
      </div>
      <Keyboard marks={marks} disabled={locked || tries.found} onKey={(pressedKey) => void pressed(pressedKey)} />
    </div>
  )
}

export default defineLesson<Level, KeyQuestion>({ type: 'find-key', keyboard: true, questions: keyQuestions, Question: FindKey })
