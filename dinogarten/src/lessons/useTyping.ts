import { useEffect, useRef, useState } from 'react'
import { say } from '../voice'
import { useAsk } from './feedback'
import type { KeyMark } from './Keyboard'

// What the lessons that have the player type letters on the real keyboard do alike: the slots
// filled so far, the next letter wanted, a right key (the dinosaur says it, and the last one ends
// the question), a wrong key (it shakes, and the dinosaur says "try again"), and when the next key
// starts to glow. The lesson draws its own card and keeps its own rules about the words.

/** How long a wrong key shakes, in milliseconds. */
const SHAKE_MS = 450

/** How long a right key stays green while he types on, in milliseconds. */
const GREEN_MS = 500

/**
 * A key that is marked for a moment and then goes back to plain, like a wrong key that shakes.
 * Gives the key now marked (or null) and a function to mark one.
 * A lesson uses it as: `const [shaking, shake] = useFlash(450)`
 */
export function useFlash(ms: number) {
  const [key, setKey] = useState<string | null>(null)
  const timer = useRef(0)
  // Walking away must not leave a timer that sets state on a screen that is gone.
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = (next: string): void => {
    setKey(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setKey(null), ms)
  }
  return [key, flash] as const
}

/**
 * Plays the typing of one question: says the ask line when it appears, and works out what each key
 * pressed means. `glowAfter` is how many wrong keys on one slot make the right key glow (0 means it
 * always glows). `onRight` is called once, after the last letter has been heard to the end.
 * A lesson uses it as: `const typing = useTyping({ dinosaur, ask: question.ask, letters, glowAfter, locked, onRight })`,
 * then `<Keyboard marks={typing.marks} disabled={locked || typing.done} onKey={typing.press} />`
 * and draws the slots from `typing.typed` (how many are filled) and `typing.done`.
 */
export function useTyping({
  dinosaur,
  ask,
  letters,
  glowAfter,
  locked,
  onRight
}: {
  dinosaur: string
  ask: string
  /** The capital letters or digits to type, in order. */
  letters: string[]
  glowAfter: number
  locked: boolean
  onRight: () => void
}) {
  const here = useAsk(dinosaur, ask)
  /** How many slots are filled. */
  const [typed, setTyped] = useState(0)
  /** Wrong keys on the slot he is on now. */
  const [wrongs, setWrongs] = useState(0)
  /** The wrong key that is shaking right now, and the right key that is still green. */
  const [shaking, shake] = useFlash(SHAKE_MS)
  const [green, turnGreen] = useFlash(GREEN_MS)
  // The same counts, readable at once by keys pressed too fast for a new screen to be drawn.
  const progress = useRef({ typed: 0, wrongs: 0 })
  const done = typed === letters.length

  const press = async (key: string): Promise<void> => {
    const now = progress.current
    if (locked || now.typed === letters.length) return
    if (key !== letters[now.typed]) {
      now.wrongs++
      setWrongs(now.wrongs)
      shake(key)
      void say(dinosaur, 'again')
      return
    }
    now.typed++
    now.wrongs = 0
    setTyped(now.typed)
    setWrongs(0)
    turnGreen(key)
    const last = now.typed === letters.length
    // A new letter cuts the last one off, so typing fast is fine. The last one is heard to the end
    // before the round says "yes!", because that would cut it off.
    const heard = await say(dinosaur, key)
    if (last && heard && here.current) onRight()
  }

  const marks: Partial<Record<string, KeyMark>> = {}
  if (shaking) marks[shaking] = 'wrong'
  if (green) marks[green] = 'right'
  if (!done && wrongs >= glowAfter) marks[letters[typed]!] = 'glow'

  return { typed, done, marks, press }
}
