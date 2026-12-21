import * as THREE from 'three'

// Draws a small picture of each animal for the scoreboard, using the game's own renderer, models and
// lighting, so no image files are needed and a new animal gets its picture by itself.

/** Pixels on each side of a portrait. The scoreboard shows them small, so this is plenty. */
const SIZE = 160
/** Where we look from, measured from the way the animal faces: a three-quarter view, a little from above. */
const TURN = THREE.MathUtils.degToRad(35)
/** How much of the animal's longest side the picture shows, each way from its middle. */
const FRAME = 0.3
const RAISE = THREE.MathUtils.degToRad(24)

/**
 * How a few animals are framed, because the usual head-and-shoulders picture does not suit their shape.
 * `toward` is how far from the head to the middle of the body the picture is centred (0 is the head, 1 the
 * middle). `zoom` is how much of the longest side shows each way from there. `raise` looks down more, so
 * wings are seen spread out. Long necks get the head and neck, the sea animal gets its face, and the
 * fliers are shown whole from above with both wings inside the circle.
 */
const FRAMING: Record<string, { toward: number; zoom: number; raise?: number }> = {
  apatosaurus: { toward: 0.12, zoom: 0.17 },
  brachiosaurus: { toward: 0.12, zoom: 0.17 },
  plesiosaurus: { toward: 0.02, zoom: 0.12 },
  pterodactyl: { toward: 1, zoom: 0.5, raise: 55 },
  quetzalcoatlus: { toward: 1, zoom: 0.5, raise: 55 }
}

export interface PortraitSubject {
  id: string
  /** The animal. Its own forward is +Z. */
  root: THREE.Object3D
  /** Its head, or a spot on its face, in the world: the picture is framed around it. */
  head: THREE.Vector3
}

/**
 * Draws each animal alone on a transparent background and gives back data URLs by id.
 * It borrows each animal for the length of one synchronous call and puts it back before any frame is
 * drawn, so the visible scene never changes.
 */
export function drawPortraits(
  renderer: THREE.WebGLRenderer,
  subjects: PortraitSubject[],
  sun: THREE.DirectionalLight,
  sky: THREE.HemisphereLight
): Record<string, string> {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(sky.color, sky.groundColor, sky.intensity))
  const light = new THREE.DirectionalLight(sun.color, sun.intensity)
  scene.add(light, light.target)

  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 0 })
  target.texture.colorSpace = THREE.SRGBColorSpace
  const pixels = new Uint8Array(SIZE * SIZE * 4)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')!

  const oldColour = renderer.getClearColor(new THREE.Color())
  const oldAlpha = renderer.getClearAlpha()
  const oldTarget = renderer.getRenderTarget()
  renderer.setClearColor('#000000', 0)
  renderer.setRenderTarget(target)

  const up = new THREE.Vector3(0, 1, 0)
  const pictures: Record<string, string> = {}
  for (const { id, root, head } of subjects) {
    const parent = root.parent
    scene.add(root)
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root, true)
    const centre = box.getCenter(new THREE.Vector3())

    // Look from the animal's front-left, raised a little, so its face is toward us.
    const forward = new THREE.Vector3(0, 0, 1).transformDirection(root.matrixWorld)
    forward.y = 0
    if (forward.lengthSq() < 0.001) forward.set(0, 0, 1)
    const framing = FRAMING[id] ?? { toward: 0.7, zoom: FRAME }
    const raise = framing.raise === undefined ? RAISE : THREE.MathUtils.degToRad(framing.raise)
    forward.normalize().applyAxisAngle(up, TURN).multiplyScalar(Math.cos(raise))
    const toCamera = forward.setY(Math.sin(raise))

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)
    const size = box.getSize(new THREE.Vector3()).length() + 1
    camera.position.copy(centre).addScaledVector(toCamera, size)
    camera.lookAt(centre)
    camera.updateMatrixWorld(true)

    // Head and shoulders unless the animal has its own framing: centred between the head and the middle of
    // the body, and as wide as a third of the animal's longest side, so a long neck or tail is cut off.
    const biggest = Math.max(...box.getSize(new THREE.Vector3()).toArray())
    const middle = head.clone().lerp(centre, framing.toward)
    const half = biggest * framing.zoom
    const inView = middle.clone().applyMatrix4(camera.matrixWorldInverse)
    const middleX = inView.x
    const middleY = inView.y
    camera.left = middleX - half
    camera.right = middleX + half
    camera.top = middleY + half
    camera.bottom = middleY - half
    camera.updateProjectionMatrix()

    // The light comes from over the camera's left shoulder, so every portrait is lit alike.
    const overShoulder = new THREE.Vector3(-0.5, 1, 0.2).transformDirection(camera.matrixWorld)
    light.position.copy(camera.position).addScaledVector(overShoulder, size)
    light.target.position.copy(centre)

    renderer.clear()
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels)

    // Put it back where it was, before anything else can notice.
    if (parent) parent.add(root)
    else scene.remove(root)

    // The picture comes out upside down, and its edge colours are scaled by how much they cover.
    const image = context.createImageData(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const source = ((SIZE - 1 - y) * SIZE + x) * 4
        const to = (y * SIZE + x) * 4
        const alpha = pixels[source + 3]!
        const scale = alpha > 0 ? 255 / alpha : 0
        image.data[to] = Math.min(255, pixels[source]! * scale)
        image.data[to + 1] = Math.min(255, pixels[source + 1]! * scale)
        image.data[to + 2] = Math.min(255, pixels[source + 2]! * scale)
        image.data[to + 3] = alpha
      }
    }
    context.putImageData(image, 0, 0)
    pictures[id] = canvas.toDataURL('image/png')
  }

  renderer.setRenderTarget(oldTarget)
  renderer.setClearColor(oldColour, oldAlpha)
  target.dispose()
  return pictures
}
