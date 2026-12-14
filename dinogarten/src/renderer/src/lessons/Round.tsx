import { Icon } from '../Icon'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLeave } from '../leave'
import { hush, say } from '../voice'
import { lessonKind } from './index'
import { TURNS, type Lesson, type LessonContext } from './types'
import './Round.css'

// A card lesson: its turns come one after the other, with three dots to show how far he has got. It
// can start part of the way through, at the turn saved last time. The questions are made fresh each time.
// Nothing here names a particular lesson: the kind comes from the registry (lessons/index.ts).

/** How long to wait after the "yes!" before the next question, in milliseconds. */
const PAUSE_MS = 600

/** Holds what is asked now. When the next question replaces it, the old one fades out as the new one pops in. */
function Slot({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  useLeave(root)
  return <div ref={root}>{children}</div>
}

export function Round({
  dinosaur,
  lesson,
  level,
  startTurn,
  context,
  nextVisit,
  onCheer,
  onTurn,
  onDone
}: {
  /** The dinosaur asking, by its folder name. Its voice says the lines. */
  dinosaur: string
  lesson: Lesson
  /** The game level, 1 to 5: it plays `lesson.levels[level - 1]`. Read once, when the round starts. */
  level: number
  /** How many turns are already done, saved from last time. Read once, when the round starts. */
  startTurn: number
  context: LessonContext
  /** Optional portrait button linking a completed round to the next animal. */
  nextVisit?: ReactNode
  /** Called on every right answer: both dinosaurs jump for joy. */
  onCheer: () => void
  /** Called at once on every right answer, with how many turns are now done. This is what gets saved. */
  onTurn: (done: number) => void
  /** Called after the last turn, once the dinosaur has said it is done. */
  onDone: () => void
}) {
  const [questions] = useState(() => {
    const kind = lessonKind(lesson.type)
    const options = lesson.levels[level - 1]
    if (!kind || options === undefined) {
      console.error(`Cannot play level ${level} of lesson "${lesson.type}": ${kind ? 'that level is missing' : 'no folder in lessons/ has that type'}`)
      return []
    }
    const wanted = Math.max(0, TURNS - startTurn)
    let made = kind.questions(options, wanted, context)
    // A level with too few things to ask about must not leave the lesson stuck: ask some again.
    while (made.length > 0 && made.length < wanted) made = [...made, ...kind.questions(options, wanted - made.length, context)]
    return made.slice(0, wanted)
  })
  const Question = lessonKind(lesson.type)?.Question
  /** Which of the questions is being asked now. */
  const [current, setCurrent] = useState(0)
  /** True from the right answer until the next question appears: the speaker is switched off. */
  const [celebrating, setCelebrating] = useState(false)
  const [finished, setFinished] = useState(false)
  /** False once he has walked away: nothing more may be said, and nothing may move on. */
  const here = useRef(true)
  const timer = useRef(0)
  const latest = useRef({ onDone })
  latest.current = { onDone }

  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (!finished) return
    void say(dinosaur, 'done').then((heard) => {
      if (heard && here.current) latest.current.onDone()
    })
    return hush
  }, [finished, dinosaur])

  const right = async (yes: string): Promise<void> => {
    setCelebrating(true)
    onCheer()
    // Saved at once, before anything is said: leaving now must not lose this turn.
    onTurn(startTurn + current + 1)
    await say(dinosaur, yes)
    if (!here.current) return
    // A short rest after the "yes!", then on to the next question.
    timer.current = window.setTimeout(() => {
      setCelebrating(false)
      if (current + 1 < questions.length) setCurrent(current + 1)
      else setFinished(true)
    }, PAUSE_MS)
  }

  const question = questions[current]
  if (!Question || !question) return null
  return (
    <div className="lesson">
      <div className="dots" aria-hidden="true">
        {Array.from({ length: TURNS }, (_, dot) => (
          <span key={dot} className={`dot ${dot < startTurn + current + (celebrating || finished ? 1 : 0) ? 'filled' : ''}`} />
        ))}
      </div>
      {finished ? (
        <Slot key="done">
          <div className={nextVisit ? 'choices with-next' : 'choices'}>
            {nextVisit}
            <span className="big-star"><Icon name="star" /></span>
          </div>
        </Slot>
      ) : (
        <Slot key={current}>
          <Question dinosaur={dinosaur} question={question} finalTurn={current + 1 === questions.length} locked={celebrating} onRight={() => void right(question.yes)} />
        </Slot>
      )}
    </div>
  )
}
