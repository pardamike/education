import { pickSome } from './random'
import { twoOthers } from './FirstSound'
import { ROUND_SIZE, type LetterSoundLesson, type PickQuestion } from './types'

// "Letter sounds": the dinosaur asks what letter makes a sound, the sound is played, and the player
// picks the letter out of three. The questions are played by PickTile. Every question uses the same
// clips: ask, and yes-S for the letter.

/** The questions for one round at one level. Each asks about a different letter. */
export function letterSoundQuestions(level: LetterSoundLesson['levels'][number]): PickQuestion[] {
  const letters = [...level.letters]
  // Capital and small together, because the small one is what he will meet in books.
  const shown = (letter: string): string => letter + letter.toLowerCase()
  return pickSome(letters, ROUND_SIZE).map((letter) => ({
    kind: 'pick',
    right: shown(letter),
    others: twoOthers(letters, letter).map(shown),
    ask: 'ask',
    yes: `yes-${letter}`,
    sound: letter.toLowerCase()
  }))
}
