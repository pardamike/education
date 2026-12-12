import { useCallback, useEffect, useRef, useState } from 'react'
import { hush, say, sound } from '../../voice'
import { Tiles } from '../Tiles'
import type { QuestionProps } from '../types'

// "Sounding out": the dinosaur says "Listen to the sounds", then the sounds of the word's letters
// are played one at a time, each letter lighting up on the card while it plays. The player picks the
// picture of the word out of three. A letter can be tapped to hear just its sound.
// A wrong picture fades away with a "try again" and the sounds again, and when only the right one is left it glows.

/** The quiet between one letter's sound and the next, in milliseconds. */
const GAP_MS = 350

/** One question about sounding out: the sounds of a word's letters are played, and the tiles are pictures. */
export interface BlendQuestion {
  kind: 'blend'
  /** The word the sounds make: the right picture. */
  word: string
  /** Two other words: the wrong pictures. */
  others: string[]
  /** The clip that asks it, and the clip that says "yes!". */
  ask: 'listen'
  yes: string
}

export function SoundItOut({ dinosaur, question, locked, onRight }: QuestionProps<BlendQuestion>) {
  const { word } = question
  /** Which letter is making its sound right now. */
  const [lit, setLit] = useState<number | null>(null)
  /** Counts the times the sounds were started or given up on: an older run sees it has changed and stops. */
  const run = useRef(0)
  /** False once he has walked away: nothing more may be said, and nothing may move on. */
  const here = useRef(true)

  /** Plays the sounds of all the letters in order, or only the one at `only`. Gives true when they were all heard. */
  const spell = useCallback(
    async (only?: number): Promise<boolean> => {
      const mine = ++run.current
      const places = only === undefined ? [...word].map((_, i) => i) : [only]
      for (const [n, place] of places.entries()) {
        if (n > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, GAP_MS))
          if (!here.current || run.current !== mine) return false
        }
        setLit(place)
        const heard = await sound(word[place]!)
        if (!here.current || run.current !== mine) return false
        setLit(null)
        if (!heard) return false
      }
      return true
    },
    [word]
  )

  useEffect(() => {
    here.current = true
    void (async () => {
      // The sounds follow the line only if it was heard to the end: cut short, he has tapped something else.
      if ((await say(dinosaur, question.ask)) && here.current) await spell()
    })()
    return () => {
      here.current = false
      hush()
    }
  }, [dinosaur, question.ask, spell])

  const wrong = async (lastOne: boolean): Promise<void> => {
    run.current++
    setLit(null)
    if (lastOne) {
      void say(dinosaur, 'show')
    } else if ((await say(dinosaur, 'again')) && here.current) {
      await spell()
    }
  }

  const right = (): void => {
    run.current++
    setLit(null)
    onRight()
  }

  return (
    <div className="choices blend">
      <div className="blend-top">
        <button className="again" aria-label="Hear the sounds again" disabled={locked} onClick={() => void spell()}>
          🔊
        </button>
        <div className="blend-card" data-word={word}>
          {[...word].map((letter, place) => (
            <button
              key={place}
              className={`blend-letter ${lit === place ? 'lit' : ''}`}
              data-letter={letter}
              disabled={locked}
              onClick={() => void spell(place)}
            >
              {letter}
            </button>
          ))}
        </div>
      </div>
      <div className="blend-tiles">
        <Tiles right={word} others={question.others} pictures onWrong={(lastOne) => void wrong(lastOne)} onRight={right} />
      </div>
    </div>
  )
}
