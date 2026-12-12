// Shuffling and picking at random, for making questions and for mixing up tiles.

export function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/** `count` different items, picked at random. */
export function pickSome<T>(items: T[], count: number): T[] {
  return shuffled(items).slice(0, count)
}

/** Every whole number from `from` to `to`, both included. */
export function between(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

/** Two numbers close to `right`, within 3 of it and inside `from` to `to`, so a wrong tile cannot be told by being far off. */
export function pickNear(right: number, from: number, to: number): number[] {
  return pickSome(
    between(Math.max(from, right - 3), Math.min(to, right + 3)).filter((other) => other !== right),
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
