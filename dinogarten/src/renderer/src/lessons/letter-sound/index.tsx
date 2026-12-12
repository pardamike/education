import { PickTile } from '../PickTile'
import { pickSome } from '../random'
import type { PickQuestion } from '../questions'
import { twoOthers } from '../sameSound'
import { defineLesson } from '../types'

// "Letter sounds": the dinosaur asks what letter makes a sound, the sound is played, and the player
// picks the letter out of three. PickTile plays the questions. Every question uses the same clips:
// ask, and yes-S for the letter.

/** One level in dino.json. */
interface Level {
  /** The letters a level can ask about, written together like "SATPINMD". They are also the wrong tiles. */
  letters: string
}

export default defineLesson<Level, PickQuestion>({
  type: 'letter-sound',
  // Each question asks about a different letter.
  questions(level, count) {
    const letters = [...level.letters]
    // Capital and small together, because the small one is what he will meet in books.
    const shown = (letter: string): string => letter + letter.toLowerCase()
    return pickSome(letters, count).map((letter) => ({
      kind: 'pick',
      right: shown(letter),
      others: twoOthers(letters, letter).map(shown),
      ask: 'ask',
      yes: `yes-${letter}`,
      sound: letter.toLowerCase()
    }))
  },
  Question: PickTile
})
