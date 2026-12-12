import { LEVELS, TURNS, type Lesson } from './lessons/types'
import type { Player } from './players'

// The animals that give a lesson, read from the same dino.json files the world uses. The scoreboard
// lists them, and the level rules ask them whether a lesson is finished. Animals with no lesson yet
// are not here: they only introduce themselves, and never count towards finishing a level.

export interface LessonAnimal {
  /** The animal's folder name in content/dinos. */
  id: string
  name: string
  lesson: Lesson
}

const definitions = import.meta.glob<{ name: string; lesson?: Lesson }>('@content/dinos/*/dino.json', {
  eager: true,
  import: 'default'
})

export const lessonAnimals: LessonAnimal[] = []
for (const [path, definition] of Object.entries(definitions)) {
  const id = path.split('/').at(-2)!
  if (!definition.lesson) continue
  if (definition.lesson.levels.length !== LEVELS) {
    console.error(`The lesson of ${id} has ${definition.lesson.levels.length} levels, and every lesson needs exactly ${LEVELS}`)
  }
  lessonAnimals.push({ id, name: definition.name, lesson: definition.lesson })
}

/** The ABC hunt is played in the world, not on a card, and its turns are its letters. */
export const HUNT = 'abc-hunt'

/** The letters the ABC hunt hides at a level, like "ABCDE". */
export function huntLetters(lesson: Lesson, level: number): string {
  return (lesson.levels[level - 1] as { letters?: string } | undefined)?.letters ?? ''
}

/** How many turns finish an animal's lesson at a level. */
export function turnsNeeded(lesson: Lesson, level: number): number {
  return lesson.type === HUNT ? huntLetters(lesson, level).length : TURNS
}

/** Whether an animal's lesson is finished at the player's level. */
export function isFinished(player: Player, animal: LessonAnimal): boolean {
  return (player.turns[animal.id] ?? 0) >= turnsNeeded(animal.lesson, player.level)
}

/** The animals whose lessons are not finished yet, as folder names. */
export function unfinishedIds(player: Player): string[] {
  return lessonAnimals.filter((animal) => !isFinished(player, animal)).map((animal) => animal.id)
}
