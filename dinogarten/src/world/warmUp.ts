import * as THREE from 'three'
import { getGlowTexture, puffGeometry } from './volcanoes'

// Gets every shader the game will ever need compiled while the world loads, behind the picker, so the first
// dive, the first meeting, the first eruption and the first tree to fade never stall a frame to compile one.
// A shader is compiled the first time something that needs it is drawn, and that takes tens of milliseconds
// on some machines (a long hitch to a child), so everything is drawn once, up front, in one go.

/** Stand-ins for what the shows and the hunt put in the scene later, made with the same settings so they share their shaders. */
let standIns: THREE.Object3D[] | null = null

function makeStandIns(): THREE.Object3D[] {
  const white = new THREE.Color('#ffffff')
  const instanced = (material: THREE.Material, coloured: boolean): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(puffGeometry, material, 1)
    if (coloured) mesh.setColorAt(0, white)
    mesh.frustumCulled = false
    return mesh
  }
  const glow = getGlowTexture()
  return [
    // Smoke and the lettering of the level-up show, lava and sparks of the shows, and falling leaves.
    instanced(new THREE.MeshLambertMaterial({ emissive: '#a6a29d', fog: false }), false),
    instanced(new THREE.MeshLambertMaterial({ emissive: '#a6a29d', fog: false }), true),
    instanced(new THREE.MeshBasicMaterial({ fog: false }), true),
    instanced(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#3c4a30' }), true),
    // The glow over a crater, and the picture and halo of a hunt.
    new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, depthWrite: false, fog: false, transparent: true, opacity: 0 })),
    new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, depthWrite: false, transparent: true, opacity: 0 })),
    new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glow, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0 })
    )
  ]
}

/**
 * Draws the whole scene once with everything switched on: every mesh counts as in view (so the animals and sea
 * plants far from the camera are compiled too), the hidden ripples show, and the see-through dots are on.
 * `draw` makes the picture; it is called once. The caller draws the real picture straight after.
 */
export function warmUp(scene: THREE.Scene, hidden: THREE.Object3D[], withDots: (draw: () => void) => void, draw: () => void): void {
  standIns ??= makeStandIns()
  const culled: THREE.Object3D[] = []
  scene.traverse((object) => {
    if (object.frustumCulled) culled.push(object)
  })
  const wasHidden = hidden.map((object) => object.visible)
  for (const object of culled) object.frustumCulled = false
  for (const object of hidden) object.visible = true
  scene.add(...standIns)
  withDots(draw)
  scene.remove(...standIns)
  hidden.forEach((object, i) => (object.visible = wasHidden[i]!))
  for (const object of culled) object.frustumCulled = true
}
