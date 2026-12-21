import { Icon } from './Icon'
import { useRef } from 'react'
import { Egg } from './Egg'
import { useLeave } from './leave'
import type { ColourName } from './players'
import './WinScreen.css'

// Stays up over the world once a player has finished level 5. It needs no reading: a big trophy, a
// green play button to start over, and the player's own egg to go back to the picker.

export function WinScreen({ colour, onPlayAgain, onChangePlayer }: { colour: ColourName; onPlayAgain: () => void; onChangePlayer: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  useLeave(root)
  return (
    <div ref={root} className="win">
      <div className="win-trophy" aria-label="You win!">
        <Icon name="trophy" />
      </div>
      <div className="win-title">You win!</div>
      <div className="win-buttons">
        <button className="play-again" aria-label="Play again" onClick={onPlayAgain}>
          ▶
        </button>
        <button className="win-players" aria-label="Change player" onClick={onChangePlayer}>
          <Egg colour={colour} />
        </button>
      </div>
    </div>
  )
}
