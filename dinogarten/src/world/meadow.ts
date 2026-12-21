import * as THREE from 'three'
import { isCoast } from './coast'
import { patches, type Placement } from './plants'
import type { Obstacle } from './scenery'

// Paint the meandering paths, mottled moss and tiny leaves once at load. All the marks share
// the ground's draw call and mipmaps. Nothing here alters the walkable surface or the hunt map.
const EXTENT = 104
const TRACKS = [
  [[-36, 10], [-24, 9], [-12, -1], [1, 1], [8, -5], [17, -7], [28, -14]],
  [[-24, -25], [-15, -19], [-1, -17], [7, -8], [7, 1], [13, 12], [22, 15]],
  [[-15, 21], [0, 17], [6, 8], [0, 1], [-5, -3], [-3, -15], [3, -25]]
] as const

export function moss(random: () => number, pond: Obstacle, trees: THREE.Group[]): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  ctx.translate(1024, 1024)
  ctx.scale(2048 / EXTENT, 2048 / EXTENT)
  ctx.fillStyle = '#8dcc76'
  ctx.fillRect(-52, -52, 104, 104)
  const wash = (x: number, z: number, r: number, color: string): void => {
    const gradient = ctx.createRadialGradient(x, z, 0, x, z, r)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = gradient
    ctx.fillRect(x - r, z - r, r * 2, r * 2)
  }
  for (let i = 0; i < 650; i++) {
    const r = 1 + random() * 8
    wash(random() * 96 - 48, random() * 72 - 27, r, i % 3 ? '#e9e97785' : '#148e70a8')
  }
  ctx.lineCap = 'round'
  for (const path of TRACKS) {
    const line = new Path2D()
    line.moveTo(path[0][0], path[0][1])
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i]!
      const [nx, nz] = path[i + 1] ?? path[i]!
      line.quadraticCurveTo(x, z, (x + nx) / 2, (z + nz) / 2)
    }
    for (let i = 12; i > 0; i--) {
      ctx.strokeStyle = i > 6 ? '#f5df8713' : '#ffe2a324'
      ctx.lineWidth = 1.08 + i * 0.26
      ctx.stroke(line)
    }
  }
  for (let i = 0; i < 4500; i++) {
    const x = random() * 84 - 42
    const z = random() * 68 - 26
    ctx.fillStyle = ['#e9ffa453', '#fcf39950', '#39975834'][i % 3]!
    ctx.beginPath()
    const r = 0.04 + random() ** 3 * 0.31
    ctx.ellipse(x, z, r, r * 0.55, random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const tree of trees) wash(tree.position.x, tree.position.z, 2.8 * tree.scale.x, '#1469499c')
  wash(pond.x, pond.z, pond.r + 4.5, '#f7dc80')
  // Match the land edge of the sand mesh.
  const edge = ctx.createLinearGradient(0, -25, 0, -27)
  edge.addColorStop(0, '#8dcc7600')
  edge.addColorStop(1, '#8dcc76')
  ctx.fillStyle = edge
  ctx.fillRect(-52, -52, 104, 27)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  map.repeat.set(1200 / EXTENT, 630 / EXTENT)
  map.offset.set(0.5 - 600 / EXTENT, 0.5 - 600 / EXTENT)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 630), new THREE.MeshLambertMaterial({ map }))
  ground.rotation.x = -Math.PI / 2
  ground.position.z = 285
  ground.receiveShadow = true
  return ground
}

/** Clusters of five-petal flowers with golden centers. They never become obstacles. */
export function wildflowers(random: () => number, pond: Obstacle): THREE.Group {
  const group = new THREE.Group()
  const blooms: Placement[] = []
  const centers: Placement[] = []
  const leaves: Placement[] = []
  const colors = ['#fff9e9', '#ffba29', '#ff8d86', '#fff8d0', '#bd9df8']
  for (let i = 0; i < 83; i++) {
    const x = random() * 68 - 34
    const z = random() * 56 - 23
    if (Math.hypot(x, z) < 4 || Math.hypot(x, z) > 36 || isCoast(z) || Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.8) continue
    const count = 3 + Math.floor(random() * 6)
    for (let j = 0; j < count; j++) {
      const px = x + (random() - 0.5) * 2.2
      const pz = z + (random() - 0.5) * 1.4
      const r = 0.055 + random() * 0.055
      const turn = random() * Math.PI
      for (let k = 0; k < 5; k++) {
        const a = turn + k * Math.PI * 0.4
        blooms.push({ x: px + r * Math.sin(a), y: r * 2, z: pz + r * Math.cos(a),
          rotation: [-0.24, a, 0], scale: [r * 0.79, r * 0.47, r], shade: colors[i % colors.length] })
      }
      centers.push({ x: px, y: r * 2.4, z: pz, rotation: [0, 0, 0], scale: [r * 0.77, r * 0.64, r * 0.77], shade: '#ffad1c' })
      leaves.push({ x: px, y: r, z: pz, rotation: [0.18, turn, 0], scale: [r * 1.5, r * 0.93, r * 2.45], shade: '#4ba758' })
    }
  }
  const ball = new THREE.IcosahedronGeometry(1, 0)
  const material = new THREE.MeshLambertMaterial()
  group.add(patches(ball, material, [...blooms, ...centers, ...leaves], 18))
  return group
}
