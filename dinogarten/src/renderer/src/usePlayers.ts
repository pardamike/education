import { useEffect, useRef, useState } from 'react'
import { LEVELS } from './lessons/types'
import { freshProgress, loadPlayers, savePlayers, type Player } from './players'

// Everyone who plays on this computer, who is playing now, and the rules for how a player moves on:
// a turn is done, a hunt letter is found, a level is finished, the game is won, the player starts over.
// Every change is saved at once. Nothing here draws anything or knows about the world.
//
// The saving happens long after the render that asked for it, so the functions below read the latest
// from refs and never from what the render saw. A copy of them kept from an earlier render still works.

export function usePlayers() {
  /** Everyone who has played on this computer. Null until the save file has been read. */
  const [players, setPlayers] = useState<Player[] | null>(null)
  /** Who is playing now. Nobody, while the player picker is up. */
  const [playingId, setPlayingId] = useState<string | null>(null)
  const playersRef = useRef<Player[] | null>(null)
  const playingIdRef = useRef<string | null>(null)

  useEffect(() => {
    void loadPlayers().then((loaded) => {
      playersRef.current = loaded
      setPlayers(loaded)
    })
  }, [])

  /** Picks who is playing, or nobody (back to the picker). */
  const pick = (id: string | null): void => {
    playingIdRef.current = id
    setPlayingId(id)
  }

  /** Replaces the whole list (a player added or removed) and saves it. */
  const changePlayers = (changed: Player[]): void => {
    playersRef.current = changed
    setPlayers(changed)
    savePlayers(changed)
  }

  /** The player who is playing now, as last saved. Read it when you need the truth, not what the screen shows. */
  const current = (): Player | null => playersRef.current?.find((player) => player.id === playingIdRef.current) ?? null

  /** Changes one player, by id, and saves at once. A change started for one player never lands on another. */
  const edit = (id: string, change: (player: Player) => Player): void => {
    const all = playersRef.current
    const found = all?.find((player) => player.id === id)
    if (!all || !found) return
    changePlayers(all.map((player) => (player === found ? change(found) : player)))
  }

  /** One more turn of an animal's lesson is done: `done` turns in all. Never goes backwards. */
  const saveTurn = (animal: string, done: number): void => {
    const id = playingIdRef.current
    if (id) edit(id, (player) => ({ ...player, turns: { ...player.turns, [animal]: Math.max(player.turns[animal] ?? 0, done) } }))
  }

  /** The ABC hunt found one more letter: that is one more turn for the animal that hid them. */
  const foundLetter = (animal: string): void => saveTurn(animal, (current()?.turns[animal] ?? 0) + 1)

  /**
   * Every animal is finished: saves what comes next, at once, before any show is played, so quitting
   * during the show comes back to the new level (empty turns), or to the win, and not to a level
   * that is finished with nothing to show for it. Gives the number of the level that begins,
   * 'won' after the last level, or null if there is no such player.
   */
  const finishLevel = (id: string): number | 'won' | null => {
    const player = playersRef.current?.find((other) => other.id === id)
    if (!player) return null
    if (player.level >= LEVELS) {
      edit(id, (now) => ({ ...now, won: true }))
      return 'won'
    }
    const next = player.level + 1
    edit(id, (now) => ({ ...now, level: next, turns: {} }))
    return next
  }

  /** The player who has won starts over from level 1. */
  const playAgain = (): void => {
    const id = playingIdRef.current
    if (id) edit(id, (player) => ({ ...player, ...freshProgress() }))
  }

  const playing = players?.find((player) => player.id === playingId) ?? null
  return { players, playing, pick, changePlayers, current, saveTurn, foundLetter, finishLevel, playAgain }
}
