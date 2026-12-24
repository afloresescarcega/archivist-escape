// The machines within arm's reach: the intake valve, the gravity glass and the brass seal
// that pauses the passage, and the reading glass. Also the rings that show what a listening lock wants to hear.
import * as THREE from 'three'
import { Archive, Chapter, isRoom, phrase, usesGravity, usesWater } from '../engine/archive'
import { Valve } from '../engine/hands'
import { Layout } from '../engine/handling'
import { FRONT, mul, RIGHT, TAU, turn, UP, V, dial, add } from '../engine/math'
import { glassMesh } from './lens'
import { Palette } from './palette'
import { Finish as F, Workshop } from './workshop'

export type Tool = 'valve' | 'glass' | 'seal' | 'lens'

const PLACES: Record<Tool, { at: V; reach: number }> = {
  valve: { at: [-0.35, -0.38, -0.68], reach: 0.125 },
  glass: { at: [0.35, -0.36, -0.68], reach: 0.125 },
  seal: { at: [0, -0.5, -0.62], reach: 0.05 },
  lens: { at: [-0.92, -0.3, -1.12], reach: 0.12 },
}

const approach = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)

function model(material: THREE.Material, build: (w: Workshop) => void) {
  const w = new Workshop()
  build(w)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(w.mesh.positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(w.mesh.uv, 2))
  geometry.setIndex(w.mesh.triangles)
  return new THREE.Mesh(geometry, material)
}

function wheel(w: Workshop) {
  w.ring([0, 0, 0], 0.092, 0.013, 0.016, F.brass)
  w.ring([0, 0, 0.002], 0.074, 0.003, 0.006, F.gilt)
  for (let i = 0; i < 5; i++) w.rod([0, 0, 0], mul(dial((TAU * i) / 5), 0.09), 0.009, F.bronze)
  // Twelve teeth, one for each click.
  for (let i = 0; i < 12; i++) w.box(mul(dial((TAU * i) / 12), 0.102), [0.01, 0.008, 0.01], F.gilt, turn((TAU * i) / 12, FRONT))
  w.local([0, 0.092, 0.024], turn(Math.PI / 2, RIGHT), () => w.drum([0, 0, 0], 0.011, 0.04, F.flame, { sides: 16 }))
}

function backplate(w: Workshop) {
  w.local([0, 0, -0.022], turn(Math.PI / 2, RIGHT), () => w.drum([0, 0, 0], 0.045, 0.018, F.jade))
  w.ring([0, 0, -0.012], 0.045, 0.006, 0.008, F.brass)
  w.rod([0, -0.03, -0.03], [0, -0.17, -0.05], 0.022, F.bronze)
}

function hourglass(w: Workshop) {
  for (const s of [-1, 1]) {
    w.drum([0, s * 0.092, 0], 0.052, 0.012, F.brass, { sides: 24 })
    w.band([0, s * 0.084, 0], 0.046, 0.004, F.mint, 24)
  }
  for (let i = 0; i < 3; i++) {
    const p: V = [0.046 * Math.sin((TAU * i) / 3), 0, 0.046 * Math.cos((TAU * i) / 3)]
    w.rod(add(p, mul(UP, -0.09)), add(p, mul(UP, 0.09)), 0.006, F.gilt)
  }
  // The heavy end is dark and the light end glows, so it reads at a glance.
  w.drum([0, 0.044, 0], 0.005, 0.076, F.amber, { sides: 20, top: 0.036 })
  w.drum([0, -0.044, 0], 0.036, 0.076, F.indigo, { sides: 20, top: 0.005 })
}

function seal(w: Workshop) {
  w.local([0, 0, 0], turn(Math.PI / 2, RIGHT), () => w.drum([0, 0, 0], 0.026, 0.008, F.brass, { sides: 24 }))
  for (const x of [-0.007, 0.007]) w.box([x, 0, 0.006], [0.005, 0.022, 0.004], F.ink)
}

export class Instruments {
  readonly root = new THREE.Group()
  readonly tools: Record<Tool, THREE.Group>
  private readonly spin: Record<'valve' | 'glass', THREE.Object3D>
  private readonly materials: Record<Tool, THREE.MeshBasicMaterial>
  private readonly glow: Record<Tool, number> = { valve: 0, glass: 0, seal: 0, lens: 0 }
  private readonly pins: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[] = []
  private readonly rings = new THREE.Group()
  private readonly bead: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  private shown: Chapter | null = null
  private kick = 0
  private time = 0
  borrowed = false // Whether the reading glass is in the player's hand.
  lean = 0 // How far a hand has turned the glass from rest.

  constructor(palette: Palette) {
    const material = () => palette.material('artifact', Chapter.scriptorium)
    this.materials = { valve: material(), glass: material(), seal: material(), lens: material() }
    const group = (tool: Tool) => {
      const g = new THREE.Group()
      const at = new THREE.Vector3(...PLACES[tool].at)
      g.position.copy(at)
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), at, new THREE.Vector3(0, 1, 0)))
      this.root.add(g)
      return g
    }
    this.tools = { valve: group('valve'), glass: group('glass'), seal: group('seal'), lens: group('lens') }
    this.spin = { valve: model(this.materials.valve, wheel), glass: model(this.materials.glass, hourglass) }
    this.tools.valve.add(model(this.materials.valve, backplate), this.spin.valve)
    this.tools.glass.add(this.spin.glass)
    this.tools.seal.add(model(this.materials.seal, seal))
    const loupe = glassMesh(this.materials.lens)
    loupe.rotation.z = -0.5
    this.tools.lens.add(loupe)
    const dot = new THREE.SphereGeometry(0.0075, 12, 8)
    for (let i = 0; i < Valve.need; i++) {
      const pin = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ toneMapped: false }))
      pin.position.set((i - 1) * 0.028, 0.128, 0)
      this.pins.push(pin)
      this.tools.valve.add(pin)
    }
    this.bead = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: 0xfff5dd, toneMapped: false }))
    const at = add(Layout.socket('receiver'), [0, 0.45, 0.2])
    this.rings.position.set(...at)
    this.rings.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().lookAt(new THREE.Vector3(), this.rings.position, new THREE.Vector3(0, 1, 0)),
    )
    this.root.add(this.rings)
  }

  // Rings sized like the object at each scale, read from left to right.
  private compose(chapter: Chapter) {
    if (this.shown === chapter) return
    this.shown = chapter
    for (const child of this.rings.children.slice()) {
      this.rings.remove(child)
      if (child !== this.bead) {
        ;(child as THREE.Mesh).geometry.dispose()
        ;((child as THREE.Mesh).material as THREE.Material).dispose()
      }
    }
    const notes = phrase(chapter)
    const radius = [0.024, 0.046, 0.074]
    const gap = 0.024
    const width = notes.reduce((s, m) => s + radius[m] * 2, 0) + gap * Math.max(0, notes.length - 1)
    let x = -width / 2
    for (const m of notes) {
      const r = radius[m]
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.0065, 8, 40),
        new THREE.MeshBasicMaterial({ toneMapped: false }),
      )
      ring.position.x = x + r
      ring.userData.measure = m
      this.rings.add(ring)
      x += r * 2 + gap
    }
    if (notes.length > 0) {
      // A dark slate, so the rings read against the lamps and the city.
      const slate = new THREE.Mesh(
        new THREE.PlaneGeometry(width + 0.09, 0.25),
        new THREE.MeshBasicMaterial({ color: 0x061518, transparent: true, opacity: 0.82, depthWrite: false }),
      )
      slate.position.set(0, -0.015, -0.012)
      this.rings.add(slate)
    }
    this.rings.add(this.bead)
    this.rings.userData.width = width
  }

  present(game: Archive, playing: boolean) {
    const working = playing && isRoom(game.chapter) && !game.sealed
    this.tools.valve.visible = working && usesWater(game.chapter)
    this.tools.glass.visible = working && usesGravity(game.chapter)
    this.tools.seal.visible = playing
    this.tools.lens.visible = playing && !this.borrowed
    this.compose(game.chapter)
    this.rings.visible = working && !game.tuned
  }

  jolt(strength: number) {
    this.kick = strength
  }

  update(dt: number, game: Archive, valve: Valve, lit: Set<Tool>, still: boolean) {
    this.time += dt
    this.kick *= Math.exp(-14 * dt)
    this.spin.valve.rotation.z = valve.angle + this.kick
    // Always settle by the short way round.
    const rest = game.inverted ? Math.PI : 0
    const turned = rest + this.lean
    const off = turned - this.spin.glass.rotation.z
    const near = this.spin.glass.rotation.z + TAU * Math.round(off / TAU)
    this.spin.glass.rotation.z = still ? turned : approach(near, turned, 14, dt)
    for (const tool of Object.keys(this.tools) as Tool[]) {
      this.glow[tool] = approach(this.glow[tool], lit.has(tool) ? 1 : 0, 12, dt)
      this.materials[tool].color.setScalar(1 + 0.7 * this.glow[tool])
    }
    this.pins.forEach((pin, i) => pin.material.color.setHex(game.flooded || i < valve.pins ? 0x7ff0dc : 0x4a3a22))
    this.beat(game)
  }

  // A bead runs along the phrase the way it must be played, so reversed gravity reverses it.
  private beat(game: Archive) {
    if (!this.rings.visible) return
    const rings = this.rings.children.filter((c) => c.userData.measure !== undefined) as THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[]
    const order = game.inverted ? rings.slice().reverse() : rings
    const step = this.time / 0.55
    const at = Math.floor(step) % (order.length + 2)
    order.forEach((ring, i) => {
      const done = i < game.rung.length
      ring.material.color.setHex(done ? 0x7ff0dc : i === at ? 0xfff0c8 : 0xd99a45)
    })
    const f = Math.min(1, (step % (order.length + 2)) / order.length)
    const side = (f - 0.5) * this.rings.userData.width * (game.inverted ? -1 : 1)
    this.bead.position.set(side, -0.105, 0)
    this.bead.visible = f < 1
  }

  private center(tool: Tool) {
    return this.tools[tool].getWorldPosition(new THREE.Vector3())
  }

  pick(ray: THREE.Ray): { tool: Tool; distance: number; point: THREE.Vector3 } | null {
    let best: { tool: Tool; distance: number; point: THREE.Vector3 } | null = null
    for (const tool of Object.keys(this.tools) as Tool[]) {
      if (!this.root.visible || !this.tools[tool].visible) continue
      const point = ray.intersectSphere(new THREE.Sphere(this.center(tool), PLACES[tool].reach), new THREE.Vector3())
      if (!point) continue
      const distance = point.distanceTo(ray.origin)
      if (!best || distance < best.distance) best = { tool, distance, point }
    }
    return best
  }

  // The tool a hand has closed on directly.
  near(point: THREE.Vector3): Tool | null {
    for (const tool of Object.keys(this.tools) as Tool[]) {
      if (this.root.visible && this.tools[tool].visible && this.center(tool).distanceTo(point) < PLACES[tool].reach + 0.03) return tool
    }
    return null
  }

  // Where a ray crosses the tool's face, or where a hand sits over it.
  face(tool: Tool, ray: THREE.Ray, hand: THREE.Vector3 | null): [number, number] | null {
    const g = this.tools[tool]
    let point = hand
    if (!point) {
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(g.matrixWorld)
      point = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, this.center(tool)), new THREE.Vector3())
    }
    if (!point) return null
    const p = g.worldToLocal(point.clone())
    return [p.x, p.y]
  }

  // The wrist's angle as seen on the tool's face.
  roll(tool: Tool, wrist: THREE.Quaternion): number | null {
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(wrist)
    x.transformDirection(this.tools[tool].matrixWorld.clone().invert())
    return Math.hypot(x.x, x.y) < 0.3 ? null : Math.atan2(x.y, x.x)
  }

  place(tool: Tool): V {
    return PLACES[tool].at
  }
}
