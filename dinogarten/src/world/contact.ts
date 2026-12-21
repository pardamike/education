import * as THREE from 'three'
import type { Creature } from './Dino'

// Soften the gap between a foot and its sun shadow. All the animals standing on the
// flat meadow share a single transparent draw, including the player.
export function contactShadows(scene: THREE.Scene, animals: Creature[]): () => void {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  shade.addColorStop(0, '#39294466')
  shade.addColorStop(0.5, '#43324b37')
  shade.addColorStop(1, '#43324b00')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    animals.length
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const stamp = new THREE.Object3D()
  return () => {
    let count = 0
    for (const dino of animals) {
      const { x, y, z } = dino.root.position
      if (Math.abs(y) > 0.02 || z < -25 || !dino.root.visible) continue
      const size = Math.min(dino.radius * 0.78, dino.height * 0.95)
      stamp.position.set(x, 0.016, z)
      stamp.rotation.y = dino.root.rotation.y
      stamp.scale.set(size * 0.75, 1, size)
      stamp.updateMatrix()
      mesh.setMatrixAt(count++, stamp.matrix)
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
  }
}
