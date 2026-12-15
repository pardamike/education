import { LEVELS } from './lessons/types'

// Everyone who plays on this computer, and how far each has got. It is all kept in one small
// file, which the main process reads and writes for us (see src/main/index.ts for where it lives).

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

declare global {
  interface Window {
    /** Set up by src/preload/index.ts. Missing only if the page is opened outside the game's own window. */
    saves?: { read(): Promise<unknown>; write(saves: unknown): Promise<void> }
  }
}

/**
 * Reads the save file. Anything missing or odd in it is patched up, so an old or hand-edited file still loads.
 * Saves from before the levels have `stars` instead of `level`, `turns` and `won`: the stars are dropped and everyone starts at level 1.
 */
export async function loadPlayers(): Promise<Player[]> {
  let saved: { players?: Array<Partial<Omit<Player, 'turns'>> & { turns?: unknown }> } | null | undefined
  try {
    saved = (await window.saves?.read()) as typeof saved
  } catch (error) {
    // Better to start with nobody than a blank screen. The main process has already set an unreadable file aside.
    console.error('Could not read the players', error)
    return []
  }
  if (!Array.isArray(saved?.players)) return []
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
  // A failed save is reported and the game carries on; the next save tries again.
  window.saves?.write({ players }).catch((error) => console.error('Could not save the players', error))
}
