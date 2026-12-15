import { useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pickSome, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { defineLesson, type QuestionProps } from '../types'
import { useTries } from '../useTries'
import './style.css'

// "Pop the bubble": bubbles drift up from the bottom of the screen, each with a coloured shape inside.
// The dinosaur asks for one ("Can you pop the red bubble?") and the player clicks it. The bubbles are
// plain page elements drawn over the 3D view, so there is no 3D work. Nothing is timed.

/** One level in dino.json. What differs between the bubbles is whatever has more than one entry. */
interface Level {
  colours: string[]
  shapes: string[]
  /** How many bubbles float about at once, the right one included. */
  bubbles: number
}

/** What is inside one bubble. */
interface Thing {
  colour: string
  shape: string
}

interface BubbleQuestion {
  right: Thing
  /** The wrong bubbles. */
  others: Thing[]
  /** True when the question names the colour, and when it names the shape. */
  byColour: boolean
  byShape: boolean
  /** The clip that asks it, and the clip that says "yes!". */
  ask: string
  yes: string
}

const COLOURS: Record<string, string> = {
  red: '#e5383b',
  blue: '#2f6fe4',
  yellow: '#f7c61b',
  green: '#2fb344',
  orange: '#f5821f',
  purple: '#8e44c8'
}

/** The points of a five-pointed star, around the middle of the 100 by 100 picture. */
const STAR = Array.from({ length: 10 }, (_, i) => {
  const reach = i % 2 === 0 ? 31 : 13
  const turn = (Math.PI * i) / 5
  return `${(50 + reach * Math.sin(turn)).toFixed(1)},${(53 - reach * Math.cos(turn)).toFixed(1)}`
}).join(' ')

/** Draws one shape in a 100 by 100 picture, filled with the colour. */
function Shape({ colour, shape }: Thing) {
  const paint = { fill: COLOURS[colour], stroke: 'rgb(0 0 0 / 0.25)', strokeWidth: 3, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 100 100" className="bubble-shape" aria-hidden="true">
      {shape === 'circle' && <circle cx="50" cy="50" r="27" {...paint} />}
      {shape === 'square' && <rect x="24" y="24" width="52" height="52" rx="5" {...paint} />}
      {shape === 'rectangle' && <rect x="13" y="31" width="74" height="38" rx="5" {...paint} />}
      {shape === 'triangle' && <polygon points="50,20 80,75 20,75" {...paint} />}
      {shape === 'star' && <polygon points={STAR} {...paint} />}
      {shape === 'heart' && <path d="M50 78 C16 56 20 27 38 27 C46 27 50 33 50 38 C50 33 54 27 62 27 C80 27 84 56 50 78 Z" {...paint} />}
    </svg>
  )
}

const same = (a: Thing, b: Thing): boolean => a.colour === b.colour && a.shape === b.shape

/** The questions for one level. Each asks for something different. */
function bubbleQuestions(level: Level, count: number): BubbleQuestion[] {
  const byColour = level.colours.length > 1
  const byShape = level.shapes.length > 1
  const everything: Thing[] = level.colours.flatMap((colour) => level.shapes.map((shape) => ({ colour, shape })))
  // On the combined level, vary both the colour and the shape across the three prompts.
  const colours = shuffled(level.colours)
  const shapes = shuffled(level.shapes)
  return Array.from({ length: count }, (_, turn) => {
    const right = { colour: colours[turn % colours.length]!, shape: shapes[turn % shapes.length]! }
    const wrong = everything.filter((thing) => !same(thing, right))
    return {
      right,
      others: pickSome(wrong, level.bubbles - 1),
      byColour,
      byShape,
      ask: byColour && byShape ? `ask-${right.colour}-${right.shape}` : byColour ? `ask-${right.colour}` : `ask-${right.shape}`,
      yes: 'pop'
    }
  })
}

/** Where one bubble floats, as percentages of the field. The cells are side by side, so none can overlap. */
interface Place {
  /** The middle of the bubble across the field. */
  x: number
  /** The top of the bubble down the field. */
  y: number
  /** Staggers the rise and the bobbing, so they do not move in step. */
  delay: number
}

function BubblesQuestion({ dinosaur, question, locked, onRight }: QuestionProps<BubbleQuestion>) {
  /** The bubbles in a mixed-up order, each with its own place in the field. Made once. */
  const [bubbles] = useState(() => {
    const things = shuffled([question.right, ...question.others])
    return things.map((thing, i): { thing: Thing; place: Place } => ({
      thing,
      place: {
        // Each bubble keeps to its own column and only wanders a little inside it.
        x: ((i + 0.5 + (Math.random() - 0.5) * 0.4) / things.length) * 100,
        y: 4 + Math.random() * 50,
        delay: i * 0.3 + Math.random() * 0.2
      }
    }))
  })
  // With every wrong bubble tried, only the right one is left, and it glows.
  const tries = useTries<number>(bubbles.length - 1)
  const here = useAsk(dinosaur, question.ask)
  const ask = (): Promise<boolean> => say(dinosaur, question.ask)

  const pick = (index: number): void => {
    if (tries.found || locked) return
    if (same(bubbles[index]!.thing, question.right)) {
      tries.markFound()
      onRight()
      return
    }
    const last = tries.tryWrong(index) >= bubbles.length - 1
    void answerWrong({ dinosaur, last, here, reask: ask })
  }

  return (
    <div className="choices">
      <SpeakerButton disabled={locked} onClick={ask} />
      <div className="bubble-field">
        {bubbles.map(({ thing, place }, i) => {
          const isRight = same(thing, question.right)
          // The right bubble pops; once it has, the wrong ones that were not tried are left alone.
          const state = tries.stateOf(i, isRight, 'popping') || (tries.found ? 'left-alone' : '')
          return (
            <div
              key={i}
              className="bubble-spot"
              style={{ left: `${place.x}%`, top: `${place.y}%`, '--delay': `${place.delay}s` } as React.CSSProperties}
            >
              <button
                className={`bubble ${state}`}
                data-colour={thing.colour}
                data-shape={thing.shape}
                data-right={isRight ? 'true' : undefined}
                disabled={tries.found || tries.tried.includes(i)}
                aria-label={`${thing.colour} ${thing.shape}`}
                onClick={() => pick(i)}
              >
                <Shape {...thing} />
                {isRight && tries.found && (
                  <>
                    {Array.from({ length: 8 }, (_, bit) => (
                      <span key={bit} className="bubble-bit" style={{ '--angle': `${bit * 45}deg` } as React.CSSProperties} />
                    ))}
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default defineLesson<Level, BubbleQuestion>({ type: 'bubbles', questions: bubbleQuestions, Question: BubblesQuestion })
