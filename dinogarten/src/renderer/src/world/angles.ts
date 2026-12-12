// Turning maths shared by the animals and the shows. Angles are in radians.

/** The shortest way round from one heading to another: a value between -PI and PI, so it never spins the long way. */
export function shortestTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/** Turns `current` toward `wanted` by `amount` (0 to 1) of the way, going the short way round. */
export function turnToward(current: number, wanted: number, amount: number): number {
  return current + shortestTurn(current, wanted) * Math.min(1, amount)
}
