import * as THREE from 'three'
import { groundHeight } from './coast'
import type { Creature } from './Dino'

// The gold halo echoes the pulsing portrait. When a destination is chosen, prints appear
// on the actual walking route, so the child can tell where a long walk is taking them.
export class Trail {
  readonly group = new THREE.Group()
  private readonly halo = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1, 56),
    new THREE.MeshBasicMaterial({ color: '#ffdc44', transparent: true, depthWrite: false })
  )
  private readonly tracks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]
  private readonly direction = new THREE.Vector3()
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  private suggested: Creature | null = null

  constructor() {
    this.halo.rotation.x = -Math.PI / 2
    this.group.add(this.halo)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fffbdd'
    ctx.strokeStyle = '#b07829'
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    const toes = new Path2D('M26 68 Q-2 21 13 20 L34 36 Q39 3 48 4 Q57 3 62 36 L83 20 Q98 21 70 68 Q48 97 26 68Z')
    ctx.fill(toes)
    ctx.stroke(toes)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    const plane = new THREE.PlaneGeometry(0.56, 0.65).rotateX(-Math.PI / 2)
    this.tracks = Array.from({ length: 4 }, () => {
      const mark = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
      this.group.add(mark)
      return mark
    })
    this.group.visible = false
  }

  suggest(dino: Creature | null): void {
    this.suggested = dino
  }

  update(time: number, position: THREE.Vector3, route: readonly THREE.Vector3[], walking: boolean): void {
    const next = this.suggested
    this.group.visible = true
    this.halo.visible = !!next && !walking
    if (next && this.halo.visible) {
      this.halo.position.copy(next.root.position)
      this.halo.position.y += 0.075
      const pulse = this.reduced.matches ? 0.5 : 0.5 + 0.5 * Math.sin(time * 5)
      this.halo.scale.setScalar(Math.min(3, next.radius * 0.7 + 0.45) + 0.13 * pulse)
      this.halo.material.opacity = 0.6 + 0.4 * pulse
    }
    for (const [i, mark] of this.tracks.entries()) {
      mark.visible = false
      let distance = 1.85 + i * 0.95
      let from = position
      for (const to of route) {
        const dir = this.direction.subVectors(to, from).setY(0)
        const length = dir.length()
        if (distance < length) {
          dir.normalize()
          const step = i % 2 ? -0.19 : 0.19
          const x = from.x + dir.x * distance - dir.z * step
          const z = from.z + dir.z * distance + dir.x * step
          const y = groundHeight(x, z)
          if (y < -0.3) break
          mark.visible = true
          mark.position.set(x, y + 0.09, z)
          mark.rotation.y = Math.atan2(-dir.x, -dir.z)
          mark.material.opacity = (1 - i * 0.14) * (this.reduced.matches ? 1 : 0.87 + 0.13 * Math.sin(time * 7 - i))
          break
        }
        distance -= length
        from = to
      }
    }
  }
}
