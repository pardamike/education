import { withRoundSeed } from './random'
import { TURNS, type Lesson, type LessonContext, type LessonKind } from './types'

// The registry of lesson kinds. Every folder here with an index.tsx is a kind: add a folder and it is
// found, with no edit to any shared file. Its default export must be the kind (see LessonKind in types.ts).

const modules = import.meta.glob<{ default: LessonKind }>('./*/index.tsx', { eager: true })

const kinds = new Map<string, LessonKind>()
for (const [path, module] of Object.entries(modules)) {
  const kind = module.default
  if (!kind?.type) {
    console.error(`${path} does not export a lesson kind as its default`)
    continue
  }
  if (kinds.has(kind.type)) console.error(`Two lesson folders both say they are "${kind.type}"`)
  kinds.set(kind.type, kind)
}

/** The kind of lesson for a `type` written in dino.json, or nothing if there is no such folder. */
export function lessonKind(type: string): LessonKind | undefined {
  return kinds.get(type)
}

/** Plan the whole visit even on a resume. Drawing three new questions and skipping the
 * first one only works if the shuffle matches the visit the player started. */
export function roundQuestions(dinosaur: string, lesson: Lesson, level: number, context: LessonContext, startTurn = 0) {
  const kind = lessonKind(lesson.type)
  const options = lesson.levels[level - 1]
  if (!kind || options === undefined) throw new Error(`Missing lesson "${lesson.type}" or level ${level}`)
  const questions = withRoundSeed(`${context.roundSeed}:${dinosaur}:${level}`, () => kind.questions(options, TURNS, context))
  if (questions.length !== TURNS) throw new Error(`${lesson.type} needs ${TURNS} questions, got ${questions.length}`)
  return questions.slice(startTurn)
}
