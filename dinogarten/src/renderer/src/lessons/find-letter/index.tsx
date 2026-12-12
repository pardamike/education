import { PickTile } from '../PickTile'
import { pickSome } from '../random'
import type { PickQuestion } from '../questions'
import { defineLesson } from '../types'

// "Find the letter": the dinosaur asks for one letter and shows it among two others, each on a big
// tile. PickTile plays the questions. The clips are named for the letter: ask-T and yes-T.

/** One level in dino.json: "Can you find the letter T?", shown among a few other letters. */
interface Level {
  /** The letters the questions are made from: the one asked for and the wrong tiles. */
  letters: string
  /** Tiles show small letters, with the big capital beside them to match. */
  small?: boolean
}

export default defineLesson<Level, PickQuestion>({
  type: 'find-letter',
  // Each question asks for a different letter.
  questions(level, count) {
    const letters = [...level.letters]
    const shown = (letter: string): string => (level.small ? letter.toLowerCase() : letter)
    return pickSome(letters, count).map((letter) => ({
      kind: 'pick',
      right: shown(letter),
      others: pickSome(
        letters.filter((other) => other !== letter),
        2
      ).map(shown),
      // Small letters on the tiles: the big capital is what he matches them to.
      ...(level.small ? { prompt: letter } : {}),
      ask: `ask-${letter}`,
      yes: `yes-${letter}`
    }))
  },
  Question: PickTile
})
