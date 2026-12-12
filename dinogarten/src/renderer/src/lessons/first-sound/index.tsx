import { PickTile } from '../PickTile'
import { pickSome, shuffled } from '../random'
import type { PickQuestion } from '../questions'
import { twoOthers } from '../sameSound'
import { defineLesson, type QuestionProps } from '../types'
import { SoundItOut, type BlendQuestion } from './SoundItOut'

// "First sounds": the dinosaur says a word, its picture is shown, and the player picks the letter
// it starts with. PickTile plays those questions. The clips are named for the word: ask-sun and yes-sun.
// The other kind of level sounds a word out: the sounds of its letters are played, and the player
// picks the picture. SoundItOut plays those questions. The clips are listen and word-cat.

/** One level in dino.json. */
type Level =
  /** Words to ask about: the picture is shown and the first letters of the words are the tiles. Each needs content/pictures/<word>.svg. */
  | { words: string[] }
  /** Words to sound out: the letters' sounds are played one by one and the tiles are pictures of the words. */
  | { blend: string[] }

type Question = PickQuestion | BlendQuestion

/** The questions for a level of sounding out: different words, each with two other words as the wrong pictures. */
function blendQuestions(words: string[], count: number): BlendQuestion[] {
  return pickSome(words, count).map((word) => ({
    kind: 'blend',
    word,
    others: pickSome(
      words.filter((other) => other !== word),
      2
    ),
    ask: 'listen',
    yes: `word-${word}`
  }))
}

export default defineLesson<Level, Question>({
  type: 'first-sound',
  // Each question asks about a different word, and the first letters differ where the level allows.
  questions(level, count) {
    if ('blend' in level) return blendQuestions(level.blend, count)
    const first = (word: string): string => word[0]!.toUpperCase()
    const letters = [...new Set(level.words.map(first))]
    // Words with a new first letter come first, and the rest only fill in if the level has too few letters.
    const chosen: string[] = []
    for (const word of shuffled(level.words)) {
      if (chosen.length < count && !chosen.some((other) => first(other) === first(word))) chosen.push(word)
    }
    for (const word of shuffled(level.words)) {
      if (chosen.length < count && !chosen.includes(word)) chosen.push(word)
    }
    return chosen.map((word): PickQuestion => {
      const letter = first(word)
      return {
        kind: 'pick',
        right: letter,
        others: twoOthers(letters, letter),
        picture: word,
        ask: `ask-${word}`,
        yes: `yes-${word}`
      }
    })
  },
  // A level of words is picked on tiles; a level of sounding out has its own screen.
  Question(props: QuestionProps<Question>) {
    const { question } = props
    return question.kind === 'blend' ? <SoundItOut {...props} question={question} /> : <PickTile {...props} question={question} />
  }
})
