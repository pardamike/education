import { useEffect, useRef, useState } from 'react'
import { hush, say, sound } from '../../voice'
import { pictureOf } from '../pictures'
import { shuffled } from '../random'
import { defineLesson, type QuestionProps } from '../types'
import './style.css'

// "Sounds made by two letters": the dinosaur asks what letters make a sound, the recording of the
// sound is played, and the player picks the pair (written small, like "sh") among single letters or
// other pairs. The last level asks which picture starts with the sound, and says each picture's word
// aloud, lighting its tile, so he never has to guess what a picture shows.
// The clips are ask, ask-picture, yes-<pair> and, for pictures, say-<word> and yes-<word>.

/** The recordings in content/sounds/ that these pairs play. */
type Pair = 'sh' | 'ch' | 'wh'

/** One level in dino.json. */
type Level =
  /** Letters to pick: the pairs that can be asked. One pair has two single letters as the wrong tiles; several are each other's wrong tiles. */
  | { pairs: Pair[] }
  /** Pictures to pick: words that start with a pair's sound, and other words (with other first sounds) for the wrong pictures. */
  | { words: string[]; others: string[] }

/** One question: the right tile, the wrong ones, and the recording to play. */
export interface PairQuestion {
  kind: 'pair' | 'picture'
  right: string
  others: string[]
  ask: 'ask' | 'ask-picture'
  yes: string
  /** The recording of the pair's sound. */
  sound: Pair
}

/** Single letters for the wrong tiles. None of them sounds like sh, ch or wh, and there is no w, which sounds the same as wh. */
const SINGLES = [...'bdglmnp']

/** The pair a word starts with. */
const startOf = (word: string): Pair => word.slice(0, 2) as Pair

export default defineLesson<Level, PairQuestion>({
  type: 'pair-sound',
  questions(level, count) {
    if ('words' in level) {
      // Words with a new pair come first, so the turns do not all ask for the same sound.
      const chosen: string[] = []
      for (const word of shuffled(level.words)) {
        if (chosen.length < count && !chosen.some((other) => startOf(other) === startOf(word))) chosen.push(word)
      }
      for (const word of shuffled(level.words)) {
        if (chosen.length < count && !chosen.includes(word)) chosen.push(word)
      }
      return chosen.map((word) => {
        // Two wrong pictures that start with different sounds from each other.
        const others: string[] = []
        for (const other of shuffled(level.others)) {
          if (others.length < 2 && !others.some((had) => had[0] === other[0])) others.push(other)
        }
        return { kind: 'picture', right: word, others, ask: 'ask-picture', yes: `yes-${word}`, sound: startOf(word) }
      })
    }
    // With several pairs each turn asks a different one, and the others are its wrong tiles.
    // With one pair it is asked every turn, with two new wrong letters each time.
    const pairs = level.pairs
    const order = shuffled(pairs)
    return Array.from({ length: count }, (_, turn): PairQuestion => {
      const right = order[turn % order.length]!
      return {
        kind: 'pair',
        right,
        others: pairs.length > 1 ? pairs.filter((pair) => pair !== right) : shuffled(SINGLES).slice(0, 2),
        ask: 'ask',
        yes: `yes-${right}`,
        sound: right
      }
    })
  },
  Question: PairSound
})

/** Where the stars fly to when the right tile is found: [across, up], in tile widths. */
const STARS: Array<[number, number]> = [
  [-0.9, -0.9],
  [-0.4, -1.3],
  [0.1, -1.1],
  [0.6, -1.35],
  [1, -0.85]
]

/** The quiet between one picture's word and the next, in milliseconds. */
const GAP_MS = 250

function PairSound({ dinosaur, question, locked, onRight }: QuestionProps<PairQuestion>) {
  const pictures = question.kind === 'picture'
  // The order is mixed up once and then kept, so tiles do not jump about mid-lesson.
  const [choices] = useState(() => shuffled([question.right, ...question.others]))
  const [tried, setTried] = useState<string[]>([])
  const [found, setFound] = useState(false)
  /** The picture whose word is being said right now. */
  const [lit, setLit] = useState<string | null>(null)
  /** Counts the times the words were started or given up on: an older run sees it has changed and stops. */
  const run = useRef(0)
  /** False once he has walked away: a line that finished just then must not start a sound. */
  const here = useRef(true)

  /** Says each picture's word in turn, left to right, lighting it. Stops as soon as anything else takes over. */
  const nameThem = async (): Promise<void> => {
    const mine = ++run.current
    for (const word of choices) {
      setLit(word)
      const heard = await say(dinosaur, `say-${word}`)
      if (!heard || !here.current || run.current !== mine) return
      setLit(null)
      await new Promise((resolve) => window.setTimeout(resolve, GAP_MS))
      if (!here.current || run.current !== mine) return
    }
  }

  /** Plays the recording of the sound, and for pictures then says the words (only if the sound was heard to the end). */
  const listen = async (): Promise<void> => {
    run.current++
    setLit(null)
    if ((await sound(question.sound)) && here.current && pictures) await nameThem()
  }

  useEffect(() => {
    here.current = true
    void (async () => {
      // The recording follows the line only if it was heard to the end: cut short, he has tapped something else.
      if ((await say(dinosaur, question.ask)) && here.current) await listen()
    })()
    return () => {
      here.current = false
      hush()
    }
  }, [dinosaur, question.ask])

  const pick = (choice: string): void => {
    if (found) return
    run.current++
    setLit(null)
    if (choice === question.right) {
      setFound(true)
      onRight()
      return
    }
    setTried([...tried, choice])
    if (tried.length + 1 >= question.others.length) {
      void say(dinosaur, 'show')
    } else {
      void (async () => {
        // Heard to the end: play the recording again. Cut short, he has walked off or tapped something else.
        if ((await say(dinosaur, 'again')) && here.current) void sound(question.sound)
      })()
    }
  }

  // With every wrong tile tried, only the right one is left, and it is pointed out.
  const pointedOut = !found && tried.length >= question.others.length
  return (
    <div className="choices">
      <button className="again" aria-label="Hear it again" disabled={locked} onClick={() => void listen()}>
        🔊
      </button>
      {choices.map((choice, place) => {
        const isRight = choice === question.right
        const state = isRight ? (found ? 'found' : pointedOut ? 'pointed-out' : '') : tried.includes(choice) ? 'tried' : ''
        return (
          <button
            key={choice}
            className={`tile tile-${place % 3} ${pictures ? 'picture' : 'letters'} ${lit === choice ? 'lit' : ''} ${state}`}
            data-choice={choice}
            data-right={isRight ? 'true' : undefined}
            disabled={!isRight && (tried.includes(choice) || found)}
            onClick={() => pick(choice)}
          >
            {pictures ? <img className="tile-picture" src={pictureOf(choice)} alt="" draggable={false} /> : choice}
            {isRight &&
              found &&
              STARS.map(([across, up], i) => (
                <span
                  key={i}
                  className="star"
                  style={{ '--across': across, '--up': up, animationDelay: `${i * 70}ms` } as React.CSSProperties}
                >
                  ⭐
                </span>
              ))}
          </button>
        )
      })}
    </div>
  )
}
