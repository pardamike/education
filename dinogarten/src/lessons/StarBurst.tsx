import { Icon } from '../Icon'
import './StarBurst.css'

// The stars that fly off whatever was found. Put it inside the found button or slot, which is
// positioned by its own style, and it plays once when it appears.
// A lesson uses it as: {isRight && found && <StarBurst kind="tile" />}

/** Where each star flies to: [across, up], in tile widths, key widths or slot widths. */
const FLIGHTS = {
  tile: [
    [-0.9, -0.9],
    [-0.4, -1.3],
    [0.1, -1.1],
    [0.6, -1.35],
    [1, -0.85]
  ],
  key: [
    [-1.4, -1.4],
    [-0.5, -2],
    [0.3, -1.7],
    [1.1, -2.1],
    [1.7, -1.3]
  ],
  slot: [
    [-1, -1.6],
    [0, -2],
    [1, -1.6],
    [1.8, -1.2]
  ]
} as const

/** How long between one star setting off and the next, in milliseconds. */
const STAGGER_MS = 70

/** The class a kind of burst has besides `star`, for its own size in the style sheet. */
const EXTRA_CLASS = { tile: '', key: ' key-star', slot: ' slot-star' } as const

/**
 * `tile`: five stars off a tile or a bubble. `key`: five off a key. `slot`: one star off typed
 * slot number `place`, so a whole word sends up a different star from each slot.
 */
export function StarBurst({ kind, place = 0 }: { kind: 'tile' | 'key' | 'slot'; place?: number }) {
  const flights = FLIGHTS[kind]
  // A slot sends up only its own star, set off after the slots before it; the others send them all.
  const shown = kind === 'slot' ? [flights[place % flights.length]!] : flights
  const firstDelay = kind === 'slot' ? place * STAGGER_MS : 0
  return (
    <>
      {shown.map(([across, up], i) => (
        <span
          key={i}
          className={`star${EXTRA_CLASS[kind]}`}
          style={{ '--across': across, '--up': up, animationDelay: `${firstDelay + i * STAGGER_MS}ms` } as React.CSSProperties}
        >
          <Icon name="star" />
        </span>
      ))}
    </>
  )
}
