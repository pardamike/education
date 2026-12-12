import * as THREE from 'three'

// Where the sun's shadow map lies. The map is a flat square of ground that the sun looks down on, and
// everything inside it gets shadows. Two things matter: the square should cover what the camera shows
// (not only what is round the player, which is wrong in a meeting or a show), and it should only ever
// move in whole texel steps, so a tree's shadow edge sits still on the screen while the player walks
// instead of crawling and shimmering.

/** Half the width of the shadowed square, in world units. */
const HALF = 30
/** The player stays at least this far inside the square's edge, however the camera looks. */
const EDGE_ROOM = 9
/** How far from the camera the square is centred, at most. */
const MAX_REACH = 28
/** Which way the sun lies from whatever it lights, and how far off it stands. */
const SUN_DIRECTION = new THREE.Vector3(-10, 24, 14).normalize()
const SUN_DISTANCE = 40

export class SunShadow {
  private readonly forward = new THREE.Vector3()
  private readonly centre = new THREE.Vector3()
  /** The sun's own right and up, which never change because the sun never moves. */
  private readonly right = new THREE.Vector3(0, 1, 0).cross(SUN_DIRECTION).normalize()
  private readonly up = new THREE.Vector3().crossVectors(SUN_DIRECTION, this.right)
  private readonly texel: number

  constructor(private readonly sun: THREE.DirectionalLight, mapSize: number) {
    sun.castShadow = true
    sun.shadow.mapSize.set(mapSize, mapSize)
    sun.shadow.camera.left = sun.shadow.camera.bottom = -HALF
    sun.shadow.camera.right = sun.shadow.camera.top = HALF
    // The square is tilted, so its far corners lie nearer to and further from the sun than its middle does.
    sun.shadow.camera.near = 5
    sun.shadow.camera.far = 90
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.04
    this.texel = (2 * HALF) / mapSize
  }

  /** Call once a frame, after the camera is placed: centres the square on the ground the camera is looking at. */
  follow(camera: THREE.Camera, player: THREE.Vector3): void {
    const cameraPosition = camera.position
    const forward = camera.getWorldDirection(this.forward)
    // Where the middle of the screen meets the ground, but never more than a short way off.
    const reach = forward.y < -0.04 ? Math.min(MAX_REACH, (cameraPosition.y - player.y) / -forward.y) : MAX_REACH
    const centre = this.centre.copy(cameraPosition).addScaledVector(forward, reach)
    centre.y = player.y
    // The player always stays well inside, whichever way the camera looks.
    const away = Math.hypot(centre.x - player.x, centre.z - player.z)
    if (away > HALF - EDGE_ROOM) {
      const pull = (HALF - EDGE_ROOM) / away
      centre.x = player.x + (centre.x - player.x) * pull
      centre.z = player.z + (centre.z - player.z) * pull
    }
    // Slide to the nearest whole texel across and up the sun's view, so the shadow map samples the same
    // points of the world every frame and a standing tree's shadow does not shift.
    const across = centre.dot(this.right)
    const upward = centre.dot(this.up)
    centre.addScaledVector(this.right, Math.round(across / this.texel) * this.texel - across)
    centre.addScaledVector(this.up, Math.round(upward / this.texel) * this.texel - upward)

    this.sun.target.position.copy(centre)
    this.sun.position.copy(centre).addScaledVector(SUN_DIRECTION, SUN_DISTANCE)
  }
}
