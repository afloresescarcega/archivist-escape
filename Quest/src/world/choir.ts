// The residents as drifting lights, and the ripple a ring sends through the room.
import * as THREE from 'three'
import { Chapter, isRoom } from '../engine/archive'
import { Beat, RESIDENTS } from '../engine/choir'
import { V } from '../engine/math'

const WAITING = new THREE.Color(0x7ff0dc)
const MET = new THREE.Color(0xffc56b)

interface Light {
  id: number
  group: THREE.Group
  glow: THREE.Sprite
  core: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  home: THREE.Vector3
  born: number // 0 to 1 as it emerges
  beckoned: number // 0 to 1 as it answers a pointer
  near: THREE.Vector3
  warmth: number
  flare: number
  cues: number[]
  touched: boolean
}

interface Ripple {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  age: number
  reach: number
}

// A soft glow inside a fine halo, so a resident can't be mistaken for a star or a lamp.
function lantern(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  const glow = c.createRadialGradient(128, 128, 0, 128, 128, 126)
  glow.addColorStop(0, 'rgba(255,255,255,1)')
  glow.addColorStop(0.16, 'rgba(255,255,255,0.75)')
  glow.addColorStop(0.42, 'rgba(255,255,255,0.24)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, 256, 256)
  c.strokeStyle = 'rgba(255,255,255,0.8)'
  c.lineWidth = 3
  c.beginPath()
  c.arc(128, 128, 70, 0, Math.PI * 2)
  c.stroke()
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const approach = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)

export class ChoirView {
  readonly root = new THREE.Group()
  private readonly lights = new Map<number, Light>()
  private readonly ripples: Ripple[] = []
  private readonly sphere = new THREE.SphereGeometry(0.016, 12, 8)
  private readonly ring = new THREE.RingGeometry(0.9, 1, 96)
  private readonly wave = this.ring.clone() // Dark on the side of its own +x.
  private readonly halo = lantern()
  private time = 0

  constructor() {
    this.root.name = 'choir'
    const at = this.wave.getAttribute('position')
    const shades = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) {
      const away = Math.abs(Math.atan2(at.getY(i), at.getX(i))) / Math.PI
      shades.fill(THREE.MathUtils.clamp((away - 0.16) / 0.34, 0, 1), i * 3, i * 3 + 3)
    }
    this.wave.setAttribute('color', new THREE.BufferAttribute(shades, 3))
  }

  // Brings the lights in line with who is present. Returns anyone who has just emerged.
  show(ids: number[], chapter: Chapter): number[] {
    for (const [id, light] of this.lights) if (!ids.includes(id)) this.remove(light)
    const fresh = ids.filter((id) => !this.lights.has(id))
    for (const id of fresh) this.add(id)
    ids.forEach((id, i) => this.lights.get(id)!.home.set(...ChoirView.home(id, i, ids.length, chapter)))
    return fresh
  }

  clear() {
    for (const light of this.lights.values()) this.remove(light)
    for (const r of this.ripples.splice(0)) this.drop(r)
  }

  // In a room each light keeps its own corner. Later they gather around the player.
  private static home(id: number, index: number, count: number, chapter: Chapter): V {
    if (isRoom(chapter)) return RESIDENTS[id].home
    const f = count === 1 ? 0.5 : index / (count - 1)
    if (chapter === Chapter.table) {
      const a = -1.15 + 2.3 * f
      return [2.7 * Math.sin(a), 0.72 + 0.16 * Math.sin(index * 2.4), -2.7 * Math.cos(a)]
    }
    const a = Math.PI * 2 * (index / count) + Math.PI / 2
    const r = index % 2 === 0 ? 1 : 1.17
    return [1.42 * r * Math.cos(a), 1.12 * r * Math.sin(a) - 0.08, -2.3]
  }

  private add(id: number) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
    )
    const core = new THREE.Mesh(this.sphere, new THREE.MeshBasicMaterial({ toneMapped: false }))
    const group = new THREE.Group()
    group.add(glow, core)
    group.scale.setScalar(0.001)
    this.root.add(group)
    this.lights.set(id, {
      id,
      group,
      glow,
      core,
      home: new THREE.Vector3(),
      born: 0,
      beckoned: 0,
      near: new THREE.Vector3(),
      warmth: 0,
      flare: 0,
      cues: [],
      touched: false,
    })
  }

  private remove(light: Light) {
    this.root.remove(light.group)
    light.glow.material.dispose()
    light.core.material.dispose()
    this.lights.delete(light.id)
  }

  private drop(ripple: Ripple) {
    this.root.remove(ripple.mesh)
    ripple.mesh.material.dispose()
  }

  position(id: number): V | null {
    const light = this.lights.get(id)
    return light ? (light.group.position.toArray() as V) : null
  }

  flare(id: number) {
    const light = this.lights.get(id)
    if (light) light.flare = 1
  }

  sing(beats: Beat[]) {
    for (const light of this.lights.values()) light.cues = []
    for (const beat of beats) this.lights.get(beat.id)?.cues.push(this.time + beat.delay)
  }

  // A wide ripple would sweep right through the player's face, so it opens toward `eye`.
  ripple(point: V, reach: number, eye?: V) {
    const mesh = new THREE.Mesh(
      eye ? this.wave : this.ring,
      new THREE.MeshBasicMaterial({
        color: 0xffdf9e,
        vertexColors: eye != null,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    mesh.position.set(...point)
    mesh.rotation.x = -Math.PI / 2
    if (eye) mesh.rotation.z = Math.atan2(point[2] - eye[2], eye[0] - point[0])
    mesh.scale.setScalar(0.001)
    this.root.add(mesh)
    this.ripples.push({ mesh, age: 0, reach })
    if (this.ripples.length > 4) this.drop(this.ripples.shift()!)
  }

  // Generous at a distance, so a far light is as easy to point at as a near one.
  // A gaze is less exact than a hand, so it gets more room.
  pick(ray: THREE.Ray, gazing = false): { id: number; distance: number; point: THREE.Vector3 } | null {
    if (!this.root.visible) return null
    let best: { id: number; distance: number; point: THREE.Vector3 } | null = null
    const center = new THREE.Vector3()
    for (const light of this.lights.values()) {
      light.group.getWorldPosition(center)
      const distance = center.distanceTo(ray.origin)
      if (center.clone().sub(ray.origin).dot(ray.direction) <= 0) continue
      if (ray.distanceToPoint(center) > Math.max(0.06, distance * (gazing ? 0.08 : 0.05))) continue
      if (!best || distance < best.distance) best = { id: light.id, distance, point: center.clone() }
    }
    return best
  }

  // `beckons` maps a light to the ray pointing at it, in this view's space. `hands` are
  // fingertips and controllers. Returns the lights a hand has just touched.
  update(dt: number, still: boolean, met: (id: number) => boolean, beckons: Map<number, THREE.Ray>, hands: V[]): number[] {
    this.time += dt
    const touched: number[] = []
    for (const light of this.lights.values()) {
      this.move(light, dt, still, beckons.get(light.id))
      this.shade(light, dt, still, met(light.id))
      const p = light.group.position
      const near = hands.some((h) => Math.hypot(h[0] - p.x, h[1] - p.y, h[2] - p.z) < (light.touched ? 0.14 : 0.085))
      if (near && !light.touched) touched.push(light.id)
      light.touched = near
    }
    for (const ripple of this.ripples.slice()) {
      ripple.age += dt
      const f = ripple.age / 1.5
      if (f >= 1) {
        this.ripples.splice(this.ripples.indexOf(ripple), 1)
        this.drop(ripple)
        continue
      }
      ripple.mesh.scale.setScalar(0.08 + ripple.reach * (1 - (1 - f) * (1 - f)))
      ripple.mesh.material.opacity = 0.5 * (1 - f) * (1 - f)
    }
    return touched
  }

  private move(light: Light, dt: number, still: boolean, ray?: THREE.Ray) {
    const t = this.time + light.id * 1.7
    const wander = still ? 0 : 1
    const rest = new THREE.Vector3(
      light.home.x + wander * 0.07 * Math.sin(t * 0.61),
      light.home.y + wander * 0.05 * Math.sin(t * 0.93),
      light.home.z + wander * 0.06 * Math.cos(t * 0.47),
    )
    // Pointing at a light calls it down the ray, within reach of a hand.
    const call = ray && !still
    if (call) light.near.copy(ray.at(Math.max(0.65, light.home.distanceTo(ray.origin) * 0.5), new THREE.Vector3()))
    light.beckoned = approach(light.beckoned, call ? 1 : 0, call ? 1.6 : 2.4, dt)
    light.born = still ? 1 : Math.min(1, light.born + dt / 1.1)
    const p = light.group.position.lerpVectors(rest, light.near, light.beckoned)
    p.y -= 0.25 * (1 - light.born) ** 2
  }

  private shade(light: Light, dt: number, still: boolean, met: boolean) {
    while (light.cues.length && light.cues[0] <= this.time) {
      light.cues.shift()
      light.flare = 1
    }
    light.flare = Math.max(0, light.flare - dt * 1.7)
    light.warmth = approach(light.warmth, met ? 1 : 0, 4, dt)
    const breath = still ? 0 : 0.12 * Math.sin(this.time * 2.1 + light.id)
    const size = 1 + breath + 0.9 * light.flare + 0.35 * light.beckoned
    light.group.scale.setScalar(Math.max(0.001, light.born))
    light.glow.scale.setScalar(0.3 * size)
    light.core.scale.setScalar(0.85 + 0.6 * light.flare)
    light.glow.material.color.lerpColors(WAITING, MET, light.warmth)
    light.core.material.color.copy(light.glow.material.color).lerp(new THREE.Color(0xffffff), 0.6)
    light.glow.material.opacity = Math.min(1, 0.8 + 0.2 * light.flare + breath)
  }
}
