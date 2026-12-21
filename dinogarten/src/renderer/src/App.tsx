import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { finishedIds, lessonAnimals, unfinishedIds } from './animals'
import { ErrorBoundary } from './ErrorBoundary'
import { HuntStrip } from './HuntStrip'
import { MeetingCard } from './MeetingCard'
import { PlayerPicker } from './PlayerPicker'
import { COLOURS, type Player } from './players'
import { Scoreboard } from './Scoreboard'
import { usePlayers } from './usePlayers'
import { say } from './voice'
import { WhoAmI } from './WhoAmI'
import { WinScreen } from './WinScreen'
import type { HuntView } from './world/Hunt'
import { World, type Meeting } from './world/World'

// The wiring between the world (the 3D scene) and the screens on top of it. The rules for how a player
// moves on (turns, levels, winning) are in usePlayers.ts; the dinosaurs' lessons are in lessons/.

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef<World | null>(null)
  const { players, playing, pick, changePlayers, current, saveTurn, foundLetter, finishLevel, playAgain } = usePlayers()
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  /** The meeting whose card was put away (for the level celebration, or because its lesson failed), though the animal is still there. */
  const [closedVisit, setClosedVisit] = useState<number | null>(null)
  /** The letters of the ABC hunt going on, or null. */
  const [hunt, setHunt] = useState<HuntView | null>(null)
  /** True while a question (tiles, keyboard) is on screen. The scoreboard would sit over its controls, so it steps aside. */
  const [questionUp, setQuestionUp] = useState(false)
  /** True while the volcano show or the win party plays. */
  const [showing, setShowing] = useState(false)
  /** The animal the player has been told to visit next, pulsing on the scoreboard. */
  const [suggested, setSuggested] = useState<string | null>(null)
  /** Each animal's picture for the scoreboard, drawn by the world once it has loaded. Null until then. */
  const [portraits, setPortraits] = useState<Record<string, string> | null>(null)
  /** True once the world has loaded, so it can say which animal is nearest. */
  const [worldReady, setWorldReady] = useState(false)
  const [loadError, setLoadError] = useState<Error | null>(null)
  /**
   * The player as they were when the level was finished, while the show plays. The new level is saved before
   * the show starts, but the screen keeps the old level and its ticks until the show is over.
   */
  const [held, setHeld] = useState<Player | null>(null)
  const shown = held && held.id === playing?.id ? held : playing

  // The speaking happens long after the render that started it, so it reads the latest from here.
  const meetingRef = useRef<Meeting | null>(null)
  meetingRef.current = meeting
  /** True while a level celebration is going on, so it never starts twice. */
  const celebrating = useRef(false)
  /** The visit of the meeting that last sent the player somewhere ("go and visit X"), so that suggestion outlives the meeting. */
  const [sentDuring, setSentDuring] = useState<number | null>(null)
  /** The visit of the latest meeting, kept after it ends so the end can be told from a lesson that sent him on. */
  const lastVisit = useRef<number | null>(null)
  if (meeting) lastVisit.current = meeting.visit
  const suggestedRef = useRef<string | null>(null)
  suggestedRef.current = suggested

  useEffect(() => {
    const world = new World(canvasRef.current!)
    world.onMeeting = setMeeting
    world.onHunt = setHunt
    world.onShow = setShowing
    // For checks from outside: where the player has got to.
    Object.assign(window.dinogarten!, {
      progress: () => {
        const player = current()
        return player ? { level: player.level, turns: player.turns, won: player.won } : null
      }
    })
    worldRef.current = world
    void world
      .load()
      .then(() => setWorldReady(true))
      .then(() => world.portraits())
      .then((pictures) => setPortraits(pictures))
      .catch((error) => setLoadError(new Error('Could not load the world', { cause: error })))
    return () => world.dispose()
  }, [])

  // The world waits while the picker or the win screen is up, and the little T. rex wears the colours of whoever is playing.
  const colour = shown?.colour
  const won = shown?.won ?? false
  useEffect(() => {
    if (colour && !won) worldRef.current?.play(COLOURS[colour])
    else worldRef.current?.pause()
  }, [shown?.id, colour, won])

  // There is always one picture pulsing while the player is free to walk and an animal is left: the one a
  // finished animal sent him to, or else the nearest. It is chosen again when a level starts, when the player
  // changes and when a meeting ends (unless that meeting is the one that just sent him on), so a child who
  // has wandered off is pointed at what is near him now.
  const levelNow = shown?.level
  useEffect(() => {
    const player = current()
    const world = worldRef.current
    if (!player || !world || !worldReady || player.won) return
    const left = unfinishedIds(player)
    const kept = sentDuring !== null && sentDuring === lastVisit.current && !meeting
    if (kept && suggestedRef.current && left.includes(suggestedRef.current)) return
    setSuggested(left.length > 0 ? (world.nearest(left) ?? left[0]!) : null)
  }, [meeting === null, shown?.id, levelNow, won, worldReady])

  /** The level is finished: it is saved at once, then the celebration plays while the animal says what is happening. */
  const celebrate = async (speaker: string): Promise<void> => {
    const world = worldRef.current
    const player = current()
    if (!world || !player || celebrating.current) return
    celebrating.current = true
    try {
      // The card goes away first, so putting it away cannot cut off the line that follows.
      flushSync(() => {
        setClosedVisit(meetingRef.current?.visit ?? null)
        setHeld(player)
      })
      setSuggested(null)
      const next = finishLevel(player.id)
      if (next === null) return
      await Promise.all(
        next === 'won' ? [world.celebrateWin(), say(speaker, 'won')] : [world.celebrateLevel(next), say(speaker, `level-${next}`)]
      )
    } finally {
      celebrating.current = false
      setHeld(null)
    }
  }

  /** The lesson is done, or was done before: send the player to the nearest animal not finished yet, or celebrate if there is none. */
  const sayNext = async (speaker: string): Promise<void> => {
    const player = current()
    if (!player || player.won) return
    const left = unfinishedIds(player)
    const target = left.length > 0 ? (worldRef.current?.nearest(left) ?? left[0]!) : null
    if (target) {
      setSentDuring(meetingRef.current?.visit ?? null)
      setSuggested(target)
      await say(speaker, `visit-${target}`)
      return
    }
    setSuggested(null)
    if (await say(speaker, 'everyone')) await celebrate(speaker)
  }

  /** A lesson threw while it was drawn: its card is put away, and the player can walk on and meet the others. */
  const lessonFailed = (failed: Meeting, error: unknown): void => {
    console.error(`The lesson of ${failed.id} failed, so its card was closed:`, error)
    setClosedVisit(failed.visit)
    setQuestionUp(false)
  }

  // The hunt reports long after the render that started it. These only read what is kept in refs, so once is enough.
  useEffect(() => {
    const world = worldRef.current
    if (!world) return
    world.onHuntFound = foundLetter
    world.onHuntDone = (animal) => void sayNext(animal)
  }, [])

  /** A picture on the scoreboard was tapped: the player is taken to that animal, and it says its name on the way. */
  const visit = (id: string): void => {
    // Let the previous lesson unmount and stop its voice before starting the new name.
    flushSync(() => worldRef.current?.walkToAnimal(id))
    void say(id, 'name')
  }

  const nextAnimal = meeting && meeting.visit === sentDuring && suggested
    ? lessonAnimals.find((animal) => animal.id === suggested)
    : null
  useEffect(() => {
    worldRef.current?.suggest(!meeting && !hunt && !showing && shown && !won ? suggested : null)
  }, [meeting, hunt, showing, shown, won, suggested, worldReady])

  const startOver = (): void => {
    setSuggested(null)
    playAgain()
  }

  if (loadError) throw loadError
  return (
    <>
      <canvas ref={canvasRef} className="world" />
      {/* The key makes each meeting start afresh, even with the same dinosaur as last time. */}
      {shown && meeting && meeting.visit !== closedVisit && (
        <ErrorBoundary key={meeting.visit} onError={(error) => lessonFailed(meeting, error)}>
          <MeetingCard
            meeting={meeting}
            playerId={shown.id}
            playerName={shown.name}
            roundSeed={shown.roundSeed}
            level={shown.level}
            turns={shown.turns[meeting.id] ?? 0}
            nextVisit={nextAnimal && portraits?.[nextAnimal.id] && (
              <button className="next-visit" aria-label={'Visit ' + nextAnimal.name} onClick={() => visit(nextAnimal.id)}>
                <img src={portraits[nextAnimal.id]} alt="" draggable={false} />
                <svg aria-hidden="true" viewBox="0 0 40 40"><path fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" d="M7 20h25M22 9l11 11-11 11" /></svg>
              </button>
            )}
            onCheer={() => worldRef.current?.cheer()}
            onTurn={(done) => saveTurn(meeting.id, done)}
            onSayNext={sayNext}
            onQuestion={setQuestionUp}
            onLayout={(layout) => worldRef.current?.setPageLayout(layout)}
            onHunt={(letters) => worldRef.current?.startHunt({ id: meeting.id, letters })}
          />
        </ErrorBoundary>
      )}
      {shown && hunt && <HuntStrip hunt={hunt} onStop={() => worldRef.current?.stopHunt()} />}
      {shown && !won && !questionUp && (
        <Scoreboard
          animals={lessonAnimals}
          finished={finishedIds(shown)}
          suggested={suggested}
          level={shown.level}
          portraits={portraits}
          canAsk={() => (!meeting || !!nextAnimal) && !hunt && !celebrating.current && !showing}
          onVisit={visit}
        />
      )}
      {shown && !meeting && !won && !showing && (
        <WhoAmI player={shown} onPress={() => pick(null)} />
      )}
      {shown && won && <WinScreen colour={shown.colour} onPlayAgain={startOver} onChangePlayer={() => pick(null)} />}
      {players && !playing && <PlayerPicker players={players} onPick={pick} onChange={changePlayers} />}
    </>
  )
}
