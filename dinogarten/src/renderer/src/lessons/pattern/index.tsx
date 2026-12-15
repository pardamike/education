import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pickSome, shuffled, varyPositions } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { defineLesson, type QuestionProps } from '../types'
import { useAnswerFlight } from '../useAnswerFlight'
import { useTries } from '../useTries'
import './style.css'

// "What comes next?" with armour plates: a row of plates follows a pattern with the last place empty,
// and the player taps the plate that fits. Two clips, the same for every question: `ask` and `yes`.

const COLOURS = ['red', 'blue', 'yellow', 'purple'] as const
const SHAPES = ['circle', 'square', 'triangle', 'diamond'] as const

type Colour = (typeof COLOURS)[number]
type Shape = (typeof SHAPES)[number]

/** The fill and the darker edge of each colour. No green, so nothing hangs on red against green. */
const FILL: Record<Colour, [string, string]> = {
  red: ['#e5483f', '#a82a24'],
  blue: ['#2f78e0', '#1b4b9c'],
  yellow: ['#f6c62e', '#b08a0a'],
  purple: ['#a04bc4', '#6c2a8a']
}

/** One plate: how it looks. */
interface Plate {
  colour: Colour
  shape: Shape
}

/** One level in dino.json. */
interface Level {
  /** What tells the plates apart: colour, shape, or both together. */
  by: 'colour' | 'shape' | 'both'
  /** The patterns a question may use, each written in letters: "AB", "AAB", "ABC". */
  patterns: string[]
  /** How many tiles to choose from. */
  tiles: number
}

interface PatternQuestion {
  /** The plates shown, in order. The empty place after them is the one to fill. */
  row: Plate[]
  /** The tiles to choose from, and which of them is right. */
  tiles: Plate[]
  right: number
  ask: string
  yes: string
}

const key = (plate: Plate): string => `${plate.colour}-${plate.shape}`

/** Choose the answers together so even a colour-only or shape-only round has three distinct targets. */
function patternQuestions(level: Level, count: number): PatternQuestion[] {
  const colours = shuffled([...COLOURS])
  const shapes = shuffled([...SHAPES])
  const patterns = shuffled(level.patterns)
  // The missing plate is always next, as the recording asks. Vary where the row stops
  // within the repeating cycle, after enough examples for a child to see the rule.
  const extensions = shuffled([0, 1, 2])
  const questions = Array.from({ length: count }, (_, turn) => {
    const pattern = patterns[turn % patterns.length]!
    const letters = [...new Set(pattern)]
    const shown = pattern.length * 2 + extensions[turn % extensions.length]!
    const at = (place: number): string => pattern[place % pattern.length]!
    const answerLetter = at(shown)
    const colour = colours[turn % colours.length]!
    const shape = shapes[turn % shapes.length]!
    const answer = { colour, shape }
    const otherColours = shuffled(COLOURS.filter((other) => other !== colour))
    const otherShapes = shuffled(SHAPES.filter((other) => other !== shape))
    const alternatives = otherColours.map((other, index) => ({
      colour: level.by === 'shape' ? colour : other,
      shape: level.by === 'colour' ? shape : otherShapes[index]!
    }))
    const plates = new Map([[answerLetter, answer]])
    letters.filter((letter) => letter !== answerLetter).forEach((letter, index) => {
      plates.set(letter, alternatives[index]!)
    })
    const row = Array.from({ length: shown }, (_, place) => plates.get(at(place))!)
    // Always include a plate from the row as a distractor, even with just two tiles.
    const wrong = alternatives.slice(0, letters.length - 1)
    if (wrong.length < level.tiles - 1) wrong.push(alternatives[wrong.length]!)
    const tiles = shuffled([answer, ...pickSome(wrong, level.tiles - 1)])
    return { row, tiles, right: tiles.indexOf(answer), ask: 'ask', yes: 'yes' }
  })
  return varyPositions(questions, (q) => q.tiles)
}

/** A plate drawn as chunky rounded SVG, like the bony plates on the Ankylosaurus's back. */
function PlateShape({ plate }: { plate: Plate }) {
  const [fill, edge] = FILL[plate.colour]
  // A thick round-cornered edge makes every outline soft and chunky.
  const style = { fill, stroke: edge, strokeWidth: 7, strokeLinejoin: 'round' as const }
  return (
    <svg className="plate-svg" viewBox="0 0 100 100" aria-hidden="true">
      {plate.shape === 'circle' && <circle cx="50" cy="50" r="40" style={style} />}
      {plate.shape === 'square' && <rect x="12" y="12" width="76" height="76" rx="16" style={style} />}
      {plate.shape === 'triangle' && <path d="M50 16 L86 80 L14 80 Z" style={{ ...style, strokeWidth: 14 }} />}
      {plate.shape === 'diamond' && <path d="M50 12 L88 50 L50 88 L12 50 Z" style={{ ...style, strokeWidth: 14 }} />}
      {/* A small shine, so each plate looks like hard armour */}
      <ellipse cx="38" cy="36" rx="9" ry="5" fill="#fff" opacity="0.4" transform="rotate(-30 38 36)" />
    </svg>
  )
}

function PatternGame({ dinosaur, question, locked, onRight }: QuestionProps<PatternQuestion>) {
  const wrongCount = question.tiles.length - 1
  // Once every wrong tile is tried, only the right one is left, and it glows.
  const tries = useTries<number>(wrongCount)
  const here = useAsk(dinosaur, question.ask)
  const ask = (): Promise<boolean> => say(dinosaur, question.ask)
  const flight = useAnswerFlight<HTMLSpanElement>()
  const answer = question.tiles[question.right]!

  const pick = (place: number, tile: HTMLButtonElement): void => {
    if (tries.found || locked) return
    if (place === question.right) {
      const shape = tile.querySelector('svg')
      if (shape) flight.from(shape)
      tries.markFound()
      onRight()
      return
    }
    // Two wrong in a row (with three tiles) leaves only the right one: "show". Before that, "again" and the ask.
    const last = tries.tryWrong(place) >= Math.min(2, wrongCount)
    void answerWrong({ dinosaur, last, here, reask: ask })
  }

  return (
    <div className="choices pattern">
      <SpeakerButton disabled={locked} onClick={ask} />
      <div className="pattern-body">
        <div className={`pattern-row answer-sequence${tries.found ? ' complete' : ''}`} style={{ '--count': question.row.length + 1 } as React.CSSProperties}>
          {question.row.map((plate, place) => (
            <span key={place} className="plate" data-plate={key(plate)}>
              <PlateShape plate={plate} />
            </span>
          ))}
          <span className="answer-slot">
            <span className="plate plate-gap answer-placeholder" aria-hidden={tries.found}>?</span>
            {tries.found && (
              <span ref={flight.destination} className="plate" data-plate={key(answer)}>
                <PlateShape plate={answer} />
              </span>
            )}
          </span>
        </div>
        <div className="pattern-tiles">
          {question.tiles.map((plate, place) => {
            const isRight = place === question.right
            return (
              <button
                key={key(plate)}
                className={`card-shell tile pattern-tile tile-${place % 3} ${tries.stateOf(place, isRight)}`}
                data-choice={key(plate)}
                data-right={isRight ? 'true' : undefined}
                disabled={locked || tries.isOut(place, isRight)}
                onClick={(event) => pick(place, event.currentTarget)}
              >
                <PlateShape plate={plate} />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default defineLesson<Level, PatternQuestion>({ type: 'pattern', questions: patternQuestions, Question: PatternGame })
