import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildCoast, isCoast, WORLD_RADIUS } from './coast'
import { clearsTheView, fernFrond, patches, scatter, swayingMaterial, type Placement } from './plants'
import { moss, wildflowers } from './meadow'
import { lilyPond } from './pond'
import { buildSeabed, type ReefRock } from './seabed'
import { buildVolcanoes } from './volcanoes'

/** A circle on the ground the player cannot walk through. */
export interface Obstacle {
  x: number
  z: number
  r: number
}

export const SKY_COLOR = '#c2eafa'

/** Small seeded random generator so the world looks the same every time. */
function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const materials = new Map<string, THREE.MeshLambertMaterial>()
function paint(color: string): THREE.MeshLambertMaterial {
  let material = materials.get(color)
  if (!material) {
    material = new THREE.MeshLambertMaterial({ color, flatShading: true })
    materials.set(color, material)
  }
  return material
}

function part(geometry: THREE.BufferGeometry, color: string, castShadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, paint(color))
  mesh.castShadow = castShadow
  return mesh
}

const trunkGeometry = new THREE.CylinderGeometry(0.22, 0.34, 1, 6)
const coneGeometry = new THREE.ConeGeometry(1, 1, 7)
const blobGeometry = new THREE.IcosahedronGeometry(1, 1)
const frondGeometry = fernFrond()
const rockGeometry = new THREE.DodecahedronGeometry(1, 0)

const LEAF_GREENS = ['#269969', '#5db455', '#168671', '#89c955']

function conifer(random: () => number): THREE.Group {
  const tree = new THREE.Group()
  const trunk = part(trunkGeometry, '#9a6b3f')
  trunk.scale.y = 1.4
  trunk.position.y = 0.7
  tree.add(trunk)
  const green = LEAF_GREENS[Math.floor(random() * LEAF_GREENS.length)]!
  for (let tier = 0; tier < 3; tier++) {
    const cone = part(coneGeometry, green)
    const width = 1.65 - tier * 0.33
    cone.scale.set(width, 1.95, width)
    cone.rotation.y = tier * 0.58
    cone.position.y = 1.7 + tier * 0.95
    tree.add(cone)
  }
  return tree
}

function leafyTree(random: () => number): THREE.Group {
  const tree = new THREE.Group()
  const trunk = part(trunkGeometry, '#8a5a35')
  trunk.scale.y = 2
  trunk.position.y = 1
  tree.add(trunk)
  const green = LEAF_GREENS[Math.floor(random() * LEAF_GREENS.length)]!
  const blobs: Array<[number, number, number, number]> = [
    [0, 2.7, 0, 1.3],
    [0.8, 2.3, 0.3, 0.9],
    [-0.7, 2.4, -0.4, 1]
  ]
  for (const [x, y, z, size] of blobs) {
    const blob = part(blobGeometry, green)
    blob.scale.setScalar(size)
    blob.position.set(x, y, z)
    blob.rotation.set(random() * 3, random() * 3, random() * 3)
    tree.add(blob)
  }
  return tree
}

/** A stubby prehistoric palm: fat trunk with a crown of drooping fronds. */
function cycad(random: () => number): THREE.Group {
  const tree = new THREE.Group()
  const trunk = part(trunkGeometry, '#a9794a')
  trunk.scale.set(1.5, 1.3, 1.5)
  trunk.position.y = 0.65
  tree.add(trunk)
  const green = LEAF_GREENS[Math.floor(random() * LEAF_GREENS.length)]!
  const fronds = 8
  for (let i = 0; i < fronds; i++) {
    const frond = part(frondGeometry, green)
    frond.scale.set(2.4, 2.15, 1.5)
    const pivot = new THREE.Group()
    pivot.position.y = 1.2
    pivot.rotation.y = (i / fronds) * Math.PI * 2
    frond.rotation.x = 0.55 + random() * 0.42
    pivot.add(frond)
    tree.add(pivot)
  }
  return tree
}

// Batch each tree independently. It can still fade out of the camera's way as a single unit,
// and even an eight-frond palm costs one draw. Bake each part's tint into its vertices.
const barkAndLeaves = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true })
const palm = barkAndLeaves.clone()
palm.side = THREE.DoubleSide

function batchTree(tree: THREE.Group, hasFronds: boolean): void {
  tree.updateMatrixWorld()
  const pieces: THREE.BufferGeometry[] = []
  tree.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
    g.applyMatrix4(mesh.matrixWorld)
    g.deleteAttribute('uv')
    const n = g.getAttribute('position').count
    const colors = g.getAttribute('color') ?? new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)
    const { r, g: green, b } = mesh.material.color
    for (let i = 0; i < n; i++) {
      colors.setXYZ(i, r * colors.getX(i), green * colors.getY(i), b * colors.getZ(i))
    }
    g.setAttribute('color', colors)
    pieces.push(g)
  })
  const mesh = new THREE.Mesh(mergeGeometries(pieces), hasFronds ? palm : barkAndLeaves)
  mesh.castShadow = true
  tree.clear().add(mesh)
}

function rock(random: () => number): THREE.Mesh {
  const mesh = part(rockGeometry, random() < 0.5 ? '#b9b3a8' : '#a7a196')
  mesh.scale.set(0.7 + random() * 0.6, 0.5 + random() * 0.4, 0.7 + random() * 0.6)
  mesh.rotation.y = random() * Math.PI
  mesh.position.y = 0.25
  return mesh
}

function mountain(radius: number, height: number, color: string): THREE.Mesh {
  const mesh = part(new THREE.ConeGeometry(radius, height, 6), color, false)
  mesh.position.y = height / 2 - 1
  return mesh
}

/**
 * Builds the ground, plants, pond and far-off mountains.
 * `keepClear` lists spots (the player's start, each dinosaur) where nothing may grow.
 */
export function buildScenery(keepClear: Obstacle[]): {
  group: THREE.Group
  obstacles: Obstacle[]
  reef: ReefRock[]
  /** Every tree, with half its width and its height. Trees are tall enough to hide the player from the camera. */
  trees: Array<{ object: THREE.Object3D; radius: number; height: number }>
  /** The trees and rocks scattered over the meadow, which something can hide behind. `r` is how far each reaches out. */
  hideouts: Obstacle[]
  /** Lets the player blow a bubble underwater. */
  blowBubble: (from: THREE.Vector3) => void
  /** How misty the surface of the sea looks: 0 is clear glass, 1 hides everything on the other side. */
  setWaterOpacity: (opacity: number) => void
  /** Call once a frame to keep the moving scenery (lava, smoke, waves, ferns, sea plants, fish) going. */
  update: (timeSeconds: number, deltaSeconds: number) => void
} {
  const random = seededRandom(20261125)
  // Keep the original stream for landmarks, including the old ground patch placements.
  const decor = seededRandom(5501)
  const group = new THREE.Group()
  const obstacles: Obstacle[] = []
  const hideouts: Obstacle[] = []

  const coast = buildCoast(random)
  group.add(coast.group)
  obstacles.push(...coast.obstacles)

  for (let i = 0; i < 26 * 4; i++) random()
  const pond: Obstacle = { x: -11, z: -9, r: 4.6 }
  const breeze = { value: 0 }
  group.add(lilyPond(pond, breeze))
  obstacles.push(pond)

  const blocked = [...keepClear, { ...pond, r: pond.r + 2 }]
  const isFree = (x: number, z: number, margin: number): boolean =>
    blocked.every((spot) => Math.hypot(x - spot.x, z - spot.z) > spot.r + margin)

  const place = (object: THREE.Object3D, x: number, z: number, size: number, radius: number): void => {
    object.position.x = x
    object.position.z = z
    object.rotation.y = random() * Math.PI * 2
    object.scale.multiplyScalar(size)
    group.add(object)
    if (radius > 0) {
      const obstacle = { x, z, r: radius * size }
      obstacles.push(obstacle)
      blocked.push(obstacle)
    }
  }

  const trees: THREE.Group[] = []
  const anyTree = (): THREE.Group => {
    const pick = random()
    const tree = pick < 0.4 ? cycad(random) : pick < 0.7 ? leafyTree(random) : conifer(random)
    batchTree(tree, pick < 0.4)
    trees.push(tree)
    return tree
  }

  // Scattered trees and rocks inside the play area, never crowding each other.
  for (let i = 0, placed = 0; i < 400 && placed < 34; i++) {
    const angle = random() * Math.PI * 2
    const distance = 6 + Math.sqrt(random()) * (WORLD_RADIUS - 8)
    const x = Math.cos(angle) * distance
    const z = Math.sin(angle) * distance
    if (!isFree(x, z, 2.2) || isCoast(z, -2)) continue
    if (random() < 0.25) {
      const stone = rock(random)
      const size = 0.8 + random() * 0.8
      place(stone, x, z, size, 0.9)
      hideouts.push({ x, z, r: 0.9 * size })
    } else {
      const tree = anyTree()
      const size = 0.9 + random() * 0.5
      place(tree, x, z, size, 0.7)
      hideouts.push({ x, z, r: 0.7 * size })
    }
    placed++
  }

  // A thick ring of trees marks the edge of the meadow, except to the north where it opens onto the beach.
  for (let i = 0; i < 90; i++) {
    const angle = (i / 90) * Math.PI * 2 + random() * 0.05
    const distance = WORLD_RADIUS + 2.5 + random() * 7
    const x = Math.cos(angle) * distance
    const z = Math.sin(angle) * distance
    if (isCoast(z, 6)) continue
    place(anyTree(), x, z, 1.2 + random() * 0.9, 0)
  }
  // Trees also line the back of the beach on either side of the meadow.
  for (const side of [-1, 1]) {
    for (let x = 27; x < 50; x += 2.4) {
      place(anyTree(), side * (x + random()), -19 + random() * 4, 1.2 + random() * 0.9, 0)
    }
  }

  // The ground cover of the dinosaurs' world: ferns everywhere, horsetails where it is damp, and
  // small flowers, which had only just appeared. You can walk straight through all of it.
  group.add(moss(decor, pond, trees), wildflowers(decor, pond))
  const rustling = swayingMaterial(breeze, 0.35)
  const FERN_GREENS = ['#47a75e', '#6fb957', '#35996b', '#79bd4f']
  const fernPaint = swayingMaterial(breeze, 0.22)
  fernPaint.vertexColors = true
  const fronds: Placement[] = []
  for (let i = 0; i < 1050; i++) {
    const angle = random() * Math.PI * 2
    const distance = Math.sqrt(random()) * (WORLD_RADIUS + 6)
    const x = Math.cos(angle) * distance
    const z = Math.sin(angle) * distance
    // Leave the pond, the beach and the spot where the player starts clear.
    if (isCoast(z, 3) || Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.2 || Math.hypot(x, z) < 2.5) continue
    const shade = FERN_GREENS[i % FERN_GREENS.length]!
    // Grow in drifts with open ground in between. Keep the same random sequence for the reef.
    const density = Math.sin(x * 0.58 + Math.cos(z)) + Math.cos(z * 0.84 - x * 0.35)
    const size = (0.34 + random() * 0.68) * (density > 0.9 ? 1.3 : 0.83)
    const count = 6 + Math.floor(random() * 3)
    const twist = random() * Math.PI * 2
    for (let frond = 0; frond < count; frond++) {
      const scale = 0.85 + random() * 0.3
      const tilt = 0.5 + random() * 0.45
      if (density < -0.18 || Math.hypot(x, z) < 3.7 || Math.hypot(x - 7, z + 6) < 3.4) continue
      fronds.push({
        x,
        y: 0.02,
        z,
        scale: [size, size * scale, size],
        rotation: [tilt, twist + (frond / count) * Math.PI * 2, 0],
        shade
      })
    }
  }
  group.add(patches(fernFrond(), fernPaint, fronds))

  const stalks: Placement[] = []
  for (let clump = 0; clump < 12; clump++) {
    const angle = (clump / 12) * Math.PI * 2 + random() * 0.4
    const distance = pond.r + 1.3 + random() * 2.2
    const centreX = pond.x + Math.cos(angle) * distance
    const centreZ = pond.z + Math.sin(angle) * distance
    for (let i = 0; i < 10; i++) {
      stalks.push({
        x: centreX + (random() - 0.5) * 1.4,
        y: 0,
        z: centreZ + (random() - 0.5) * 1.4,
        scale: [1, 0.6 + random() * 0.9, 1],
        rotation: [(random() - 0.5) * 0.12, random() * 3, (random() - 0.5) * 0.12],
        shade: random() < 0.5 ? '#7fbf5f' : '#69ab52'
      })
    }
  }
  // A horsetail is a thin, jointed stalk. The joints are rings a little wider than the stalk.
  const horsetail = new THREE.CylinderGeometry(0.02, 0.03, 1, 6, 1).translate(0, 0.5, 0)
  group.add(scatter(horsetail, rustling, stalks))
  const joints: Placement[] = stalks.flatMap((stalk) =>
    [0.25, 0.5, 0.75].map((up) => ({
      ...stalk,
      y: up * stalk.scale[1],
      scale: [1, 1, 1] as [number, number, number],
      shade: '#4f8f45'
    }))
  )
  // The joints shrink away with their stalks when a stalk is in the way of the camera.
  group.add(scatter(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 6), clearsTheView(paint('#ffffff').clone(), 'joints'), joints))

  // Preserve the seeded reef layout across changes to the original 90 flowers.
  for (let i = 0; i < 90 * 2; i++) random()

  // Hazy mountains ring the whole world, far behind the volcanoes.
  const mountainColors = ['#7294bb', '#7cb0a4', '#a294c4']
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2 + random() * 0.15
    const distance = 250 + random() * 60
    const peak = mountain(32 + random() * 22, 30 + random() * 34, mountainColors[i % mountainColors.length]!)
    peak.position.x = Math.cos(angle) * distance
    peak.position.z = Math.sin(angle) * distance
    group.add(peak)
  }

  const volcanoes = buildVolcanoes()
  group.add(volcanoes.group)
  obstacles.push(...volcanoes.obstacles)

  // The underwater scenery keeps clear of the volcanoes' feet and of anything that lives down there.
  const seabed = buildSeabed(random, [...volcanoes.obstacles, ...keepClear])
  group.add(seabed.group)
  obstacles.push(...seabed.obstacles)

  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  return {
    group,
    obstacles,
    hideouts,
    trees: trees.map((tree) => {
      box.setFromObject(tree).getSize(size)
      return { object: tree, radius: Math.max(size.x, size.z) / 2, height: box.max.y }
    }),
    reef: [...coast.obstacles, ...seabed.reef, ...volcanoes.obstacles],
    blowBubble: seabed.blowBubble,
    setWaterOpacity: coast.setWaterOpacity,
    update(timeSeconds, deltaSeconds) {
      breeze.value = timeSeconds
      volcanoes.update(timeSeconds, deltaSeconds)
      coast.update(timeSeconds)
      seabed.update(timeSeconds, deltaSeconds)
    }
  }
}
