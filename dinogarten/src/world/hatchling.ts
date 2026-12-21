import * as THREE from 'three'

// A little paint on the existing player skin, multiplied by whichever color the child picked.
// Project from the side in the T. rex mesh's bind pose. This mirrors the markings on both flanks
// and keeps them pinned in place as the neck, hips and tail bend.
export function paintHatchling(root: THREE.Group): void {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(3.2, -3.2)
  ctx.translate(150, -160)
  ctx.fillStyle = '#83bdcb'
  for (const [y, bottom, width] of [
    [-53, 117, 5], [-35, 106, 7], [-14, 99, 8], [8, 98, 8], [29, 96, 7],
    [47, 94, 6], [64, 91, 5], [80, 90, 4], [96, 92, 4], [111, 94, 3]
  ] as const) {
    ctx.beginPath()
    ctx.moveTo(y - width, bottom + 28)
    ctx.bezierCurveTo(y - width, bottom - 9, y + width, bottom - 9, y + width, bottom + 28)
    ctx.fill()
  }
  ctx.fillStyle = '#83b1aa'
  for (const [y, z, radius] of [
    [-126, 134, 1.6], [-120, 136, 1.8], [-116, 132, 1.3],
    [-31, 97, 2.9], [-22, 92, 1.8], [-9, 88, 3], [1, 92, 2.1],
    [13, 86, 2.6], [24, 89, 1.8], [38, 86, 2.2]
  ] as const) {
    ctx.beginPath()
    ctx.arc(y, z, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || mesh.material.name !== 'Green') return
    const positions = mesh.geometry.getAttribute('position')
    const uv = new THREE.BufferAttribute(new Float32Array(positions.count * 2), 2)
    for (let i = 0; i < positions.count; i++) {
      uv.setXY(i, (positions.getY(i) + 0.15) / 0.32, positions.getZ(i) / 0.16)
    }
    mesh.geometry.setAttribute('uv', uv)
    mesh.material.map = map
  })
}
