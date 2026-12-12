import { pickSome } from './random'

// Letters that make the same sound, so a question never offers both.

const SAME_SOUND: Record<string, string> = { C: 'K', K: 'C' }

/** Two wrong letters for a tile row, not the right one and never a pair that sounds the same. */
export function twoOthers(letters: string[], right: string): string[] {
  const options = letters.filter((other) => other !== right && other !== SAME_SOUND[right])
  const [first, second] = pickSome(options, 2)
  if (first !== undefined && second !== undefined && SAME_SOUND[first] === second) {
    // C and K came up together: swap one for another letter when there is one.
    const spare = options.find((other) => other !== first && other !== second && other !== SAME_SOUND[first])
    if (spare) return [first, spare]
  }
  return [first, second].filter((letter): letter is string => letter !== undefined)
}
