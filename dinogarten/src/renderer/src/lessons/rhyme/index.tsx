import { useRef, useState } from 'react'
import { say } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pictureOf } from '../pictures'
import { pickSome, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { defineLesson, type QuestionProps } from '../types'
import { useTries } from '../useTries'
import './style.css'

// "What rhymes?": the dinosaur says a word and shows its picture, then names each choice in turn while
// that picture's tile lights up, and the player taps the picture that rhymes. After a right answer the
// two rhyming words are said together. Nothing is ever written: the whole game is heard and seen.
// The clips are ask-<word>, word-<word> and yes-<asked>-<answer>.

/** One level in dino.json. */
interface Level {
  /** Words that rhyme with each other, one list for each family. Each word needs content/pictures/<word>.svg. */
  families: string[][]
  /** Words with no rhyme here, which only ever appear as wrong choices. */
  extra?: string[]
  /** How many pictures to pick from, the right one included. */
  choices: 2 | 3
  /** True when one wrong choice starts with the same sound as the asked word (cat, can). */
  sameStart?: boolean
}

interface Question {
  /** The word asked about, and the word that rhymes with it. */
  word: string
  right: string
  /** The wrong words. */
  others: string[]
  ask: string
  yes: string
}

/** The sound each word starts with, so a wrong choice can share it (or never do so). Letters that sound the same share a letter. */
const START: Record<string, string> = {
  ant: 'a', apple: 'a', umbrella: 'u', egg: 'e', elephant: 'e', octopus: 'o',
  bat: 'b', bed: 'b', bee: 'b', bell: 'b', boat: 'b', box: 'b', bug: 'b', bus: 'b', bear: 'b',
  cat: 'k', car: 'k', cake: 'k', clock: 'k', coat: 'k', cow: 'k', cup: 'k', key: 'k', kite: 'k',
  chair: 'ch', dog: 'd', duck: 'd', fish: 'f', fox: 'f', frog: 'f',
  goat: 'g', hat: 'h', hen: 'h', house: 'h', leaf: 'l', lion: 'l', log: 'l',
  moon: 'm', mouse: 'm', nest: 'n', nose: 'n', pear: 'p', pig: 'p', pizza: 'p',
  rabbit: 'r', rock: 'r', rose: 'r', shell: 'sh', snake: 's', sock: 's', spoon: 's', star: 's', sun: 's',
  tent: 't', tiger: 't', tree: 't', truck: 't', van: 'v'
}

/** The questions for a level: each asks about a different family where there are enough. */
function makeQuestions(level: Level, count: number): Question[] {
  const all = level.families.flat().concat(level.extra ?? [])
  const families = shuffled(level.families.filter((family) => family.length >= 2))
  const result: Question[] = []
  for (let n = 0; n < count && families.length > 0; n++) {
    const family = families[n % families.length]!
    const [word, right] = pickSome(family, 2) as [string, string]
    // Wrong words must not rhyme with the word, so they come from other families or the extras.
    const pool = all.filter((other) => !family.includes(other))
    const alike = pool.filter((other) => START[other] === START[word])
    const unlike = pool.filter((other) => START[other] !== START[word])
    const others: string[] = []
    if (level.sameStart && alike.length > 0) others.push(...pickSome(alike, 1))
    // The rest start with another sound than the word (and than each other), so the choice is clear.
    for (const other of shuffled(unlike)) {
      if (others.length >= level.choices - 1) break
      if (!others.some((have) => START[have] === START[other])) others.push(other)
    }
    for (const other of shuffled(pool)) {
      if (others.length < level.choices - 1 && !others.includes(other)) others.push(other)
    }
    result.push({ word, right, others, ask: `ask-${word}`, yes: `yes-${word}-${right}` })
  }
  return result
}

/** The quiet between one choice's name and the next, in milliseconds. */
const GAP_MS = 250

function Rhyme({ dinosaur, question, locked, onRight }: QuestionProps<Question>) {
  const { word, right } = question
  // The order is mixed up once and then kept, so tiles do not jump about mid-lesson.
  const [choices] = useState(() => shuffled([right, ...question.others]))
  // With every wrong tile tried, only the right one is left, and it is pointed out.
  const tries = useTries<string>(choices.length - 1)
  /** The choice whose name is being said right now. */
  const [lit, setLit] = useState<string | null>(null)
  /** Counts the times the naming was started or given up on: an older run sees it has changed and stops. */
  const run = useRef(0)
  // The question is followed by every choice, named one by one, but only if it was heard to the end.
  const here = useAsk(dinosaur, question.ask, () => nameThem(choices))

  /** Names the given choices one by one, lighting each tile. Gives true when all were heard. */
  const nameThem = async (which: string[]): Promise<boolean> => {
    const mine = ++run.current
    for (const choice of which) {
      setLit(choice)
      const heard = await say(dinosaur, `word-${choice}`)
      if (!here.current || run.current !== mine) return false
      setLit(null)
      if (!heard) return false
      await new Promise((resolve) => window.setTimeout(resolve, GAP_MS))
      if (!here.current || run.current !== mine) return false
    }
    return true
  }

  /** The question again, then every choice. What the speaker button does. */
  const askAll = async (): Promise<void> => {
    run.current++
    setLit(null)
    if ((await say(dinosaur, question.ask)) && here.current) await nameThem(choices)
  }

  const pick = (choice: string): void => {
    if (tries.found) return
    run.current++
    setLit(null)
    if (choice === right) {
      tries.markFound()
      onRight()
      return
    }
    const last = tries.tryWrong(choice) >= choices.length - 1
    // Heard to the end: name the choices still in play. Cut short, he has tapped something else.
    const inPlay = choices.filter((other) => other !== choice && !tries.tried.includes(other))
    void answerWrong({ dinosaur, last, here, reask: () => nameThem(inPlay) })
  }

  return (
    <div className="choices rhyme">
      {/* The word being asked about is a round bubble well to the left, not a tile: it cannot be tapped. */}
      <div className="rhyme-word" data-word={word}>
        <img className="rhyme-word-picture" src={pictureOf(word)} alt="" draggable={false} />
      </div>
      <SpeakerButton disabled={locked} onClick={askAll} />
      {choices.map((choice, place) => {
        const isRight = choice === right
        return (
          <button
            key={choice}
            className={`card-shell tile picture tile-${place % 3} ${lit === choice ? 'lit' : ''} ${tries.stateOf(choice, isRight)}`}
            data-choice={choice}
            data-right={isRight ? 'true' : undefined}
            disabled={tries.isOut(choice, isRight)}
            onClick={() => pick(choice)}
          >
            <img className="tile-picture" src={pictureOf(choice)} alt="" draggable={false} />
            {isRight && tries.found && <StarBurst kind="tile" />}
          </button>
        )
      })}
    </div>
  )
}

export default defineLesson<Level, Question>({
  type: 'rhyme',
  questions: makeQuestions,
  Question: Rhyme
})
