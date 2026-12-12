// A question shape that several kinds share: pick the right one of a few big tiles. PickTile plays it.

/** One question with big tiles: the right one among a few wrong ones. */
export interface PickQuestion {
  /** Only a kind that has two shapes of question (first-sound) reads this, to tell them apart. Others leave it out. */
  kind?: 'pick'
  /** What is written on the tiles. */
  right: string | number
  others: Array<string | number>
  /** A big letter shown beside the tiles to match, when the tiles do not give the answer away. */
  prompt?: string
  /** Small cards shown beside the tiles, followed by an empty card with a question mark: the letters so far. */
  sequence?: string[]
  /** A word whose picture is shown on a card beside the tiles. The word itself is never written. */
  picture?: string
  /** The clip that asks it, and the clip that says "yes!". */
  ask: string
  yes: string
  /** The lower-case letter whose recorded sound is played after the ask line, and again by the speaker button and after "try again". */
  sound?: string
}
