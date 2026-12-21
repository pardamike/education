import type * as THREE from 'three'

// Draws as sharply as the screen allows, and eases off only when the machine cannot keep up.
// It never caps the frame rate. When frames are slow for a few seconds in a row it takes the picture
// down one notch (a quarter of a pixel per screen pixel), waits and watches again, and goes on until
// frames are fine or it reaches one pixel per screen pixel. It never goes back up in the same session,
// so a machine on the edge does not see-saw between sharp and slow.

/** The sharpest the picture ever gets: two pixels per screen pixel, however dense the screen is. */
const MOST_SHARP = 2
/** The softest it ever gets. */
const LEAST_SHARP = 1
const NOTCH = 0.25
/** A frame that took longer than this counts as slow. A 60 Hz screen that misses a beat takes 33 ms. */
const SLOW_FRAME_MS = 26
/** How long to watch before judging, and how much of that time must be slow. */
const WATCH_SECONDS = 3
const SLOW_SHARE = 0.5
/** A gap longer than this was not slowness but a pause (a hidden window, the picker): start watching again. */
const GAP_MS = 400

export class PixelRatioGovernor {
  private ratio: number
  private lastMs = 0
  private watchStartMs = 0
  private frames = 0
  private slowFrames = 0

  constructor(private readonly renderer: THREE.WebGLRenderer, screenRatio: number) {
    this.ratio = Math.min(screenRatio, MOST_SHARP)
    renderer.setPixelRatio(this.ratio)
  }

  get current(): number {
    return this.ratio
  }

  /**
   * Call at the start of every frame that is about to be drawn, with the frame's time in milliseconds.
   * The change happens before the picture is drawn, so there is never a blank or half-sized frame.
   */
  tick(timeMs: number): void {
    const gap = timeMs - this.lastMs
    this.lastMs = timeMs
    if (this.ratio <= LEAST_SHARP) return
    if (gap > GAP_MS) {
      this.forgetWatching(timeMs)
      return
    }
    this.frames++
    if (gap > SLOW_FRAME_MS) this.slowFrames++
    if (timeMs - this.watchStartMs < WATCH_SECONDS * 1000) return
    if (this.slowFrames / this.frames >= SLOW_SHARE) {
      this.ratio = Math.max(LEAST_SHARP, this.ratio - NOTCH)
      this.renderer.setPixelRatio(this.ratio)
    }
    this.forgetWatching(timeMs)
  }

  /** Call when drawing stops for a while (the picker is up), so the pause is not mistaken for slowness. */
  rest(): void {
    this.lastMs = 0
    this.frames = this.slowFrames = 0
  }

  private forgetWatching(timeMs: number): void {
    this.watchStartMs = timeMs
    this.frames = this.slowFrames = 0
  }
}
