import * as THREE from 'three'

// Shapes and helpers shared by everything leafy, on land and under the sea: blades that sway,
// fern fronds, and a way to draw thousands of copies of one shape cheaply.

/** A blade one unit tall that tapers to a point, split into segments so it can bend. */
export function bladeShape(width: number, segments: number): THREE.BufferGeometry {
  const blade = new THREE.PlaneGeometry(width, 1, 1, segments).translate(0, 0.5, 0)
  const position = blade.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) * (1 - 0.7 * position.getY(i)))
  }
  blade.computeVertexNormals()
  return blade
}

/**
 * A fern frond one unit long: a leaf with a saw-toothed edge that arches over as it goes.
 * It grows along +y and droops toward +z, so lean it outward from the plant's middle.
 */
export function fernFrond(): THREE.BufferGeometry {
  const segments = 9
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i <= segments; i++) {
    const along = i / segments
    // A rounded lance, pinched a little at each pair of leaflets.
    const halfWidth = 0.015 + 0.19 * Math.sin(Math.PI * along ** 0.8) ** 0.75 * (i % 2 === 0 ? 0.72 : 1)
    const droop = 0.64 * along * along
    positions.push(-halfWidth, along, droop, halfWidth, along, droop)
    if (i < segments) {
      const corner = i * 2
      indices.push(corner, corner + 1, corner + 2, corner + 1, corner + 3, corner + 2)
    }
  }
  const frond = new THREE.BufferGeometry()
  frond.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  frond.setIndex(indices)
  // Warm yellow tips soften the edges of a clump against the moss.
  const colors: number[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    for (const light of [0.93, 1.08]) colors.push((0.5 + 1.25 * t) * light, (0.6 + 0.6 * t) * light, 0.85)
  }
  frond.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  frond.computeVertexNormals()
  return frond
}

/**
 * Plants and shells that would hide the player or the animal he is meeting. In a meeting the camera sits
 * low, and a blade of seagrass or a fern frond near the camera can cross the animal's face. So the ones that
 * stand on the line from the camera to either of them, and the ones right at their feet, shrink away into
 * the ground while the meeting lasts (`strength` eases from 0 to 1), and grow back when it is over.
 */
export const viewClear = {
  camera: { value: new THREE.Vector3() },
  // Far away until a meeting or a show says otherwise, so nothing is cleared by accident.
  aimA: { value: new THREE.Vector3(0, 0, 1e5) },
  aimB: { value: new THREE.Vector3(0, 0, 1e5) },
  swimmer: { value: false },
  snout: { value: new THREE.Vector3() },
  strength: { value: 0 }
}

const CLEAR_UNIFORMS = /* glsl */ `
  uniform vec3 clearCamera;
  uniform vec3 clearAimA;
  uniform vec3 clearAimB;
  uniform bool swimmer;
  uniform vec3 snout;
  uniform float clearStrength;
  // 1 if a plant standing at base and reaching up to top hides the aim point from the camera, or stands at its feet.
  float clearOne(vec3 base, float top, vec3 aim) {
    vec2 line = aim.xz - clearCamera.xz;
    float along = dot(base.xz - clearCamera.xz, line) / max(dot(line, line), 0.0001);
    float feet = 1.0 - smoothstep(1.1, 2.3, distance(base.xz, aim.xz));
    if (along > 1.0) return feet;
    float onLine = clamp(along, 0.0, 1.0);
    float aside = distance(clearCamera.xz + line * onLine, base.xz);
    // The lane is wider near the camera, where a blade covers more of the screen.
    float lane = (swimmer ? 1.35 : 0.5) + (1.0 - onLine) * 0.9;
    float sightY = mix(clearCamera.y, aim.y, onLine);
    float inLane = (1.0 - smoothstep(lane, lane + 0.5, aside)) * smoothstep(sightY - 0.9, sightY - 0.2, top);
    return max(inLane, feet);
  }
`
const CLEAR_VERTEX = /* glsl */ `
  #ifdef USE_INSTANCING
    if (clearStrength > 0.0) {
    vec3 clearBase = instanceMatrix[3].xyz;
    float clearTop = clearBase.y + length(instanceMatrix[1].xyz) * 0.75;
    float clearAmount = max(clearOne(clearBase, clearTop, clearAimA), clearOne(clearBase, clearTop, clearAimB));
    if (swimmer) clearAmount = max(clearAmount, clearOne(clearBase, clearTop, snout));
    transformed *= 1.0 - clearStrength * clearAmount;
    }
  #endif
`

/** Teaches an instanced material to shrink its copies that stand in the way of the camera (see `viewClear`). */
export function clearsTheView<T extends THREE.Material>(material: T, key: string): T {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms['clearCamera'] = viewClear.camera
    shader.uniforms['clearAimA'] = viewClear.aimA
    shader.uniforms['clearAimB'] = viewClear.aimB
    shader.uniforms['swimmer'] = viewClear.swimmer
    shader.uniforms['snout'] = viewClear.snout
    shader.uniforms['clearStrength'] = viewClear.strength
    shader.vertexShader =
      CLEAR_UNIFORMS + shader.vertexShader.replace('#include <project_vertex>', `${CLEAR_VERTEX}\n#include <project_vertex>`)
  }
  const keyBefore = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${keyBefore.call(material)}-clears-${key}`
  return material
}

/**
 * A material for plants that sway. Each point is pushed sideways, more the nearer it is to the tip.
 * `strength` is 1 for the slow, wide swing of plants underwater and much less for a breeze on land.
 */
export function swayingMaterial(time: { value: number }, strength = 1): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms['swayTime'] = time
    shader.uniforms['swayStrength'] = { value: strength }
    shader.vertexShader =
      'uniform float swayTime;\nuniform float swayStrength;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swayPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.53;
        #else
          float swayPhase = 0.0;
        #endif
        float swayBend = position.y * position.y * swayStrength;
        transformed.x += sin(swayTime * 1.3 + swayPhase + position.y * 2.5) * 0.3 * swayBend;
        transformed.z += cos(swayTime * 0.9 + swayPhase * 1.3 + position.y * 2.0) * 0.2 * swayBend;`
      )
  }
  // Two materials with different strengths must not share one compiled shader.
  material.customProgramCacheKey = () => `sway-${strength}`
  return clearsTheView(material, 'plants')
}

/** Where one copy of a shape goes. */
export interface Placement {
  x: number
  y: number
  z: number
  /** Width, height, depth. */
  scale: [number, number, number]
  /** Tilt forward, turn, tilt sideways. The turn is applied first. */
  rotation: [number, number, number]
  shade?: string
}

/** Draws many copies of one shape in a single mesh. */
export function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, items: Placement[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length)
  const placer = new THREE.Object3D()
  placer.rotation.order = 'YXZ'
  const color = new THREE.Color()
  items.forEach((item, i) => {
    placer.position.set(item.x, item.y, item.z)
    placer.rotation.set(...item.rotation)
    placer.scale.set(...item.scale)
    placer.updateMatrix()
    mesh.setMatrixAt(i, placer.matrix)
    if (item.shade) mesh.setColorAt(i, color.set(item.shade))
  })
  // Static placements. Pad for shader sway and for the shrink toward each instance's base.
  mesh.computeBoundingSphere()
  mesh.boundingSphere!.radius += 1.5
  // Plants and shells lie in the shadows of the trees, rocks and animals as the ground does.
  mesh.receiveShadow = true
  return mesh
}

// Split a field into patches, retaining world-space instance matrices for the wind and sight lines.
// Use a box around each patch for a tighter sphere than accumulating instances in random order.
export function patches(geometry: THREE.BufferGeometry, material: THREE.Material, items: Placement[], side = 14): THREE.Group {
  const cells = new Map<string, Placement[]>()
  for (const item of items) {
    const key = Math.floor(item.x / side) + ',' + Math.floor(item.z / side)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push(item)
  }
  const group = new THREE.Group()
  for (const cell of cells.values()) {
    const mesh = scatter(geometry, material, cell)
    mesh.computeBoundingBox()
    mesh.boundingBox!.getBoundingSphere(mesh.boundingSphere!)
    mesh.boundingSphere!.radius += 1.5
    group.add(mesh)
  }
  return group
}
