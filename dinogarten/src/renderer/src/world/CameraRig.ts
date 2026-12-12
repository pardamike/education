import * as THREE from 'three'
import type { Creature } from './Dino'

/** The camera never comes closer than this to the pair in a meeting, however small they are on screen. */
const MIN_MEETING_DISTANCE = 4.2
/** The lessons played on the keyboard. */
const KEYBOARD_LESSONS = ['type-it', 'type-name', 'find-key']

/** What the camera needs to know about the animal the player is standing with. */
export interface MeetingSubject {
  dino: Creature
  definition: { flies?: unknown; lesson?: { type: string } }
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
  private readonly cameraSpot = new THREE.Vector3()
  private readonly cameraLook = new THREE.Vector3()

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** A meeting has just started: remember where the animal's face is (in the world now) and choose the framing afresh. */
  beginMeeting(dino: THREE.Object3D, face: THREE.Vector3): void {
    this.faceInDino.copy(dino.worldToLocal(face))
    this.meetingSide = 0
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
    this.meetingView += ((meeting ? 1 : 0) - this.meetingView) * Math.min(1, 2.6 * deltaSeconds)
    if (this.meetingView > 0.001) {
      // Slow at both ends of the move, so the camera eases away and settles gently.
      const blend = THREE.MathUtils.smootherstep(this.meetingView, 0, 1)
      spot.lerp(this.meetingSpot, blend)
      look.lerp(this.meetingLook, blend)
    }
    if (show && show.blend > 0.001) {
      spot.lerp(show.spot, show.blend)
      look.lerp(show.look, show.blend)
    }
    this.camera.position.copy(spot)
    this.camera.lookAt(look)
  }

  /** Works out where the camera should sit to see the player and the dinosaur's face together. */
  private frameMeeting(neighbour: MeetingSubject, player: Creature, deltaSeconds: number): void {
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
    // TODO(waiting for the lesson kinds to say which lessons are keyboard ones): replace this fixed list.
    const typing = KEYBOARD_LESSONS.includes(neighbour.definition.lesson?.type ?? '')
    const toTheSide = typing && !!neighbour.definition.flies
    const topEdge = toTheSide ? 0.05 : 0.3
    // Whatever the lesson on screen really is (a word and three pictures stand taller than three tiles), the faces
    // stay above its top edge, and never in a band thinner than a tenth of the screen.
    // TODO(waiting for the meeting card to hand over its top edge): replace this page lookup.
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
