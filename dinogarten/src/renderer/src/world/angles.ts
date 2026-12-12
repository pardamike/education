// Turning and distance maths shared by the animals, the world and the shows. Angles are in radians.

/** The shortest way round from one heading to another: a value between -PI and PI, so it never spins the long way. */
export function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/** Turns `current` toward `wanted` by `amount` (0 to 1) of the way, going the short way round. */
export function turnToward(current: number, wanted: number, amount: number): number {
  return current + shortestTurn(current, wanted) * Math.min(1, amount)
}

/** How far apart two things are on the ground (height ignored). Anything with an x and a z will do. */
export function flatDistance(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}
