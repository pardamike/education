import type { Dino } from './Dino'
import type { HuntState } from './Hunt'
import { groundHeight, waterLevel } from './coast'
import type { Obstacle } from './scenery'
import type { Neighbour, World } from './World'

/** What the test hooks may reach in the world. World hands this over; nothing else of it is exposed. */
export interface TestHost {
  world: World
  neighbours: readonly Neighbour[]
  obstacles: readonly Obstacle[]
  /** How far from an obstacle the player must stand, and how deep the water is before he swims. */
  playerRadius: number
  swimmingDepth: number
  player(): Dino | null
  meeting(): Neighbour | null
  walking(): boolean
  showPlaying(): boolean
  hunt(): HuntState | null
  endMeeting(): void
  stopWalking(): void
  /** Marks the player as fully swimming, so he does not have to wade down first. */
  startSwimming(): void
  /** Starts the "standing still" count again, so the meeting begins after its usual short wait. */
  resetStanding(): void
}

/** Lets automated checks (and curious developers) drive the game from the console. */
export function installTestHooks(host: TestHost): void {
  window.dinogarten = {
    world: host.world,
    walkTo: (x, z) => host.world.walkTo(x, z),
    walkToAnimal: (id) => host.world.walkToAnimal(id),
    meet: (id) => meetForTest(host, id),
    celebrate: (level) => host.world.celebrateLevel(level),
    win: () => host.world.celebrateWin(),
    state: () => {
      const player = host.player()
      return {
        loaded: player !== null,
        walking: host.walking(),
        x: player?.root.position.x ?? 0,
        z: player?.root.position.z ?? 0,
        meeting: host.meeting()?.id ?? null,
        celebrating: host.showPlaying(),
        hunt: host.hunt()
      }
    }
  }
}

/**
 * Test hook: puts the player where the animal can be met, so the ordinary meeting starts by itself.
 * A land animal: just beside it. A swimmer: under water inside its sea. A flier: on dry ground under its sky.
 * Returns false only when there is no such animal.
 */
function meetForTest(host: TestHost, id: string): boolean {
  const neighbour = host.neighbours.find((n) => n.id === id)
  const dino = host.player()
  if (!neighbour || !dino || host.showPlaying()) return false
  if (host.meeting()) host.endMeeting()
  host.stopWalking()
  const player = dino.root.position
  const spot = neighbour.dino.root.position
  if (neighbour.roams) {
    const spec = neighbour.definition.swims ?? neighbour.definition.flies
    const [centreX, centreZ] = spec?.around ?? [spot.x, spot.z]
    const swims = Boolean(neighbour.definition.swims)
    // A swimmer is met in deep water; a flier from dry ground or the shallows, with his head well out of the water.
    const fits = (x: number, z: number): boolean => {
      const floor = groundHeight(x, z)
      const suits = swims ? waterLevel(0) - floor > host.swimmingDepth + 1.5 : floor > -1
      return suits && host.obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + host.playerRadius + 1.5)
    }
    // Every spot on a grid inside the animal's patch, best first.
    const reachX = (spec?.width ?? 0) + 3
    const reachZ = (spec?.length ?? 0) + 3
    const spots: Array<[number, number]> = []
    for (let gx = -reachX; gx <= reachX; gx += 2) {
      for (let gz = -reachZ; gz <= reachZ; gz += 2) {
        if ((gx / reachX) ** 2 + (gz / reachZ) ** 2 < 1) spots.push([centreX + gx, centreZ + gz])
      }
    }
    // A swimmer must not be put on top of: aim for a spot a good way off, so it has to swim over. A flier just takes the nearest.
    const score = (p: [number, number]): number => {
      const away = Math.hypot(p[0] - spot.x, p[1] - spot.z)
      return swims ? Math.abs(away - 13) : away
    }
    spots.sort((p, q) => score(p) - score(q))
    const [x, z] = spots.find(([sx, sz]) => fits(sx, sz)) ?? [centreX, centreZ]
    player.set(x, swims ? groundHeight(x, z) + 0.6 : groundHeight(x, z), z)
    if (swims) host.startSwimming()
  } else {
    if (neighbour.reach <= 0) return false
    player.set(spot.x, 0, spot.z + neighbour.reach * 0.85)
  }
  neighbour.greeted = false
  neighbour.greetedAt = null
  host.resetStanding()
  return true
}

declare global {
  interface Window {
    dinogarten?: {
      world: World
      walkTo(x: number, z: number): void
      /** Walks to an animal by its folder name, from anywhere; the meeting starts by itself on arrival. False if there is no such animal or he cannot walk now. */
      walkToAnimal(id: string): boolean
      meet(id: string): boolean
      celebrate(level: number): Promise<void>
      win(): Promise<void>
      state(): { loaded: boolean; walking: boolean; x: number; z: number; meeting: string | null; celebrating: boolean; hunt: HuntState | null }
    }
  }
}
