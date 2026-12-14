import * as THREE from 'three'
import type { Creature } from './Dino'
import type { ReefRock } from './seabed'
import { groundHeight } from './coast'
import { lessonKind } from '../lessons'

/** The camera never comes closer than this to the pair in a meeting, however small they are on screen. */
const MIN_MEETING_DISTANCE = 4.2
/**
 * How the camera swings to and from a meeting. The goal for the swing moves at a steady pace (it takes
 * this long to go all the way), and the camera follows that goal like a heavy, well-oiled door:
 * it starts from rest, never overshoots, and can turn back half way without a jolt.
 */
const SWING_SECONDS = 1.2
const SWING_STIFFNESS = 4.2
/** Past this x the end walls of the beach and sea begin, so the camera never sits out there. */
const WALL_X = 43.5
/** The camera keeps at least this far from the edge of a rock or a boulder, in the flat view from above. */
const CLEAR_OF_ROCK = 1.6
/** The ways the camera may turn round the pair, nearest to its usual place first, in radians. */
const SWING_ROUND = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]
const UP = new THREE.Vector3(0, 1, 0)

/** What the camera needs to know about the animal the player is standing with. */
export interface MeetingSubject {
  dino: Creature
  definition: { flies?: unknown; lesson?: { type: string } }
}

/**
 * Where the page has put the cards, as fractions of the window (0 to 1), told to the world by the page so
 * the camera never has to look at the page itself. The name card's left and bottom edges are null while there is
 * no card to see, and the lesson's top edge is null while there is no lesson.
 */
export interface PageLayout {
  cardLeft: number | null
  cardBottom: number | null
  lessonTop: number | null
}

/** What the camera needs to know about a show: how far it has taken over the view, and where it looks from and at. */
export interface ShowView {
  blend: number
  spot: THREE.Vector3
  look: THREE.Vector3
}

/**
 * Places the camera: it follows the player, swings round to frame a meeting so both faces sit in the
 * clear band between the cards, and blends to and from a show.
 */
export class CameraRig {
  readonly focus = new THREE.Vector3()
  /** Where the camera sits relative to the player, and how high above the ground it aims. */
  readonly offset = new THREE.Vector3(0, 4.2, 8)
  /** Aiming a little above the player leaves a band of sky for the volcanoes. */
  readonly lookHeight = 2.3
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
  /** How far round the pair (radians) the camera has been turned to keep clear of rocks, chosen at the start of a meeting. */
  private meetingTurn = 0
  /** The swing's goal (moves at a steady pace between 0 and 1), and how far along the camera is and how fast it is going. */
  private swingGoal = 0
  private swingVelocity = 0
  private readonly cameraSpot = new THREE.Vector3()
  private readonly cameraLook = new THREE.Vector3()
  private readonly turnFrom = new THREE.Vector3()
  private readonly turnTo = new THREE.Vector3()
  private readonly turnBy = new THREE.Quaternion()
  private readonly noTurn = new THREE.Quaternion()
  /** Rocks and boulders in the sea and on the shore. A meeting never puts the camera in one or behind one. */
  solids: ReefRock[] = []
  /** Where the page has put the name card and the lesson, as last told by the page. */
  pageLayout: PageLayout = { cardLeft: null, cardBottom: null, lessonTop: null }

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** A meeting has just started: remember where the animal's face is (in the world now) and choose the framing afresh. */
  beginMeeting(dino: THREE.Object3D, face: THREE.Vector3): void {
    this.faceInDino.copy(dino.worldToLocal(face))
    this.meetingSide = 0
    this.meetingTurn = 0
    this.meetingFitted = false
  }

  /**
   * The camera never turns while the player is walking; it glides after him, so arrow keys always
   * mean the same thing. When he stops beside a dinosaur it swings round to show them face to face.
   */
  place(
    amount: number,
    deltaSeconds: number,
    player: Creature | null,
    meeting: MeetingSubject | null,
    show: ShowView | null
  ): void {
    if (player) this.focus.lerp(player.root.position, amount)
    const spot = this.cameraSpot.copy(this.focus).add(this.offset)
    const look = this.cameraLook.set(this.focus.x, this.focus.y + this.lookHeight, this.focus.z)

    if (meeting && player) this.frameMeeting(meeting, player, deltaSeconds)
    const swing = this.swing(meeting ? 1 : 0, deltaSeconds)
    if (swing > 0.001) {
      spot.lerp(this.meetingSpot, swing)
      this.turnAim(spot, look, this.meetingLook, swing)
    }
    if (show && show.blend > 0.001) {
      spot.lerp(show.spot, show.blend)
      this.turnAim(spot, look, show.look, show.blend)
    }
    this.camera.position.copy(spot)
    this.camera.lookAt(look)
  }

  /**
   * How far the camera has swung from following the player (0) to framing a meeting (1). The goal moves at a
   * steady pace and the camera follows it as a critically damped spring, worked out exactly for the time that
   * passed, so a slow frame makes the same swing in the same time and nothing ever jumps.
   */
  private swing(wanted: number, deltaSeconds: number): number {
    const reach = deltaSeconds / SWING_SECONDS
    this.swingGoal += THREE.MathUtils.clamp(wanted - this.swingGoal, -reach, reach)
    const away = this.meetingView - this.swingGoal
    const push = this.swingVelocity + SWING_STIFFNESS * away
    const fade = Math.exp(-SWING_STIFFNESS * deltaSeconds)
    this.meetingView = THREE.MathUtils.clamp(this.swingGoal + (away + push * deltaSeconds) * fade, 0, 1)
    this.swingVelocity = (this.swingVelocity - SWING_STIFFNESS * push * deltaSeconds) * fade
    return this.meetingView
  }

  /**
   * Turns the camera's aim from where it is now toward a new aim, as the camera sits at `spot`. The direction
   * turns steadily through the angle between the two. Sliding the aim point in a straight line instead
   * would whip round when the old aim is only a few steps away and the new one is far off.
   */
  private turnAim(spot: THREE.Vector3, look: THREE.Vector3, goal: THREE.Vector3, amount: number): void {
    const from = this.turnFrom.copy(look).sub(spot)
    const to = this.turnTo.copy(goal).sub(spot)
    const fromLength = from.length()
    const toLength = to.length()
    if (fromLength < 1e-4 || toLength < 1e-4) {
      look.lerp(goal, amount)
      return
    }
    from.divideScalar(fromLength)
    to.divideScalar(toLength)
    this.turnBy.setFromUnitVectors(from, to)
    this.turnBy.slerp(this.noTurn.identity(), 1 - amount)
    from.applyQuaternion(this.turnBy)
    look.copy(spot).addScaledVector(from, fromLength + (toLength - fromLength) * amount)
  }

  /** Works out where the camera should sit to see the player and the dinosaur's face together. */
  private frameMeeting(neighbour: MeetingSubject, player: Creature, deltaSeconds: number): void {
    const dino = neighbour.dino.root
    dino.updateWorldMatrix(false, false)
    const face = dino.localToWorld(this.faceInDino.clone())
    const eyes = player.root.position.clone()
    eyes.y += player.height * 0.8
    const tail = neighbour.dino.tail && dino.localToWorld(neighbour.dino.tail.clone())
    const middle = eyes.clone().lerp(tail ?? face, 0.5)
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

    // Now check what the screen really shows. The name card covers the top of the screen, the lesson
    // the bottom and the scoreboard the right edge, so both faces must land in the clear band between.
    const margin = THREE.MathUtils.clamp(neighbour.dino.height * 0.06, 0.35, 1)
    const heads = [
      face.clone().add(new THREE.Vector3(0, margin, 0)),
      face.clone().add(new THREE.Vector3(0, -margin, 0)),
      eyes.clone().add(new THREE.Vector3(0, margin * 0.6, 0)),
      eyes.clone().add(new THREE.Vector3(0, -margin * 0.6, 0))
    ]
    // The typing lessons put a word box and a whole keyboard on the lower half of the screen, so the faces
    // get a thinner strip. A flier's head hovers well above the player's, and that does not fit in the
    // strip, so for a flier the pair moves into the free space down the left side, where the faces can
    // sit anywhere from the top of the screen to just above the word box.
    const typing = lessonKind(neighbour.definition.lesson?.type ?? '')?.keyboard === true
    const toTheSide = typing && !!neighbour.definition.flies
    // The intro becomes a compact badge once play starts. Let the pair move into the
    // reclaimed space. On wide screens a flier and player can sit beside the keyboard.
    const page = this.pageLayout
    const playing = page.lessonTop !== null
    const cardLeft = page.cardLeft ?? 0.3
    const beside = toTheSide && !playing && cardLeft >= 0.25
    const topEdge = beside ? 0.05 : playing ? Math.max(0.17, (page.cardBottom ?? 0) + 0.045) : 0.3
    const lessonEdge = page.lessonTop === null ? 1 : page.lessonTop - 0.04
    // Bubbles float independently of the speaker row. Keep the faces above them.
    const floats = playing && neighbour.definition.lesson?.type === 'bubbles'
    const bottomEdge = Math.max(topEdge + 0.12, Math.min(floats ? 0.48 : typing ? 0.49 : 0.67, lessonEdge))
    const leftEdge = beside ? 0.03 : tail ? 0.095 : playing ? 0.12 : 0.06
    const rightEdge = beside ? cardLeft - 0.02 : playing ? (tail ? 0.905 : 0.87) : 0.82
    // Frame the whole swimmer horizontally, while keeping its face above the controls.
    const body = tail ? [dino.position, tail] : []
    const sightLines = [eyes, face, ...body]

    const probe = this.fitCamera
    probe.fov = this.camera.fov
    probe.aspect = this.camera.aspect
    probe.updateProjectionMatrix()
    const screen = new THREE.Vector3()

    /** Where the camera would sit, and where it would aim, from this side of the pair and turned this far round. */
    const frame = (side: number, turn: number): { spot: THREE.Vector3; look: THREE.Vector3 } => {
      // Off to one side and a little behind the player: the dinosaur's face is toward the camera,
      // and the player is seen over his shoulder. Further back the further apart the two heads are,
      // and further still for a head high overhead, which has to fit between the name card at the
      // top of the screen and the lesson at the bottom.
      const distance = Math.max(5.5, span * 1.5 + 2.5, Math.abs(face.y - eyes.y) * 2.4 + 2)
      const offset = new THREE.Vector3()
        .addScaledVector(sideways, side * distance * 0.88)
        .addScaledVector(toDino, -distance * (tail ? 0.29 : 0.42))
      offset.applyAxisAngle(UP, turn)
      offset.y = 0.8 + span * 0.12
      const look = middle.clone()
      // Aiming a little low puts the pair in the upper part of the screen, clear of the lesson below.
      if (!neighbour.definition.flies) look.y -= distance * 0.06

      // Each pass moves the aim so the two faces sit in the middle of that band, and backs the camera
      // off if they are too far apart to fit.
      for (let pass = 0; pass < 10; pass++) {
        if (tail) offset.y = Math.min(offset.y, -1.8 - middle.y)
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
        for (const point of body) {
          const x = (screen.copy(point).project(probe).x + 1) / 2
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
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
        const rightShift = ((leftEdge + rightEdge) / 2 - (minX + maxX) / 2) * seenHeight * probe.aspect
        const right = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 0)
        const up = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 1)
        // Aiming lower lifts the scene on the screen, and aiming right slides it left.
        look.addScaledVector(up, upShift).addScaledVector(right, -rightShift)
      }
      return { spot: middle.clone().add(offset), look }
    }

    // Keep the camera out of the rocks. Where it would sit inside one, or have one between it and the pair, it
    // goes round to another place instead. This is settled when the meeting starts, and looked at again only
    // if the camera's place later turns out to be bad, so it does not hop about.
    const roomAt = (spot: THREE.Vector3): number => this.clearance(spot, sightLines, tail ? null : dino.position)
    let chosen = frame(this.meetingSide, this.meetingTurn)
    if (!this.meetingFitted || roomAt(chosen.spot) < 0) {
      const sideNow = this.meetingSide
      // The least change first: the usual side, then the other, then each a little further round.
      // Avoid looking straight down a swimmer’s neck and hiding its flippers behind its head.
      const turns = tail ? [0, 0.32, -0.32, 0.62, -0.62] : SWING_ROUND
      const tries = turns.flatMap((turn) => [
        { side: sideNow, turn, cost: Math.abs(turn) },
        { side: -sideNow, turn: -turn, cost: Math.abs(turn) + 0.5 }
      ]).sort((a, b) => a.cost - b.cost)
      let best: { side: number; turn: number; framed: { spot: THREE.Vector3; look: THREE.Vector3 }; room: number } | null = null
      for (const attempt of tries) {
        const framed = frame(attempt.side, attempt.turn)
        const room = roomAt(framed.spot)
        if (!best || room > best.room) best = { ...attempt, framed, room }
        if (room >= 0) {
          best = { ...attempt, framed, room }
          break
        }
      }
      chosen = best!.framed
      this.meetingSide = best!.side
      this.meetingTurn = best!.turn
    }

    if (!this.meetingFitted) {
      this.meetingSpot.copy(chosen.spot)
      this.meetingLook.copy(chosen.look)
      this.meetingFitted = true
    } else {
      const ease = 1 - Math.exp(-3 * deltaSeconds)
      this.meetingSpot.lerp(chosen.spot, ease)
      this.meetingLook.lerp(chosen.look, ease)
    }
  }

  /**
   * How much room the camera has at this spot, in units: how far it is from the nearest rock, or from the end wall
   * of the beach and sea. Below zero it is inside one, too close, or a rock stands between it and either end of
   * the pair (how far into the rock the line goes).
   * `animal` is where the animal stands, so a rock the pair stand right beside is not mistaken for one in the way.
   */
  private clearance(spot: THREE.Vector3, ends: THREE.Vector3[], animal: THREE.Vector3 | null): number {
    let room = Infinity
    if (spot.z < -22) room = WALL_X - Math.abs(spot.x)
    if (!animal) room = Math.min(room, spot.y - groundHeight(spot.x, spot.z) - 0.7)
    for (const rock of this.solids) {
      if (rock.top === undefined || spot.y < rock.top + 0.5) {
        room = Math.min(room, Math.hypot(spot.x - rock.x, spot.z - rock.z) - rock.r - CLEAR_OF_ROCK)
      }
      for (const end of ends) {
        // The closest the line from the camera to this end comes to the rock's middle, seen from above.
        const lx = end.x - spot.x
        const lz = end.z - spot.z
        const lengthSquared = lx * lx + lz * lz
        if (lengthSquared < 0.01) continue
        const along = THREE.MathUtils.clamp(((rock.x - spot.x) * lx + (rock.z - spot.z) * lz) / lengthSquared, 0, 1)
        // A rock right at the end of the line is the one the pair stand beside, not one in the way.
        if (animal && (along > 0.97 || Math.hypot(rock.x - animal.x, rock.z - animal.z) < rock.r * 0.5)) continue
        if (rock.top !== undefined && spot.y + along * (end.y - spot.y) > rock.top + 0.75) continue
        const closest = Math.hypot(spot.x + lx * along - rock.x, spot.z + lz * along - rock.z)
        room = Math.min(room, closest - (animal ? rock.r * 0.9 : rock.r + 0.8))
      }
    }
    return room
  }
}
