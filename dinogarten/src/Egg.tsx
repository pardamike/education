import type { CSSProperties } from 'react'
import { COLOURS, type ColourName } from './players'
import './Egg.css'

/** An egg in one of the player colours. The picker, the "who am I" button and the win screen all show one. */
export function Egg({ colour }: { colour: ColourName }) {
  const { body, belly } = COLOURS[colour]
  return <span className="egg" style={{ '--shell': body, '--speckle': belly } as CSSProperties} />
}
