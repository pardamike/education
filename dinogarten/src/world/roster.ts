import type { Lesson } from '../lessons/types'
import type { DinoLook } from './Dino'
import type { FlySpec } from './Flier'
import type { SeaReptileKind, SwimSpec } from './SeaReptile'

/** One dinosaur you can meet. This is the shape of content/dinos/<id>/dino.json. */
export interface DinoDefinition {
  name: string
  sayIt: string
  eats: string
  /** Where it stands: [x, z] in world units. The player starts at [0, 0]. */
  position: [number, number]
  /** Which way it faces, in degrees. 0 looks straight at the camera. */
  facing: number
  /** Set to false for giants, which stand still instead of swinging round to watch the player. */
  turnsToPlayer?: boolean
  /** How close the player can get to its middle, in world units. Left out, the two stop nose to nose. */
  personalSpace?: number
  /** File in content/models, shared by animals with the same skeleton. */
  model?: string
  /** Sea reptiles are built in code. */
  madeInCode?: SeaReptileKind
  /** For an animal that swims about on its own: where it patrols. It then ignores `position` and `facing`. */
  swims?: SwimSpec
  /** For an animal that flies about on its own: the patch of sky it patrols. It then ignores `position` and `facing`. */
  flies?: FlySpec
  /** Makes a whole group of this animal instead of one, scattered up to `spread` away from `position`. */
  flock?: { count: number; spread: number }
  /** The lesson it gives once it has introduced itself. Left out, it only says hello. */
  lesson?: Lesson
  /** Which voice speaks its lines. Only the voice tool in tools/voices reads this. */
  voice?: { name: string; speed?: number }
  look: DinoLook
}

// Every folder in content/dinos is picked up automatically: add a folder, get a dinosaur.
export const definitions = import.meta.glob<DinoDefinition>('@content/dinos/*/dino.json', {
  eager: true,
  import: 'default'
})
const models = import.meta.glob<string>('@content/models/*.glb', {
  eager: true,
  query: '?url',
  import: 'default'
})
const modelUrls = new Map(Object.entries(models).map(([path, url]) => [path.split('/').pop()!, url]))

/**
 * Every animal to put in the world, one entry each, with the model to load for it. A flock is the same animal
 * several times over, so it gives several entries.
 */
export function animalEntries(): Array<{ id: string; definition: DinoDefinition; modelUrl: string | undefined }> {
  return Object.entries(definitions).flatMap(([path, definition]) => {
    const modelUrl = definition.model && modelUrls.get(definition.model)
    if (!modelUrl && !definition.madeInCode) throw new Error(`Missing model for ${path}: ${definition.model}`)
    const id = path.split('/').at(-2)!
    if (!definition.flock) return [{ id, definition, modelUrl }]
    // A flock is the same animal several times over, each a little different in size and facing,
    // spread out in a spiral so that no two stand on the same spot.
    const { count, spread } = definition.flock
    return Array.from({ length: count }, (_, i) => {
      const distance = spread * Math.sqrt((i + 0.5) / count)
      const angle = i * 2.4
      const member: DinoDefinition = {
        ...definition,
        position: [
          definition.position[0] + Math.cos(angle) * distance,
          definition.position[1] + Math.sin(angle) * distance
        ],
        facing: definition.facing + ((i * 47) % 90) - 45,
        look: { ...definition.look, height: definition.look.height * (0.85 + ((i * 0.618) % 1) * 0.3) }
      }
      return { id, definition: member, modelUrl }
    })
  })
}
