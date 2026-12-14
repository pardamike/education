import * as THREE from 'three'
import { scatter, type Placement } from './plants'
import type { Obstacle } from './scenery'

/** The small pond by the starting point. The surface and the shore share one disc. */
export function lilyPond(pond: Obstacle, time: { value: number }): THREE.Group {
  const group = new THREE.Group()
  group.position.set(pond.x, 0, pond.z)
  const water = new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  water.onBeforeCompile = (shader) => {
    shader.uniforms['pondTime'] = time
    shader.vertexShader = 'varying vec2 pond;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npond = position.xy;'
    )
    shader.fragmentShader = 'varying vec2 pond; uniform float pondTime;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `
        vec2 p = pond / ${pond.r.toFixed(3)};
        float angle = atan(p.y, p.x + 0.00001);
        float d = length(p) + 0.025 * sin(angle * 5.0) + 0.012 * cos(angle * 9.0);
        float ripple = sin(d * 57.0 + pondTime * 1.6 - p.x * 4.0);
        vec3 deep = vec3(0.018, 0.34, 0.65);
        vec3 edge = vec3(0.14, 0.85, 0.74);
        vec3 pool = mix(deep, edge, smoothstep(0.1, 1.01, d + ripple * 0.027));
        float glint = sin(p.y * 42.0 + pondTime + sin(p.x * 9.0)) * sin(p.x * 14.0 + pondTime * 0.5);
        pool += 0.5 * smoothstep(0.80, 1.0, glint);
        pool += 0.46 * smoothstep(0.92, 1.0, ripple) * smoothstep(0.7, 0.9, d);
        diffuseColor.rgb = mix(pool, vec3(0.96, 0.73, 0.36), smoothstep(0.99, 1.02, d));
      `
    )
  }
  const surface = new THREE.Mesh(new THREE.CircleGeometry(pond.r + 0.65, 80), water)
  surface.rotation.x = -Math.PI / 2
  surface.position.y = 0.03
  surface.receiveShadow = true
  group.add(surface)

  const pads: Placement[] = []
  const petals: Placement[] = []
  for (const angle of [0.35, 1.27, 2.6, 4.1, 5.3]) {
    const x = Math.cos(angle) * pond.r * 0.73
    const z = Math.sin(angle) * pond.r * 0.73
    for (let i = 0; i < 4; i++) {
      const dx = i ? Math.cos(angle + i * 2) * 0.68 : 0
      const dz = i ? Math.sin(angle + i * 2) * 0.68 : 0
      const r = i ? 0.23 + i * 0.025 : 0.4
      pads.push({ x: x + dx, y: 0.072, z: z + dz, rotation: [0, angle + i, 0],
        scale: [r, 1, r], shade: i % 2 ? '#53b562' : '#8ccb4d' })
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7
      petals.push({ x: x + Math.sin(a) * 0.12, y: 0.17, z: z + Math.cos(a) * 0.12,
        rotation: [-0.5, a, 0], scale: [0.092, 0.066, 0.18], shade: '#ffbad8' })
    }
    petals.push({ x, y: 0.22, z, rotation: [0, 0, 0], scale: [0.11, 0.12, 0.11], shade: '#ffb028' })
  }
  const paint = new THREE.MeshLambertMaterial()
  group.add(scatter(new THREE.CircleGeometry(1, 16, 0, 5.8).rotateX(-Math.PI / 2), paint, pads))
  group.add(scatter(new THREE.IcosahedronGeometry(1, 0), paint, petals))
  return group
}
