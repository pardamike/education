import { MathUtils, type Group } from 'three'

const CLOSE_SECONDS = 0.065
const OPEN_AFTER = 0.09
const BLINK_SECONDS = 0.24

/** Both eyes close together, with the pupils and highlights following the same opening. */
export class Blink {
  private readonly openings: Array<{ group: Group; radius: number }> = []
  private untilBlink = 1.5 + Math.random() * 3.5

  add(group: Group, radius: number): void {
    this.openings.push({ group, radius })
  }

  update(deltaSeconds: number): void {
    if (this.openings.length === 0) return
    this.untilBlink -= deltaSeconds
    if (this.untilBlink > 0) return

    const elapsed = -this.untilBlink
    if (elapsed >= BLINK_SECONDS) this.untilBlink = 3 + Math.random() * 3.5
    const closed = MathUtils.smoothstep(elapsed, 0, CLOSE_SECONDS) * (1 - MathUtils.smoothstep(elapsed, OPEN_AFTER, BLINK_SECONDS))
    for (const { group, radius } of this.openings) {
      group.scale.y = 1 - closed * 0.92
      group.position.y = -radius * closed * 0.25
    }
  }
}
