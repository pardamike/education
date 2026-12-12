import * as THREE from 'three'
import playerModelUrl from '@content/player/model.glb?url'
import playerLook from '@content/player/player.json'
import type { Lesson } from '../lessons/types'
import { Dino, type Creature, type DinoLook } from './Dino'
import { Flier, type FlySpec } from './Flier'
import { SeaReptile, type SeaReptileKind, type SwimSpec } from './SeaReptile'
import { groundHeight, keepInWorld, waterLevel } from './coast'
import { Hunt, turnToward, type HuntRequest, type HuntState, type HuntView } from './Hunt'
import { Celebration } from './celebration'
import { Navigator } from './navigation'
import { drawPortraits } from './portraits'
import { Ripples } from './ripples'
import { buildScenery, SKY_COLOR, type Obstacle } from './scenery'
import { SeeThrough } from './seeThrough'

/** One dinosaur you can meet. This is the shape of content/dinos/<id>/dino.json. */
export interface DinoDefinition {
  name: string
  sayIt: string
  eats: string
  /** Where it stands: [x, z] in world units. The player starts at [0, 0]. */
  position: [number, number]
  /** Which way it faces, in degrees. 0 looks straight at the camera. */
  facing: number
  /** Set to false for giants, which stand still instead of swinging round to watch the player. */
  turnsToPlayer?: boolean
  /** How close the player can get to its middle, in world units. Left out, the two stop nose to nose. */
  personalSpace?: number
  /** For an animal built in code, which one. It then needs no model.glb. */
  madeInCode?: SeaReptileKind
  /** For an animal that swims about on its own: where it patrols. It then ignores `position` and `facing`. */
  swims?: SwimSpec
  /** For an animal that flies about on its own: the patch of sky it patrols. It then ignores `position` and `facing`. */
  flies?: FlySpec
  /** Makes a whole group of this animal instead of one, scattered up to `spread` away from `position`. */
  flock?: { count: number; spread: number }
  /** The lesson it gives once it has introduced itself. Left out, it only says hello. */
  lesson?: Lesson
  /** Which voice speaks its lines. Only the voice tool in tools/voices reads this. */
  voice?: { name: string; speed?: number }
  look: DinoLook
}

/** A dinosaur the player has walked up to: what the screen needs in order to introduce it. */
export interface Meeting {
  /** The dinosaur's folder name in content/dinos. Its spoken lines are filed under this. */
  id: string
  name: string
  sayIt: string
  eats: string
  lesson?: Lesson
  /** Goes up by one each time a meeting starts, so meeting the same dinosaur twice counts as two meetings. */
  visit: number
}

// Every folder in content/dinos is picked up automatically: add a folder, get a dinosaur.
const definitions = import.meta.glob<DinoDefinition>('@content/dinos/*/dino.json', {
  eager: true,
  import: 'default'
})
const modelUrls = import.meta.glob<string>('@content/dinos/*/model.glb', {
  eager: true,
  query: '?url',
  import: 'default'
})

const PLAYER_SPEED = 4.3
/**
 * How fast the run animation plays. At normal rate the little T. rex's stride covers about
 * 2.9 units a second, so 1.5 keeps its feet from sliding at PLAYER_SPEED. Retune both together.
 */
const PLAYER_RUN_RATE = 1.5
const PLAYER_RADIUS = 0.7
/** In water deeper than this the player slows down, as if wading. */
const WADING_DEPTH = 0.5
const WADING_SPEED = 0.7
/** Once the water is deeper than this he is fully under, and swims along just above the sea floor. */
const SWIMMING_DEPTH = 2.4
const SWIMMING_SPEED = 0.85
/** The colour of the water when the camera is under it. */
const DEEP_COLOR = new THREE.Color('#2a7fae')
const SKY = new THREE.Color(SKY_COLOR)
const SUN_OFFSET = new THREE.Vector3(-10, 24, 14)
/** The camera never comes closer than this to the pair in a meeting, however small they are on screen. */
const MIN_MEETING_DISTANCE = 4.2
/** The lessons played on the keyboard. */
const KEYBOARD_LESSONS = ['type-it', 'type-name', 'find-key']
/** A waiting dinosaur turns to watch the player inside this distance. */
const NOTICE_DISTANCE = 9

interface Neighbour {
  /** The dinosaur's folder name in content/dinos. */
  id: string
  definition: DinoDefinition
  dino: Creature
  /** Its head, which is what the camera frames in a meeting. */
  head: THREE.Object3D | null
  /** True once it has met the player, until he walks well away. Stops a finished meeting starting again at once. */
  greeted: boolean
  /** Where the player stood when a swimmer or flier met him, so it can greet him again once he has moved well off. */
  greetedAt: THREE.Vector3 | null
  homeYaw: number
  turns: boolean
  /** True for an animal that moves itself around; the world then leaves its position and heading alone. */
  roams: boolean
  /** The player counts as standing with this dinosaur when their centres are closer than this. */
  reach: number
}

export class World {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900)
  private readonly sun = new THREE.DirectionalLight('#fff3d6', 2.4)
  private readonly skyLight = new THREE.HemisphereLight('#ffffff', '#9ccf7a', 1.5)
  private readonly fog = new THREE.Fog(SKY_COLOR, 90, 430)
  private readonly background = new THREE.Color(SKY_COLOR)
  /** 0 on land, rising to 1 as the player goes from wading to swimming underwater. */
  private swimming = 0
  /** 0 with the camera in the air, 1 with it underwater. Eases between the two so the change is gentle. */
  private underwater = 0
  private readonly raycaster = new THREE.Raycaster()
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly marker: THREE.Mesh
  private readonly cameraFocus = new THREE.Vector3()
  /** Where the camera sits relative to the player, and how high above the ground it aims. */
  private readonly cameraOffset = new THREE.Vector3(0, 4.2, 8)
  /** Aiming a little above the player leaves a band of sky for the volcanoes. */
  private readonly cameraLookHeight = 2.3
  private readonly listeners = new AbortController()
  private readonly resizeObserver: ResizeObserver
  private readonly keysDown = new Set<string>()
  private readonly obstacles: Obstacle[]
  private readonly updateScenery: (timeSeconds: number, deltaSeconds: number) => void
  private readonly blowBubble: (from: THREE.Vector3) => void
  private readonly setWaterOpacity: (opacity: number) => void
  private secondsToNextBubble = 0
  private readonly neighbours: Neighbour[] = []
  private hideouts: Obstacle[] = []
  private readonly seeThrough = new SeeThrough()

  /** Called when the player starts standing with a dinosaur, and with null when he walks off again. */
  onMeeting: (meeting: Meeting | null) => void = () => {}
  /** Called when an ABC hunt starts and after each letter found, with the strip to show, and with null when it ends. */
  onHunt: (hunt: HuntView | null) => void = () => {}
  /** Called when a hunt was finished: the dinosaur's folder name, and how many levels its lesson has. */
  onHuntDone: (dinosaur: string) => void = () => {}
  /** Called each time a letter is found in a hunt: the dinosaur's folder name, and the letter. */
  onHuntFound: (dinosaur: string, letter: string) => void = () => {}
  /** The ABC hunt going on, until the flock is back home. */
  private hunt: Hunt | null = null
  /** Called when a level-up or party show starts (true) and when it is over (false). */
  onShow: (playing: boolean) => void = () => {}
  /** The level-up or the party, while one is playing. Nobody walks or meets anyone meanwhile. */
  private show: Celebration | null = null
  private showEnded: (() => void) | null = null
  private showPromise: Promise<void> | null = null
  /** The dinosaur the player is standing with, if any. */
  private meeting: Neighbour | null = null
  private visits = 0
  private secondsStanding = 0
  /** True while the player is not walking. Fliers only come down to hover when he stands still. */
  private standingStill = false
  /** While this is in the future the player is jumping for joy, and is left to finish. */
  private cheeringUntil = 0
  /** 0 while the camera follows the player, 1 while it frames a meeting. It eases between the two. */
  private meetingView = 0
  private readonly meetingSpot = new THREE.Vector3()
  private readonly meetingLook = new THREE.Vector3()
  /** Where the dinosaur's face is, measured from the dinosaur, so the camera holds steady while the animal shifts about. */
  private readonly faceInDino = new THREE.Vector3()
  /** Which side of the pair the camera sits on: 1, -1, or 0 before it has been chosen. */
  private meetingSide = 0
  /** False until the first framing of a meeting, which is taken as it is; after that the framing eases so it never jitters. */
  private meetingFitted = false
  private readonly fitCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 900)
  private readonly cameraSpot = new THREE.Vector3()
  private readonly cameraLook = new THREE.Vector3()

  private player: Dino | null = null
  /** True while nobody is playing (the player picker is up): the mouse and the keys do nothing. */
  private paused = true
  /** The colours of whoever is playing, kept so they can go on a T. rex that has not finished loading. */
  private playerColours: { body: string; belly: string } | null = null
  /** Ripples for the player and for each dinosaur that stands in water. */
  private readonly ripples: Array<{ dino: Creature; rings: Ripples }> = []
  private timeSeconds = 0
  /** Where the player has been told to walk to, or null when standing still or steered by keys. */
  private target: THREE.Vector3 | null = null
  /** The points still to walk through on the way there. The last one is the target itself. */
  private route: THREE.Vector3[] = []
  private navigator: Navigator | null = null
  /** Used to notice when the player has stopped getting anywhere. */
  private readonly lastProgressAt = new THREE.Vector3()
  private secondsWithoutProgress = 0
  private lastFrameMs = 0
  private disposed = false

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true

    this.scene.background = this.background
    this.scene.fog = this.fog

    this.scene.add(this.skyLight)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -26
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 26
    this.sun.shadow.camera.near = 1
    this.sun.shadow.camera.far = 90
    this.sun.shadow.normalBias = 0.04
    this.scene.add(this.sun, this.sun.target)

    const onTheGround = Object.values(definitions).filter((definition) => !definition.flies)
    const dinoSpots = onTheGround.map((definition) => ({
      x: definition.position[0],
      z: definition.position[1],
      r: definition.flock ? definition.flock.spread + 1.5 : definition.look.height * 2
    }))
    const scenery = buildScenery([{ x: 0, z: 0, r: 5 }, ...dinoSpots])
    this.scene.add(scenery.group)
    this.obstacles = scenery.obstacles
    this.updateScenery = scenery.update
    for (const tree of scenery.trees) this.seeThrough.add(tree.object, tree.radius, tree.height)
    this.hideouts = scenery.hideouts
    this.blowBubble = scenery.blowBubble
    this.setWaterOpacity = scenery.setWaterOpacity

    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.68, 32),
      // Drawn on top of everything, so ferns and seagrass never hide where he is heading.
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false })
    )
    this.marker.renderOrder = 10
    this.marker.rotation.x = -Math.PI / 2
    this.marker.position.y = 0.08
    this.marker.visible = false
    this.scene.add(this.marker)

    const { signal } = this.listeners
    canvas.addEventListener('pointerdown', this.onPointer, { signal })
    canvas.addEventListener('pointermove', this.onPointer, { signal })
    window.addEventListener('keydown', this.onKeyDown, { signal })
    window.addEventListener('keyup', (event) => this.keysDown.delete(event.code), { signal })
    window.addEventListener('blur', () => this.keysDown.clear(), { signal })

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.resize()

    this.placeCamera(1)
    this.renderer.setAnimationLoop(this.frame)

    // Lets automated checks (and curious developers) drive the game from the console.
    window.dinogarten = {
      world: this,
      walkTo: (x, z) => this.walkTo(x, z),
      meet: (id) => this.meetForTest(id),
      celebrate: (level) => this.celebrateLevel(level),
      win: () => this.celebrateWin(),
      state: () => ({
        loaded: this.player !== null,
        walking: this.target !== null,
        x: this.player?.root.position.x ?? 0,
        z: this.player?.root.position.z ?? 0,
        meeting: this.meeting?.id ?? null,
        celebrating: this.show !== null,
        hunt: this.hunt?.locked ? this.hunt.state() : null
      })
    }
  }

  /**
   * Test hook: puts the player where the animal can be met, so the ordinary meeting starts by itself.
   * A land animal: just beside it. A swimmer: under water inside its sea. A flier: on dry ground under its sky.
   * Returns false only when there is no such animal.
   */
  private meetForTest(id: string): boolean {
    const neighbour = this.neighbours.find((n) => n.id === id)
    if (!neighbour || !this.player || this.show) return false
    if (this.meeting) this.endMeeting()
    this.stopWalking()
    const player = this.player.root.position
    const spot = neighbour.dino.root.position
    if (neighbour.roams) {
      const spec = neighbour.definition.swims ?? neighbour.definition.flies
      const [centreX, centreZ] = spec?.around ?? [spot.x, spot.z]
      const swims = Boolean(neighbour.definition.swims)
      // A swimmer is met in deep water; a flier from dry ground or the shallows, with his head well out of the water.
      const fits = (x: number, z: number): boolean => {
        const floor = groundHeight(x, z)
        const suits = swims ? waterLevel(0) - floor > SWIMMING_DEPTH + 1.5 : floor > -1
        return suits && this.obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + PLAYER_RADIUS + 1.5)
      }
      // Every spot on a grid inside the animal's patch, best first.
      const reachX = (spec?.width ?? 0) + 3
      const reachZ = (spec?.length ?? 0) + 3
      const spots: Array<[number, number]> = []
      for (let gx = -reachX; gx <= reachX; gx += 2) {
        for (let gz = -reachZ; gz <= reachZ; gz += 2) {
          if ((gx / reachX) ** 2 + (gz / reachZ) ** 2 < 1) spots.push([centreX + gx, centreZ + gz])
        }
      }
      // A swimmer must not be put on top of: aim for a spot a good way off, so it has to swim over. A flier just takes the nearest.
      const score = (p: [number, number]): number => {
        const away = Math.hypot(p[0] - spot.x, p[1] - spot.z)
        return swims ? Math.abs(away - 13) : away
      }
      spots.sort((p, q) => score(p) - score(q))
      const [x, z] = spots.find(([sx, sz]) => fits(sx, sz)) ?? [centreX, centreZ]
      player.set(x, swims ? groundHeight(x, z) + 0.6 : groundHeight(x, z), z)
      if (swims) this.swimming = 1
    } else {
      if (neighbour.reach <= 0) return false
      player.set(spot.x, 0, spot.z + neighbour.reach * 0.85)
    }
    neighbour.greeted = false
    neighbour.greetedAt = null
    this.secondsStanding = 0
    return true
  }

  /** Loads the player and every dinosaur in content/dinos, then puts them in the world. */
  async load(): Promise<void> {
    const entries = Object.entries(definitions).flatMap(([path, definition]) => {
      const modelUrl = modelUrls[path.replace(/dino\.json$/, 'model.glb')]
      if (!modelUrl && !definition.madeInCode) throw new Error(`${path} has no model.glb beside it`)
      const id = path.split('/').at(-2)!
      if (!definition.flock) return [{ id, definition, modelUrl }]
      // A flock is the same animal several times over, each a little different in size and facing,
      // spread out in a spiral so that no two stand on the same spot.
      const { count, spread } = definition.flock
      return Array.from({ length: count }, (_, i) => {
        const distance = spread * Math.sqrt((i + 0.5) / count)
        const angle = i * 2.4
        const member: DinoDefinition = {
          ...definition,
          position: [
            definition.position[0] + Math.cos(angle) * distance,
            definition.position[1] + Math.sin(angle) * distance
          ],
          facing: definition.facing + ((i * 47) % 90) - 45,
          look: { ...definition.look, height: definition.look.height * (0.85 + ((i * 0.618) % 1) * 0.3) }
        }
        return { id, definition: member, modelUrl }
      })
    })

    const [player, ...others] = await Promise.all([
      Dino.load(playerModelUrl, playerLook),
      ...entries.map(({ definition, modelUrl }): Promise<Creature> | Creature =>
        modelUrl
          ? definition.flies
            ? Flier.load(modelUrl, definition.look, definition.flies)
            : Dino.load(modelUrl, definition.look)
          : new SeaReptile(
              definition.madeInCode ?? 'mosasaurus',
              definition.look,
              definition.swims ?? { around: definition.position, width: 20, length: 8, depth: 6 }
            )
      )
    ])
    if (this.disposed) return

    others.forEach((dino, index) => {
      const { id, definition } = entries[index]!
      this.scene.add(dino.root)
      const head = dino.root.getObjectByName('Head') ?? dino.root.getObjectByName('head') ?? null
      if (definition.swims || definition.flies) {
        // A swimmer or a flier places and steers itself, and is never in the way.
        this.neighbours.push({ id, definition, dino, head, greeted: false, greetedAt: null, homeYaw: 0, turns: false, roams: true, reach: 0 })
        return
      }
      const [x, z] = definition.position
      const homeYaw = THREE.MathUtils.degToRad(definition.facing)
      dino.root.position.set(x, groundHeight(x, z), z)
      dino.root.rotation.y = homeYaw
      // By default, big enough that the two stop nose to nose with a little gap, not overlapping.
      const r = definition.personalSpace ?? dino.radius + player.radius + 0.2
      this.obstacles.push({ x, z, r })
      this.seeThrough.add(dino.root, dino.radius * 0.55, dino.height)
      this.neighbours.push({
        id,
        definition,
        dino,
        head,
        greeted: false,
        greetedAt: null,
        homeYaw,
        turns: definition.turnsToPlayer ?? true,
        roams: false,
        reach: r + PLAYER_RADIUS + 1
      })
    })

    // Turn first, then tip forward: lets him lean into a swim whichever way he is facing.
    player.root.rotation.order = 'YXZ'
    this.scene.add(player.root)
    this.player = player
    this.wearColours()

    // Every obstacle is known now, so the routes around them can be worked out.
    this.navigator = new Navigator(this.obstacles, PLAYER_RADIUS + 0.2)

    for (const dino of [player, ...others]) {
      const rings = new Ripples(dino.radius * 0.5)
      this.scene.add(rings.group)
      this.ripples.push({ dino, rings })
    }
  }

  /**
   * One small picture of each animal, as a data URL by animal id (the flock has one). Waits until the world
   * has loaded and a frame or two has posed everyone, then draws them in one go without touching the scene.
   */
  async portraits(): Promise<Record<string, string>> {
    while (!this.player && !this.disposed) await new Promise((resolve) => window.setTimeout(resolve, 50))
    // A frame or two lets every animal take its pose. The timer covers a window that is not drawing.
    await new Promise((resolve) => {
      window.setTimeout(resolve, 250)
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
    })
    if (this.disposed) return {}
    const first = new Map<string, Neighbour>()
    for (const neighbour of this.neighbours) if (!first.has(neighbour.id)) first.set(neighbour.id, neighbour)
    const subjects = [...first.values()].map((neighbour) => {
      const { dino, head } = neighbour
      dino.root.updateMatrixWorld(true)
      // The head bone if it has one, else the face spot some animals carry, else the top of the animal.
      const place = head
        ? head.getWorldPosition(new THREE.Vector3())
        : dino.face
          ? dino.root.localToWorld(dino.face.clone())
          : dino.root.position.clone().setY(dino.root.position.y + dino.height)
      return { id: neighbour.id, root: dino.root, head: place }
    })
    return drawPortraits(this.renderer, subjects, this.sun, this.skyLight)
  }

  dispose(): void {
    this.disposed = true
    this.hunt?.dispose()
    this.endShow()
    this.listeners.abort()
    this.resizeObserver.disconnect()
    this.renderer.setAnimationLoop(null)
    this.renderer.dispose()
    delete window.dinogarten
  }

  /** Starts the game for one player, or carries it on: the little T. rex takes that player's colours. */
  play(colours: { body: string; belly: string }): void {
    this.playerColours = colours
    this.wearColours()
    this.paused = false
    // Whoever he is standing beside says hello again, in case somebody new has taken over.
    for (const neighbour of this.neighbours) neighbour.greeted = false
    this.secondsStanding = 0
  }

  /** Stops the game while the player picker is up. The world carries on moving behind it. */
  pause(): void {
    this.paused = true
    this.keysDown.clear()
    this.stopWalking()
    if (this.meeting) this.endMeeting()
    this.hunt?.stopEarly()
  }

  private wearColours(): void {
    if (!this.playerColours) return
    // These are the names of the body and belly colours in the T. rex model.
    this.player?.recolour({ Green: this.playerColours.body, LightGreen: this.playerColours.belly })
  }

  /** Sends the player walking to a spot on the ground. */
  walkTo(x: number, z: number, showMarker = true): void {
    if (this.show) return
    const target = new THREE.Vector3(x, 0, z)
    keepInWorld(target)
    // A click on a tree, the pond or a dinosaur means "go there", so aim for the nearest edge.
    for (const obstacle of this.obstacles) {
      const reach = obstacle.r + PLAYER_RADIUS + 0.15
      const dx = target.x - obstacle.x
      const dz = target.z - obstacle.z
      const distance = Math.hypot(dx, dz)
      if (distance >= reach) continue
      const from = this.player?.root.position ?? target
      const awayX = distance > 0.001 ? dx / distance : from.x - obstacle.x
      const awayZ = distance > 0.001 ? dz / distance : from.z - obstacle.z
      const length = Math.hypot(awayX, awayZ) || 1
      target.x = obstacle.x + (awayX / length) * reach
      target.z = obstacle.z + (awayZ / length) * reach
    }
    const from = this.player?.root.position
    const path = from && this.navigator ? this.navigator.findPath(from.x, from.z, target.x, target.z) : null
    // With no route to follow (nothing loaded yet, or no way round), head straight there.
    this.route = path ? path.map((point) => new THREE.Vector3(point.x, 0, point.z)) : [target]
    this.target = target
    this.secondsWithoutProgress = 0
    if (from) this.lastProgressAt.copy(from)
    this.marker.position.set(target.x, groundHeight(target.x, target.z) + 0.08, target.z)
    this.marker.visible = showMarker
  }

  private stopWalking(): void {
    this.target = null
    this.route = []
    this.marker.visible = false
  }

  private readonly onPointer = (event: PointerEvent): void => {
    if (this.paused) return
    // During a hunt the only thing to click is the hiding letter.
    if (this.hunt?.locked) {
      const over = this.hunt.pointerOver(event.clientX, event.clientY)
      this.canvas.style.cursor = over ? 'pointer' : 'default'
      if (over && event.type === 'pointerdown') this.hunt.click()
      return
    }
    // Holding the button and dragging keeps steering; a plain hover does nothing.
    if (event.type === 'pointermove' && event.buttons === 0) return
    const bounds = this.canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    )
    this.raycaster.setFromCamera(pointer, this.camera)
    // The sea floor is lower than the land, so aim at flat ground first, then again at the height found there.
    const spot = new THREE.Vector3()
    this.groundPlane.constant = 0
    for (let pass = 0; pass < 8; pass++) {
      if (!this.raycaster.ray.intersectPlane(this.groundPlane, spot)) return
      this.groundPlane.constant = -groundHeight(spot.x, spot.z)
    }
    // During a meeting, a click on the dinosaur or right beside the player is not a request to walk off.
    if (this.meeting && this.player) {
      const dino = this.meeting.dino.root.position
      const player = this.player.root.position
      if (Math.hypot(spot.x - dino.x, spot.z - dino.z) < this.meeting.reach) return
      if (Math.hypot(spot.x - player.x, spot.z - player.z) < 1.5) return
    }
    this.walkTo(spot.x, spot.z)
  }

  /** A little celebration for a right answer: the dinosaur and the player both jump for joy. */
  cheer(): void {
    const dino = this.meeting?.dino
    if (dino instanceof Dino) dino.playOnce('jump')
    if (this.player) this.cheeringUntil = this.timeSeconds + this.player.playOnce('jump')
  }

  /** The meeting card has called the flock to hunt: the meeting ends, and the flock sets off with the player behind it. */
  startHunt(request: HuntRequest): void {
    const player = this.player
    const flock = this.neighbours.filter((neighbour) => neighbour.id === request.id && neighbour.dino instanceof Dino)
    if (this.hunt || !player || !this.navigator || flock.length === 0) return
    this.stopWalking()
    if (this.meeting) this.endMeeting()
    this.canvas.style.cursor = 'default'
    this.hunt = new Hunt(
      {
        camera: this.camera,
        canvas: this.canvas,
        scene: this.scene,
        cameraOffset: this.cameraOffset,
        cameraLookHeight: this.cameraLookHeight,
        player,
        navigator: this.navigator,
        hideouts: this.hideouts,
        others: this.neighbours
          .filter((neighbour) => neighbour.id !== request.id && !neighbour.roams)
          .map((neighbour) => ({ x: neighbour.dino.root.position.x, z: neighbour.dino.root.position.z })),
        walkPlayerTo: (x, z) => this.walkTo(x, z, false),
        stopPlayer: () => this.stopWalking(),
        playerWalking: () => this.target !== null,
        cheer: () => this.cheer(),
        changed: (view) => this.onHunt(view),
        found: (letter) => this.onHuntFound(request.id, letter),
        done: () => this.onHuntDone(request.id)
      },
      flock.map((neighbour) => ({
        dino: neighbour.dino as Dino,
        home: { x: neighbour.definition.position[0], z: neighbour.definition.position[1], yaw: neighbour.homeYaw }
      })),
      request
    )
  }

  /**
   * Of these animals (folder names), the one whose home is nearest the player, or null if there is none.
   * The home is where it stands in dino.json, so a flock counts as one place and nothing moves it.
   */
  nearest(ids: string[]): string | null {
    const player = this.player
    if (!player) return null
    let best: string | null = null
    let bestDistance = Infinity
    for (const neighbour of this.neighbours) {
      if (!ids.includes(neighbour.id)) continue
      const [x, z] = neighbour.definition.position
      const distance = Math.hypot(x - player.root.position.x, z - player.root.position.z)
      if (distance < bestDistance) {
        best = neighbour.id
        bestDistance = distance
      }
    }
    return best
  }

  /** A volcano erupts and its smoke writes the new level. Resolves when the camera is back on the player. */
  celebrateLevel(next: number): Promise<void> {
    return this.startShow('level', next)
  }

  /** The party for winning the game: every volcano, sparks, leaves, everyone jumping. Resolves when it is over. */
  celebrateWin(): Promise<void> {
    return this.startShow('win')
  }

  private startShow(kind: 'level' | 'win', level = 2): Promise<void> {
    const player = this.player
    if (this.showPromise) return this.showPromise
    if (!player) return Promise.resolve()
    // The meeting ends here, so the camera lets go of the animal before it turns to the volcano.
    if (this.meeting) this.endMeeting()
    this.stopWalking()
    this.keysDown.clear()
    this.show = new Celebration(
      {
        scene: this.scene,
        aspect: this.camera.aspect,
        home: player.root.position.clone().add(this.cameraOffset),
        player: player.root.position,
        jumpPlayer: () => {
          const length = player.playOnce('jump')
          this.cheeringUntil = this.timeSeconds + length
          return length
        },
        jumpers: this.neighbours.flatMap((neighbour) => (neighbour.dino instanceof Dino ? [neighbour.dino] : [])),
        fliers: this.neighbours.filter((neighbour) => neighbour.definition.flies).map((neighbour) => neighbour.dino)
      },
      kind,
      level
    )
    this.showPromise = new Promise((resolve) => {
      this.showEnded = resolve
    })
    this.onShow(true)
    return this.showPromise
  }

  /** Clears the show away, and lets whoever is waiting for it carry on. */
  private endShow(): void {
    this.show?.dispose()
    this.show = null
    this.showPromise = null
    this.showEnded?.()
    this.showEnded = null
    this.onShow(false)
  }

  /** The player pressed the cross: the hunt ends at once, with its found letters kept. */
  stopHunt(): void {
    this.hunt?.stopEarly()
  }

  private startMeeting(neighbour: Neighbour): void {
    this.meeting = neighbour
    neighbour.greeted = true
    neighbour.greetedAt = this.player?.root.position.clone() ?? null
    const dino = neighbour.dino.root
    dino.updateMatrixWorld(true)
    const face = neighbour.dino.face
      ? dino.localToWorld(neighbour.dino.face.clone())
      : neighbour.head
        ? neighbour.head.getWorldPosition(new THREE.Vector3())
        : dino.position.clone().setY(dino.position.y + neighbour.dino.height)
    this.faceInDino.copy(dino.worldToLocal(face))
    this.meetingSide = 0
    this.meetingFitted = false
    const { name, sayIt, eats, lesson } = neighbour.definition
    this.onMeeting({ id: neighbour.id, name, sayIt, eats, visit: ++this.visits, ...(lesson ? { lesson } : {}) })
  }

  private endMeeting(): void {
    this.meeting = null
    this.onMeeting(null)
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    // With the picker up, the keys are for typing a name.
    if (this.paused) return
    if (event.code.startsWith('Arrow')) event.preventDefault()
    this.keysDown.add(event.code)
  }

  private isDown(...codes: string[]): boolean {
    return codes.some((code) => this.keysDown.has(code))
  }

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (width === 0 || height === 0) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private readonly frame = (timeMs: number): void => {
    const deltaSeconds = Math.min((timeMs - this.lastFrameMs) / 1000, 0.05)
    this.lastFrameMs = timeMs
    this.timeSeconds = timeMs / 1000
    this.updateHunt(deltaSeconds)
    this.movePlayer(deltaSeconds)
    this.updateNeighbours(deltaSeconds)
    if (this.show) {
      this.show.update(deltaSeconds)
      if (this.show.done) this.endShow()
    }
    this.updateScenery(timeMs / 1000, deltaSeconds)
    const level = waterLevel(timeMs / 1000)
    for (const { dino, rings } of this.ripples) {
      const { x, y, z } = dino.root.position
      // Only something that breaks the surface makes ripples; fully underwater it makes none.
      const breaksSurface = y < level && y + dino.height > level
      rings.update(timeMs / 1000, x, z, level, breaksSurface ? level - y : 0)
    }
    this.placeCamera(1 - Math.exp(-6 * deltaSeconds), deltaSeconds)
    if (this.player) {
      this.seeThrough.update(this.camera.position, this.player.root.position, deltaSeconds, this.meeting?.dino.root, this.meeting?.dino.root.position)
    }
    this.tintForDepth(level, deltaSeconds)
    if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(timeMs / 160) * 0.15)
    this.renderer.render(this.scene, this.camera)
  }

  /** Works out which way the player wants to go this frame: keys win over a clicked spot. */
  private wantedStep(position: THREE.Vector3, maxStep: number): { x: number; z: number; length: number } | null {
    const keyX = Number(this.isDown('ArrowRight')) - Number(this.isDown('ArrowLeft'))
    const keyZ = Number(this.isDown('ArrowDown')) - Number(this.isDown('ArrowUp'))
    // During a hunt the little T. rex follows the flock by himself, whatever keys are pressed.
    if (!this.hunt?.locked && (keyX !== 0 || keyZ !== 0)) {
      this.stopWalking()
      const length = Math.hypot(keyX, keyZ)
      return { x: keyX / length, z: keyZ / length, length: maxStep }
    }
    if (!this.target) return null

    // Tick off the points along the route as they are reached, then aim for the next one.
    while (this.route.length > 1 && Math.hypot(this.route[0]!.x - position.x, this.route[0]!.z - position.z) < 0.5) {
      this.route.shift()
    }
    const next = this.route[0] ?? this.target
    const dx = next.x - position.x
    const dz = next.z - position.z
    const distance = Math.hypot(dx, dz)
    if (this.route.length <= 1 && distance < 0.15) {
      this.stopWalking()
      return null
    }
    return { x: dx / distance, z: dz / distance, length: Math.min(maxStep, distance) }
  }

  private movePlayer(deltaSeconds: number): void {
    const player = this.player
    if (!player) return
    const position = player.root.position
    const wading = -groundHeight(position.x, position.z) > WADING_DEPTH
    const pace = this.swimming > 0.5 ? SWIMMING_SPEED : wading ? WADING_SPEED : 1
    const step = this.show ? null : this.wantedStep(position, PLAYER_SPEED * pace * deltaSeconds)
    this.standingStill = step === null

    // Fully underwater he swims: lifted just off the sea floor, leaning forward, bobbing gently.
    const floor = groundHeight(position.x, position.z)
    const under = waterLevel(this.timeSeconds) - floor > SWIMMING_DEPTH
    this.swimming += ((under ? 1 : 0) - this.swimming) * Math.min(1, 3 * deltaSeconds)
    position.y = floor + this.swimming * (0.6 + Math.sin(this.timeSeconds * 2.2) * 0.12)
    player.root.rotation.x = this.swimming * 0.32

    // And he blows a little stream of bubbles from about where his nose is.
    this.secondsToNextBubble -= deltaSeconds
    if (under && this.secondsToNextBubble <= 0) {
      this.secondsToNextBubble = 0.25 + Math.random() * 0.5
      const yaw = player.root.rotation.y
      this.blowBubble(new THREE.Vector3(position.x + Math.sin(yaw) * 1.4, position.y + 1.3, position.z + Math.cos(yaw) * 1.4))
    }

    if (!step) {
      // Standing next to a dinosaur: turn to look at it, and after a moment the two of them meet.
      let beside: Neighbour | null = null
      let nearest = Infinity
      for (const neighbour of this.neighbours) {
        if (neighbour.roams) continue
        const away = Math.hypot(neighbour.dino.root.position.x - position.x, neighbour.dino.root.position.z - position.z)
        if (away > neighbour.reach || away >= nearest) continue
        beside = neighbour
        nearest = away
      }
      // A swimmer or a flier has no spot of its own to stand beside: it comes to him, and counts once it has settled in front of him.
      if (!beside) {
        beside = this.neighbours.find((neighbour) => neighbour.roams && neighbour.dino.settled) ?? null
      }
      if (beside) {
        // Look at its face, which for a long swimmer is well away from its middle.
        let looksAt = beside.dino.root.position
        if (beside.dino.face) {
          const face = beside.dino.root.localToWorld(beside.dino.face.clone())
          // Right under its chin there is no direction to look in, so fall back to its middle.
          if (Math.hypot(face.x - position.x, face.z - position.z) > 1.5) looksAt = face
        }
        const dx = looksAt.x - position.x
        const dz = looksAt.z - position.z
        player.root.rotation.y = turnToward(player.root.rotation.y, Math.atan2(dx, dz), 6 * deltaSeconds)
        this.secondsStanding += deltaSeconds
        if (!this.paused && !this.show && !this.meeting && !this.hunt && !beside.greeted && this.secondsStanding > 0.35) this.startMeeting(beside)
      }
      if (this.timeSeconds > this.cheeringUntil) player.play('idle')
      player.update(deltaSeconds)
      return
    }
    // He is on the move, so any meeting is over.
    this.secondsStanding = 0
    if (this.meeting) this.endMeeting()

    // If something is in the way, walk around its edge instead of pushing into it.
    let { x, z } = step
    for (const obstacle of this.obstacles) {
      const dx = obstacle.x - position.x
      const dz = obstacle.z - position.z
      const distance = Math.hypot(dx, dz)
      const touching = distance < obstacle.r + PLAYER_RADIUS + 0.05
      const headingIn = x * dx + z * dz > 0
      if (!touching || !headingIn || distance < 0.001) continue
      const alongX = -dz / distance
      const alongZ = dx / distance
      const sign = x * alongX + z * alongZ >= 0 ? 1 : -1
      x = alongX * sign
      z = alongZ * sign
    }

    position.x += x * step.length
    position.z += z * step.length

    for (const obstacle of this.obstacles) {
      const dx = position.x - obstacle.x
      const dz = position.z - obstacle.z
      const distance = Math.hypot(dx, dz)
      const minimum = obstacle.r + PLAYER_RADIUS
      if (distance >= minimum || distance < 0.001) continue
      position.x = obstacle.x + (dx / distance) * minimum
      position.z = obstacle.z + (dz / distance) * minimum
    }
    keepInWorld(position)

    player.root.rotation.y = turnToward(player.root.rotation.y, Math.atan2(x, z), 10 * deltaSeconds)
    player.play('run', 0.2, PLAYER_RUN_RATE)
    // Underwater his legs paddle slowly instead of sprinting.
    player.setRate(PLAYER_RUN_RATE * (1 - 0.45 * this.swimming))
    player.update(deltaSeconds)

    // Give up if the player has been walking on the spot: something unexpected is in the way.
    if (this.target) {
      if (Math.hypot(position.x - this.lastProgressAt.x, position.z - this.lastProgressAt.z) > 0.5) {
        this.lastProgressAt.copy(position)
        this.secondsWithoutProgress = 0
      } else {
        this.secondsWithoutProgress += deltaSeconds
        if (this.secondsWithoutProgress > 1.2) this.stopWalking()
      }
    }
  }

  private updateHunt(deltaSeconds: number): void {
    const hunt = this.hunt
    if (!hunt) return
    hunt.update(deltaSeconds)
    if (!hunt.locked) this.canvas.style.cursor = ''
    if (!hunt.over) return
    // Home again. Nobody starts a meeting the moment the flock is back, wherever the player is standing.
    for (const neighbour of this.neighbours) if (hunt.controls(neighbour.dino)) neighbour.greeted = true
    hunt.dispose()
    this.hunt = null
  }

  private updateNeighbours(deltaSeconds: number): void {
    const playerPosition = this.player?.root.position
    // Whoever stops anywhere in the deep water is met by the swimmer whose side of the sea he is on: the one whose home is nearer across.
    let hisSwimmer: Neighbour | null = null
    if (playerPosition) {
      for (const neighbour of this.neighbours) {
        const home = neighbour.definition.swims?.around
        if (!home) continue
        if (!hisSwimmer || Math.abs(home[0] - playerPosition.x) < Math.abs(hisSwimmer.definition.swims!.around[0] - playerPosition.x)) hisSwimmer = neighbour
      }
    }
    for (const neighbour of this.neighbours) {
      const { dino, homeYaw, turns, roams } = neighbour
      // A flock out on a hunt is moved by the hunt.
      if (this.hunt?.controls(dino)) continue
      if (roams) {
        dino.attending = this.standingStill && !this.show
        // Once he has moved well away from where it met him, it can greet him again.
        const at = neighbour.greetedAt
        if (at && playerPosition && Math.hypot(playerPosition.x - at.x, playerPosition.z - at.z) > 4) {
          neighbour.greeted = false
          neighbour.greetedAt = null
        }
        // The other swimmer carries on patrolling, as if he were not there.
        const swimsOn = !neighbour.definition.swims || neighbour === hisSwimmer
        dino.update(deltaSeconds, swimsOn ? (playerPosition ?? null) : null)
        continue
      }
      let wantedYaw = homeYaw
      if (playerPosition) {
        const dx = playerPosition.x - dino.root.position.x
        const dz = playerPosition.z - dino.root.position.z
        const away = Math.hypot(dx, dz)
        if (turns && away < NOTICE_DISTANCE) wantedYaw = Math.atan2(dx, dz)
        // Once the player has walked well away, it is ready to meet him again.
        if (away > neighbour.reach + 2.5) neighbour.greeted = false
      }
      dino.root.rotation.y = turnToward(dino.root.rotation.y, wantedYaw, 3 * deltaSeconds)
      dino.update(deltaSeconds, playerPosition ?? null)
    }
  }

  /**
   * Above the water the world is bright and you can see for miles. Once the camera dips under,
   * everything turns blue and fades out a short way off, the way it does for a diver.
   */
  private tintForDepth(level: number, deltaSeconds: number): void {
    // How far the camera is above the surface of the sea; negative once it is under.
    const height = this.camera.position.y - level
    // The surface is misty from a distance and clears as the camera comes down to it, from above
    // or from below. At the moment the camera passes through there is almost nothing to pass through,
    // so going under is a gradual change, not a sudden switch from one look to another.
    const fromAbove = THREE.MathUtils.smoothstep(height, 0.2, 4)
    const fromBelow = THREE.MathUtils.smoothstep(-height, 0.2, 3)
    this.setWaterOpacity(0.14 + 0.46 * fromAbove + 0.16 * fromBelow)
    // The blue haze of the deep comes in only once the camera is under, and thickens as it sinks.
    const wanted = THREE.MathUtils.smoothstep(-height, 0, 3.5)
    this.underwater += (wanted - this.underwater) * Math.min(1, 4 * deltaSeconds)
    const under = this.underwater
    this.background.lerpColors(SKY, DEEP_COLOR, under)
    this.fog.color.copy(this.background)
    // Distances shrink by a steady proportion, which looks even; a straight blend would rush at the start.
    this.fog.near = 90 * (2 / 90) ** under
    this.fog.far = 430 * (62 / 430) ** under
    this.skyLight.intensity = THREE.MathUtils.lerp(1.5, 1.25, under)
    this.sun.intensity = THREE.MathUtils.lerp(2.4, 1.2, under)
  }

  /**
   * The camera never turns while the player is walking; it glides after him, so arrow keys always
   * mean the same thing. When he stops beside a dinosaur it swings round to show them face to face.
   */
  private placeCamera(amount: number, deltaSeconds = 0): void {
    if (this.player) this.cameraFocus.lerp(this.player.root.position, amount)
    const spot = this.cameraSpot.copy(this.cameraFocus).add(this.cameraOffset)
    const look = this.cameraLook.set(this.cameraFocus.x, this.cameraFocus.y + this.cameraLookHeight, this.cameraFocus.z)

    if (this.meeting && this.player) this.frameMeeting(this.meeting, this.player, deltaSeconds)
    this.meetingView += ((this.meeting ? 1 : 0) - this.meetingView) * Math.min(1, 2.6 * deltaSeconds)
    if (this.meetingView > 0.001) {
      // Slow at both ends of the move, so the camera eases away and settles gently.
      const blend = THREE.MathUtils.smootherstep(this.meetingView, 0, 1)
      spot.lerp(this.meetingSpot, blend)
      look.lerp(this.meetingLook, blend)
    }
    if (this.show && this.show.blend > 0.001) {
      spot.lerp(this.show.spot, this.show.blend)
      look.lerp(this.show.look, this.show.blend)
    }
    this.camera.position.copy(spot)
    this.camera.lookAt(look)
    this.sun.position.copy(this.cameraFocus).add(SUN_OFFSET)
    this.sun.target.position.copy(this.cameraFocus)
  }

  /** Works out where the camera should sit to see the player and the dinosaur's face together. */
  private frameMeeting(neighbour: Neighbour, player: Dino, deltaSeconds: number): void {
    const dino = neighbour.dino.root
    dino.updateWorldMatrix(false, false)
    const face = dino.localToWorld(this.faceInDino.clone())
    const eyes = player.root.position.clone()
    eyes.y += player.height * 0.8
    const middle = eyes.clone().lerp(face, 0.5)
    const span = eyes.distanceTo(face)

    // The line from the player to the dinosaur, seen from above, and the direction square to it.
    // It runs to the middle of the animal, not its face: a giant's head can be right over the player.
    const toDino = new THREE.Vector3(dino.position.x - eyes.x, 0, dino.position.z - eyes.z)
    if (toDino.lengthSq() < 0.01) toDino.set(0, 0, -1)
    toDino.normalize()
    const sideways = new THREE.Vector3(toDino.z, 0, -toDino.x)
    // Stay on whichever side the camera is already on, so it swings round the short way.
    if (this.meetingSide === 0) {
      this.meetingSide = sideways.dot(this.camera.position.clone().sub(middle)) >= 0 ? 1 : -1
    }

    // Off to one side and a little behind the player: the dinosaur's face is toward the camera,
    // and the player is seen over his shoulder. Further back the further apart the two heads are,
    // and further still for a head high overhead, which has to fit between the name card at the
    // top of the screen and the lesson at the bottom.
    const distance = Math.max(5.5, span * 1.5 + 2.5, Math.abs(face.y - eyes.y) * 2.4 + 2)
    const offset = new THREE.Vector3()
      .addScaledVector(sideways, this.meetingSide * distance * 0.88)
      .addScaledVector(toDino, -distance * 0.42)
    offset.y = 0.8 + span * 0.12
    const look = middle.clone()
    // Aiming a little low puts the pair in the upper part of the screen, clear of the lesson below.
    if (!neighbour.definition.flies) look.y -= distance * 0.06

    // Now check what the screen really shows. The name card covers the top of the screen, the lesson
    // the bottom and the scoreboard the right edge, so both faces must land in the clear band between.
    // Each pass moves the aim so the two faces sit in the middle of that band, and backs the camera
    // off if they are too far apart to fit.
    const margin = THREE.MathUtils.clamp(neighbour.dino.height * 0.06, 0.35, 1)
    const heads = [
      face.clone().add(new THREE.Vector3(0, margin, 0)),
      face.clone().add(new THREE.Vector3(0, -margin, 0)),
      eyes.clone().add(new THREE.Vector3(0, margin * 0.6, 0)),
      eyes.clone().add(new THREE.Vector3(0, -margin * 0.6, 0))
    ]
    const probe = this.fitCamera
    probe.fov = this.camera.fov
    probe.aspect = this.camera.aspect
    probe.updateProjectionMatrix()
    // The typing lessons put a word box and a whole keyboard on the lower half of the screen, so the faces
    // get a thinner strip. A flier's head hovers well above the player's, and that does not fit in the
    // strip, so for a flier the pair moves into the free space down the left side, where the faces can
    // sit anywhere from the top of the screen to just above the word box.
    const typing = KEYBOARD_LESSONS.includes(neighbour.definition.lesson?.type ?? '')
    const toTheSide = typing && !!neighbour.definition.flies
    const topEdge = toTheSide ? 0.05 : 0.3
    // Whatever the lesson on screen really is (a word and three pictures stand taller than three tiles), the faces
    // stay above its top edge, and never in a band thinner than a tenth of the screen.
    const lessonTop = document.querySelector('.meeting .lesson')?.getBoundingClientRect().top
    const lessonEdge = lessonTop === undefined ? 1 : (lessonTop - window.innerHeight * 0.02) / window.innerHeight
    const bottomEdge = Math.max(topEdge + 0.1, Math.min(typing ? 0.42 : 0.67, lessonEdge))
    const leftEdge = toTheSide ? 0.03 : 0.06
    const rightEdge = toTheSide ? 0.36 : 0.82
    const screen = new THREE.Vector3()
    for (let pass = 0; pass < 10; pass++) {
      probe.position.copy(middle).add(offset)
      probe.lookAt(look)
      probe.updateMatrixWorld(true)
      let minX = 1
      let maxX = 0
      let minY = 1
      let maxY = 0
      for (const point of heads) {
        screen.copy(point).project(probe)
        const x = (screen.x + 1) / 2
        const y = (1 - screen.y) / 2
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
      const fitsY = minY >= topEdge && maxY <= bottomEdge
      const fitsX = minX >= leftEdge && maxX <= rightEdge
      const tooBig = Math.max((maxY - minY) / (bottomEdge - topEdge), (maxX - minX) / (rightEdge - leftEdge))
      if (fitsY && fitsX && pass > 0 && tooBig >= 0.8) break
      // Too spread out for the band: back off along the same line. Too tiny in it: come closer, but
      // never nearer than a friendly distance, so nobody is drawn small for no reason.
      let scale = 1
      if (tooBig > 0.97) scale = Math.min(1.5, tooBig / 0.97)
      else if (tooBig < 0.8) scale = Math.max(0.8, tooBig / 0.9)
      const reach = Math.hypot(offset.x, offset.z)
      if (scale < 1) scale = Math.max(scale, MIN_MEETING_DISTANCE / reach)
      if (scale < 1 || tooBig > 0.97) {
        offset.x *= scale
        offset.z *= scale
        offset.y *= scale
      }
      // Slide the aim so the faces sit in the middle of the clear band.
      const depth = probe.position.distanceTo(middle)
      const seenHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(probe.fov / 2))
      const upShift = ((topEdge + bottomEdge) / 2 - (minY + maxY) / 2) * seenHeight
      const rightShift = (((leftEdge + rightEdge) / 2 - (minX + maxX) / 2) * seenHeight * probe.aspect)
      const right = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 0)
      const up = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 1)
      // Aiming lower lifts the scene on the screen, and aiming right slides it left.
      look.addScaledVector(up, upShift).addScaledVector(right, -rightShift)
    }
    const wantedSpot = middle.clone().add(offset)
    if (!this.meetingFitted) {
      this.meetingSpot.copy(wantedSpot)
      this.meetingLook.copy(look)
      this.meetingFitted = true
    } else {
      const ease = 1 - Math.exp(-3 * deltaSeconds)
      this.meetingSpot.lerp(wantedSpot, ease)
      this.meetingLook.lerp(look, ease)
    }
  }
}

declare global {
  interface Window {
    dinogarten?: {
      world: World
      walkTo(x: number, z: number): void
      meet(id: string): boolean
      celebrate(level: number): Promise<void>
      win(): Promise<void>
      state(): { loaded: boolean; walking: boolean; x: number; z: number; meeting: string | null; celebrating: boolean; hunt: HuntState | null }
    }
  }
}
