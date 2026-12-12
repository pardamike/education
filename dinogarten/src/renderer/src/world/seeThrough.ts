import * as THREE from 'three'

// Keeps the player in sight. The camera never turns, so a tree or a big dinosaur can end up
// standing between it and the player. Whatever does fades to a screen of tiny dots until it is out of the way.
//
// It fades by dots, not by blending, on purpose: blending makes every back face of a tree show through
// as a pale slab (and sorts badly), while dots keep the tree opaque in the draw order, so it stays a tree.
// The shadow is drawn with the same dots, so a faded tree casts a faint shadow, not a solid one.

/** How much of something is left while it is in the way: 1 is solid, 0 is gone. */
const FADED = 0.22

/** Discards the pixels that are not in the pattern. `fade` is the share of pixels that stay. */
const SCREEN_DOOR = /* glsl */ `
  uniform float fadeShare;
  float bayer2(vec2 a) {
    a = floor(a);
    return fract(a.x * 0.5 + a.y * a.y * 0.75);
  }
  float bayer4(vec2 a) {
    return bayer2(0.5 * a) * 0.25 + bayer2(a);
  }
`
const SCREEN_DOOR_TEST = 'if (fadeShare < 1.0 && bayer4(gl_FragCoord.xy) >= fadeShare) discard;'

/** Makes a material drop pixels in a fixed 4x4 pattern, as many as `share.value` says. */
function dotted<T extends THREE.Material>(material: T, share: { value: number }): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms['fadeShare'] = share
    shader.fragmentShader = SCREEN_DOOR + shader.fragmentShader.replace('void main() {', `void main() {\n  ${SCREEN_DOOR_TEST}`)
  }
  // Every dotted material has the same shader text, so they can all share one compiled program.
  material.customProgramCacheKey = () => 'screen-door'
  return material
}

interface Item {
  object: THREE.Object3D
  /** Half its width, and its height, in world units. */
  radius: number
  height: number
  opacity: number
  /** Each of its meshes with a dotted copy of its material, made the first time it fades. */
  swaps: Array<{ mesh: THREE.Mesh; solid: THREE.Material; faded: THREE.Material }> | null
  /** How much of it is drawn right now, shared by its dotted materials and its dotted shadow. */
  share: { value: number }
  shadow: THREE.MeshDepthMaterial | null
}

export class SeeThrough {
  private readonly items: Item[] = []

  /** Registers something that may get in the way. It must sit directly in the world, not inside something that moves. */
  add(object: THREE.Object3D, radius: number, height: number): void {
    this.items.push({ object, radius, height, opacity: 1, swaps: null, share: { value: 1 }, shadow: null })
  }

  /**
   * Call once a frame, after the camera has been placed. `except` is something that must stay solid whatever happens.
   * `also` is a second thing to keep in sight, such as the animal the player is meeting.
   */
  update(camera: THREE.Vector3, player: THREE.Vector3, deltaSeconds: number, except?: THREE.Object3D, also?: THREE.Vector3): void {
    for (const item of this.items) {
      const inTheWay = item.object !== except && (this.blocks(item, camera, player) || (also ? this.blocks(item, camera, also) : false))
      const wanted = inTheWay ? FADED : 1
      if (item.opacity === wanted) continue
      item.opacity += (wanted - item.opacity) * (1 - Math.exp(-9 * deltaSeconds))
      if (Math.abs(item.opacity - wanted) < 0.01) item.opacity = wanted
      this.show(item)
    }
  }

  /** Calls `draw` with everything dotted, then puts everything back. It makes the shaders of the dotted look ready before they are needed. */
  withAllDotted(draw: () => void): void {
    for (const item of this.items) {
      item.opacity = FADED
      this.show(item)
    }
    draw()
    for (const item of this.items) {
      item.opacity = 1
      this.show(item)
    }
  }

  /** True if the thing stands on the line of sight from the camera to the target, seen from above, and is tall enough to hide it. */
  private blocks(item: Item, camera: THREE.Vector3, target: THREE.Vector3): boolean {
    const dx = target.x - camera.x
    const dz = target.z - camera.z
    const lengthSquared = dx * dx + dz * dz || 1
    const position = item.object.position
    // How far along the line of sight this thing is (0 at the camera, 1 at the target), and how far off to the side.
    const rawAlong = ((position.x - camera.x) * dx + (position.z - camera.z) * dz) / lengthSquared
    // Right behind the target it cannot hide it.
    if (rawAlong >= 0.92) return false
    const along = Math.max(0, rawAlong)
    const aside = Math.hypot(camera.x + dx * along - position.x, camera.z + dz * along - position.z)
    // Behind the camera it only matters if the camera is inside its crown.
    if (rawAlong < 0) return aside < item.radius * 0.8 && camera.y < position.y + item.height
    const sightHeight = camera.y + (target.y + 1 - camera.y) * along
    // Things close to the camera cover more of the screen, so they count from further off to the side.
    return aside < item.radius + (1 - along) * 1.5 + along * 0.9 && sightHeight < position.y + item.height + 0.3
  }

  private show(item: Item): void {
    if (!item.swaps) {
      const swaps: NonNullable<Item['swaps']> = []
      item.object.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return
        swaps.push({ mesh: node, solid: node.material, faded: dotted(node.material.clone(), item.share) })
      })
      item.swaps = swaps
      item.shadow = dotted(new THREE.MeshDepthMaterial(), item.share)
    }
    item.share.value = item.opacity
    const solid = item.opacity === 1
    for (const swap of item.swaps) {
      swap.mesh.material = solid ? swap.solid : swap.faded
      // Its shadow gets the same dots, so a faded tree throws a faint shadow, not a solid one.
      swap.mesh.customDepthMaterial = solid ? undefined : item.shadow!
    }
  }
}
