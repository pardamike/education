import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { isFinished, lessonAnimals, unfinishedIds } from './animals'
import { HuntStrip } from './HuntStrip'
import { LEVELS } from './lessons/types'
import { MeetingCard } from './MeetingCard'
import { Egg, PlayerPicker } from './PlayerPicker'
import { COLOURS, freshProgress, loadPlayers, savePlayers, type Player } from './players'
import { Scoreboard } from './Scoreboard'
import { say } from './voice'
import { WinScreen } from './WinScreen'
import type { HuntView } from './world/Hunt'
import { World, type Meeting } from './world/World'

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef<World | null>(null)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  /** The meeting whose card was put away for the level celebration (by its `visit`), though the animal is still there. */
  const [closedVisit, setClosedVisit] = useState<number | null>(null)
  /** The letters of the ABC hunt going on, or null. */
  const [hunt, setHunt] = useState<HuntView | null>(null)
  /** True while a question (tiles, keyboard) is on screen. The scoreboard would sit over its controls, so it steps aside. */
  const [questionUp, setQuestionUp] = useState(false)
  /** True while the volcano show or the win party plays. */
  const [showing, setShowing] = useState(false)
  /** Everyone who has played on this computer. Null until the save file has been read. */
  const [players, setPlayers] = useState<Player[] | null>(null)
  /** Who is playing now. Nobody, while the player picker is up. */
  const [playingId, setPlayingId] = useState<string | null>(null)
  /** The animal the player has been told to visit next, pulsing on the scoreboard. */
  const [suggested, setSuggested] = useState<string | null>(null)
  /** Each animal's picture for the scoreboard, drawn by the world once it has loaded. Null until then. */
  const [portraits, setPortraits] = useState<Record<string, string> | null>(null)
  const playing = players?.find((player) => player.id === playingId) ?? null

  // The saving and the speaking happen long after the render that started them, so they read the latest from here.
  const playersRef = useRef<Player[] | null>(null)
  const playingIdRef = useRef<string | null>(null)
  const meetingRef = useRef<Meeting | null>(null)
  playingIdRef.current = playingId
  meetingRef.current = meeting
  /** True while a level celebration is going on, so it never starts twice. */
  const celebrating = useRef(false)

  const changePlayers = (changed: Player[]): void => {
    playersRef.current = changed
    setPlayers(changed)
    savePlayers(changed)
  }

  /** Changes the player who is playing, saves at once, and gives back the new version. */
  const edit = (change: (player: Player) => Player): Player | null => {
    const all = playersRef.current
    const current = all?.find((player) => player.id === playingIdRef.current)
    if (!all || !current) return null
    const changed = change(current)
    changePlayers(all.map((player) => (player === current ? changed : player)))
    return changed
  }

  const current = (): Player | null => playersRef.current?.find((player) => player.id === playingIdRef.current) ?? null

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
      .then(() => world.portraits())
      .then((pictures) => setPortraits(pictures))
    return () => world.dispose()
  }, [])

  useEffect(() => {
    void loadPlayers().then((loaded) => {
      playersRef.current = loaded
      setPlayers(loaded)
    })
  }, [])

  // The world waits while the picker or the win screen is up, and the little T. rex wears the colours of whoever is playing.
  const colour = playing?.colour
  const won = playing?.won ?? false
  useEffect(() => {
    if (colour && !won) worldRef.current?.play(COLOURS[colour])
    else worldRef.current?.pause()
  }, [playingId, colour, won])

  /** One more turn of an animal's lesson is done. */
  const saveTurn = (animal: string, done: number): void => {
    edit((player) => ({ ...player, turns: { ...player.turns, [animal]: Math.max(player.turns[animal] ?? 0, done) } }))
  }

  /** The level is finished: the celebration plays while the animal says what is happening, and then the level goes up. */
  const celebrate = async (speaker: string): Promise<void> => {
    const world = worldRef.current
    const player = current()
    if (!world || !player || celebrating.current) return
    celebrating.current = true
    try {
      // The card goes away first, so putting it away cannot cut off the line that follows.
      flushSync(() => setClosedVisit(meetingRef.current?.visit ?? null))
      setSuggested(null)
      if (player.level < LEVELS) {
        const next = player.level + 1
        await Promise.all([world.celebrateLevel(next), say(speaker, `level-${next}`)])
        edit((now) => ({ ...now, level: next, turns: {} }))
      } else {
        await Promise.all([world.celebrateWin(), say(speaker, 'won')])
        edit((now) => ({ ...now, won: true }))
      }
    } finally {
      celebrating.current = false
    }
  }

  /** The lesson is done, or was done before: send the player to the nearest animal not finished yet, or celebrate if there is none. */
  const sayNext = async (speaker: string): Promise<void> => {
    const player = current()
    if (!player || player.won) return
    const left = unfinishedIds(player)
    const target = left.length > 0 ? (worldRef.current?.nearest(left) ?? left[0]!) : null
    if (target) {
      setSuggested(target)
      await say(speaker, `visit-${target}`)
      return
    }
    setSuggested(null)
    if (await say(speaker, 'everyone')) await celebrate(speaker)
  }

  // The hunt reports long after the render that started it, so the world is handed the latest of these each time.
  useEffect(() => {
    const world = worldRef.current
    if (!world) return
    world.onHuntFound = (animal) => saveTurn(animal, (current()?.turns[animal] ?? 0) + 1)
    world.onHuntDone = (animal) => void sayNext(animal)
  })

  const playAgain = (): void => {
    setSuggested(null)
    edit((player) => ({ ...player, ...freshProgress() }))
  }

  return (
    <>
      <canvas ref={canvasRef} className="world" />
      {/* The key makes each meeting start afresh, even with the same dinosaur as last time. */}
      {playing && meeting && meeting.visit !== closedVisit && (
        <MeetingCard
          key={meeting.visit}
          meeting={meeting}
          playerId={playing.id}
          playerName={playing.name}
          level={playing.level}
          turns={playing.turns[meeting.id] ?? 0}
          onCheer={() => worldRef.current?.cheer()}
          onTurn={(done) => saveTurn(meeting.id, done)}
          onSayNext={sayNext}
          onQuestion={setQuestionUp}
          onHunt={(letters) => worldRef.current?.startHunt({ id: meeting.id, letters })}
        />
      )}
      {playing && hunt && <HuntStrip hunt={hunt} onStop={() => worldRef.current?.stopHunt()} />}
      {playing && !won && !questionUp && (
        <Scoreboard
          animals={lessonAnimals}
          finished={lessonAnimals.filter((animal) => isFinished(playing, animal)).map((animal) => animal.id)}
          suggested={suggested}
          level={playing.level}
          portraits={portraits}
          canAsk={() => !meeting && !hunt && !celebrating.current}
        />
      )}
      {playing && !meeting && !won && !showing && (
        <button className="whoami" aria-label="Change player" onClick={() => setPlayingId(null)}>
          <Egg colour={playing.colour} />
          <span>{playing.name}</span>
          <span>Level {playing.level}</span>
        </button>
      )}
      {playing && won && <WinScreen colour={playing.colour} onPlayAgain={playAgain} onChangePlayer={() => setPlayingId(null)} />}
      {players && !playing && <PlayerPicker players={players} onPick={setPlayingId} onChange={changePlayers} />}
    </>
  )
}
