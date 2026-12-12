import * as THREE from 'three'
import { flatDistance } from './angles'
import { groundHeight, shoreline } from './coast'
import { inPlayArea } from './navigation'
import type { Obstacle } from './scenery'
import type { Neighbour } from './World'

// The parts of walking that take values in and give values out: where to stand to meet an animal, how to go
// round what is in the way, and whether a walk is getting anywhere. World.ts keeps everything that touches
// the player himself.

/** How wide the little T. rex is, in world units. Nothing may be closer than this to the middle of him. */
export const PLAYER_RADIUS = 0.7

/** Walking, he must get this far (units) from where he last made progress, within this many seconds, or he stops. */
const NO_PROGRESS_DISTANCE = 1
const NO_PROGRESS_SECONDS = 2
/** Or, for this many seconds, he must get at least half a unit nearer to the end of his route (a long way round a rock or a lake takes a while). */
const NO_CLOSER_SECONDS = 12

type Spot = { x: number; z: number }

/** True when something is within `margin` of the edge of the player's body if he stood at x, z. `except` is left out. */
function crowded(obstacles: readonly Obstacle[], x: number, z: number, margin: number, except?: Obstacle): boolean {
  return obstacles.some((o) => o !== except && flatDistance(o, { x, z }) < o.r + PLAYER_RADIUS + margin)
}

/** Tries spots and keeps the cheapest: `search` calls `offer` with each one. The first of equal cost wins. */
function cheapest(fallback: Spot, search: (offer: (x: number, z: number, cost: number) => void) => void): Spot {
  let best = fallback
  let bestCost = Infinity
  search((x, z, cost) => {
    if (cost < bestCost) {
      bestCost = cost
      best = { x, z }
    }
  })
  return best
}

/**
 * Moves a clicked spot out of whatever it is in (a tree, the pond, a dinosaur), to the nearest edge, so the click
 * means "go there". Moving it clear of one thing can put it inside the next (a rock beside a dinosaur), so go
 * round again until it is clear. `from` is where he stands, used only when the click is dead centre.
 */
export function clearOfObstacles(target: THREE.Vector3, obstacles: readonly Obstacle[], from: THREE.Vector3 | undefined): void {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false
    for (const obstacle of obstacles) {
      const reach = obstacle.r + PLAYER_RADIUS + 0.15
      const dx = target.x - obstacle.x
      const dz = target.z - obstacle.z
      const distance = Math.hypot(dx, dz)
      if (distance >= reach) continue
      const start = from ?? target
      const awayX = distance > 0.001 ? dx / distance : start.x - obstacle.x
      const awayZ = distance > 0.001 ? dz / distance : start.z - obstacle.z
      const length = Math.hypot(awayX, awayZ) || 1
      target.x = obstacle.x + (awayX / length) * reach
      target.z = obstacle.z + (awayZ / length) * reach
      moved = true
    }
    if (!moved) break
  }
}

/**
 * Where to stand to meet this animal, from where he is now: beside a land animal, out in its water for a
 * swimmer, under its patch of sky for a flier. A flock is already one animal here (the caller chose the member).
 */
export function spotToMeet(animal: Neighbour, here: THREE.Vector3, obstacles: readonly Obstacle[]): Spot {
  if (!animal.roams) return spotBeside(animal.dino.root.position, here, obstacles)
  return animal.definition.swims ? spotInSeaFor(animal, here, obstacles) : spotUnderSkyOf(animal, here, obstacles)
}

/**
 * Where to stand beside a land animal at `there`: on a ring just outside its own space, at the point nearest
 * to him that has nothing else in the way (a rock close beside it can take the spot he would like).
 */
function spotBeside(there: THREE.Vector3, here: THREE.Vector3, obstacles: readonly Obstacle[]): Spot {
  const own = obstacles.find((o) => flatDistance(o, there) < 0.01)
  const ring = (own?.r ?? 2) + PLAYER_RADIUS + 0.3
  return cheapest({ x: there.x, z: there.z }, (offer) => {
    for (let step = 0; step < 24; step++) {
      const angle = (step / 24) * Math.PI * 2
      const x = there.x + Math.sin(angle) * ring
      const z = there.z + Math.cos(angle) * ring
      if (!inPlayArea(x, z)) continue
      if (crowded(obstacles, x, z, 0.3, own)) continue
      offer(x, z, flatDistance({ x, z }, here))
    }
  })
}

/** Where to stop in the deep water for this swimmer to come to him: near, with a deep floor, and clear of boulders. He is sent to this swimmer, so it comes whichever side of the sea he is on. */
function spotInSeaFor(swimmer: Neighbour, here: THREE.Vector3, obstacles: readonly Obstacle[]): Spot {
  const home = swimmer.definition.swims!.around
  const at = swimmer.dino.root.position
  return cheapest({ x: home[0], z: shoreline(home[0]) - 26 }, (offer) => {
    for (let x = -30; x <= 30; x += 2) {
      // Far enough out for the floor to be deep, but no further than needed: it is a long swim.
      for (const out of [24, 28, 32]) {
        const z = shoreline(x) - out
        if (!inPlayArea(x, z)) continue
        // A boulder close by would crowd him, and the camera needs room round the pair.
        if (crowded(obstacles, x, z, 4)) continue
        offer(x, z, flatDistance({ x, z }, here) + 0.3 * Math.abs(x - at.x))
      }
    }
  })
}

/** Where to stand on land (or in the shallows) inside this flier's patch of sky, so it swoops down to him. He is sent to this flier, so no other one comes. */
function spotUnderSkyOf(flier: Neighbour, here: THREE.Vector3, obstacles: readonly Obstacle[]): Spot {
  const patch = flier.definition.flies!
  const [centreX, centreZ] = patch.around
  // It visits anyone inside its patch; stay well inside that edge. Dry ground or a paddle, clear of obstacles.
  const reachX = (patch.width + 4) * 0.8
  const reachZ = (patch.length + 4) * 0.8
  return cheapest({ x: centreX, z: centreZ }, (offer) => {
    for (let gx = -reachX; gx <= reachX; gx += 2) {
      for (let gz = -reachZ; gz <= reachZ; gz += 2) {
        if ((gx / reachX) ** 2 + (gz / reachZ) ** 2 > 1) continue
        const x = centreX + gx
        const z = centreZ + gz
        if (!inPlayArea(x, z) || groundHeight(x, z) < -0.8) continue
        if (crowded(obstacles, x, z, 1.5)) continue
        offer(x, z, flatDistance({ x, z }, here))
      }
    }
  })
}

/**
 * Notices when a walk is getting nowhere, so he can stop instead of pushing at a rock for ever. Two ways:
 * he stays within a unit of one place for too long (running in a small circle is the same as standing, so he must get
 * a good way from where he was, not just away from it), or he never gets any nearer the end of his route.
 */
export class ProgressWatch {
  private readonly lastProgressAt = new THREE.Vector3()
  private secondsWithoutProgress = 0
  /** The least distance left along the route that he has got down to, and for how long he has not beaten it. */
  private bestRemaining = Infinity
  private secondsWithoutGettingCloser = 0

  /** A walk begins (from where he stands, if there is a player yet) or ends: start counting afresh. */
  reset(from?: THREE.Vector3): void {
    this.secondsWithoutProgress = 0
    this.bestRemaining = Infinity
    this.secondsWithoutGettingCloser = 0
    if (from) this.lastProgressAt.copy(from)
  }

  /**
   * One frame of walking. `remaining` is how far is left along the route (Infinity when steering by keys, or
   * undefined when there is no wanted step). True when he should give up, and the counts are cleared.
   */
  tick(position: THREE.Vector3, remaining: number | undefined, deltaSeconds: number): boolean {
    let giveUp = false
    if (flatDistance(position, this.lastProgressAt) > NO_PROGRESS_DISTANCE) {
      this.lastProgressAt.copy(position)
      this.secondsWithoutProgress = 0
    } else {
      this.secondsWithoutProgress += deltaSeconds
      if (this.secondsWithoutProgress > NO_PROGRESS_SECONDS) {
        giveUp = true
        this.reset()
      }
    }
    // Going round and round something (a rock he cannot get past) moves him plenty, but never any nearer.
    if (remaining !== undefined && remaining < this.bestRemaining - 0.5) {
      this.bestRemaining = remaining
      this.secondsWithoutGettingCloser = 0
    } else {
      this.secondsWithoutGettingCloser += deltaSeconds
      if (this.secondsWithoutGettingCloser > NO_CLOSER_SECONDS) {
        giveUp = true
        this.reset()
      }
    }
    return giveUp
  }
}

/**
 * Finds the way he can really go when he wants to go a certain way: round whatever he is up against instead of
 * into it. It remembers which obstacle he is going round and on which side.
 */
export class Slider {
  /** Which way round an obstacle he has been sliding (1 or -1, 0 for none), so he keeps to one side instead of dithering. */
  private slideSign = 0
  /** The obstacle he is going round, until his own way is open again. */
  private slideObstacle: Obstacle | null = null

  /**
   * Once he starts round something he keeps going round it until his own way is open, so two things close
   * together (a rock beside a pool) cannot make him shuffle on the spot. Null if there is no way at all.
   */
  direction(obstacles: readonly Obstacle[], position: THREE.Vector3, wantX: number, wantZ: number): Spot | null {
    /** The first thing within `reach` of the player's edge that this heading leads into, if any. */
    const inTheWay = (x: number, z: number, reach: number, ignore: Obstacle | null = null): Obstacle | null => {
      for (const obstacle of obstacles) {
        if (obstacle === ignore) continue
        const dx = obstacle.x - position.x
        const dz = obstacle.z - position.z
        const distance = Math.hypot(dx, dz)
        if (distance < 0.001 || distance >= obstacle.r + PLAYER_RADIUS + reach) continue
        if (x * dx + z * dz > 0) return obstacle
      }
      return null
    }
    /** The way along the edge of an obstacle: one side (1) or the other (-1). */
    const along = (obstacle: Obstacle, sign: number): Spot => {
      const dx = obstacle.x - position.x
      const dz = obstacle.z - position.z
      const distance = Math.hypot(dx, dz) || 1
      return { x: (-dz / distance) * sign, z: (dx / distance) * sign }
    }

    // Already going round something: carry on while his own way is still blocked and he is still close to it.
    const hugging = this.slideObstacle
    if (hugging) {
      const away = flatDistance(hugging, position)
      const near = away < hugging.r + PLAYER_RADIUS + 1
      if (near && inTheWay(wantX, wantZ, 0.35)) {
        // Along its edge, leaning in a little if he has drifted off it, so he follows the curve instead of leaving it.
        const edge = along(hugging, this.slideSign)
        const lean = THREE.MathUtils.clamp((away - hugging.r - PLAYER_RADIUS - 0.03) * 3, 0, 0.6)
        const inX = (hugging.x - position.x) / (away || 1)
        const inZ = (hugging.z - position.z) / (away || 1)
        const length = Math.hypot(edge.x + inX * lean, edge.z + inZ * lean)
        const way = { x: (edge.x + inX * lean) / length, z: (edge.z + inZ * lean) / length }
        if (!inTheWay(way.x, way.z, 0.05, hugging)) return way
      }
      this.slideObstacle = null
    }
    if (!inTheWay(wantX, wantZ, 0.05)) {
      this.slideSign = 0
      return { x: wantX, z: wantZ }
    }

    // Blocked. Of the ways along the edge of what he is touching, take the open one that suits him best.
    let best: { obstacle: Obstacle; sign: number; way: Spot } | null = null
    let bestScore = -Infinity
    for (const obstacle of obstacles) {
      if (flatDistance(obstacle, position) >= obstacle.r + PLAYER_RADIUS + 0.05) continue
      for (const sign of [1, -1]) {
        const way = along(obstacle, sign)
        if (inTheWay(way.x, way.z, 0.05)) continue
        // Closest to where he wants to go; head-on, stay on the side he was on.
        const score = way.x * wantX + way.z * wantZ + (sign === this.slideSign ? 0.01 : 0)
        if (score > bestScore) {
          bestScore = score
          best = { obstacle, sign, way }
        }
      }
    }
    if (best) {
      this.slideObstacle = best.obstacle
      this.slideSign = best.sign
      return best.way
    }
    // Boxed in on every side by edges: turn away from the wanted way a little at a time until the way is open.
    const start = Math.atan2(wantX, wantZ)
    const first = this.slideSign || 1
    for (let step = 1; step <= 20; step++) {
      for (const sign of [first, -first]) {
        const angle = start + sign * step * 0.15
        const candidateX = Math.sin(angle)
        const candidateZ = Math.cos(angle)
        if (inTheWay(candidateX, candidateZ, 0.05)) continue
        this.slideSign = sign
        return { x: candidateX, z: candidateZ }
      }
    }
    return null
  }
}
