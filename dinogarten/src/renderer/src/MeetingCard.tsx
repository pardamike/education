import { Icon } from './Icon'
import { useEffect, useRef, useState } from 'react'
import { HUNT, huntLetters, turnsNeeded } from './animals'
import { useLeave } from './leave'
import { Round } from './lessons/Round'
import { TURNS } from './lessons/types'
import { hush, say } from './voice'
import type { PageLayout } from './world/CameraRig'
import type { Meeting } from './world/World'
import './MeetingCard.css'

// What appears on screen when the little T. rex walks up to a dinosaur. The first time a player meets
// a dinosaur, it says hello, says its name slowly, says what it eats, and then, if it has one, gives
// its lesson, from the turn the player had got to. Meeting a dinosaur with a lesson again, it says
// "back" and gets on with the lesson. A dinosaur whose lesson is finished says so, and sends the
// player to the nearest animal that is not. Everything is spoken, because the player cannot read yet.
// The words on screen are there for him to look at and for a grown-up to read along.

const food = (diet: string) => diet === 'meat' || diet === 'fish' ? diet : 'plants'

type Step = 'hello' | 'name' | 'eats' | 'lesson'

/** Who has heard whom introduce themselves in full since the game was opened ("player/dinosaur"). Not saved. */
const met = new Set<string>()

export function MeetingCard({
  meeting,
  playerId,
  playerName,
  roundSeed,
  level,
  turns,
  nextVisit,
  onCheer,
  onTurn,
  onSayNext,
  onHunt,
  onQuestion,
  onLayout
}: {
  meeting: Meeting
  /** Who is playing, to remember which dinosaurs they have met, and what the lesson may call them. */
  playerId: string
  playerName: string
  roundSeed: string
  /** The game level, 1 to 5: the lesson is played at this level. */
  level: number
  /** How many turns of this dinosaur's lesson are done at this level. */
  turns: number
  /** Offered once this animal has suggested the next visit. */
  nextVisit?: React.ReactNode
  /** A right answer: both dinosaurs jump for joy. */
  onCheer: () => void
  /** A turn was answered right: how many turns are now done. Saved at once. */
  onTurn: (done: number) => void
  /** The dinosaur has said its piece about the lesson: say where to go next, or start the level celebration. Waits until it is said. */
  onSayNext: (speaker: string) => Promise<void>
  /** The dinosaur has called the player to an ABC hunt for the letters not yet found, and the meeting is over. */
  onHunt: (letters: string) => void
  /** True while a question is on screen, false when it is over or the card goes away. */
  onQuestion: (showing: boolean) => void
  /** Where the name card and the lesson sit on the screen (fractions of the window), for the camera to keep the faces clear of them. */
  onLayout: (layout: PageLayout) => void
}) {
  const [step, setStep] = useState<Step>('hello')
  // Goes up each time the speaker button is pressed, which starts the introduction again.
  const [replays, setReplays] = useState(0)
  // The hunt and the end of a lesson happen long after the render that started them, so they read the latest from here.
  const latest = useRef({ level, turns, onHunt, onSayNext, onLayout })
  latest.current = { level, turns, onHunt, onSayNext, onLayout }
  const { lesson } = meeting
  const finished = lesson !== undefined && turns >= turnsNeeded(lesson, level)
  // Where this meeting's lesson starts: the turns saved when the meeting began. Turns done during it do not move it,
  // and a lesson finished during it stays on screen until the player walks off.
  const [startTurn] = useState(turns)
  const [startedFinished] = useState(finished)
  /** True once the last turn is done and the dinosaur has said so: the question is over. */
  const [over, setOver] = useState(false)

  useEffect(() => {
    const key = `${playerId}/${meeting.id}`
    // An ABC hunt is not played on the card: the dinosaur calls the player to follow, and the card goes away.
    const startHunt = async (): Promise<void> => {
      if (lesson?.type !== HUNT) return
      if (!(await say(meeting.id, 'follow'))) return
      const { level: now, turns: found, onHunt: start } = latest.current
      // Only the letters not found yet: the ones found before are saved.
      start(huntLetters(lesson, now).slice(found))
    }
    const introduce = async (): Promise<void> => {
      // Met before, and there is a lesson to get on with: a quick hello and the whole card at once.
      if (lesson && met.has(key)) {
        if (finished) {
          setStep('lesson')
          if (await say(meeting.id, 'finished')) await latest.current.onSayNext(meeting.id)
          return
        }
        setStep('eats')
        if (!(await say(meeting.id, 'back'))) return
        setStep('lesson')
        await startHunt()
        return
      }
      for (const line of ['hello', 'name', 'eats'] as const) {
        setStep(line)
        // Cut short, he has walked off or asked to hear it all again: either way this telling is over.
        if (!(await say(meeting.id, line))) return
      }
      met.add(key)
      setStep('lesson')
      if (finished) {
        if (await say(meeting.id, 'finished')) await latest.current.onSayNext(meeting.id)
        return
      }
      await startHunt()
    }
    void introduce()
    return hush
  }, [meeting.id, lesson, playerId, replays])

  const round = step === 'lesson' && lesson && lesson.type !== HUNT && !startedFinished ? lesson : undefined
  // The scoreboard is hidden from the moment the question appears until the lesson is over or he walks away.
  const questionUp = round !== undefined && !over
  useEffect(() => {
    onQuestion(questionUp)
    return () => onQuestion(false)
  }, [questionUp])

  // The camera needs to know where the name card and the lesson are. They grow and move (the card pops in,
  // a lesson is taller than another), and the window can be resized, so look every frame and tell the world
  // only when something changed.
  const root = useRef<HTMLDivElement>(null)
  // When the player walks away or the lesson ends, the card and the lesson fade out instead of vanishing.
  useLeave(root)
  useEffect(() => {
    let frame = 0
    let last = ''
    const look = (): void => {
      const card = root.current?.querySelector('.card')?.getBoundingClientRect()
      const lesson = root.current?.querySelector('.lesson')?.getBoundingClientRect()
      const layout: PageLayout = {
        cardLeft: card && card.width > 0 ? card.left / window.innerWidth : null,
        cardBottom: card && card.width > 0 ? card.bottom / window.innerHeight : null,
        lessonTop: lesson ? lesson.top / window.innerHeight : null
      }
      const key = JSON.stringify(layout)
      if (key !== last) {
        last = key
        latest.current.onLayout(layout)
      }
      frame = requestAnimationFrame(look)
    }
    look()
    return () => {
      cancelAnimationFrame(frame)
      latest.current.onLayout({ cardLeft: null, cardBottom: null, lessonTop: null })
    }
  }, [])

  return (
    <div className="meeting" ref={root}>
      <div className={round ? 'card compact' : 'card'}>
        <div className="name">
          <span className="first-letter">{meeting.name.slice(0, 1)}</span>
          {meeting.name.slice(1)}
        </div>
        {!round && step !== 'hello' && <div className="say-it">{meeting.sayIt}</div>}
        {!round && (step === 'eats' || step === 'lesson') && (
          <div className="eats">
            <span className="food"><Icon name={food(meeting.eats)} /></span> {meeting.eats}
          </div>
        )}
      </div>

      {round ? (
        <Round
          dinosaur={meeting.id}
          lesson={round}
          level={level}
          startTurn={Math.min(startTurn, TURNS)}
          context={{ playerName, roundSeed }}
          nextVisit={over ? nextVisit : undefined}
          onCheer={onCheer}
          onTurn={onTurn}
          onDone={() => {
            setOver(true)
            void latest.current.onSayNext(meeting.id)
          }}
        />
      ) : (
        <div className="choices">
          {nextVisit}
          <button className="again" aria-label="Hear it again" onClick={() => setReplays((count) => count + 1)}>
            <Icon name="speaker" />
          </button>
        </div>
      )}
    </div>
  )
}
