import { useRef, useState } from 'react'
import { say, sound } from '../../voice'
import { answerWrong, useAsk } from '../feedback'
import { pictureOf } from '../pictures'
import { pickVaried, shuffled } from '../random'
import { SpeakerButton } from '../SpeakerButton'
import { StarBurst } from '../StarBurst'
import { defineLesson, type QuestionProps } from '../types'
import { useTries } from '../useTries'
import './style.css'

// "Sounds made by two letters": the dinosaur asks what letters make a sound, the recording of the
// sound is played, and the player picks the pair (written small, like "sh") among single letters or
// other pairs. Picture turns ask which word starts with the sound, and say each picture's word
// aloud, lighting its tile, so he never has to guess what a picture shows.
// The clips are ask, ask-picture, yes-<pair> and, for pictures, say-<word> and yes-<word>.

/** The recordings in content/sounds/ that these pairs play. */
type Pair = 'sh' | 'ch' | 'wh'

/** One level in dino.json. */
interface Level {
  /** Start with a letter-pair turn when introducing or reviewing the spellings. */
  pairs?: Pair[]
  /** Pictured words with a recorded name and a recorded right answer. */
  words: string[]
  /** Pictured distractors. Each has its own recorded name. */
  others: string[]
}

/** One question: the right tile, the wrong ones, and the recording to play. */
interface PairQuestion {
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

function letterQuestion(right: Pair, others: string[]): PairQuestion {
  return { kind: 'pair', right, others, ask: 'ask', yes: `yes-${right}`, sound: right }
}

function pictureQuestion(word: string, others: string[]): PairQuestion {
  return { kind: 'picture', right: word, others, ask: 'ask-picture', yes: `yes-${word}`, sound: startOf(word) }
}

/** Match a spelling, then recognize the same sound in two different spoken words. */
function pairQuestions(level: Level, count: number): PairQuestion[] {
  if (!level.pairs) {
    // The final review switches from hearing words to recognizing a spelling and back.
    // Each turn asks a different sound, with the other two sounds as distractors.
    const words = pickVaried(level.words, 3, startOf)
    return words.slice(0, count).map((word, turn) => {
      const pair = startOf(word)
      const foils = pickVaried(level.others.filter((other) => startOf(other) !== pair), 2, startOf)
      return turn === 1 ? letterQuestion(pair, foils.map(startOf)) : pictureQuestion(word, foils)
    })
  }

  const [right, ...otherPairs] = shuffled(level.pairs)
  if (!right || count === 0) return []
  const questions = [letterQuestion(right, otherPairs.length ? otherPairs : shuffled(SINGLES).slice(0, 2))]
  // With one focus sound, practice it in different words. With all three, cover the two
  // sounds left after the spelling question.
  const words = otherPairs.length ? level.words.filter((word) => startOf(word) !== right) : level.words
  for (const [turn, word] of pickVaried(words, count - 1, startOf).entries()) {
    // First choose between two pictures. Then add a competing digraph to the choices.
    const simple = shuffled(level.others.filter((other) => !/^(sh|ch|wh)/.test(other)))
    const others = simple.slice(0, 1)
    if (turn > 0) {
      const competing = level.others.filter((other) => /^(sh|ch|wh)/.test(other) && startOf(other) !== startOf(word))
      others.push(...shuffled(competing).slice(0, 1))
    }
    questions.push(pictureQuestion(word, others))
  }
  return questions
}

/** The quiet between one picture's word and the next, in milliseconds. */
const GAP_MS = 250

function PairSound({ dinosaur, question, locked, onRight }: QuestionProps<PairQuestion>) {
  const pictures = question.kind === 'picture'
  // The order is mixed up once and then kept, so tiles do not jump about mid-lesson.
  const [choices] = useState(() => shuffled([question.right, ...question.others]))
  // With every wrong tile tried, only the right one is left, and it is pointed out.
  const tries = useTries<string>(question.others.length)
  /** The picture whose word is being said right now. */
  const [lit, setLit] = useState<string | null>(null)
  /** Counts the times the words were started or given up on: an older run sees it has changed and stops. */
  const run = useRef(0)
  // `listen` is written below and only runs once the question is on screen, so it can be handed over here.
  const here = useAsk(dinosaur, question.ask, () => listen())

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

  const pick = (choice: string): void => {
    if (tries.found) return
    run.current++
    setLit(null)
    if (choice === question.right) {
      tries.markFound()
      onRight()
      return
    }
    const last = tries.tryWrong(choice) >= question.others.length
    void answerWrong({ dinosaur, last, here, reask: listen })
  }

  return (
    <div className="choices pair-sound">
      <SpeakerButton disabled={locked} onClick={listen} />
      {choices.map((choice, place) => {
        const isRight = choice === question.right
        return (
          <button
            key={choice}
            className={`card-shell tile tile-${place % 3} ${pictures ? 'picture' : 'letters'} ${lit === choice ? 'lit' : ''} ${tries.stateOf(choice, isRight)}`}
            data-choice={choice}
            data-right={isRight ? 'true' : undefined}
            disabled={tries.isOut(choice, isRight)}
            onClick={() => pick(choice)}
          >
            {pictures ? <img className="tile-picture" src={pictureOf(choice)} alt="" draggable={false} /> : choice}
            {isRight && tries.found && <StarBurst kind="tile" />}
          </button>
        )
      })}
    </div>
  )
}

export default defineLesson<Level, PairQuestion>({ type: 'pair-sound', questions: pairQuestions, Question: PairSound })
