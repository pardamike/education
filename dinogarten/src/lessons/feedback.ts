import { useEffect, useRef, type RefObject } from 'react'
import { hush, say } from '../voice'

// What every question that talks has to do: know whether the player is still here, ask when it
// appears, and answer a wrong pick, always in the same kind way. The speech rule of the game lives here, once.

/**
 * A ref that is true while the question is on screen, and false once he has walked away. When he
 * leaves, whatever is being said is stopped. Check it after every `await say(...)`, so a line that
 * finished just then does not start another one.
 * A lesson uses it as: `const here = useHere()`
 */
export function useHere(): RefObject<boolean> {
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      hush()
    }
  }, [])
  return here
}

/**
 * Says the question's ask line when it appears, and gives back the `here` ref. If the line was heard
 * to the end and he is still here, `after` runs next (a letter's sound, the choices named one by one).
 * A lesson uses it as: `const here = useAsk(dinosaur, question.ask)`
 */
export function useAsk(dinosaur: string, line: string, after?: () => unknown): RefObject<boolean> {
  const here = useHere()
  useEffect(() => {
    void (async () => {
      // Cut short, he has walked off or tapped something else: nothing more is said.
      if ((await say(dinosaur, line)) && here.current) await after?.()
    })()
    // The line is said once, when the question appears.
  }, [dinosaur, line])
  return here
}

/**
 * What the dinosaur does after a wrong pick. No one fails: with `last` (nothing wrong is left to
 * try, or the lesson's own limit is reached) it says `show`. Otherwise it says `again`, and only if
 * that was heard to the end and he is still here does it run `reask` (ask again, play the sound
 * again, name the choices again).
 * A lesson uses it as: `void answerWrong({ dinosaur, last, here, reask: () => say(dinosaur, question.ask) })`
 */
export async function answerWrong({
  dinosaur,
  last,
  here,
  reask
}: {
  dinosaur: string
  /** True when this wrong pick is the one after which the answer is shown. */
  last: boolean
  here: RefObject<boolean>
  reask: () => unknown
}): Promise<void> {
  if (last) {
    void say(dinosaur, 'show')
    return
  }
  if ((await say(dinosaur, 'again')) && here.current) await reask()
}
