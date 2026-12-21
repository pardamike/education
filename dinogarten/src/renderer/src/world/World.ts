import * as THREE from 'three'
import playerModelUrl from '@content/player/model.glb?url'
import playerLook from '@content/player/player.json'
import type { Lesson } from '../lessons/types'
import { Dino, type Creature } from './Dino'
import { Flier } from './Flier'
import type { ReefRock } from './seabed'
import { SeaReptile } from './SeaReptile'
import { flatDistance, shortestTurn } from './angles'
import { groundHeight, waterLevel } from './coast'
import { contactShadows } from './contact'
import { paintHatchling } from './hatchling'
import { Hunt, turnToward, type HuntRequest, type HuntView } from './Hunt'
import { CameraRig, type PageLayout } from './CameraRig'
import { Celebration } from './celebration'
import { keepInPlayArea, Navigator } from './navigation'
import { drawPortraits } from './portraits'
import { Ripples } from './ripples'
import { buildScenery, SKY_COLOR, type Obstacle } from './scenery'
import { SeeThrough } from './seeThrough'
import { PixelRatioGovernor } from './pixelRatio'
import { Trail } from './trail'
import { sky } from './sky'
import { SunShadow } from './sunShadow'
import { viewClear } from './plants'
import { animalEntries, definitions, type DinoDefinition } from './roster'
import { WaterTint } from './waterTint'
import { warmUp } from './warmUp'
import { installTestHooks } from './testHooks'
import { clearOfObstacles, PLAYER_RADIUS, ProgressWatch, Slider, spotToMeet } from './walking'
import { animalBeside, animalUnderRay, visitorsTo } from './whichAnimal'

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

const PLAYER_SPEED = 4.3
/**
 * How fast the run animation plays. At normal rate the little T. rex's stride covers about
 * 2.9 units a second, so 1.5 keeps its feet from sliding at PLAYER_SPEED. Retune both together.
 */
const PLAYER_RUN_RATE = 1.5
/**
 * How the little T. rex gets going and stops, in units per second each second. He is up to speed in about
 * a seventh of a second and stopped in a tenth, so he still answers a click at once.
 */
const SPEED_UP = 30
const SPEED_DOWN = 40
/** Walking to a spot, he slows as he nears it: his speed is this many times the distance left, so he glides in. */
const ARRIVAL_EASE = 11
/**
 * How he turns, in radians per second: he swings toward where he wants to face, as fast as this at most, and
 * takes a moment to get up to that rate (and to stop), so a turn never starts or ends with a snap.
 */
const TURN_RATE = 9.5
const TURN_RAMP = 50
/** How firmly he turns toward what he wants to face (per second): small turns settle quickly, big ones run at the rate above. */
const TURN_PULL = 10
/** A key held in a meeting must be held this long, in seconds, before he walks away. A tap does nothing. */
const HOLD_TO_LEAVE = 0.5
/** A click in the open sky sends him this far toward where it points. */
const SKY_CLICK_WALK = 14
/** In water deeper than this the player slows down, as if wading. */
const WADING_DEPTH = 0.5
const WADING_SPEED = 0.7
/** Once the water is deeper than this he is fully under, and swims along just above the sea floor. */
const SWIMMING_DEPTH = 2.4
const SWIMMING_SPEED = 0.85
/**
 * What the camera sees: nothing is nearer than 0.4 of a unit, and the fog has swallowed everything by 430.
 * Tight planes keep the depth buffer's steps small, so patches of ground lying a hair apart do not flicker.
 */
const CAMERA_NEAR = 0.4
const CAMERA_FAR = 500
/** Leave room for models and textures on high-density mobile displays. */
const TOUCH_SCREEN = matchMedia('(pointer: coarse)').matches
const SHADOW_MAP_SIZE = TOUCH_SCREEN ? 1536 : 3072
/** While the picker or the win screen is up the world only needs drawing this often, in milliseconds. */
const IDLE_FRAME_MS = 125
/** A waiting dinosaur turns to watch the player inside this distance. */
const NOTICE_DISTANCE = 9

export interface Neighbour {
  /** The dinosaur's folder name in content/dinos. */
  id: string
  definition: DinoDefinition
  dino: Creature
  /** Its head, which is what the camera frames in a meeting. */
  head: THREE.Object3D | null
  /** True once it has met the player, until he walks well away. Stops a finished meeting starting again at once. */
  greeted: boolean
  /** Where the player stood when it met him; a swimmer or flier uses it to greet him again once he has moved well off. */
  greetedAt: THREE.Vector3 | null
  homeYaw: number
  turns: boolean
  /** True for an animal that moves itself around; the world then leaves its position and heading alone. */
  roams: boolean
  /** The player counts as standing with this dinosaur when their centres are closer than this. */
  reach: number
}

export class World {
  // --- What the world holds ---------------------------------------------------------------------------

  private readonly renderer: THREE.WebGLRenderer
  /** Sets how sharp the picture is, and eases it off if the machine cannot keep up. */
  private readonly pixelRatio: PixelRatioGovernor
  /** Keeps the sun's shadow square over what the camera shows. */
  private readonly sunShadow: SunShadow
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(50, 1, CAMERA_NEAR, CAMERA_FAR)
  private readonly sun = new THREE.DirectionalLight('#fff0d8', 2.4)
  private readonly skyLight = new THREE.HemisphereLight('#fffaff', '#b2bccf', 1.5)
  private readonly fog = new THREE.Fog(SKY_COLOR, 90, 430)
  private readonly background = new THREE.Color(SKY_COLOR)
  /** 0 on land, rising to 1 as the player goes from wading to swimming underwater. */
  private swimming = 0
  private readonly raycaster = new THREE.Raycaster()
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private readonly trail = new Trail()
  private readonly marker: THREE.Mesh
  private readonly cameraRig = new CameraRig(this.camera)
  private readonly listeners = new AbortController()
  private readonly resizeObserver: ResizeObserver
  private readonly keysDown = new Set<string>()
  private readonly obstacles: Obstacle[]
  private readonly reef: ReefRock[]
  private readonly updateScenery: (timeSeconds: number, deltaSeconds: number) => void
  private readonly blowBubble: (from: THREE.Vector3) => void
  /** Turns everything blue and misty when the camera dips under the sea. */
  private readonly waterTint: WaterTint
  private secondsToNextBubble = 0
  private readonly neighbours: Neighbour[] = []
  private hideouts: Obstacle[] = []
  private readonly seeThrough = new SeeThrough()
  /** Ripples for the player and for each dinosaur that stands in water. */
  private readonly ripples: Array<{ dino: Creature; rings: Ripples }> = []

  /** Called when the player starts standing with a dinosaur, and with null when he walks off again. */
  onMeeting: (meeting: Meeting | null) => void = () => {}
  /** Called when an ABC hunt starts and after each letter found, with the strip to show, and with null when it ends. */
  onHunt: (hunt: HuntView | null) => void = () => {}
  /** Called when a hunt was finished, with the dinosaur's folder name. */
  onHuntDone: (dinosaur: string) => void = () => {}
  /** Called each time a letter is found in a hunt: the dinosaur's folder name, and the letter. */
  onHuntFound: (dinosaur: string, letter: string) => void = () => {}
  /** Called when a level-up or party show starts (true) and when it is over (false). */
  onShow: (playing: boolean) => void = () => {}

  // --- What is going on -------------------------------------------------------------------------------

  private player: Dino | null = null
  private shadeFeet?: () => void
  /** True while nobody is playing (the player picker is up): the mouse and the keys do nothing. */
  private paused = true
  /** The colours of whoever is playing, kept so they can go on a T. rex that has not finished loading. */
  private playerColours: { body: string; belly: string } | null = null
  private timeSeconds = 0
  private lastFrameMs = 0
  /** True when the next frame must run and draw even though nobody is playing (the first one, after a resize, on resuming). */
  private drawNext = true
  /** True until every shader has been compiled, which happens in the first frame after the world has loaded. */
  private needsWarmUp = true
  private disposed = false

  /** The dinosaur the player is standing with, if any. */
  private meeting: Neighbour | null = null
  private visits = 0
  private secondsStanding = 0
  /** True while the player is not walking. Fliers only come down to hover when he stands still. */
  private standingStill = false
  /** While this is in the future the player is jumping for joy, and is left to finish. */
  private cheeringUntil = 0
  private teacherCheerAt = 0

  /** The ABC hunt going on, until the flock is back home. */
  private hunt: Hunt | null = null
  /** The flock's own spots at home, taken out of the way of walking while it is out hunting, and the walking map that goes with them. */
  private homeSpots: Obstacle[] = []
  private homeNavigator: Navigator | null = null
  /** The level-up or the party, while one is playing. Nobody walks or meets anyone meanwhile. */
  private show: Celebration | null = null
  private showEnded: (() => void) | null = null
  private showPromise: Promise<void> | null = null

  /** Where the player has been told to walk to, or null when standing still or steered by keys. */
  private target: THREE.Vector3 | null = null
  /** The points still to walk through on the way there. The last one is the target itself. */
  private route: THREE.Vector3[] = []
  /**
   * The folder name of the animal he was sent to (by a click or the scoreboard), until he meets it, walks off
   * by himself or gives up. While it is set, that animal and no other takes the meeting: nobody passed or
   * stopped near on the way can, and no other swimmer or flier comes down to him.
   */
  private sentTo: string | null = null
  private navigator: Navigator | null = null
  /** Notices when the player has stopped getting anywhere. */
  private readonly progress = new ProgressWatch()
  /** Finds the way round whatever he is up against. */
  private readonly slider = new Slider()
  /** How fast he is running right now, in units per second, and how fast he is turning (radians per second). */
  private walkSpeed = 0
  private turnSpeed = 0
  /** When the arrow keys went down (in seconds of game time), or null while none is held. */
  private arrowDownAt: number | null = null

  // --- Set-up -----------------------------------------------------------------------------------------

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.pixelRatio = new PixelRatioGovernor(this.renderer, Math.min(window.devicePixelRatio, TOUCH_SCREEN ? 1.25 : 2))
    this.renderer.shadowMap.enabled = true

    this.scene.background = this.background
    this.scene.fog = this.fog

    this.scene.add(this.skyLight, sky(this.background))
    this.sunShadow = new SunShadow(this.sun, SHADOW_MAP_SIZE)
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
    this.waterTint = new WaterTint(this.fog, this.background, this.skyLight, this.sun, scenery.setWaterOpacity)
    // The rocks of the shore and the boulders of the sea floor. The camera keeps out of them in a meeting.
    this.reef = scenery.reef
    this.cameraRig.solids = this.reef

    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.68, 32),
      // Drawn on top of everything, so ferns and seagrass never hide where he is heading.
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false })
    )
    this.marker.renderOrder = 10
    this.marker.rotation.x = -Math.PI / 2
    this.marker.position.y = 0.08
    this.marker.visible = false
    this.scene.add(this.marker, this.trail.group)

    const { signal } = this.listeners
    canvas.addEventListener('pointerdown', this.onPointer, { signal })
    canvas.addEventListener('pointermove', this.onPointer, { signal })
    window.addEventListener('keydown', this.onKeyDown, { signal })
    window.addEventListener(
      'keyup',
      (event) => {
        this.keysDown.delete(event.code)
        if (!this.arrowIsDown()) this.arrowDownAt = null
      },
      { signal }
    )
    window.addEventListener(
      'blur',
      () => {
        this.keysDown.clear()
        this.arrowDownAt = null
      },
      { signal }
    )

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)
    this.resize()

    this.placeCamera(1, 0)
    this.renderer.setAnimationLoop(this.frame)

    installTestHooks({
      world: this,
      neighbours: this.neighbours,
      obstacles: this.obstacles,
      playerRadius: PLAYER_RADIUS,
      swimmingDepth: SWIMMING_DEPTH,
      player: () => this.player,
      meeting: () => this.meeting,
      walking: () => this.target !== null,
      showPlaying: () => this.show !== null,
      hunt: () => (this.hunt?.locked ? this.hunt.state() : null),
      endMeeting: () => this.endMeeting(),
      stopWalking: () => this.cancelWalk(),
      startSwimming: () => {
        this.swimming = 1
      },
      resetStanding: () => {
        // He has just been put somewhere: he is not running or turning any more.
        this.walkSpeed = 0
        this.turnSpeed = 0
        this.secondsStanding = 0
      }
    })
  }

  /** Loads the player and every dinosaur in content/dinos, then puts them in the world. */
  async load(): Promise<void> {
    const entries = animalEntries()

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
              definition.swims ?? { around: definition.position, width: 20, length: 8, depth: 6 },
              this.reef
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
    player.root.rotation.y = 0.92
    paintHatchling(player.root)
    this.scene.add(player.root)
    this.player = player
    this.shadeFeet = contactShadows(this.scene, [player, ...this.neighbours.filter((n) => !n.roams).map((n) => n.dino)])
    this.wearColours()

    // Every obstacle is known now, so the routes around them can be worked out.
    this.navigator = new Navigator(this.obstacles, PLAYER_RADIUS + 0.2)

    for (const dino of [player, ...others]) {
      const rings = new Ripples(dino.radius * 0.5)
      this.scene.add(rings.group)
      this.ripples.push({ dino, rings })
    }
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

  private resize(): void {
    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight
    if (width === 0 || height === 0) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    // Resizing blanks the canvas, so draw it again at once even if nobody is playing.
    this.drawNext = true
  }

  private wearColours(): void {
    if (!this.playerColours) return
    // These are the names of the body and belly colours in the T. rex model.
    this.player?.recolour({ Green: this.playerColours.body, LightGreen: this.playerColours.belly })
  }

  // --- The frame loop ---------------------------------------------------------------------------------

  private readonly frame = (timeMs: number): void => {
    // With the picker or the win screen up nobody is playing, so the world behind only needs a look now and
    // then. The frames in between do nothing at all, which saves the whole drawing cost.
    const idle = this.paused && !this.show
    if (idle && !this.drawNext && timeMs - this.lastFrameMs < IDLE_FRAME_MS) return
    this.drawNext = false
    if (idle) this.pixelRatio.rest()
    // The change of sharpness, if one is due, happens now, before this frame is drawn, so it never shows as a blank.
    else this.pixelRatio.tick(timeMs)
    // A long step is fine while idle: the animals just move on by the time that really passed.
    const deltaSeconds = Math.min((timeMs - this.lastFrameMs) / 1000, idle ? 0.2 : 0.05)
    this.lastFrameMs = timeMs
    this.timeSeconds = timeMs / 1000
    this.updateHunt(deltaSeconds)
    this.movePlayer(deltaSeconds)
    if (this.teacherCheerAt && this.timeSeconds >= this.teacherCheerAt) {
      this.teacherCheerAt = 0
      this.meeting?.dino.celebrate?.()
    }
    this.updateNeighbours(deltaSeconds)
    if (this.show) {
      this.show.update(deltaSeconds)
      if (this.show.done) this.endShow()
    }
    this.updateScenery(this.timeSeconds, deltaSeconds)
    this.shadeFeet?.()
    const level = waterLevel(this.timeSeconds)
    for (const { dino, rings } of this.ripples) {
      const { x, y, z } = dino.root.position
      // Only something that breaks the surface makes ripples; fully underwater it makes none.
      const breaksSurface = y < level && y + dino.height > level
      rings.update(this.timeSeconds, x, z, level, breaksSurface ? level - y : 0)
    }
    this.placeCamera(1 - Math.exp(-6 * deltaSeconds), deltaSeconds)
    if (this.player) {
      this.seeThrough.update(this.camera.position, this.player.root.position, deltaSeconds, this.meeting?.dino.root, this.meeting?.dino.root.position)
    }
    this.clearTheView(deltaSeconds)
    this.waterTint.update(this.camera.position.y, level, deltaSeconds)
    if (this.player && !this.meeting && !this.hunt && !this.show && !this.paused) {
      this.trail.update(this.timeSeconds, this.player.root.position, this.sentTo ? this.route : [], !!this.target || !this.standingStill)
    } else this.trail.group.visible = false
    if (this.marker.visible) this.marker.scale.setScalar(1 + Math.sin(timeMs / 160) * 0.15)
    if (this.needsWarmUp && this.player) {
      this.needsWarmUp = false
      // Compiles every shader now, while the picker is up, instead of in the middle of the first dive or eruption.
      const hidden = this.ripples.map(({ rings }) => rings.group)
      warmUp(this.scene, hidden, (draw) => this.seeThrough.withAllDotted(draw), () => this.renderer.render(this.scene, this.camera))
    }
    this.renderer.render(this.scene, this.camera)
  }

  private updateNeighbours(deltaSeconds: number): void {
    const playerPosition = this.player?.root.position
    const visitors = visitorsTo(this.neighbours, this.meeting?.id ?? this.sentTo, playerPosition)
    for (const neighbour of this.neighbours) {
      const { dino, homeYaw, turns, roams } = neighbour
      // A flock out on a hunt is moved by the hunt.
      if (this.hunt?.controls(dino)) continue
      if (roams) {
        dino.attending = this.standingStill && !this.show
        // Once he has moved well away from where it met him, it can greet him again.
        const at = neighbour.greetedAt
        if (at && playerPosition && flatDistance(playerPosition, at) > 4) {
          neighbour.greeted = false
          neighbour.greetedAt = null
        }
        // Everyone else carries on patrolling, as if he were not there.
        dino.update(deltaSeconds, visitors.has(neighbour) ? (playerPosition ?? null) : null)
        continue
      }
      let wantedYaw = homeYaw
      if (playerPosition) {
        const away = flatDistance(playerPosition, dino.root.position)
        if (turns && away < NOTICE_DISTANCE) {
          wantedYaw = Math.atan2(playerPosition.x - dino.root.position.x, playerPosition.z - dino.root.position.z)
        }
        // Once the player has walked well away, it is ready to meet him again.
        if (away > neighbour.reach + 2.5) neighbour.greeted = false
      }
      dino.root.rotation.y = turnToward(dino.root.rotation.y, wantedYaw, 3 * deltaSeconds)
      dino.update(deltaSeconds, playerPosition ?? null)
    }
  }

  private placeCamera(amount: number, deltaSeconds: number): void {
    this.cameraRig.place(amount, deltaSeconds, this.player, this.meeting, this.show)
    this.sunShadow.follow(this.camera, this.player?.root.position ?? this.cameraRig.focus)
  }

  /**
   * In a meeting or a show the camera sits low and close, and plants near it can cross the animals.
   * Hands the shaders of the plants where the camera and the two faces are, and eases the clearing in and out.
   */
  private clearTheView(deltaSeconds: number): void {
    const wanted = this.meeting || this.show ? 1 : 0
    viewClear.strength.value += (wanted - viewClear.strength.value) * (1 - Math.exp(-5 * deltaSeconds))
    if (viewClear.strength.value < 0.001) {
      viewClear.strength.value = 0
      return
    }
    viewClear.camera.value.copy(this.camera.position)
    const player = this.player?.root.position
    if (!player) return
    viewClear.aimA.value.set(player.x, player.y + 1, player.z)
    const other = this.meeting?.dino
    if (other) viewClear.aimB.value.set(other.root.position.x, other.root.position.y + other.height * 0.6, other.root.position.z)
    // A long neck can put the face several meters away from the body.
    viewClear.swimmer.value = !!other?.tail
    if (other?.tail && other.face) other.root.localToWorld(viewClear.snout.value.copy(other.face))
    if (!other && wanted === 1) viewClear.aimB.value.copy(viewClear.aimA.value)
  }

  // --- Input: the mouse and the keys ------------------------------------------------------------------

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
    // A child aims at the animal, not at its feet: a click on its body, however tall or far, walks to it.
    if (event.type === 'pointerdown') {
      const animal = animalUnderRay(this.neighbours, this.raycaster.ray)
      if (animal) {
        this.walkToAnimal(animal.id)
        return
      }
    }
    // The sea floor is lower than the land, so aim at flat ground first, then again at the height found there.
    const spot = new THREE.Vector3()
    this.groundPlane.constant = 0
    for (let pass = 0; pass < 8; pass++) {
      if (!this.raycaster.ray.intersectPlane(this.groundPlane, spot)) {
        // The sky: nothing to stand on there, so head the way it points. (It never ends a lesson.)
        if (event.type === 'pointerdown' && !this.meeting) this.walkTowardSky()
        return
      }
      this.groundPlane.constant = -groundHeight(spot.x, spot.z)
    }
    // During a meeting, a click on the dinosaur or right beside the player is not a request to walk off.
    if (this.meeting && this.player) {
      if (flatDistance(spot, this.meeting.dino.root.position) < this.meeting.reach) return
      if (flatDistance(spot, this.player.root.position) < 1.5) return
    }
    this.walkTo(spot.x, spot.z)
  }

  /** A click in the open sky: head some way in the direction it points, as a click on the far ground would. */
  private walkTowardSky(): void {
    const player = this.player
    if (!player) return
    const way = this.raycaster.ray.direction
    const length = Math.hypot(way.x, way.z)
    if (length < 0.01) return
    this.walkTo(player.root.position.x + (way.x / length) * SKY_CLICK_WALK, player.root.position.z + (way.z / length) * SKY_CLICK_WALK)
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    // With the picker up, the keys are for typing a name.
    if (this.paused) return
    if (event.code.startsWith('Arrow')) {
      event.preventDefault()
      // The clock for "held long enough to walk away from a lesson" starts when the first arrow goes down.
      if (!this.arrowIsDown()) this.arrowDownAt = this.timeSeconds
    }
    this.keysDown.add(event.code)
  }

  private arrowIsDown(): boolean {
    return this.isDown('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown')
  }

  private isDown(...codes: string[]): boolean {
    return codes.some((code) => this.keysDown.has(code))
  }

  // --- Walking ----------------------------------------------------------------------------------------

  /** Sends the player walking to a spot on the ground. */
  walkTo(x: number, z: number, showMarker = true): void {
    if (this.show) return
    // Any walk of his own choosing cancels "sent to an animal"; walkToAnimal sets it again once this has run.
    this.sentTo = null
    const target = new THREE.Vector3(x, 0, z)
    keepInPlayArea(target)
    // A click on a tree, the pond or a dinosaur means "go there", so aim for the nearest edge.
    const from = this.player?.root.position
    clearOfObstacles(target, this.obstacles, from)
    const path = from && this.navigator ? this.navigator.findPath(from.x, from.z, target.x, target.z) : null
    // With no route to follow (nothing loaded yet, or no way round), head straight there.
    this.route = path ? path.map((point) => new THREE.Vector3(point.x, 0, point.z)) : [target]
    this.target = target
    this.progress.reset(from)
    this.marker.position.set(target.x, groundHeight(target.x, target.z) + 0.08, target.z)
    this.marker.visible = showMarker
  }

  /**
   * Sends the player to an animal (by its folder name), from anywhere in the world, to the spot where the
   * ordinary meeting starts by itself: beside a land animal, out in its water for a swimmer, under its patch
   * of sky for a flier. False if there is no such animal or he cannot walk just now. A flock counts as
   * one animal: he goes to whichever of them is nearest.
   */
  walkToAnimal(id: string): boolean {
    const player = this.player
    if (!player || this.paused || this.show || this.hunt) return false
    const family = this.neighbours.filter((neighbour) => neighbour.id === id)
    if (family.length === 0) return false
    // Already together: nothing to do.
    if (this.meeting?.id === id) return true
    if (this.meeting) this.endMeeting()
    const here = player.root.position
    const distanceTo = (neighbour: Neighbour): number => flatDistance(neighbour.dino.root.position, here)
    const animal = family.reduce((best, next) => (distanceTo(next) < distanceTo(best) ? next : best))
    // However it ended last time, it greets him afresh once he is there.
    animal.greeted = false
    animal.greetedAt = null
    // Standing beside it already, and not on his way anywhere: just say hello again.
    if (!animal.roams && distanceTo(animal) <= animal.reach && !this.target && this.walkSpeed < 0.5) {
      this.sentTo = id
      this.secondsStanding = 0
      return true
    }
    const spot = spotToMeet(animal, here, this.obstacles)
    this.walkTo(spot.x, spot.z)
    this.sentTo = id
    return true
  }

  /**
   * Works out which way the player wants to go this frame, and how far there is left to go (Infinity when
   * steering by keys): keys win over a clicked spot. In a meeting a key must be held a moment to count,
   * so an arrow pressed by accident does not end the lesson; a click on the ground still leaves at once.
   */
  private wantedStep(position: THREE.Vector3): { x: number; z: number; remaining: number } | null {
    const keyX = Number(this.isDown('ArrowRight')) - Number(this.isDown('ArrowLeft'))
    const keyZ = Number(this.isDown('ArrowDown')) - Number(this.isDown('ArrowUp'))
    const heldFor = this.arrowDownAt === null ? 0 : this.timeSeconds - this.arrowDownAt
    const meant = !this.meeting || heldFor >= HOLD_TO_LEAVE
    // During a hunt the little T. rex follows the flock by himself, whatever keys are pressed.
    if (!this.hunt?.locked && (keyX !== 0 || keyZ !== 0) && meant) {
      this.cancelWalk()
      const length = Math.hypot(keyX, keyZ)
      return { x: keyX / length, z: keyZ / length, remaining: Infinity }
    }
    if (!this.target) return null

    // Tick off the points along the route as they are reached, then aim for the next one.
    while (this.route.length > 1 && flatDistance(this.route[0]!, position) < 0.5) {
      this.route.shift()
    }
    const next = this.route[0] ?? this.target
    const dx = next.x - position.x
    const dz = next.z - position.z
    const distance = Math.hypot(dx, dz)
    if (this.route.length <= 1 && distance < 0.08) {
      this.stopWalking()
      return null
    }
    // How far is left along the whole route: he eases off only when the very end is near, not at every corner.
    let remaining = distance
    for (let i = 1; i < this.route.length; i++) {
      remaining += flatDistance(this.route[i]!, this.route[i - 1]!)
    }
    return { x: dx / distance, z: dz / distance, remaining }
  }

  /**
   * Turns him toward `goal` (a heading, or null for nowhere in particular). The rate of turning builds up and dies
   * away rather than starting and stopping at once, and it never swings him past where he means to face.
   */
  private turnPlayer(player: Dino, goal: number | null, deltaSeconds: number, pull: number): void {
    const yaw = player.root.rotation.y
    const error = goal === null ? 0 : shortestTurn(yaw, goal)
    const wanted = THREE.MathUtils.clamp(error * pull, -TURN_RATE, TURN_RATE)
    const change = TURN_RAMP * deltaSeconds
    this.turnSpeed += THREE.MathUtils.clamp(wanted - this.turnSpeed, -change, change)
    let turn = this.turnSpeed * deltaSeconds
    if (goal !== null && turn * error > 0 && Math.abs(turn) > Math.abs(error)) {
      turn = error
      this.turnSpeed = 0
    }
    player.root.rotation.y = yaw + turn
  }

  private movePlayer(deltaSeconds: number): void {
    const player = this.player
    if (!player) return
    const position = player.root.position
    const wading = -groundHeight(position.x, position.z) > WADING_DEPTH
    const pace = this.swimming > 0.5 ? SWIMMING_SPEED : wading ? WADING_SPEED : 1
    const want = this.show ? null : this.wantedStep(position)
    // Still running to a stop counts as moving: a flier does not come down, nor does a meeting start, until he is still.
    const stopped = want === null && this.walkSpeed < 0.05
    this.standingStill = stopped

    this.swimUnderwater(player, deltaSeconds)

    if (stopped) {
      this.walkSpeed = 0
      this.standAndGreet(player, deltaSeconds)
      return
    }

    // He is on the move (or running to a stop). Wanting to go anywhere ends any meeting.
    this.secondsStanding = 0
    if (want && this.meeting) this.endMeeting()

    // The way he really goes: round whatever is in the way, not into it.
    const way = want ? this.slider.direction(this.obstacles, position, want.x, want.z) : null
    const goal = way ? Math.atan2(way.x, way.z) : null
    this.turnPlayer(player, goal, deltaSeconds, TURN_PULL)

    // His speed builds up and dies away, so he never starts or stops in a single frame. Facing the wrong way
    // he waits for the turn, and near the end of a walk he eases in.
    const top = PLAYER_SPEED * pace
    let wanted = 0
    if (want && goal !== null) {
      const off = Math.abs(shortestTurn(player.root.rotation.y, goal))
      const facing = THREE.MathUtils.clamp(1.5 - off * 0.5, 0, 1)
      // He turns only so fast, so facing away from a close spot he must be slow enough to curve onto it. Run too
      // fast and the spot sits inside his turning circle: he would circle it for ever without arriving.
      const cornering = THREE.MathUtils.clamp((off - 0.2) / 0.6, 0, 1)
      const easeRate = ARRIVAL_EASE - (ARRIVAL_EASE - TURN_RATE * 0.5) * cornering
      wanted = Math.min(top * facing, easeRate * want.remaining)
      // Right beside the spot but not facing it: he is as near as he will get without circling it, so he stops here.
      if (this.target && this.route.length <= 1 && want.remaining < 0.3 && off > 0.9) this.stopWalking()
    }
    const change = wanted - this.walkSpeed
    this.walkSpeed += THREE.MathUtils.clamp(change, -SPEED_DOWN * deltaSeconds, SPEED_UP * deltaSeconds)

    // He runs the way he faces, so a turn is a curve, never a slide sideways.
    const yaw = player.root.rotation.y
    const step = this.walkSpeed * deltaSeconds
    position.x += Math.sin(yaw) * step
    position.z += Math.cos(yaw) * step

    for (const obstacle of this.obstacles) {
      const dx = position.x - obstacle.x
      const dz = position.z - obstacle.z
      const distance = Math.hypot(dx, dz)
      const minimum = obstacle.r + PLAYER_RADIUS
      if (distance >= minimum || distance < 0.001) continue
      position.x = obstacle.x + (dx / distance) * minimum
      position.z = obstacle.z + (dz / distance) * minimum
    }
    keepInPlayArea(position)

    if (this.timeSeconds > this.cheeringUntil || want) {
      player.play('run', 0.2, PLAYER_RUN_RATE)
      // His legs keep time with his speed, and underwater they paddle slowly instead of sprinting.
      const keepingTime = THREE.MathUtils.clamp(this.walkSpeed / (PLAYER_SPEED * pace), want ? 0.35 : 0.1, 1)
      player.setRate(PLAYER_RUN_RATE * keepingTime * (1 - 0.45 * this.swimming))
      // Nearly stopped: let the legs settle into standing while the last of the speed runs out.
      if (!want && this.walkSpeed < 0.6 && this.timeSeconds > this.cheeringUntil) player.play('idle')
    }
    player.update(deltaSeconds)

    // Give up if the player has been getting nowhere: something unexpected is in the way.
    if (this.target && this.progress.tick(position, want?.remaining, deltaSeconds)) this.cancelWalk()
  }

  /** Fully underwater he swims: lifted just off the sea floor, leaning forward, bobbing gently, blowing bubbles from his nose. */
  private swimUnderwater(player: Dino, deltaSeconds: number): void {
    const position = player.root.position
    const floor = groundHeight(position.x, position.z)
    const under = waterLevel(this.timeSeconds) - floor > SWIMMING_DEPTH
    this.swimming += ((under ? 1 : 0) - this.swimming) * (1 - Math.exp(-3 * deltaSeconds))
    position.y = floor + this.swimming * (0.6 + Math.sin(this.timeSeconds * 2.2) * 0.12)
    player.root.rotation.x = this.swimming * 0.32

    this.secondsToNextBubble -= deltaSeconds
    if (under && this.secondsToNextBubble <= 0) {
      this.secondsToNextBubble = 0.25 + Math.random() * 0.5
      const yaw = player.root.rotation.y
      this.blowBubble(new THREE.Vector3(position.x + Math.sin(yaw) * 1.4, position.y + 1.3, position.z + Math.cos(yaw) * 1.4))
    }
  }

  /** Standing next to a dinosaur: turn to look at it, and after a moment the two of them meet. */
  private standAndGreet(player: Dino, deltaSeconds: number): void {
    const position = player.root.position
    const beside = animalBeside(this.neighbours, position, this.sentTo)
    let looksAt: number | null = null
    if (beside) {
      // Look at its face, which for a long swimmer is well away from its middle.
      let at = beside.dino.root.position
      const face = faceSpot(beside.dino)
      // Right under its chin there is no direction to look in, so fall back to its middle.
      if (face && flatDistance(face, position) > 1.5) at = face
      looksAt = Math.atan2(at.x - position.x, at.z - position.z)
      this.secondsStanding += deltaSeconds
      if (!this.paused && !this.show && !this.meeting && !this.hunt && !beside.greeted && this.secondsStanding > 0.35) this.startMeeting(beside)
    }
    this.turnPlayer(player, looksAt, deltaSeconds, 6)
    if (this.timeSeconds > this.cheeringUntil) player.play('idle')
    player.update(deltaSeconds)
  }

  private stopWalking(): void {
    this.target = null
    this.route = []
    this.progress.reset()
    this.marker.visible = false
  }

  /**
   * Stops a walk for good: he stops where he has got to (because he is getting nowhere, he took the keys, or a
   * hunt or show begins). Whoever he is beside there (the animal he was sent to, if he got that near) greets him
   * as usual, and the "sent to" is forgotten so it cannot hold up anyone else.
   */
  private cancelWalk(): void {
    this.sentTo = null
    this.stopWalking()
  }

  // --- Meetings ---------------------------------------------------------------------------------------

  private startMeeting(neighbour: Neighbour): void {
    this.sentTo = null
    this.meeting = neighbour
    neighbour.greeted = true
    neighbour.greetedAt = this.player?.root.position.clone() ?? null
    const dino = neighbour.dino.root
    dino.updateMatrixWorld(true)
    const face =
      faceSpot(neighbour.dino) ??
      (neighbour.head
        ? neighbour.head.getWorldPosition(new THREE.Vector3())
        : dino.position.clone().setY(dino.position.y + neighbour.dino.height))
    this.cameraRig.beginMeeting(dino, face)
    neighbour.dino.greet?.()
    this.player?.greet()
    const { name, sayIt, eats, lesson } = neighbour.definition
    this.onMeeting({ id: neighbour.id, name, sayIt, eats, visit: ++this.visits, ...(lesson ? { lesson } : {}) })
  }

  private endMeeting(): void {
    this.teacherCheerAt = 0
    this.meeting = null
    this.onMeeting(null)
  }

  // --- The ABC hunt -----------------------------------------------------------------------------------

  /** The meeting card has called the flock to hunt: the meeting ends, and the flock sets off with the player behind it. */
  startHunt(request: HuntRequest): void {
    const player = this.player
    const flock = this.neighbours.filter((neighbour) => neighbour.id === request.id && neighbour.dino instanceof Dino)
    if (this.hunt || !player || !this.navigator || flock.length === 0) return
    this.cancelWalk()
    if (this.meeting) this.endMeeting()
    this.canvas.style.cursor = 'default'
    this.clearHome(flock.map((neighbour) => neighbour.dino.root.position))
    this.hunt = new Hunt(
      {
        camera: this.camera,
        canvas: this.canvas,
        scene: this.scene,
        cameraOffset: this.cameraRig.offset,
        cameraLookHeight: this.cameraRig.lookHeight,
        player,
        navigator: this.navigator,
        home: this.homeSpots,
        hideouts: this.hideouts,
        others: this.neighbours
          .filter((neighbour) => neighbour.id !== request.id && !neighbour.roams)
          .map((neighbour) => ({ x: neighbour.dino.root.position.x, z: neighbour.dino.root.position.z })),
        walkPlayerTo: (x, z) => this.walkTo(x, z, false),
        stopPlayer: () => this.stopWalking(),
        playerWalking: () => this.target !== null,
        cheer: () => {
          this.cheeringUntil = this.timeSeconds + player.playOnce('jump')
        },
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
   * While the flock is away its home is empty, but its spots stay in the walking map as obstacles, and the little
   * T. rex following it would go all the way round an empty ring. So they come out for the hunt.
   */
  private clearHome(flockAt: THREE.Vector3[]): void {
    this.restoreHome(true)
    this.homeSpots = this.obstacles.filter((obstacle) => flockAt.some((at) => flatDistance(obstacle, at) < 0.01))
    if (this.homeSpots.length === 0) return
    this.homeNavigator = this.navigator
    for (const spot of this.homeSpots) this.obstacles.splice(this.obstacles.indexOf(spot), 1)
    this.navigator = new Navigator(this.obstacles, PLAYER_RADIUS + 0.2)
  }

  /**
   * Puts the flock's spots back. Not while the player stands in one (it would push him out with a jump), unless
   * `now`: he walks free of them first.
   */
  private restoreHome(now: boolean): void {
    if (this.homeSpots.length === 0) return
    const here = this.player?.root.position
    const inside = here && this.homeSpots.some((spot) => flatDistance(spot, here) < spot.r + PLAYER_RADIUS)
    if (inside && !now) return
    this.obstacles.push(...this.homeSpots)
    this.homeSpots = []
    this.navigator = this.homeNavigator
    this.homeNavigator = null
  }

  /** The player pressed the cross: the hunt ends at once, with its found letters kept. */
  stopHunt(): void {
    this.hunt?.stopEarly()
  }

  private updateHunt(deltaSeconds: number): void {
    const hunt = this.hunt
    if (!hunt) return
    hunt.update(deltaSeconds)
    if (!hunt.locked) {
      this.canvas.style.cursor = ''
      this.restoreHome(hunt.over)
    }
    if (!hunt.over) return
    // Home again. Nobody starts a meeting the moment the flock is back, wherever the player is standing.
    for (const neighbour of this.neighbours) if (hunt.controls(neighbour.dino)) neighbour.greeted = true
    hunt.dispose()
    this.hunt = null
  }

  // --- The shows --------------------------------------------------------------------------------------

  /** A volcano erupts and its smoke writes the new level. Resolves when the camera is back on the player. */
  celebrateLevel(next: number): Promise<void> {
    return this.startShow('level', next)
  }

  /** The party for winning the game: every volcano, sparks, leaves, everyone jumping. Resolves when it is over. */
  celebrateWin(): Promise<void> {
    return this.startShow('win')
  }

  private startShow(kind: 'level' | 'win', level?: number): Promise<void> {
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
        home: player.root.position.clone().add(this.cameraRig.offset),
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

  // --- What the page calls ----------------------------------------------------------------------------

  /** Starts the game for one player, or carries it on: the little T. rex takes that player's colours. */
  play(colours: { body: string; belly: string }): void {
    this.playerColours = colours
    this.wearColours()
    this.paused = false
    this.drawNext = true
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

  /** A little celebration for a right answer: the dinosaur and the player both jump for joy. */
  cheer(): void {
    this.teacherCheerAt = this.timeSeconds + 0.18
    this.player?.celebrate()
  }

  /** Show a matching halo when the suggested destination is a stationary land animal. */
  suggest(id: string | null): void {
    const next = this.neighbours.find((n) => n.id === id && !n.roams && !n.definition.flock)
    this.trail.suggest(next?.dino ?? null)
  }

  /** The page tells the world where its name card and lesson sit (fractions of the window), so the camera can keep the faces clear of them. */
  setPageLayout(layout: PageLayout): void {
    this.cameraRig.pageLayout = layout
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
      const distance = flatDistance({ x, z }, player.root.position)
      if (distance < bestDistance) {
        best = neighbour.id
        bestDistance = distance
      }
    }
    return best
  }

  /**
   * One small picture of each animal, as a data URL by animal id (the flock has one). Waits until a frame or two
   * has posed everyone, then draws them in one go without touching the scene.
   */
  async portraits(): Promise<Record<string, string>> {
    // Only asked for once load() has finished; a world taken down before that has nothing to draw.
    if (!this.player) return {}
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
        : (faceSpot(dino) ?? dino.root.position.clone().setY(dino.root.position.y + dino.height))
      return { id: neighbour.id, root: dino.root, head: place }
    })
    return drawPortraits(this.renderer, subjects, this.sun, this.skyLight)
  }
}

/** Where the face of an animal with no head bone is in the world right now, or null for one that has a head bone. */
function faceSpot(dino: Creature): THREE.Vector3 | null {
  return dino.face ? dino.root.localToWorld(dino.face.clone()) : null
}
