import { PickTile } from '../PickTile'
import { pickSome } from '../random'
import type { PickQuestion } from '../questions'
import { defineLesson } from '../types'

// "What comes next?": the letters just before a letter are shown on small cards, then an empty card
// with a question mark, and the dinosaur asks which letter comes next. PickTile plays the questions.
// The clips are named for the answer: ask-D says "A, B, C. What comes next?".

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

/** How many letters before the answer are shown, at the most. */
const SHOWN = 3

/** One level in dino.json. */
interface Level {
  /** The letters a level can ask for, written together like "HIJKLMNOP". Never A: nothing comes before it. */
  letters: string
}

export default defineLesson<Level, PickQuestion>({
  type: 'what-next',
  // Each question asks for a different letter, never A.
  questions(level, count) {
    const letters = [...level.letters]
    return pickSome(
      letters.filter((letter) => letter !== 'A'),
      count
    ).map((letter) => {
      // The letters just before it come from the whole alphabet, so H shows "E F G".
      const at = ALPHABET.indexOf(letter)
      const sequence = ALPHABET.slice(Math.max(0, at - SHOWN), at)
      // Wrong tiles come from the level. The letters already on the cards are left out when there are
      // enough others, because they could not come next.
      const others = letters.filter((other) => other !== letter)
      const fresh = others.filter((other) => !sequence.includes(other))
      return {
        kind: 'pick',
        right: letter,
        others: pickSome(fresh.length >= 2 ? fresh : others, 2),
        sequence,
        ask: `ask-${letter}`,
        yes: `yes-${letter}`
      }
    })
  },
  Question: PickTile
})
