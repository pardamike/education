import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Blink } from './Blink'
import { addParts, skinMaterial, type PartSpec } from './parts'
import { findBoneScales, holdBoneScales, lengthenPieces, slim, type BoneScale, type SlimSpec } from './reshape'
import { roundOff, smoothShading } from './rounding'

/** Cartoon eyes. Placement is measured from the base of the head, as fractions of the dinosaur's height. */
export interface EyeLook {
  forward: number
  up: number
  apart: number
  size: number
  /** Upper eyelids: how much of each eye they cover, from 0 (none) to 1 (shut). Leave out for wide-open eyes. */
  lid?: number
  /** Tilts the eyelids down toward the nose, in degrees. Around 25 looks grumpy. */
  frown?: number
  /** Eyelid colour; normally the same as the skin around the eyes. */
  lidColor?: string
  /** Adds a brow ridge along the edge of each eyelid, in this colour. Needs `lid`. A dark brow looks angry. */
  brow?: string
  /** Pupil size compared with the eye. The default 0.6 is wide-eyed; 0.45 is a hard stare. */
  pupil?: number
}

/** One number scales a bone evenly. Three numbers stretch it along its own axes; the middle one runs along the bone. */

/** How a model is dressed up for the game. Lives in each dinosaur's JSON file. */
export interface DinoLook {
  /** Standing height in world units. */
  height: number
  /** Nose-to-tail length in world units. Only animals built in code use this; models take theirs from `height`. */
  length?: number
  /** Model colour slot name -> CSS colour, or "hidden" to leave that part out. Unlisted slots keep the model's colour. */
  colors?: Record<string, string>
  /** Bone name -> scale. A bigger "Head" and shorter "Tail1" give a youngster's proportions. */
  boneScales?: Record<string, BoneScale>
  /**
   * Bone name -> a turn in degrees added on top of every animation: [tip back, turn to its left, lean to its left].
   * Tipping back raises whatever points forward, like a neck, and lowers whatever points backward, like a tail.
   * For an animal that stands differently from the model it is made from.
   */
  pose?: Record<string, [number, number, number]>
  /** Makes the whole animal wider or longer for its height: [width, length]. [1.4, 1.1] is broad and squat. */
  stretch?: [number, number]
  /** Colour slot name -> how many times longer to make each separate piece in it: teeth, claws, spikes. */
  lengthen?: Record<string, number>
  /** Slims the body down around the listed bones. */
  slim?: SlimSpec
  eyes?: EyeLook
  /** Extra body parts built in code, such as a sail. */
  parts?: PartSpec[]
}

export type DinoAnimation = 'idle' | 'walk' | 'run' | 'jump' | 'attack' | 'death'

/** Anything that lives in the world: a dinosaur loaded from a model, or an animal built in code. */
export interface Creature {
  /** Move and turn this. */
  readonly root: THREE.Group
  /** Half its length, nose to tail, in world units. */
  readonly radius: number
  /** How tall it is, in world units. */
  readonly height: number
  /** Only for animals that come to the player themselves (swimmers and fliers): the world sets this each frame, true while he stands still. */
  attending?: boolean
  /** Only for those same animals: true once it has come to a stop in front of the player, ready to be met. */
  readonly settled?: boolean
  /** Only for animals with no head bone: where the face is, measured from the animal, for the camera to frame. */
  readonly face?: THREE.Vector3
  /** A swimmer’s tail in local space. Its long body must fit alongside the player. */
  readonly tail?: THREE.Vector3
  /** Plays a greeting as a meeting begins. */
  greet?(): void
  /** Gives a little cheer after a right answer. */
  celebrate?(): void
  /** `playerPosition` lets an animal that moves about react to where the player is. */
  update(deltaSeconds: number, playerPosition?: THREE.Vector3 | null): void
}

const loader = new GLTFLoader()

const eyeWhite = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#555555' })
const eyePupil = new THREE.MeshLambertMaterial({ color: '#1d1d1d' })
const eyeShine = new THREE.MeshBasicMaterial({ color: '#ffffff' })
const eyeSphere = new THREE.SphereGeometry(1, 16, 12)

export function makeEye(radius: number, pupilSize: number, blink: Blink): THREE.Group {
  const eye = new THREE.Group()
  const opening = new THREE.Group()
  const white = new THREE.Mesh(eyeSphere, eyeWhite)
  white.scale.setScalar(radius)
  const pupil = new THREE.Mesh(eyeSphere, eyePupil)
  pupil.scale.setScalar(radius * pupilSize)
  // Sits just proud of the white, whatever its size.
  pupil.position.z = radius * (1.15 - pupilSize)
  const shine = new THREE.Mesh(eyeSphere, eyeShine)
  shine.scale.setScalar(radius * 0.18)
  shine.position.set(radius * 0.2, radius * 0.28, radius * 1.05)
  opening.add(white, pupil, shine)
  eye.add(opening)
  blink.add(opening, radius)
  return eye
}

/** How many times each model's triangles are split and relaxed on load. More is rounder (and blunter). */
const ROUNDING_PASSES = 1
const GREETING_SECONDS = 1.1

export class Dino implements Creature {
  /** Move and turn this. The model inside is already scaled and standing on y = 0, facing +Z. */
  readonly root = new THREE.Group()
  /** Half the dinosaur's length, nose to tail, in world units. */
  readonly radius: number
  readonly height: number

  private readonly mixer: THREE.AnimationMixer
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private current: THREE.AnimationAction | null = null
  private readonly scaledBones: Array<[THREE.Object3D, THREE.Vector3]> = []
  private readonly blink = new Blink()
  private readonly head: THREE.Object3D | undefined
  private readonly nodAxis = new THREE.Vector3(1, 0, 0)
  private readonly tiltAxis = new THREE.Vector3(0, 0, 1)
  private readonly headGesture = new THREE.Quaternion()
  private greetingLeft = 0
  /** What the eyes hang from. It undoes any stretching of the head, so the eyes stay round. */
  private eyeHolder: THREE.Group | null = null
  /** `turn` is the extra turn; `base` is the last pose the animation gave the bone; `written` is what was set last. */
  private readonly posedBones: Array<{
    bone: THREE.Object3D
    turn: THREE.Quaternion
    base: THREE.Quaternion
    written: THREE.Quaternion
  }> = []

  static async load(url: string, look: DinoLook): Promise<Dino> {
    const gltf = await loader.loadAsync(url)
    return new Dino(gltf.scene, gltf.animations, look)
  }

  private constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], look: DinoLook) {
    this.height = look.height
    const meshes: THREE.Mesh[] = []
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const original = node.material as THREE.MeshStandardMaterial
      const override = look.colors?.[original.name]
      if (override === 'hidden') {
        node.visible = false
        return
      }
      node.material = skinMaterial(override ?? original.color, original.name)
      node.castShadow = true
      // The skeleton moves the mesh well outside its resting bounds, so never cull it.
      node.frustumCulled = false
      meshes.push(node)
    })
    model.updateMatrixWorld(true)
    lengthenPieces(meshes, look.lengthen ?? {})
    roundOff(meshes, ROUNDING_PASSES)
    smoothShading(meshes)
    if (look.slim) {
      slim(meshes, look.slim)
      smoothShading(meshes)
    }

    // Scale to the requested height and stand the model on the ground, centred. Hidden parts do not count.
    const box = new THREE.Box3()
    for (const mesh of meshes) box.expandByObject(mesh)
    const scale = look.height / (box.max.y - box.min.y)
    const centre = box.getCenter(new THREE.Vector3())
    const [wider, longer] = look.stretch ?? [1, 1]
    this.radius = (Math.max((box.max.x - box.min.x) * wider, (box.max.z - box.min.z) * longer) * scale) / 2
    model.scale.multiplyScalar(scale)
    model.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale)
    this.root.add(model)
    this.root.updateMatrixWorld(true)

    this.scaledBones.push(...findBoneScales(model, look.boneScales))

    for (const [boneName, degrees] of Object.entries(look.pose ?? {})) this.setPose(boneName, degrees)

    // Eyes and extra parts go on while the skeleton is still in its resting pose, before any bone is rescaled.
    const head = (this.head = model.getObjectByName('Head'))
    const headEnd = model.getObjectByName('Head_end')
    if (head) {
      this.trackPose(head)
      // Find forward nod and sideways tilt in the head bone's own axes.
      const toHead = head.getWorldQuaternion(new THREE.Quaternion()).invert()
      this.nodAxis.applyQuaternion(toHead)
      this.tiltAxis.applyQuaternion(toHead)
    }
    if (look.eyes && head && headEnd) {
      this.addEyes(head, headEnd, look.eyes, look.height)
    }
    addParts(this.root, meshes, look.parts ?? [], look.height)
    if (look.stretch) this.stretch(model, head, wider, longer)

    this.mixer = new THREE.AnimationMixer(model)
    for (const clip of clips) {
      // Clips are named like "Armature|TRex_Walk"; the last word is the animation.
      const name = clip.name.split('_').pop()!.toLowerCase()
      this.actions.set(name, this.mixer.clipAction(clip))
    }
    this.mixer.addEventListener('finished', ({ action }) => {
      if (action === this.current) this.play('idle', 0.3)
    })
    this.play('idle', 0)
    this.standOnGround(model, meshes)
  }

  /**
   * Stands the model on the ground by its back feet, in the pose it actually idles in.
   * Measuring the whole body is not enough: a drooping tail or a lowered head can hang below
   * the feet, and the pose a model was built in can differ from the one it stands in.
   */
  private standOnGround(model: THREE.Object3D, meshes: THREE.Mesh[]): void {
    const idle = this.actions.get('idle')
    if (!idle) return

    // The corners of the surface that follow the back-foot bones. Every animal here stands on those.
    const soles: Array<{ mesh: THREE.SkinnedMesh; corners: number[] }> = []
    for (const mesh of meshes) {
      if (!(mesh instanceof THREE.SkinnedMesh)) continue
      const footBones = new Set(mesh.skeleton.bones.flatMap((bone, i) => (bone.name.startsWith('BackFoot') ? [i] : [])))
      const skinIndex = mesh.geometry.getAttribute('skinIndex')
      const skinWeight = mesh.geometry.getAttribute('skinWeight')
      const corners: number[] = []
      for (let i = 0; i < skinIndex.count; i++) {
        let weight = 0
        for (let slot = 0; slot < 4; slot++) {
          if (footBones.has(skinIndex.getComponent(i, slot))) weight += skinWeight.getComponent(i, slot)
        }
        if (weight >= 0.5) corners.push(i)
      }
      soles.push({ mesh, corners })
    }
    const hasFeet = soles.some(({ corners }) => corners.length > 0)

    const duration = idle.getClip().duration
    const point = new THREE.Vector3()
    const box = new THREE.Box3()
    let lowest = Infinity
    for (let sample = 0; sample < 6; sample++) {
      this.mixer.setTime((duration * sample) / 6)
      this.applyLook()
      this.root.updateMatrixWorld(true)
      for (const { mesh, corners } of soles) {
        if (hasFeet) {
          for (const corner of corners) {
            lowest = Math.min(lowest, mesh.getVertexPosition(corner, point).applyMatrix4(mesh.matrixWorld).y)
          }
        } else {
          // A model with no foot bones: fall back to the lowest point of the whole body.
          mesh.computeBoundingBox()
          lowest = Math.min(lowest, box.copy(mesh.boundingBox!).applyMatrix4(mesh.matrixWorld).min.y)
        }
      }
    }
    this.mixer.setTime(0)
    if (Number.isFinite(lowest)) model.position.y -= lowest
  }

  /** Adds a turn to one bone on top of whatever the animation does. The three angles are described at `DinoLook.pose`. */
  setPose(boneName: string, [tipBack, turnLeft, leanLeft]: [number, number, number]): void {
    const bone = this.root.getObjectByName(boneName)
    if (!bone) return
    // The turn is given in the animal's own frame. Work out what the same turn is in the bone's frame.
    this.root.updateMatrixWorld(true)
    const rootFacing = this.root.getWorldQuaternion(new THREE.Quaternion())
    const boneFacing = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootFacing.invert())
    const radians = THREE.MathUtils.degToRad
    const wanted = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-radians(tipBack), radians(turnLeft), -radians(leanLeft), 'YXZ')
    )
    this.trackPose(bone).turn.copy(boneFacing).invert().multiply(wanted).multiply(boneFacing)
  }

  private trackPose(bone: THREE.Object3D) {
    const existing = this.posedBones.find((entry) => entry.bone === bone)
    if (existing) return existing
    const posed = { bone, turn: new THREE.Quaternion(), base: bone.quaternion.clone(), written: bone.quaternion.clone() }
    this.posedBones.push(posed)
    return posed
  }

  /** Widens and lengthens the whole model, parts and all, then undoes that for each eye so the eyes stay round. */
  private stretch(model: THREE.Object3D, head: THREE.Object3D | undefined, wider: number, longer: number): void {
    this.root.updateMatrixWorld(true)
    const before = head ? new THREE.Matrix3().setFromMatrix4(head.matrixWorld) : null
    model.scale.x *= wider
    model.scale.z *= longer
    model.position.x *= wider
    model.position.z *= longer
    this.root.updateMatrixWorld(true)
    if (!this.eyeHolder || !head || !before) return
    // Each eye moves outward with the widened head, but keeps the shape it had before the stretch.
    const holder = new THREE.Matrix3().setFromMatrix4(this.eyeHolder.matrix)
    const undo = holder
      .clone()
      .invert()
      .multiply(new THREE.Matrix3().setFromMatrix4(head.matrixWorld).invert())
      .multiply(before)
      .multiply(holder)
    for (const eye of this.eyeHolder.children) {
      eye.updateMatrix()
      const shape = undo.clone().multiply(new THREE.Matrix3().setFromMatrix4(eye.matrix))
      eye.matrix.setFromMatrix3(shape).setPosition(eye.position)
      eye.matrixAutoUpdate = false
    }
  }

  /** Places two cartoon eyes on the head while it is in its resting pose, then pins them to the head bone. */
  private addEyes(head: THREE.Object3D, headEnd: THREE.Object3D, eyes: EyeLook, length: number): void {
    const base = head.getWorldPosition(new THREE.Vector3())
    const tip = headEnd.getWorldPosition(new THREE.Vector3())
    const forward = tip.clone().sub(base).normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3().crossVectors(forward, up).normalize()

    // The eyes hang off a holder, not the head bone itself. If the head is stretched into a long
    // snout, the holder is squashed by the same amounts, so the eyes stay round.
    const holder = new THREE.Group()
    this.eyeHolder = holder
    head.add(holder)
    holder.updateMatrixWorld(true)

    for (const sign of [-1, 1]) {
      const radius = eyes.size * length
      const eye = makeEye(radius, eyes.pupil ?? 0.6, this.blink)
      eye.position
        .copy(base)
        .addScaledVector(forward, eyes.forward * length)
        .addScaledVector(up, eyes.up * length)
        .addScaledVector(side, sign * eyes.apart * length)
      // Eyes sit on the sides of the head, looking mostly ahead so the face reads from the front.
      const gaze = side.clone().multiplyScalar(sign).addScaledVector(forward, 1.3)
      eye.lookAt(eye.position.clone().add(gaze))
      this.root.add(eye)
      eye.updateMatrixWorld(true)

      if (eyes.lid) {
        const lid = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 1.08, 16, 8, 0, Math.PI * 2, 0, Math.PI * eyes.lid),
          skinMaterial(eyes.lidColor ?? '#777777')
        )
        // Droop the lid forward over the pupil, and tip it down toward the nose for a frown.
        const noseSide = Math.sign(eye.worldToLocal(eye.getWorldPosition(new THREE.Vector3()).add(forward)).x)
        lid.rotation.set(0.35, 0, -noseSide * THREE.MathUtils.degToRad(eyes.frown ?? 0))
        eye.add(lid)
        if (eyes.brow) {
          // A thick bar along the front edge of the lid.
          const edge = Math.PI * eyes.lid
          const brow = new THREE.Mesh(eyeSphere, skinMaterial(eyes.brow))
          brow.scale.set(radius * 1.3, radius * 0.26, radius * 0.5)
          brow.position.set(0, radius * 1.08 * Math.cos(edge) + radius * 0.12, radius * 1.08 * Math.sin(edge) * 0.92)
          lid.add(brow)
        }
      }
      holder.attach(eye)
    }

    const headScale = this.scaledBones.find(([bone]) => bone === head)?.[1]
    if (headScale) {
      const even = Math.cbrt(headScale.x * headScale.y * headScale.z)
      holder.scale.set(even / headScale.x, even / headScale.y, even / headScale.z)
    }
  }

  /** `rate` speeds the animation up or slows it down; 1 is the speed it was made at. */
  play(name: DinoAnimation, fadeSeconds = 0.25, rate = 1): void {
    const next = this.actions.get(name)
    if (!next || next === this.current) return
    next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(rate).setEffectiveWeight(1)
    if (fadeSeconds > 0) next.fadeIn(fadeSeconds)
    next.play()
    this.current?.fadeOut(fadeSeconds)
    this.current = next
  }

  /** Changes colours after loading. Takes model colour slot name -> CSS colour, as `colors` in the look does. */
  recolour(colors: Record<string, string>): void {
    this.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      const material = node.material as THREE.MeshLambertMaterial
      const color = colors[material.name]
      if (!color) return
      material.color.set(color)
      // Skin glows faintly in its own colour, which keeps the shaded side from going muddy.
      material.emissive.set(color)
    })
  }

  /** Plays an animation once through, then goes back to standing. Returns how long it lasts, in seconds. */
  playOnce(name: DinoAnimation): number {
    const action = this.actions.get(name)
    if (!action) return 0
    if (this.current === action) this.current = null
    this.play(name, 0.15)
    // Holding the last frame when it ends lets the standing animation fade back in without a jolt.
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    return action.getClip().duration
  }

  /** Speeds up or slows down whichever animation is playing. */
  setRate(rate: number): void {
    this.current?.setEffectiveTimeScale(rate)
  }

  /** Blend a small hop into the standing pose. A full jump takes the face out of a lesson close-up.
   * The hunt and the end-of-level show still play the entire jump on their wider stage. */
  celebrate(): void {
    const jump = this.actions.get('jump')
    if (!jump || this.current === jump) return
    jump.reset().setLoop(THREE.LoopOnce, 1)
    jump.clampWhenFinished = false
    jump.setEffectiveWeight(0.22).setEffectiveTimeScale(1.12).fadeIn(0.1).play()
    this.greet()
  }

  greet(): void {
    this.greetingLeft = GREETING_SECONDS
  }

  update(deltaSeconds: number): void {
    this.mixer.update(deltaSeconds)
    this.blink.update(deltaSeconds)
    this.greetingLeft = Math.max(0, this.greetingLeft - deltaSeconds)
    this.applyLook()
  }

  /** Re-applies the bone scales and the pose. Done after the animation so a clip that moves the same bone cannot undo them. */
  private applyLook(): void {
    holdBoneScales(this.scaledBones)
    for (const posed of this.posedBones) {
      // The animation only writes to a bone when its value changes. If the bone still holds
      // what was put there last time, the animation has not moved it, so turn the same base again.
      if (!posed.bone.quaternion.equals(posed.written)) posed.base.copy(posed.bone.quaternion)
      posed.bone.quaternion.copy(posed.base).multiply(posed.turn)
      if (posed.bone === this.head && this.greetingLeft > 0) {
        const progress = 1 - this.greetingLeft / GREETING_SECONDS
        const ease = Math.sin(Math.PI * progress)
        const nod = -0.17 * Math.sin(2 * Math.PI * progress) * ease
        const tilt = 0.07 * ease * ease
        posed.bone.quaternion.multiply(this.headGesture.setFromAxisAngle(this.nodAxis, nod))
        posed.bone.quaternion.multiply(this.headGesture.setFromAxisAngle(this.tiltAxis, tilt))
      }
      posed.written.copy(posed.bone.quaternion)
    }
  }
}
