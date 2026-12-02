import { useEffect, useRef, useState } from 'react'
import { HuntStrip } from './HuntStrip'
import { MeetingCard } from './MeetingCard'
import { Egg, PlayerPicker } from './PlayerPicker'
import { COLOURS, loadPlayers, savePlayers, totalStars, type Player } from './players'
import type { HuntView } from './world/Hunt'
import { World, type Meeting } from './world/World'

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef<World | null>(null)
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  /** The letters of the ABC hunt going on, or null. */
  const [hunt, setHunt] = useState<HuntView | null>(null)
  /** Everyone who has played on this computer. Null until the save file has been read. */
  const [players, setPlayers] = useState<Player[] | null>(null)
  /** Who is playing now. Nobody, while the player picker is up. */
  const [playingId, setPlayingId] = useState<string | null>(null)
  const playing = players?.find((player) => player.id === playingId) ?? null

  useEffect(() => {
    const world = new World(canvasRef.current!)
    world.onMeeting = setMeeting
    world.onHunt = setHunt
    worldRef.current = world
    void world.load()
    return () => world.dispose()
  }, [])

  useEffect(() => {
    void loadPlayers().then(setPlayers)
  }, [])

  // The world waits while the picker is up, and the little T. rex wears the colours of whoever is playing.
  const colour = playing?.colour
  useEffect(() => {
    if (colour) worldRef.current?.play(COLOURS[colour])
    else worldRef.current?.pause()
  }, [playingId, colour])

  const changePlayers = (changed: Player[]): void => {
    setPlayers(changed)
    savePlayers(changed)
  }

  /** A round was finished: the player keeps one more star for that dinosaur, up to one for each of its levels. */
  const finishRound = (dinosaur: string, levels: number): void => {
    if (!players || !playing) return
    const stars = Math.min((playing.stars[dinosaur] ?? 0) + 1, levels)
    changePlayers(players.map((player) => (player === playing ? { ...player, stars: { ...player.stars, [dinosaur]: stars } } : player)))
  }

  // The hunt ends long after the render that started it, so the world is handed the latest of this each time.
  useEffect(() => {
    if (worldRef.current) worldRef.current.onHuntDone = finishRound
  })

  return (
    <>
      <canvas ref={canvasRef} className="world" />
      {/* The key makes each meeting start afresh, even with the same dinosaur as last time. */}
      {playing && meeting && (
        <MeetingCard
          key={meeting.visit}
          meeting={meeting}
          playerId={playing.id}
          stars={playing.stars[meeting.id] ?? 0}
          onCheer={() => worldRef.current?.cheer()}
          onRoundDone={() => finishRound(meeting.id, meeting.lesson?.levels.length ?? 0)}
          onHunt={(letters, levels) => worldRef.current?.startHunt({ id: meeting.id, letters, levels })}
        />
      )}
      {playing && hunt && <HuntStrip hunt={hunt} onStop={() => worldRef.current?.stopHunt()} />}
      {playing && !meeting && (
        <button className="whoami" aria-label="Change player" onClick={() => setPlayingId(null)}>
          <Egg colour={playing.colour} />
          <span>{playing.name}</span>
          {totalStars(playing) > 0 && <span>⭐ {totalStars(playing)}</span>}
        </button>
      )}
      {players && !playing && <PlayerPicker players={players} onPick={setPlayingId} onChange={changePlayers} />}
    </>
  )
}
