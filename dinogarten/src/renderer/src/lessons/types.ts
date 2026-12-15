import type { ComponentType } from 'react'

// What every kind of lesson has in common. Nothing here names a particular lesson: each kind lives in
// its own folder (lessons/<type>/index.tsx) and is found by lessons/index.ts.

/** How many levels every lesson has. Game level N plays `levels[N - 1]` of each lesson. */
export const LEVELS = 5

/** How many turns (questions) a card lesson has. The ABC hunt has one turn for each of its letters instead. */
export const TURNS = 3

/** A lesson as written in a dinosaur's dino.json. Only its kind knows what is inside a level. */
export interface Lesson {
  type: string
  levels: unknown[]
}

/** What a kind may want to know when it makes questions. */
export interface LessonContext {
  /** The name of the player, as saved. */
  playerName: string
  /** A stable shuffle for this playthrough. */
  roundSeed: string
}

/** What the screen for one question is given. */
export interface QuestionProps<Q> {
  /** The dinosaur asking, by its folder name. Its voice says the lines. */
  dinosaur: string
  question: Q
  /** True for the last question in this round, even when it was resumed partway through. */
  finalTurn: boolean
  /** True while the right answer is being celebrated: the speaker must not cut that short. */
  locked: boolean
  /** Call once, when the question has been answered right. The round says "yes!" and moves on. */
  onRight: () => void
}

/**
 * One kind of lesson: what a folder in lessons/ exports as its default.
 * `Level` is the shape of one entry of `levels` in dino.json, and belongs to the kind.
 * `Question` describes one question, and always carries `yes`, the clip that says "yes!".
 */
// The registry holds kinds of every shape, so its own type has to leave the two shapes open.
export interface LessonKind<Level = any, Question extends { yes: string } = any> {
  /** The `type` written in dino.json. */
  type: string
  /** True when the question has the player press keys on the keyboard: the screen gives it more room below. */
  keyboard?: true
  /** Makes `count` different questions for one level (one entry of `levels`). */
  questions(level: Level, count: number, context: LessonContext): Question[]
  /** Plays one question. It is given a new `key` for each question, so it starts afresh. */
  Question: ComponentType<QuestionProps<Question>>
}

/** Gives a kind its types while it is written, and nothing else. */
export function defineLesson<Level, Question extends { yes: string }>(
  kind: LessonKind<Level, Question>
): LessonKind<Level, Question> {
  return kind
}
