import { useRef } from 'react'
import { Egg } from './Egg'
import { useLeave } from './leave'
import type { Player } from './players'
import './WhoAmI.css'

// The little button in the corner with the player's egg, name and level. Pressing it goes back to the picker.

export function WhoAmI({ player, onPress }: { player: Player; onPress: () => void }) {
  const root = useRef<HTMLButtonElement>(null)
  useLeave(root, 0.92)
  return (
    <button ref={root} className="whoami" aria-label="Change player" onClick={onPress}>
      <Egg colour={player.colour} />
      <span>{player.name}</span>
      <span>Level {player.level}</span>
    </button>
  )
}
