import { warn } from '../web/status'
import { LEVELS } from './lessons/types'

// Everyone who plays in this browser, and how far each has got.

/** The colours a player can be. The little T. rex wears them, and so does the player's egg on the picker. */
export const COLOURS = {
  green: { body: '#36b87b', belly: '#c9ea8f' },
  blue: { body: '#3f9fe6', belly: '#c4e4fb' },
  purple: { body: '#9a70e2', belly: '#e0d3f9' },
  pink: { body: '#ee6fa8', belly: '#fcd3e3' },
  orange: { body: '#f08b3c', belly: '#fcdcb0' },
  yellow: { body: '#e6ba2c', belly: '#fbf1b6' }
} as const

export type ColourName = keyof typeof COLOURS

export interface Player {
  id: string
  name: string
  colour: ColourName
  /** Keeps unfinished rounds stable across visits and restarts. Renewed on Play Again. */
  roundSeed: string
  /** The game level, 1 to 5. Every animal's lesson is played at this level. */
  level: number
  /** For each animal, by folder name, how many turns of its lesson are done at this level. Emptied when the level goes up. */
  turns: Record<string, number>
  /** True once level 5 was finished. */
  won: boolean
}

/** A player who has not played yet. */
export function freshProgress(): Pick<Player, 'level' | 'turns' | 'won' | 'roundSeed'> {
  return { level: 1, turns: {}, won: false, roundSeed: crypto.randomUUID() }
}

/** Reads the turns of a saved player: whole numbers above 0, by animal. Anything else is dropped. */
function loadTurns(saved: unknown): Record<string, number> {
  const turns: Record<string, number> = {}
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    for (const [animal, count] of Object.entries(saved)) {
      if (typeof count === 'number' && count > 0) turns[animal] = Math.floor(count)
    }
  }
  return turns
}

// Never overwrite an unreadable save or replace another window's changes.
const storageKey = 'dinogarten.players.v1'
let lastRead: string | null | undefined

export function loadPlayers(): Player[] {
  lastRead = undefined
  let saved: { players: Array<Partial<Omit<Player, 'turns'>> & { turns?: unknown }> }
  try {
    const value = localStorage.getItem(storageKey)
    saved = value === null ? { players: [] } : JSON.parse(value)
    if (!Array.isArray(saved?.players)) throw new Error('Invalid players')
    lastRead = value
  } catch {
    warn('saves', 'Saved players are unavailable. Progress won’t be saved in this session.')
    return []
  }
  return saved.players
    .filter((player) => typeof player?.name === 'string')
    .map((player, place) => ({
      id: typeof player.id === 'string' ? player.id : `player-${place}`,
      roundSeed: typeof player.roundSeed === 'string' ? player.roundSeed : player.id ?? `player-${place}`,
      name: player.name!,
      colour: player.colour && player.colour in COLOURS ? player.colour : 'green',
      level: typeof player.level === 'number' && Number.isFinite(player.level) ? Math.min(LEVELS, Math.max(1, Math.floor(player.level))) : 1,
      turns: loadTurns(player.turns),
      won: player.won === true
    }))
}

export function savePlayers(players: Player[]): void {
  if (lastRead === undefined) return
  try {
    if (lastRead !== localStorage.getItem(storageKey)) {
      warn('saves', 'Players changed in another window. Reopen the game to save progress.')
      return
    }
    const value = JSON.stringify({ players })
    localStorage.setItem(storageKey, value)
    lastRead = value
    warn('saves', '')
  } catch {
    warn('saves', 'Progress could not be saved. Check your browser’s storage settings.')
  }
}
