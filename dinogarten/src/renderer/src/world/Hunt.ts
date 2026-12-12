import * as THREE from 'three'
import { hush, say } from '../voice'
import { turnToward } from './angles'
import { groundHeight } from './coast'
import type { Dino } from './Dino'
import type { Navigator, Waypoint } from './navigation'
import type { Obstacle } from './scenery'

// "ABC hunt", the Microraptors' game. Unlike the other lessons it plays out in the world: the flock
// runs to a hiding place, the little T. rex follows, and a letter that is bad at hiding peeks out
// from behind a tree or a rock until the player clicks it. Five letters, then the flock goes home.

// World.ts still imports turnToward from here.
export { turnToward }

export interface HuntRequest {
  /** The dinosaur whose flock hunts, by folder name. Its voice says the lines. */
  id: string
  /** The letters to find, in order, like "ABCDE". Only the ones not found yet: a hunt left early starts again from the rest. */
  letters: string
}

/** What the letter strip on screen needs to know. */
export interface HuntView {
  letters: string
  /** The letters found so far. */
  found: string
}

/** What the checks in the console can see of a hunt. */
export interface HuntState {
  letter: string | null
  found: string
  /** True while the flock is stopped and the letter can be clicked. */
  waiting: boolean
  /** The middle of the hiding letter in CSS pixels, or null while it is not there. */
  letterScreen: { x: number; y: number } | null
}

/** What the hunt needs from the world around it. */
export interface HuntHost {
  camera: THREE.PerspectiveCamera
  canvas: HTMLCanvasElement
  scene: THREE.Scene
  /** Where the camera sits relative to the player, and how high above his feet it aims. */
  cameraOffset: THREE.Vector3
  cameraLookHeight: number
  player: Dino
  navigator: Navigator
  /** The flock's own spots at home. They are out of the walking map while it hunts, and put back at the end, so nobody should end up standing in one. */
  home: Obstacle[]
  /** The trees and rocks that can hide a letter. */
  hideouts: Obstacle[]
  /** Where the other dinosaurs stand: nothing hides beside one of them. */
  others: Array<{ x: number; z: number }>
  walkPlayerTo(x: number, z: number): void
  /** The player stands still where he is. */
  stopPlayer(): void
  playerWalking(): boolean
  /** The player jumps for joy. */
  cheer(): void
  /** The letter strip: shown, updated with each find, and null when it goes away. */
  changed(view: HuntView | null): void
  /** One letter was found (the capital): it is saved at once. */
  found(letter: string): void
  /** Every letter was found. */
  done(): void
}

export interface FlockMember {
  dino: Dino
  home: { x: number; z: number; yaw: number }
}

const FONT = "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Segoe UI', system-ui, sans-serif"
const COLOURS = ['#ff5a5f', '#ff9f1c', '#ffcf2e', '#34c97b', '#25b7c9', '#3d8bff', '#8f6bff', '#ff5fa8']

/** Each letter has its own bright colour, on the hiding letter and on the strip. */
export function letterColour(letter: string): string {
  return COLOURS[(letter.charCodeAt(0) - 65) % COLOURS.length]!
}

const LETTER_HEIGHT = 3
const LETTER_WIDTH = 2.4
/** After this long without a find, the letter steps out and glows. */
const HINT_SECONDS = 8
const ASK_AGAIN_SECONDS = 12
/** How fast the flock's leader runs (a little faster than the player), and how fast the rest chase it. */
const LEAD_SPEED = 5.4
const CHASE_SPEED = 7.5
/** The flock waits for the player once it is further ahead than this. */
const LEAD_LIMIT = 7
/** How tightly the flock bunches while it hunts, compared with how it stands at home. */
const HUNT_BUNCH = 0.6
/**
 * The longest run to a hiding place, measured the way the flock really goes, round trees and rocks. About three
 * seconds, and the T. rex, who is slower than the flock, arrives about two seconds after it.
 */
const LONGEST_RUN = 13
/** The best hiding place is about this far from the player: near enough to see the flock stop, far enough for a run. */
const BEST_RUN = 8
/** Not shorter than this, or the flock has hardly set off before it stops, and the child never sees it lead. */
const SHORTEST_RUN = 5
/** How many of the last hiding places a new one must differ from. The near ones would run out long before the last letter. */
const RECENT_PLACES = 3
/** How high a Microraptor bounces on the spot while it waits. It stands 0.7 tall. It never hops while it runs. */
const WAIT_HOP = 0.5

/** A big chunky capital with a white rim and two googly eyes, drawn the way the game draws its letters. */
function drawLetter(letter: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 320
  const ink = canvas.getContext('2d')!
  const font = `900 250px ${FONT}`
  const x = 128
  const baseline = 275
  ink.font = font
  ink.textAlign = 'center'
  ink.lineJoin = 'round'
  ink.lineWidth = 38
  ink.strokeStyle = '#ffffff'
  ink.strokeText(letter, x, baseline)
  ink.lineWidth = 20
  ink.strokeStyle = '#2b2b45'
  ink.strokeText(letter, x, baseline)
  ink.fillStyle = letterColour(letter)
  ink.fillText(letter, x, baseline)

  // Where the eyes go: a little way down the letter, across the widest stretch of it at that height.
  const probe = document.createElement('canvas')
  probe.width = canvas.width
  probe.height = canvas.height
  const pen = probe.getContext('2d', { willReadFrequently: true })!
  pen.font = font
  pen.textAlign = 'center'
  pen.fillText(letter, x, baseline)
  const top = baseline - pen.measureText(letter).actualBoundingBoxAscent
  const row = Math.round(top + (baseline - top) * 0.3)
  const pixels = pen.getImageData(0, row, canvas.width, 1).data
  let left = 0
  let right = canvas.width - 1
  while (left < right && pixels[left * 4 + 3]! < 128) left++
  while (right > left && pixels[right * 4 + 3]! < 128) right--
  const span = right - left
  const radius = THREE.MathUtils.clamp(span * 0.19, 15, 32)
  const apart = Math.max(radius * 1.1, span * 0.22)
  for (const side of [-1, 1]) {
    const eyeX = (left + right) / 2 + side * apart
    ink.beginPath()
    ink.arc(eyeX, row, radius, 0, Math.PI * 2)
    ink.fillStyle = '#ffffff'
    ink.fill()
    ink.lineWidth = 6
    ink.strokeStyle = '#2b2b45'
    ink.stroke()
    ink.beginPath()
    ink.arc(eyeX + radius * 0.28 * -side, row + radius * 0.22, radius * 0.5, 0, Math.PI * 2)
    ink.fillStyle = '#1d1d1d'
    ink.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function drawGlow(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ink = canvas.getContext('2d')!
  const glow = ink.createRadialGradient(64, 64, 4, 64, 64, 64)
  glow.addColorStop(0, 'rgb(255 250 200 / 1)')
  glow.addColorStop(0.45, 'rgb(255 230 120 / 0.55)')
  glow.addColorStop(1, 'rgb(255 220 100 / 0)')
  ink.fillStyle = glow
  ink.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

type Mood = 'peek' | 'easy' | 'found'

/** The hiding letter: a picture that always faces the camera, wobbling in and out from behind its hideout. */
class HidingLetter {
  readonly pos = new THREE.Vector3()
  /** 0 is tucked behind the hideout, 1 is standing out beside it. */
  private slide = 0.3
  private glow = 0
  private age = 0
  private leaving = false
  private gone = false
  private foundFor = 0
  private readonly picture: THREE.Sprite
  private readonly halo: THREE.Sprite
  private readonly texture: THREE.CanvasTexture

  /** Where the middle of the letter is at a given slide. */
  static spot(hideout: Obstacle, side: number, slide: number): { x: number; z: number } {
    const tuckedX = hideout.x + side * 0.3
    const tuckedZ = hideout.z - hideout.r * 0.8
    const outX = hideout.x + side * (hideout.r + 1.5)
    const outZ = hideout.z + 0.2
    return { x: tuckedX + (outX - tuckedX) * slide, z: tuckedZ + (outZ - tuckedZ) * slide }
  }

  constructor(
    readonly letter: string,
    private readonly scene: THREE.Scene,
    private readonly hideout: Obstacle,
    private readonly side: number,
    glowTexture: THREE.Texture
  ) {
    this.texture = drawLetter(letter)
    this.picture = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }))
    this.picture.renderOrder = 7
    // The glow shines through the leaves, so it can be seen even when the letter is mostly hidden.
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })
    )
    this.halo.renderOrder = 6
    this.scene.add(this.halo, this.picture)
    this.update(0, 0, 'peek')
  }

  /** The letter has been found: it jumps out and lights up. */
  pop(): void {
    this.foundFor = 0.001
  }

  /** Shrinks away, then is gone for good. */
  retire(): void {
    this.leaving = true
    this.age = 0
  }

  get finished(): boolean {
    return this.gone
  }

  update(time: number, deltaSeconds: number, mood: Mood): void {
    this.age += deltaSeconds
    if (this.foundFor > 0) this.foundFor += deltaSeconds
    const wanted = mood === 'peek' ? 0.3 + 0.14 * Math.sin(time * 1.6) : mood === 'easy' ? 0.85 + 0.06 * Math.sin(time * 2.2) : 1.15
    this.slide += (wanted - this.slide) * Math.min(1, 4 * deltaSeconds)
    const spot = HidingLetter.spot(this.hideout, this.side, this.slide)
    const bob = mood === 'found' ? Math.abs(Math.sin(this.foundFor * 7)) * 0.9 * Math.exp(-this.foundFor * 0.9) : 0.06 * Math.sin(time * 3.1)
    this.pos.set(spot.x, groundHeight(spot.x, spot.z) + LETTER_HEIGHT / 2 + 0.1 + bob, spot.z)

    // Pops in with a little overshoot, and shrinks away when it is done.
    const grow = this.leaving ? Math.max(0, 1 - this.age / 0.35) : Math.min(1, this.age / 0.3)
    const overshoot = this.leaving ? grow : 1 + Math.sin(grow * Math.PI) * 0.25
    const pulse = mood === 'found' ? 1 + 0.18 * Math.sin(this.foundFor * 9) : 1
    const scale = grow * overshoot * pulse
    if (this.leaving && grow === 0) this.gone = true
    this.picture.position.copy(this.pos)
    this.picture.scale.set(LETTER_WIDTH * scale, LETTER_HEIGHT * scale, 1)
    this.picture.material.rotation = Math.sin(time * (mood === 'found' ? 11 : 2.6)) * (mood === 'peek' ? 0.1 : 0.16)

    const glowing = mood !== 'peek' && !this.leaving
    this.glow += ((glowing ? 1 : 0) - this.glow) * Math.min(1, 4 * deltaSeconds)
    this.halo.position.copy(this.pos)
    this.halo.scale.setScalar(LETTER_HEIGHT * 1.9 * scale * (1 + 0.08 * Math.sin(time * 5)))
    this.halo.material.opacity = this.glow * (0.5 + 0.12 * Math.sin(time * 6))
  }

  /** Where the middle of the letter is on screen, in CSS pixels, and half its height in pixels. */
  screen(camera: THREE.Camera, canvas: HTMLCanvasElement): { x: number; y: number; radius: number } {
    camera.updateMatrixWorld()
    const bounds = canvas.getBoundingClientRect()
    const centre = this.pos.clone().project(camera)
    const top = this.pos.clone().add(new THREE.Vector3(0, LETTER_HEIGHT / 2, 0)).project(camera)
    const toPixels = (ndc: THREE.Vector3): { x: number; y: number } => ({
      x: bounds.left + ((ndc.x + 1) / 2) * bounds.width,
      y: bounds.top + ((1 - ndc.y) / 2) * bounds.height
    })
    const middle = toPixels(centre)
    return { ...middle, radius: Math.abs(toPixels(top).y - middle.y) }
  }

  dispose(): void {
    this.scene.remove(this.picture, this.halo)
    this.texture.dispose()
    this.picture.material.dispose()
    this.halo.material.dispose()
  }
}

interface Raptor extends FlockMember {
  /** Where it stands in the flock, measured from the middle of the home spots. */
  off: { x: number; z: number }
  /** True while it is running, so that it switches to standing only once, when it has arrived. */
  running: boolean
  /** Each one has its own beat: how fast it hops, how fast its legs go, and where in its hop it starts. */
  hz: number
  rate: number
  phase: number
  leapAt: number
  leapFor: number
}

/** Somewhere to hide a letter, and where the player and the flock stand to look for it. */
interface Stop {
  hideout: Obstacle
  side: number
  player: { x: number; z: number }
  flock: { x: number; z: number }
  /** How far the flock runs to get there, going round things. */
  run: number
}

type Stage = 'run' | 'seek' | 'found' | 'thanks' | 'home'

export class Hunt {
  /** True while the hunt is on: the player cannot walk and nobody else starts a meeting. */
  locked = true
  /** True once the flock is back home and the hunt can be forgotten. */
  over = false

  private stage: Stage = 'run'
  private time = 0
  private stageAt = 0
  private index = 0
  private found = ''
  private readonly members: Raptor[]
  private readonly homeCentre: { x: number; z: number }
  private readonly lead = { x: 0, z: 0 }
  private route: Waypoint[] = []
  private formation = HUNT_BUNCH
  private stop: Stop | null = null
  private letter: HidingLetter | null = null
  private readonly retiring: HidingLetter[] = []
  /** The last few hiding places, so that no letter hides where one of the last few hid. */
  private readonly used: Obstacle[] = []
  private readonly glow = drawGlow()
  private legSeconds = 0
  private spoke = false
  private asking = false
  private lastAsk = 0
  private lastLeap = 0
  private lastCommand = 0
  /** How far the leader was from the player a moment ago, to tell whether it is running away from him. */
  private lastGap = 0
  /** How far apart the flock and the player already were when the leg began: the leader does not wait for that much. */
  private slack = 0
  /** True in a frame where the flock's leader is really running, and the way it is heading (radians). */
  private leadMoving = false
  private leadHeading = 0

  constructor(
    private readonly host: HuntHost,
    flock: FlockMember[],
    private readonly request: HuntRequest
  ) {
    const mean = (pick: (member: FlockMember) => number): number => flock.reduce((total, member) => total + pick(member), 0) / flock.length
    this.homeCentre = { x: mean((member) => member.home.x), z: mean((member) => member.home.z) }
    this.members = flock.map((member, i) => ({
      ...member,
      off: { x: member.home.x - this.homeCentre.x, z: member.home.z - this.homeCentre.z },
      running: false,
      hz: 1.7 + ((i * 0.37) % 1) * 1.3,
      rate: 0.85 + ((i * 0.29) % 1) * 0.6,
      phase: i * 1.9,
      leapAt: -10,
      leapFor: 0
    }))
    this.lead.x = mean((member) => member.dino.root.position.x)
    this.lead.z = mean((member) => member.dino.root.position.z)
    this.host.changed(this.view())
    this.beginRun()
  }

  /** True for a dinosaur this hunt is moving, so the world leaves it alone. */
  controls(dino: unknown): boolean {
    return this.members.some((member) => member.dino === dino)
  }

  /** What the letter strip shows. */
  private view(): HuntView {
    return { letters: this.request.letters, found: this.found }
  }

  state(): HuntState {
    const letter = this.letter
    const screen = letter ? letter.screen(this.host.camera, this.host.canvas) : null
    return {
      letter: this.request.letters[this.index] ?? null,
      found: this.found,
      waiting: this.stage === 'seek' && letter !== null,
      letterScreen: screen ? { x: screen.x, y: screen.y } : null
    }
  }

  /** True when a spot on screen is on the letter, which can only be clicked while the flock waits. Generous on purpose. */
  pointerOver(clientX: number, clientY: number): boolean {
    if (this.stage !== 'seek' || !this.letter) return false
    const { x, y, radius } = this.letter.screen(this.host.camera, this.host.canvas)
    return Math.abs(clientX - x) < Math.max(radius * 1.05, 60) && Math.abs(clientY - y) < Math.max(radius * 1.25, 70)
  }

  /** The player clicked the letter. */
  click(): void {
    if (this.stage !== 'seek' || !this.letter) return
    const letter = this.letter.letter
    this.stage = 'found'
    this.stageAt = this.time
    this.spoke = false
    this.found += letter
    this.host.found(letter)
    this.host.changed(this.view())
    this.letter.pop()
    this.leapAll()
    this.host.cheer()
    this.speakThenMoveOn(`found-${letter}`)
  }

  /**
   * Says a line and, when it is over, lets the stage move on. A line that is cut short counts too, so
   * something else speaking cannot leave the hunt waiting for good. But a cut line that belongs to an
   * earlier stage must not move this one on, so the stage has to be the same as when the line began.
   */
  private speakThenMoveOn(line: string): void {
    const stage = this.stage
    const stageAt = this.stageAt
    void this.speak(line).then(() => {
      if (this.stage === stage && this.stageAt === stageAt) this.spoke = true
    })
  }

  /** The player ended the hunt early: the flock goes home. */
  stopEarly(): void {
    if (this.locked) this.finish(false)
  }

  dispose(): void {
    if (this.locked) hush()
    this.locked = false
    this.over = true
    for (const letter of [this.letter, ...this.retiring]) letter?.dispose()
    this.glow.dispose()
  }

  private speak(line: string): Promise<boolean> {
    return this.locked ? say(this.request.id, line) : Promise.resolve(false)
  }

  private ask(): void {
    this.asking = true
    void this.speak(`seek-${this.request.letters[this.index]}`).then(() => {
      this.asking = false
      this.lastAsk = this.time
    })
  }

  update(deltaSeconds: number): void {
    this.time += deltaSeconds
    this.leadMoving = false
    this.legSeconds += deltaSeconds
    const { player } = this.host
    switch (this.stage) {
      case 'run':
        this.runToStop(deltaSeconds)
        break
      case 'seek': {
        if (this.stop) {
          const spot = this.letter!.pos
          const here = player.root.position
          player.root.rotation.y = turnToward(player.root.rotation.y, Math.atan2(spot.x - here.x, spot.z - here.z), 3 * deltaSeconds)
        }
        if (!this.asking && this.time - this.lastAsk > ASK_AGAIN_SECONDS) this.ask()
        break
      }
      case 'found':
        if (this.spoke && this.time - this.stageAt > 1.4) this.next()
        break
      case 'thanks':
        if (this.time - this.lastLeap > 1.3) this.leapAll()
        if (this.spoke && this.time - this.stageAt > 2.4) {
          this.host.done()
          this.finish(true)
        }
        break
      case 'home':
        this.moveLead(deltaSeconds, false)
        break
    }

    const mood: Mood = this.stage === 'found' ? 'found' : this.time - this.stageAt > HINT_SECONDS ? 'easy' : 'peek'
    this.letter?.update(this.time, deltaSeconds, mood)
    for (const letter of this.retiring) letter.update(this.time, deltaSeconds, 'found')
    for (let i = this.retiring.length - 1; i >= 0; i--) {
      if (!this.retiring[i]!.finished) continue
      this.retiring[i]!.dispose()
      this.retiring.splice(i, 1)
    }
    this.moveFlock(deltaSeconds)
  }

  /** Picks the next hiding place and sets the flock and the player off toward it. */
  private beginRun(): void {
    this.stop = this.plan()
    if (!this.stop) {
      // Nowhere to hide a letter: end kindly.
      this.finish(false)
      return
    }
    this.stage = 'run'
    this.stageAt = this.time
    this.legSeconds = 0
    this.lastGap = 0
    const player = this.host.player.root.position
    this.slack = Math.max(0, Math.hypot(player.x - this.lead.x, player.z - this.lead.z) - 4.5)
    this.route = this.host.navigator.findPath(this.lead.x, this.lead.z, this.stop.flock.x, this.stop.flock.z) ?? [this.stop.flock]
    // The T. rex does not set off yet: he waits for the flock to get ahead (see `runToStop`).
    this.host.stopPlayer()
  }

  private runToStop(deltaSeconds: number): void {
    const stop = this.stop!
    const player = this.host.player.root.position
    this.moveLead(deltaSeconds, true)
    const away = Math.hypot(player.x - stop.player.x, player.z - stop.player.z)
    const walking = this.host.playerWalking()
    if (this.route.length > 0) {
      // The flock goes first and he follows it. He stands and watches until its leader is a few steps off
      // and still running away from him (at the start it may first run past him), then heads for wherever
      // the leader is now, so he takes the flock's way round things and can never get in front. Close
      // behind it, he stops and lets it go on.
      const gap = Math.hypot(player.x - this.lead.x, player.z - this.lead.z)
      const leaving = gap > this.lastGap
      this.lastGap = gap
      if (walking && gap < 2.0) this.host.stopPlayer()
      else if ((walking || (gap > 2.9 && leaving)) && this.legSeconds > 0.15 && this.time - this.lastCommand > 0.25) {
        this.lastCommand = this.time
        this.host.walkPlayerTo(this.lead.x, this.lead.z)
      }
      if (this.legSeconds > 25) player.set(this.lead.x, 0, this.lead.z)
    } else if (away > 0.7 && !walking) {
      // The flock is there. If his walk ended early, ask again, and if it is plainly stuck, carry him the rest of the way.
      if (this.legSeconds > 20) player.set(stop.player.x, 0, stop.player.z)
      else this.host.walkPlayerTo(stop.player.x, stop.player.z)
    }
    if (this.route.length === 0 && away <= 0.7) {
      this.stage = 'seek'
      this.stageAt = this.time
      this.letter = new HidingLetter(this.request.letters[this.index]!, this.host.scene, stop.hideout, stop.side, this.glow)
      this.lastAsk = this.time
      this.ask()
    }
  }

  /** After a find: on to the next letter, or the thanks. */
  private next(): void {
    this.letter?.retire()
    if (this.letter) this.retiring.push(this.letter)
    this.letter = null
    this.index++
    if (this.index < this.request.letters.length) {
      this.beginRun()
      return
    }
    this.stage = 'thanks'
    this.stageAt = this.time
    this.spoke = false
    this.leapAll()
    this.speakThenMoveOn('thanks')
  }

  /** The hunt is finished, one way or the other: the player is free, and the flock hops home. */
  private finish(completed: boolean): void {
    this.locked = false
    this.host.changed(null)
    if (this.letter) this.letter.retire()
    if (this.letter) this.retiring.push(this.letter)
    this.letter = null
    this.stage = 'home'
    this.stageAt = this.time
    this.formation = 1
    this.route = this.host.navigator.findPath(this.lead.x, this.lead.z, this.homeCentre.x, this.homeCentre.z) ?? [this.homeCentre]
    // Whatever the flock was saying is no longer wanted.
    if (!completed) hush()
  }

  /** The leader of the flock runs along its route, and waits when the player falls behind. */
  private moveLead(deltaSeconds: number, waitForPlayer: boolean): void {
    const target = this.route[0]
    if (!target) return
    const player = this.host.player.root.position
    const gap = Math.hypot(player.x - this.lead.x, player.z - this.lead.z)
    // It slows to a stop when the player falls too far behind, and runs on again as he catches up.
    const pace = waitForPlayer && this.host.playerWalking() ? THREE.MathUtils.clamp((LEAD_LIMIT + this.slack - gap) / 2, 0, 1) : 1
    const dx = target.x - this.lead.x
    const dz = target.z - this.lead.z
    const distance = Math.hypot(dx, dz)
    const step = Math.min(distance, LEAD_SPEED * pace * deltaSeconds)
    if (distance > 0.001) {
      this.lead.x += (dx / distance) * step
      this.lead.z += (dz / distance) * step
    }
    if (step >= distance - 0.001) this.route.shift()
    // Creeping along while it waits for the player does not count as running: the flock stands.
    if (deltaSeconds > 0 && distance > 0.001 && step / deltaSeconds > 1) {
      this.leadMoving = true
      this.leadHeading = Math.atan2(dx, dz)
    }
  }

  /** Every member jumps for joy at once, each a little differently. */
  private leapAll(): void {
    this.lastLeap = this.time
    for (const member of this.members) {
      member.leapAt = this.time
      member.leapFor = member.dino.playOnce('jump')
    }
  }

  private moveFlock(deltaSeconds: number): void {
    const player = this.host.player.root.position
    let allSettled = true
    this.members.forEach((member, i) => {
      const root = member.dino.root
      const spot = { x: this.lead.x + member.off.x * this.formation, z: this.lead.z + member.off.z * this.formation }
      const dx = spot.x - root.position.x
      const dz = spot.z - root.position.z
      const distance = Math.hypot(dx, dz)
      // While the leader runs, every member runs with it, even one that has caught its spot: it keeps
      // pace with the spot instead of stopping and starting. Once the leader has stopped, it runs on
      // only until it arrives, then stands (a little slack the other way, so it does not flicker).
      const moving = this.leadMoving || distance > (member.running ? 0.15 : 0.4)
      member.running = moving
      const leaping = this.time - member.leapAt < member.leapFor
      let hop = 0
      if (moving) {
        allSettled = false
        const step = Math.min(distance, CHASE_SPEED * deltaSeconds)
        if (distance > 0.001) {
          root.position.x += (dx / distance) * step
          root.position.z += (dz / distance) * step
        }
        // Facing the way the flock travels. Only one still well behind its spot turns toward the spot.
        const heading = this.leadMoving && distance < 0.8 ? this.leadHeading : Math.atan2(dx, dz)
        root.rotation.y = turnToward(root.rotation.y, heading, 12 * deltaSeconds)
        // Running keeps its feet on the ground. A leap still going when it sets off is ended, not run in.
        member.leapAt = -10
        member.dino.play('run', 0.15, member.rate)
      } else {
        if (!leaping) member.dino.play('idle', 0.2)
        let wanted: number
        if (this.stage === 'seek' && this.letter) {
          // Looking all around for the letter, each at its own pace.
          const toLetter = Math.atan2(this.letter.pos.x - root.position.x, this.letter.pos.z - root.position.z)
          wanted = toLetter + Math.sin(this.time * 0.9 * member.rate + member.phase * 3) * 1.5
        } else if (this.stage === 'home') {
          wanted = member.home.yaw
        } else {
          wanted = Math.atan2(player.x - root.position.x, player.z - root.position.z)
        }
        root.rotation.y = turnToward(root.rotation.y, wanted, 9 * deltaSeconds)
        // A bounce on the spot while it waits, never quite standing still.
        if (this.stage !== 'home') hop = (0.5 + 0.5 * Math.sin(this.time * member.hz * 3.4 + member.phase)) ** 3 * WAIT_HOP
      }
      const leapTime = this.time - member.leapAt
      if (!moving && leapTime >= 0 && leapTime < 1.1) hop += Math.abs(Math.sin((leapTime * Math.PI) / (0.45 + 0.07 * (i % 3)))) * 0.9 * (1 - leapTime / 1.1)
      root.position.y = groundHeight(root.position.x, root.position.z) + hop
    })
    if (this.stage === 'home' && this.route.length === 0 && allSettled) this.over = true
  }

  /** How far the flock has to run to a spot, going round things as the path-finder does. Infinity when there is no way. */
  private runLength(to: { x: number; z: number }): number {
    const path = this.host.navigator.findPath(this.lead.x, this.lead.z, to.x, to.z)
    if (!path) return Infinity
    let length = 0
    let at: { x: number; z: number } = this.lead
    for (const point of path) {
      length += Math.hypot(point.x - at.x, point.z - at.z)
      at = point
    }
    return length
  }

  /**
   * Chooses where the next letter hides: a tree or rock on dry land, a short run from here, away from
   * every other dinosaur, with a spot for the T. rex to stand where the letter shows to one side of him
   * on screen, clear of the strip at the top and of the T. rex himself.
   *
   * A long run is the worst thing for the child, who waits through all of it in silence, so it is the very
   * last rule to give way: every other rule is let go first, one by one, before a longer run is allowed.
   */
  private plan(): Stop | null {
    const runs = new Map<Obstacle, number>()
    for (const longest of [LONGEST_RUN, LONGEST_RUN * 1.25, LONGEST_RUN * 1.6, LONGEST_RUN * 2.3, Infinity]) {
      for (const rules of [
        { recent: RECENT_PLACES, mustShow: true, shortest: SHORTEST_RUN },
        { recent: RECENT_PLACES, mustShow: false, shortest: SHORTEST_RUN },
        { recent: RECENT_PLACES, mustShow: false, shortest: 0 },
        { recent: 1, mustShow: false, shortest: 0 }
      ]) {
        const stop = this.search({ ...rules, longest, apart: 7 }, runs)
        if (!stop) continue
        this.used.push(stop.hideout)
        if (this.used.length > RECENT_PLACES) this.used.shift()
        return stop
      }
    }
    // Nothing at all: let every place be used again, and try once more with nothing barred.
    this.used.length = 0
    return this.search({ recent: 0, mustShow: false, shortest: 0, longest: Infinity, apart: 7 }, runs)
  }

  /** The first hiding place that suits all of these rules, nearest the best distance first, or null. `runs` remembers each place's measured run. */
  private search(rules: { recent: number; mustShow: boolean; shortest: number; longest: number; apart: number }, runs: Map<Obstacle, number>): Stop | null {
    const { host } = this
    const from = host.player.root.position
    const barred = this.used.slice(-rules.recent)
    const pool = host.hideouts.filter(
      (hideout) =>
        !barred.includes(hideout) &&
        groundHeight(hideout.x, hideout.z) === 0 &&
        host.others.every((other) => Math.hypot(other.x - hideout.x, other.z - hideout.z) > rules.apart)
    )
    // The best are not far, so that nobody waits long, but with some luck in it so each hunt differs.
    const ranked = pool
      .map((hideout) => ({ hideout, score: Math.abs(Math.hypot(hideout.x - from.x, hideout.z - from.z) - BEST_RUN) + Math.random() * 5 }))
      .sort((a, b) => a.score - b.score)
    const camera = host.camera.clone()
    const seen = new THREE.Vector3()
    // A hiding place that looks near can be a long way round (a row of trees in between), so the run is
    // measured, once for each place.
    places: for (const { hideout } of ranked) {
      const side = Math.random() < 0.5 ? 1 : -1
      for (const s of [side, -side]) {
        const middle = HidingLetter.spot(hideout, s, 0.55)
        for (const across of [3.4, 2.8, 4, 2.4]) {
          for (const back of [3.2, 4.4, 2.4]) {
            const player = { x: middle.x - s * across, z: middle.z + back }
            const flock = { x: player.x + (middle.x - player.x) * 0.45, z: player.z + (middle.z - player.z) * 0.45 }
            if (!host.navigator.canStand(player.x, player.z) || !host.navigator.canStand(flock.x, flock.z)) continue
            if (groundHeight(player.x, player.z) !== 0) continue
            if (host.others.some((other) => Math.hypot(other.x - player.x, other.z - player.z) < 5)) continue
            if (host.home.some((spot) => Math.hypot(spot.x - player.x, spot.z - player.z) < spot.r + 1.5)) continue
            if (rules.mustShow) {
              // With the camera where it will be, is the letter in the open part of the screen?
              camera.position.set(player.x, 0, player.z).add(host.cameraOffset)
              camera.lookAt(player.x, host.cameraLookHeight, player.z)
              camera.updateMatrixWorld()
              seen.set(middle.x, LETTER_HEIGHT / 2, middle.z).project(camera)
              if (Math.abs(seen.x) < 0.36 || Math.abs(seen.x) > 0.78 || seen.y < -0.35 || seen.y > 0.5) continue
            }
            const run = runs.get(hideout) ?? this.runLength(flock)
            runs.set(hideout, run)
            if (run > rules.longest || run < rules.shortest) continue places
            return { hideout, side: s, player, flock, run }
          }
        }
      }
    }
    return null
  }
}
