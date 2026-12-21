import * as THREE from 'three'
import { flatDistance } from './angles'
import type { Neighbour } from './World'

// Which animal something is about: the one a click is aimed at, the one beside the player who gets the
// meeting, and the swimmer and flier that come over to him. Each takes the animals and gives one back.

/** How far past an animal's own outline a click still counts as a click on it, in world units: small fingers miss. */
const CLICK_FORGIVENESS = 0.6

/** The animal the pointer is over, if any: its body counts, not just the ground at its feet. */
export function animalUnderRay(neighbours: readonly Neighbour[], ray: THREE.Ray): Neighbour | null {
  let found: Neighbour | null = null
  let foundAt = Infinity
  const bottom = new THREE.Vector3()
  const top = new THREE.Vector3()
  for (const neighbour of neighbours) {
    const { dino, roams } = neighbour
    const middle = dino.root.position
    // A land animal is a tall post from its feet to the top of its head; a swimmer or flier is a ball round its middle.
    const halfLength = Math.max(dino.radius, 0.4)
    bottom.copy(middle)
    top.copy(middle)
    if (!roams) top.setY(middle.y + dino.height)
    const thick = (roams ? Math.max(halfLength, dino.height * 0.5) * 0.8 : Math.max(0.7, halfLength * 0.8)) + CLICK_FORGIVENESS
    const near = nearestToRay(ray, bottom, top)
    // Where a nearer animal's roomy outline and a far one's both reach the pointer, the one the pointer is
    // closest to the middle of wins: aiming straight at a far animal must not be stolen by one in front of it.
    const closeness = near.distance / thick
    if (closeness <= 1 && closeness < foundAt) {
      found = neighbour
      foundAt = closeness
    }
  }
  return found
}

/**
 * How close a ray comes to a straight line between two points (which may be the same point), and how far along
 * the ray that closest point is. Used to tell whether a click landed on an animal's body.
 */
function nearestToRay(ray: THREE.Ray, from: THREE.Vector3, to: THREE.Vector3): { distance: number; along: number } {
  const post = new THREE.Vector3().subVectors(to, from)
  const start = new THREE.Vector3().subVectors(ray.origin, from)
  const lean = ray.direction.dot(post)
  const postLength = post.lengthSq()
  const room = postLength - lean * lean
  // Where along the post the two come closest (straight on to a ball: the one point).
  const onPost = room > 1e-9 ? THREE.MathUtils.clamp((post.dot(start) - lean * ray.direction.dot(start)) / room, 0, 1) : 0
  const along = Math.max(0, onPost * lean - ray.direction.dot(start))
  const onRay = new THREE.Vector3().copy(ray.origin).addScaledVector(ray.direction, along)
  const onLine = new THREE.Vector3().copy(from).addScaledVector(post, onPost)
  return { distance: onRay.distanceTo(onLine), along }
}

/**
 * The animal the standing player gets a meeting with, if any. Sent to an animal, only that one (any of its
 * flock) can be met; otherwise whoever he is beside, the nearest if several. A swimmer or a flier has no spot of
 * its own to stand beside: it comes to him, and counts once it has settled in front of him. Only one swimmer
 * and one flier are ever handed the player (see `visitorsTo`), so at most one has settled.
 */
export function animalBeside(neighbours: readonly Neighbour[], position: THREE.Vector3, sentTo: string | null): Neighbour | null {
  let beside: Neighbour | null = null
  let nearest = Infinity
  for (const neighbour of neighbours) {
    if (neighbour.roams || (sentTo !== null && neighbour.id !== sentTo)) continue
    const away = flatDistance(neighbour.dino.root.position, position)
    if (away > neighbour.reach || away >= nearest) continue
    beside = neighbour
    nearest = away
  }
  if (beside) return beside
  return neighbours.find((neighbour) => neighbour.roams && neighbour.dino.settled && (sentTo === null || neighbour.id === sentTo)) ?? null
}

/**
 * Which swimmer and which flier (never more than one of each, and never both) take notice of the player now,
 * so only one of them can ever be the one that meets him. Sent to an animal, it is the only one. Otherwise:
 * in deep water the swimmer whose home is nearer across, and with his head in the air the flier whose patch of
 * sky he is most in the middle of. Two animals of a kind that could both reach him never both come.
 */
export function visitorsTo(neighbours: readonly Neighbour[], sentTo: string | null, player: THREE.Vector3 | undefined): Set<Neighbour> {
  const comes = new Set<Neighbour>()
  if (!player) return comes
  // Swimmers come once he is out in deep water. Fliers take the rest.
  const inDeepWater = player.y < -2
  let swimmer: Neighbour | null = null
  let swimmerGap = Infinity
  let flier: Neighbour | null = null
  let flierFit = Infinity
  for (const neighbour of neighbours) {
    if (!neighbour.roams || (sentTo !== null && neighbour.id !== sentTo)) continue
    const { swims, flies } = neighbour.definition
    if (swims && inDeepWater) {
      const gap = Math.abs(swims.around[0] - player.x)
      if (gap < swimmerGap) {
        swimmer = neighbour
        swimmerGap = gap
      }
    }
    if (flies && !inDeepWater) {
      // 0 at the middle of its patch, 1 at the edge it watches (the same edge the flier itself uses).
      const fit = ((player.x - flies.around[0]) / (flies.width + 4)) ** 2 + ((player.z - flies.around[1]) / (flies.length + 4)) ** 2
      if (fit < 1 && fit < flierFit) {
        flier = neighbour
        flierFit = fit
      }
    }
  }
  if (swimmer) comes.add(swimmer)
  if (flier) comes.add(flier)
  return comes
}
