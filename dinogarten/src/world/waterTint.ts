import * as THREE from 'three'
import { SKY_COLOR } from './scenery'

/** The colour of the water when the camera is under it. */
const DEEP_COLOR = new THREE.Color('#177faa')
const SKY = new THREE.Color(SKY_COLOR)

/** Owns the look of the air and the deep: the fog, the background and the two lights change as the camera goes under. */
export class WaterTint {
  /** 0 with the camera in the air, 1 with it underwater. Eases between the two so the change is gentle. */
  private underwater = 0

  constructor(
    private readonly fog: THREE.Fog,
    private readonly background: THREE.Color,
    private readonly skyLight: THREE.HemisphereLight,
    private readonly sun: THREE.DirectionalLight,
    private readonly setWaterOpacity: (opacity: number) => void
  ) {}

  /**
   * Above the water the world is bright and you can see for miles. Once the camera dips under,
   * everything turns blue and fades out a short way off, the way it does for a diver.
   */
  update(cameraY: number, level: number, deltaSeconds: number): void {
    // How far the camera is above the surface of the sea; negative once it is under.
    const height = cameraY - level
    // The surface is misty from a distance and clears as the camera comes down to it, from above
    // or from below. At the moment the camera passes through there is almost nothing to pass through,
    // so going under is a gradual change, not a sudden switch from one look to another.
    const fromAbove = THREE.MathUtils.smoothstep(height, 0.2, 4)
    const fromBelow = THREE.MathUtils.smoothstep(-height, 0.2, 3)
    this.setWaterOpacity(0.14 + 0.46 * fromAbove + 0.16 * fromBelow)
    // The blue haze of the deep comes in only once the camera is under, and thickens as it sinks.
    const wanted = THREE.MathUtils.smoothstep(-height, 0, 3.5)
    this.underwater += (wanted - this.underwater) * Math.min(1, 4 * deltaSeconds)
    const under = this.underwater
    this.background.lerpColors(SKY, DEEP_COLOR, under)
    this.fog.color.copy(this.background)
    // Distances shrink by a steady proportion, which looks even; a straight blend would rush at the start.
    this.fog.near = 36 * (2 / 36) ** under
    this.fog.far = 324 * (55 / 324) ** under
    this.skyLight.intensity = THREE.MathUtils.lerp(1.58, 1.68, under)
    this.sun.intensity = THREE.MathUtils.lerp(2.25, 1.85, under)
  }
}
