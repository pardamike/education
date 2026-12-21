import * as THREE from 'three'
import type { Creature, Dino } from './Dino'
import { shortestTurn } from './angles'
import { groundHeight, waterLevel } from './coast'
import { fernFrond } from './plants'
import { Puffs } from './puffs'
import { blobGeometry, getGlowTexture, GRAVITY, lavaRed, lavaYellow, puffGeometry, randomBetween, volcanoSites, WIND, type VolcanoSite } from './volcanoes'

// The two shows: a volcano erupts and its smoke writes the new level, and the big party at the end
// of the game. A show runs on its own clock, drives the camera by handing the world two points to
// blend toward, and removes everything it added when it is over.

/** What a show needs from the world. */
export interface ShowWorld {
  scene: THREE.Scene
  /** Width over height of the screen, so the smoke writing can be sized to fit. */
  aspect: number
  /** Where the camera sits when it simply follows the player. */
  home: THREE.Vector3
  /** The player's feet; the live position, so it stays right if he is moved. */
  player: THREE.Vector3
  /** Makes the player jump once, and says how long that takes. */
  jumpPlayer(): number
  /** The animals that can jump. */
  jumpers: Dino[]
  /** The animals that fly. */
  fliers: Creature[]
}

const ease = (x: number): number => THREE.MathUtils.smootherstep(x, 0, 1)
const FONT = "'Arial Rounded MT Bold', 'Arial Black', 'Segoe UI Black', system-ui, sans-serif"

// Shared by every show: made once, never thrown away, so a show leaves nothing behind.
const smokeMaterial = new THREE.MeshLambertMaterial({ color: '#f6f3ef', emissive: '#a6a29d', fog: false })
const lavaMaterial = new THREE.MeshBasicMaterial({ fog: false })
const sparkMaterial = new THREE.MeshBasicMaterial({ fog: false })
const leafMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#3c4a30' })
let leafGeometry: THREE.BufferGeometry | null = null

const sparkYellow = new THREE.Color('#fff2a8')
const sparkOrange = new THREE.Color('#ff8a2a')
const LEAF_COLOURS = ['#5fae3c', '#7cc24a', '#3f8f3a', '#a6c93f', '#d9b13a'].map((colour) => new THREE.Color(colour))

interface Dot {
  /** Where the dot sits in the writing, in pixels: x across from the middle, y up from the baseline. */
  x: number
  y: number
  /** How far apart its neighbours are, so the puff can be big enough to touch them. */
  step: number
}

/** Draws the words on a hidden canvas and picks evenly spaced dots inside the ink. The digit is the big part. */
function sampleWords(word: string, digit: string): { dots: Dot[]; digitHeight: number; width: number } {
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 460
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const baseline = 360
  const gap = 56
  context.font = `900 330px ${FONT}`
  const digitMetrics = context.measureText(digit)
  context.font = `900 132px ${FONT}`
  const wordWidth = context.measureText(word).width
  const width = wordWidth + gap + digitMetrics.width
  const left = (canvas.width - width) / 2
  context.fillStyle = '#000'
  context.fillText(word, left, baseline)
  context.font = `900 330px ${FONT}`
  context.fillText(digit, left + wordWidth + gap, baseline)

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  const dots: Dot[] = []
  const wordEnds = left + wordWidth + gap / 2
  const scan = (from: number, to: number, step: number): void => {
    let row = 0
    for (let y = step / 2; y < canvas.height; y += step * 0.866, row++) {
      // Every other row is shifted half a step, which packs the dots like bubbles.
      for (let x = from + (row % 2 === 0 ? step / 2 : step); x < to; x += step) {
        if (pixels[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3]! > 128) {
          dots.push({ x: x - canvas.width / 2, y: baseline - y, step })
        }
      }
    }
  }
  scan(0, wordEnds, 9)
  scan(wordEnds, canvas.width, 15)
  return { dots, digitHeight: digitMetrics.actualBoundingBoxAscent, width }
}

/** One volcano's turn at erupting: from `start`, for `length` seconds. */
interface Turn {
  site: number
  start: number
  length: number
}

export class Celebration {
  /** Where the camera should be and look, once the world has blended to it. Only meaningful while `blend` is above 0. */
  readonly spot = new THREE.Vector3()
  readonly look = new THREE.Vector3()
  /** 0 while the camera follows the player normally, 1 while it is fully on the show. */
  blend = 0
  /** True once the show, and the camera's trip home, are over. */
  done = false
  /** True for the party at the end of the game, false for a level-up. */
  private readonly win: boolean
  private readonly duration: number
  private time = 0
  private readonly added: THREE.Object3D[] = []
  private readonly sites: VolcanoSite[]
  private readonly windows: Turn[] = []
  private readonly glows: THREE.Sprite[] = []
  private readonly lava: Puffs
  private readonly column: Puffs
  private readonly sparks: Puffs | null
  private lavaOwed: number[]
  private smokeOwed: number[]
  private sparksOwed = 0
  private readonly burstDone: boolean[]
  private readonly words: SmokeWords | null
  private readonly leaves: Leaves | null
  private readonly nextJump = new Map<Dino, number>()
  private nextPlayerJump = 0
  private readonly flierHome = new Map<Creature, number>()
  private readonly lavaFloor: number

  constructor(
    private readonly world: ShowWorld,
    kind: 'level' | 'win',
    level = 2
  ) {
    this.win = kind === 'win'
    this.duration = this.win ? 14.6 : 9.6
    const all = volcanoSites()

    if (this.win) {
      // Every volcano, one after another from the west, and then all together for the finish.
      const order = all.map((site, index) => ({ site, index })).sort((a, b) => a.site.x - b.site.x)
      this.sites = all
      order.forEach(({ index }, turn) => {
        this.windows.push({ site: index, start: 0.6 + turn * 0.65, length: 4.2 })
        this.windows.push({ site: index, start: 7, length: 2.5 })
      })
    } else {
      // The one that stands tallest against the sky from where the camera sits.
      const home = world.home
      let best = 0
      let bestSize = 0
      all.forEach((site, index) => {
        const size = site.height / Math.hypot(site.x - home.x, site.z - home.z)
        if (size > bestSize) {
          best = index
          bestSize = size
        }
      })
      this.sites = [all[best]!]
      this.windows.push({ site: 0, start: 1.5, length: 3 })
    }
    this.lavaOwed = this.sites.map(() => 0)
    this.smokeOwed = this.sites.map(() => 0)
    this.burstDone = this.windows.map(() => false)
    this.lavaFloor = Math.min(...this.sites.map((site) => site.height)) * 0.55

    const pool = (puffs: Puffs): Puffs => {
      this.add(puffs.mesh)
      return puffs
    }
    this.lava = pool(
      new Puffs(blobGeometry, lavaMaterial, this.win ? 280 : 130, {
        gravity: GRAVITY,
        drift: new THREE.Vector3(),
        sizeAt: (life) => 1 - life * 0.5,
        colorAt: (life, target) => target.lerpColors(lavaYellow, lavaRed, Math.min(1, life * 1.6))
      })
    )
    this.column = pool(
      new Puffs(puffGeometry, smokeMaterial, this.win ? 170 : 70, {
        gravity: 0,
        drift: WIND,
        // Swell quickly, drift, then shrink away.
        sizeAt: (life) => Math.min(1, 0.3 + life * 2.4) * (life > 0.7 ? (1 - life) / 0.3 : 1)
      })
    )

    for (const site of this.sites) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getGlowTexture(), depthWrite: false, fog: false, transparent: true, opacity: 0 }))
      glow.position.copy(site.top)
      glow.position.y += site.craterRadius * 0.4
      this.glows.push(glow)
      this.add(glow)
    }

    this.sparks = this.win
      ? pool(
          new Puffs(blobGeometry, sparkMaterial, 150, {
            gravity: 1.4,
            drift: new THREE.Vector3(0.4, 0, 0),
            // Grow in, then shrink out, with a quick flicker on top.
            sizeAt: (life) => Math.min(1, life / 0.12) * (1 - life) * (0.75 + 0.25 * Math.sin(life * 40)),
            colorAt: (life, target) => target.lerpColors(sparkYellow, sparkOrange, Math.min(1, life * 1.4))
          })
        )
      : null
    this.leaves = this.win ? new Leaves(world.scene, this.added) : null

    if (this.win) {
      this.words = null
      this.world.fliers.forEach((flier, index) => this.flierHome.set(flier, index * 2.4))
    } else {
      this.words = new SmokeWords(world.scene, this.added, this.sites[0]!, world.home, world.aspect, level)
    }
    this.world.scene.updateMatrixWorld()
  }

  private add(object: THREE.Object3D): void {
    this.world.scene.add(object)
    this.added.push(object)
  }

  update(deltaSeconds: number): void {
    if (this.done) return
    this.time += deltaSeconds
    const t = this.time
    const { duration } = this

    this.placeCamera(t)
    this.eruptions(t, deltaSeconds)
    this.lava.update(deltaSeconds, this.lavaFloor)
    this.column.update(deltaSeconds, -Infinity)
    this.words?.update(t)
    this.cheering(t)
    if (this.win) this.partyTricks(t, deltaSeconds)
    if (t >= duration) this.done = true
  }

  /** Fixes where the camera should be for this moment of the show. */
  private placeCamera(t: number): void {
    const { home, player } = this.world
    const { duration } = this
    // The camera swings over to the show at the start and back at the end.
    // Long enough that the aim turns gently: the volcanoes are far off, so a short swing whips the view round.
    const swing = this.win ? 2.2 : 2.4
    const back = this.win ? 2.0 : 2.2
    this.blend = ease(t / swing) * (1 - ease((t - (duration - back)) / back))
    // A show held while the player is under the sea lifts the camera into the air, where the sky is.
    const minHeight = waterLevel(t) + 2.6

    if (this.win) {
      // Swings round the little T. rex from one side to the other and back, always looking at him.
      const angle = 1.35 * Math.sin(t * 0.5)
      const radius = 10.5
      this.spot.set(player.x + Math.sin(angle) * radius, Math.max(player.y + 3.6, minHeight), player.z + Math.cos(angle) * radius)
      this.look.set(player.x, player.y + 4.6, player.z)
      return
    }

    const site = this.sites[0]!
    const words = this.words!
    this.spot.set(home.x, Math.max(home.y + 0.8, minHeight), home.z)
    // Aim between the middle of the cone and the top of the writing, so both are on screen.
    const aimY = (site.height * 0.3 + words.topY) / 2
    // The camera looks a little to the right of the volcano, so the volcano stands on the left of the
    // screen and the lettering has the rest of the width to itself, clear of the rising smoke.
    this.look.set(site.x, aimY, site.z).addScaledVector(words.right, words.lookShift)

    // The ground shakes while the mountain rumbles, then settles.
    const rumble = ease((t - 1.1) / 0.8) * (1 - ease((t - 4.3) / 1.4))
    if (rumble > 0) {
      this.spot.x += Math.sin(t * 41) * 0.1 * rumble
      this.spot.y += Math.sin(t * 33 + 1) * 0.08 * rumble
      this.look.x += (Math.sin(t * 47) + Math.sin(t * 29) * 0.6) * 0.9 * rumble
      this.look.y += (Math.sin(t * 37 + 2) + Math.sin(t * 23) * 0.5) * 0.9 * rumble
    }
  }

  /** Lava and smoke from every volcano whose turn it is, and the glow over its crater. */
  private eruptions(t: number, dt: number): void {
    this.sites.forEach((site, index) => {
      let glow = 0
      let lavaRate = 0
      let smokeRate = 0
      this.windows.forEach((window, which) => {
        if (window.site !== index) return
        const into = t - window.start
        if (into < 0) return
        const share = into / window.length
        if (share < 1) {
          if (!this.burstDone[which]) {
            // The first blast: a handful of blobs all at once.
            this.burstDone[which] = true
            for (let i = 0; i < (this.win ? 14 : 36); i++) this.throwLava(site)
          }
          // Strongest at the start, then easing off.
          const power = 1 - share * 0.55
          lavaRate = Math.max(lavaRate, (this.win ? 11 : 50) * power)
          smokeRate = Math.max(smokeRate, this.win ? 3.2 : 26)
        }
        const strength = into < 0.25 ? into / 0.25 : share < 1 ? 1 - 0.45 * share : Math.max(0, 0.55 - (into - window.length) / 1.2)
        glow = Math.max(glow, strength)
      })

      this.lavaOwed[index]! += lavaRate * dt
      while (this.lavaOwed[index]! >= 1) {
        this.lavaOwed[index]! -= 1
        this.throwLava(site)
      }
      this.smokeOwed[index]! += smokeRate * dt
      while (this.smokeOwed[index]! >= 1) {
        this.smokeOwed[index]! -= 1
        const speed = this.win ? randomBetween(5, 9) : randomBetween(8, 14)
        this.column.launch(
          site.top,
          new THREE.Vector3(randomBetween(-1.2, 1.2), speed, randomBetween(-1.2, 1.2)),
          site.craterRadius * (this.win ? randomBetween(0.8, 1.3) : randomBetween(1.1, 1.8)),
          this.win ? randomBetween(3.6, 4.6) : randomBetween(2.2, 2.8)
        )
      }

      const sprite = this.glows[index]!
      const flicker = 0.9 + 0.1 * Math.sin(t * 9 + index)
      sprite.scale.setScalar(site.craterRadius * 16 * glow * flicker)
      sprite.material.opacity = Math.min(1, glow * 0.9)
    })
  }

  private throwLava(site: VolcanoSite): void {
    const rise = Math.sqrt(2 * GRAVITY * site.height * randomBetween(this.win ? 0.5 : 0.7, this.win ? 0.9 : 1.3))
    const direction = randomBetween(0, Math.PI * 2)
    const sideways = rise * randomBetween(0.08, 0.3)
    this.lava.launch(
      site.top,
      new THREE.Vector3(Math.cos(direction) * sideways, rise * randomBetween(0.8, 1), Math.sin(direction) * sideways),
      site.height * randomBetween(0.04, 0.075),
      this.win ? 3.2 : 3.4
    )
  }

  /** The animals jump for joy, again and again, and the player jumps with them. */
  private cheering(t: number): void {
    // The level show cheers while the mountain erupts and the words show; the party cheers throughout.
    const from = this.win ? 0.5 : 1.8
    const until = this.win ? this.duration - 1 : 8
    if (t < from || t > until) return
    for (const animal of this.world.jumpers) {
      const due = this.nextJump.get(animal) ?? from + randomBetween(0, 0.7)
      if (t < due) {
        this.nextJump.set(animal, due)
        continue
      }
      const length = animal.playOnce('jump')
      this.nextJump.set(animal, t + (length || 1) + (this.win ? randomBetween(0.1, 0.6) : randomBetween(0.6, 1.4)))
    }
    if (t >= this.nextPlayerJump) this.nextPlayerJump = t + this.world.jumpPlayer() + (this.win ? 0.15 : randomBetween(0.8, 1.4))
  }

  /** Sparks and falling fern leaves fill the air around the player, and the fliers circle above him. */
  private partyTricks(t: number, dt: number): void {
    const { player } = this.world
    const sparking = t > 0.5 && t < this.duration - 3.2
    if (sparking) {
      this.sparksOwed += 42 * dt
      while (this.sparksOwed >= 1) {
        this.sparksOwed -= 1
        const around = randomBetween(0, Math.PI * 2)
        const far = randomBetween(3, 22)
        this.sparks?.launch(
          new THREE.Vector3(player.x + Math.cos(around) * far, player.y + randomBetween(2.5, 18), player.z + Math.sin(around) * far),
          new THREE.Vector3(randomBetween(-1, 1), randomBetween(0, 2.5), randomBetween(-1, 1)),
          randomBetween(0.18, 0.4),
          randomBetween(2.2, 3.2)
        )
      }
    }
    this.sparks?.update(dt, -Infinity)
    const fade = 1 - ease((t - (this.duration - 1.6)) / 1.4)
    this.leaves?.update(t, dt, player, this.spot, t > 0.6 && t < this.duration - 5.5, fade)

    // The fliers are drawn into a wide circle above the player, and let go again at the end.
    const pull = ease((t - 0.3) / 1.6) * (1 - ease((t - (this.duration - 1.8)) / 1.6))
    if (pull <= 0) return
    this.world.fliers.forEach((flier, index) => {
      const angle = (this.flierHome.get(flier) ?? index * 2.4) + t * 0.7
      const radius = 8 + (index % 3) * 2.5
      const height = Math.max(player.y, waterLevel(t)) + 10 + (index % 2) * 2.5
      const want = new THREE.Vector3(player.x + Math.cos(angle) * radius, height, player.z + Math.sin(angle) * radius)
      flier.root.position.lerp(want, pull)
      // Facing along the circle, leaning into the turn.
      const along = Math.atan2(-Math.sin(angle), Math.cos(angle))
      const own = flier.root.rotation.y
      const turn = shortestTurn(own, along)
      flier.root.rotation.y = own + turn * pull
      flier.root.rotation.z = THREE.MathUtils.lerp(flier.root.rotation.z, 0.4, pull)
    })
  }

  /** Takes everything the show added out of the scene and frees what only it used. */
  dispose(): void {
    for (const object of this.added) {
      this.world.scene.remove(object)
      if (object instanceof THREE.InstancedMesh) object.dispose()
      if (object instanceof THREE.Sprite) object.material.dispose()
    }
    this.added.length = 0
    this.done = true
    this.blend = 0
  }
}

/** The smoke that gathers into "Level 2": one puff for each dot of the lettering. */
class SmokeWords {
  readonly mesh: THREE.InstancedMesh
  /** The height of the top of the writing, for the camera. */
  readonly topY: number
  /** Which way is right on the screen, and how far right of the volcano the camera should look. */
  readonly right = new THREE.Vector3()
  readonly lookShift: number
  private readonly target: THREE.Vector3[] = []
  private readonly start: THREE.Vector3[] = []
  private readonly away: THREE.Vector3[] = []
  private readonly size: number[] = []
  private readonly launch: number[] = []
  private readonly release: number[] = []
  private readonly placer = new THREE.Object3D()
  private readonly flight = 1.7
  private readonly driftLength = 1.3

  constructor(scene: THREE.Scene, added: THREE.Object3D[], site: VolcanoSite, home: THREE.Vector3, aspect: number, level: number) {
    const { dots, digitHeight, width } = sampleWords('Level', String(level))
    // The writing stands in a flat sheet across the camera's view, above the crater.
    const toward = new THREE.Vector3(site.x - home.x, 0, site.z - home.z)
    const distance = toward.length()
    toward.normalize()
    const right = this.right.set(-toward.z, 0, toward.x)
    // How much of the sky shows at that distance, and how big the digit may be: a third of the screen, but never wider than the screen allows.
    const seenHeight = 2 * distance * Math.tan(THREE.MathUtils.degToRad(25))
    const seenWidth = seenHeight * aspect
    const digitWorld = Math.min(seenHeight * 0.34, (seenWidth * 0.56 * digitHeight) / width)
    const unit = digitWorld / digitHeight
    // The volcano stands a fifth of the way across the screen and the writing is centred at 0.63 of it.
    // The column of smoke leans right on the wind, but only a few metres, far less than the gap left.
    const volcanoAt = 0.2
    const writingAt = 0.64
    this.lookShift = (0.5 - volcanoAt) * seenWidth
    const writingShift = (writingAt - volcanoAt) * seenWidth
    const bottom = site.height + seenHeight * 0.17
    this.topY = bottom + digitWorld

    const count = dots.length
    this.mesh = new THREE.InstancedMesh(puffGeometry, smokeMaterial, count)
    this.mesh.frustumCulled = false
    const shade = new THREE.Color()
    const order = dots.map((_, index) => index).sort(() => Math.random() - 0.5)
    dots.forEach((dot, index) => {
      this.target.push(
        new THREE.Vector3(site.x, bottom + dot.y * unit, site.z).addScaledVector(toward, -site.craterRadius * 3)
          .addScaledVector(right, writingShift + dot.x * unit + randomBetween(-0.12, 0.12) * dot.step * unit)
          .addScaledVector(toward, randomBetween(-0.5, 0.5) * dot.step * unit)
      )
      this.start.push(site.top.clone().add(new THREE.Vector3(randomBetween(-1, 1), 0, randomBetween(-1, 1)).multiplyScalar(site.craterRadius * 0.6)))
      const outward = new THREE.Vector3().addScaledVector(right, dot.x * unit).multiplyScalar(0.06 / Math.max(unit, 0.001))
      this.away.push(new THREE.Vector3(outward.x + randomBetween(-2, 2), randomBetween(3, 9), outward.z + randomBetween(-2, 2)).multiplyScalar(digitWorld / 40))
      this.size.push(dot.step * unit * randomBetween(0.6, 0.72))
      // The puffs leave the crater one after another, so the writing builds up like a column of smoke.
      this.launch.push(1.9 + (order[index]! / count) * 1.2)
      this.release.push(8.0 + randomBetween(0, 0.45))
      this.mesh.setColorAt(index, shade.setScalar(randomBetween(0.88, 1)))
    })
    scene.add(this.mesh)
    added.push(this.mesh)
    this.update(0)
  }

  update(t: number): void {
    const place = this.placer
    const position = new THREE.Vector3()
    for (let i = 0; i < this.target.length; i++) {
      let scale = 0
      const flown = (t - this.launch[i]!) / this.flight
      if (flown > 0) {
        const settled = ease(flown)
        position.lerpVectors(this.start[i]!, this.target[i]!, settled)
        // The puffs billow on their way up and then settle gently into place.
        scale = this.size[i]! * (0.25 + 0.75 * Math.min(1, settled * 1.3))
        if (flown < 1) position.y += Math.sin(settled * Math.PI) * 2.2
        position.x += Math.sin(t * 1.3 + i) * 0.08 * this.size[i]!
        position.y += Math.sin(t * 1.7 + i * 1.9) * 0.08 * this.size[i]!
        const drifted = (t - this.release[i]!) / this.driftLength
        if (drifted > 0) {
          // The writing lets go: each puff floats off on the wind and shrinks away.
          position.addScaledVector(this.away[i]!, drifted * drifted * 3 + drifted)
          position.addScaledVector(WIND, drifted * 2)
          scale *= Math.max(0, 1 - drifted * drifted)
        }
      }
      place.position.copy(position.setY(scale === 0 ? -1000 : position.y))
      place.scale.setScalar(scale)
      place.updateMatrix()
      this.mesh.setMatrixAt(i, place.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** Fern leaves tumbling down through the air around the player, like confetti. */
class Leaves {
  private readonly mesh: THREE.InstancedMesh
  private readonly count = 120
  private readonly position: THREE.Vector3[]
  private readonly fall: Float32Array
  private readonly sway: Float32Array
  private readonly spin: Float32Array
  private readonly phase: Float32Array
  private readonly size: Float32Array
  private readonly alive: Uint8Array
  private readonly placer = new THREE.Object3D()
  private readonly colour = new THREE.Color()

  constructor(scene: THREE.Scene, added: THREE.Object3D[]) {
    leafGeometry ??= fernFrond().translate(0, -0.5, 0)
    this.mesh = new THREE.InstancedMesh(leafGeometry, leafMaterial, this.count)
    this.mesh.frustumCulled = false
    this.position = Array.from({ length: this.count }, () => new THREE.Vector3())
    this.fall = new Float32Array(this.count)
    this.sway = new Float32Array(this.count)
    this.spin = new Float32Array(this.count)
    this.phase = new Float32Array(this.count)
    this.size = new Float32Array(this.count)
    this.alive = new Uint8Array(this.count)
    this.placer.scale.setScalar(0)
    this.placer.updateMatrix()
    for (let i = 0; i < this.count; i++) {
      this.mesh.setMatrixAt(i, this.placer.matrix)
      this.mesh.setColorAt(i, this.colour.copy(LEAF_COLOURS[i % LEAF_COLOURS.length]!))
      this.fall[i] = randomBetween(1.6, 2.8)
      this.sway[i] = randomBetween(0.6, 1.4)
      this.spin[i] = randomBetween(1.2, 3)
      this.phase[i] = randomBetween(0, 6.3)
      this.size[i] = randomBetween(0.7, 1.1)
    }
    scene.add(this.mesh)
    added.push(this.mesh)
  }

  update(t: number, dt: number, around: THREE.Vector3, eye: THREE.Vector3, spawning: boolean, fade: number): void {
    const place = this.placer
    for (let i = 0; i < this.count; i++) {
      const position = this.position[i]!
      if (!this.alive[i]) {
        // A leaf that is not in the air waits its turn; each is spread out over a few seconds.
        if (!spawning || Math.random() > dt * 1.2) continue
        const angle = randomBetween(0, Math.PI * 2)
        const far = randomBetween(1.5, 18)
        position.set(around.x + Math.cos(angle) * far, around.y + randomBetween(14, 20), around.z + Math.sin(angle) * far)
        this.alive[i] = 1
      }
      position.y -= this.fall[i]! * dt
      position.x += Math.sin(t * this.sway[i]! + this.phase[i]!) * 1.1 * dt
      position.z += Math.cos(t * this.sway[i]! * 0.8 + this.phase[i]!) * 0.8 * dt
      const floor = Math.max(groundHeight(position.x, position.z), waterLevel(t)) + 0.1
      if (position.y < floor) {
        this.alive[i] = 0
        place.scale.setScalar(0)
      } else {
        place.position.copy(position)
        const spin = t * this.spin[i]! + this.phase[i]!
        place.rotation.set(spin, spin * 0.7, Math.sin(spin * 0.5) * 1.2)
        // A leaf that drifts close to the camera shrinks away before it can fill the view, so the air stays
        // full of leaves out in the scene but none ever looms over the lens.
        const near = THREE.MathUtils.smoothstep(position.distanceTo(eye), 4, 9)
        place.scale.setScalar(this.size[i]! * fade * near)
      }
      place.updateMatrix()
      this.mesh.setMatrixAt(i, place.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
