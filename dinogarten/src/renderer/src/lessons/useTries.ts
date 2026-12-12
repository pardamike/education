import { useState } from 'react'

// What a lesson with things to pick has to remember: which wrong ones he tried, whether he found
// the right one, and when to point the right one out. It draws nothing: each lesson draws its own
// tiles, bubbles or plates, and asks this what state each one is in.

/**
 * `pointOutAfter` is how many wrong picks make the right one glow (usually all the wrong ones).
 * A lesson uses it as: `const tries = useTries<number>(question.tiles.length - 1)`, then
 * `tries.tryWrong(place)` for a wrong pick, `tries.markFound()` for the right one, and
 * `className={tries.stateOf(place, isRight)}` and `disabled={tries.isOut(place, isRight)}` when drawing.
 */
export function useTries<Thing>(pointOutAfter: number) {
  const [tried, setTried] = useState<Thing[]>([])
  const [found, setFound] = useState(false)
  // With enough wrong ones tried, the right one is pointed out.
  const pointedOut = !found && tried.length >= pointOutAfter

  return {
    /** The wrong ones picked so far, in order. */
    tried,
    found,
    pointedOut,
    /** Remembers a wrong pick, and gives how many wrong picks there have now been. */
    tryWrong(thing: Thing): number {
      setTried([...tried, thing])
      return tried.length + 1
    },
    /** Remembers that the right one was picked. */
    markFound(): void {
      setFound(true)
    },
    /** The class a thing is drawn with: `found` (or `foundClass`), `pointed-out`, `tried`, or none. */
    stateOf(thing: Thing, isRight: boolean, foundClass = 'found'): string {
      if (isRight) return found ? foundClass : pointedOut ? 'pointed-out' : ''
      return tried.includes(thing) ? 'tried' : ''
    },
    /** True for a wrong thing that was tried, or any wrong thing once the right one is found: it cannot be picked. */
    isOut(thing: Thing, isRight: boolean): boolean {
      return !isRight && (tried.includes(thing) || found)
    }
  }
}
