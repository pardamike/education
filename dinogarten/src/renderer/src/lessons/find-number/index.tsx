import { PickTile } from '../PickTile'
import { between, pickSome } from '../random'
import type { PickQuestion } from '../questions'
import { defineLesson } from '../types'

// "Find the number": the same as finding a letter, with numbers. PickTile plays the questions.
// The clips are named for the number: ask-7 and yes-7.

/** One level in dino.json: "Can you find the number 7?", shown among a few other numbers. */
interface Level {
  /** The numbers the questions are made from: [from, to], both included. */
  numbers: [number, number]
}

export default defineLesson<Level, PickQuestion>({
  type: 'find-number',
  // Each question asks for a different number.
  questions(level, count) {
    const numbers = between(...level.numbers)
    return pickSome(numbers, count).map((number) => ({
      kind: 'pick',
      right: number,
      others: pickSome(
        numbers.filter((other) => other !== number),
        2
      ),
      ask: `ask-${number}`,
      yes: `yes-${number}`
    }))
  },
  Question: PickTile
})
