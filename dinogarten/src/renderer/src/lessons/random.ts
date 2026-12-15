// Shuffling and picking at random, for making questions and for mixing up tiles.

// A question list is built synchronously. Only its draws need to be reproducible.
// Leave the positions of buttons, animations and everything outside the list free to change.
let draw = Math.random

export function withRoundSeed<T>(seed: string, make: () => T): T {
  // Hash the player, level and animal into a nonzero starting state for xorshift32.
  let state = 2166136261
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  if (!state) state = 1
  const before = draw
  draw = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  try {
    return make()
  } finally {
    draw = before
  }
}

export function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/** `count` different items, picked at random. */
export function pickSome<T>(items: T[], count: number): T[] {
  return shuffled(items).slice(0, count)
}

/** A player who knows the first two targets shouldn't be able to count up or down to the third. */
export function isCountingRun(a: number, b: number, c: number): boolean {
  return Math.abs(b - a) === 1 && c - b === b - a
}

/** Words and keys are drawn without replacement. Also break accidental runs on number levels. */
export function typingTargets(items: string[], count: number): string[] {
  const chosen = pickSome(items, count)
  const [first, second, third] = chosen
  if (first && second && third && isCountingRun(Number(first), Number(second), Number(third))) {
    chosen[1] = third
    chosen[2] = second
  }
  return chosen
}

/** In the visual puzzles, three identical answer positions can reward tapping the same spot.
 * Break just those runs without putting the tiles in a predictable left-right order. */
export function varyPositions<T extends { right: number }>(round: T[], tilesOf: (question: T) => unknown[]): T[] {
  if (round.length < 3 || !round.every((q) => q.right === round[0]!.right)) return round
  const question = pickSome(round, 1)[0]!
  const tiles = tilesOf(question)
  const next = (question.right + 1) % tiles.length
  ;[tiles[next], tiles[question.right]] = [tiles[question.right], tiles[next]]
  question.right = next
  return round
}

/** Every whole number from `from` to `to`, both included. */
export function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

/** Two numbers close to `right`, within 3 of it and inside `from` to `to`, so a wrong tile cannot be told by being far off. */
export function pickNear(right: number, from: number, to: number): number[] {
  return pickSome(
    range(Math.max(from, right - 3), Math.min(to, right + 3)).filter((other) => other !== right),
    2
  )
}

/**
 * `count` of the items, a different `keyOf` first (a new first letter, a new sound), and only if there are
 * too few kinds are the rest filled in from what is left.
 * A lesson uses it as: `pickVaried(words, 3, (word) => word[0])`
 */
export function pickVaried<T>(items: T[], count: number, keyOf: (item: T) => string): T[] {
  const chosen: T[] = []
  for (const item of shuffled(items)) {
    if (chosen.length < count && !chosen.some((other) => keyOf(other) === keyOf(item))) chosen.push(item)
  }
  for (const item of shuffled(items)) {
    if (chosen.length < count && !chosen.includes(item)) chosen.push(item)
  }
  return chosen
}
