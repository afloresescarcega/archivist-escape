// Ported from Game/World/PassageScene.swift.
import * as THREE from 'three'
import { Chapter, CHAPTERS } from '../engine/archive'
import { Layout, PassageClock } from '../engine/handling'
import { add, FRONT, mul, TAU, turn, UP, V } from '../engine/math'
import * as B from './builders'
import { Gallery } from './gallery'
import { Palette, reveal } from './palette'
import { Workshop } from './workshop'

const DEPTH_SCALE = 2.7
const q = (angle: number, axis: V = UP) => {
  const r = turn(angle, axis)
  return new THREE.Quaternion(r.x, r.y, r.z, r.w)
}

function batch(material: THREE.Material, build: (w: Workshop) => void): THREE.Mesh {
  const w = new Workshop()
  build(w)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(w.mesh.positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(w.mesh.uv, 2))
  geometry.setIndex(w.mesh.triangles)
  geometry.computeBoundingSphere()
  return new THREE.Mesh(geometry, material)
}

export class PassageScene {
  readonly root = new THREE.Group()
  private readonly corridor = new THREE.Group()
  private readonly mouth: THREE.Mesh
  private readonly rim: THREE.Mesh
  private readonly first: THREE.Mesh
  private readonly second: THREE.Mesh
  private readonly cords: THREE.Mesh
  private readonly memories: THREE.Mesh[]
  private readonly sparks: THREE.Mesh
  private readonly lights: THREE.Mesh
  private readonly beacon: THREE.Mesh
  private readonly city: THREE.Mesh
  private readonly aura: THREE.Mesh
  private entry: V = Layout.arch
  private departure = new THREE.Quaternion()
  private arrival = new THREE.Quaternion()

  constructor(private readonly palette: Palette) {
    // Each batch fades on its own, so none of them share a material.
    const bronze = () => {
      const m = palette.material('outer', Chapter.scriptorium)
      m.side = THREE.DoubleSide
      return m
    }
    const blue = () => palette.tinted(palette.corridor, [0.13, 0.28, 0.53])
    const glow = () => palette.tinted(palette.corona, [1, 0.78, 0.42], 1)
    const sky = batch(blue(), (w) => B.firmament(w))
    this.mouth = batch(blue(), (w) => B.tunnel(w))
    this.rim = batch(bronze(), (w) => B.threshold(w))
    this.first = batch(bronze(), (w) => B.hoops(w, false))
    this.second = batch(bronze(), (w) => B.hoops(w, true))
    this.cords = batch(bronze(), (w) => B.strands(w))
    this.memories = CHAPTERS.filter((c) => c !== Chapter.escaped).map((c) => batch(bronze(), (w) => B.relics(w, c)))
    this.sparks = batch(bronze(), (w) => B.meteorField(w))
    this.lights = batch(glow(), (w) => B.flares(w))
    this.city = batch(bronze(), (w) => w.local([0, 0, 0], Layout.carrierTilt, Layout.cargoScale, () => B.vessel(w, 4)))
    const quad = (w: Workshop) => w.raw([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [0, 0], [1, 1])
    this.beacon = batch(glow(), quad)
    this.aura = batch(glow(), quad)
    const far = new THREE.Mesh(this.rim.geometry, bronze())
    far.position.z = -B.CORRIDOR_LENGTH
    for (const e of [this.mouth, this.rim, this.first, this.second, this.cords, this.sparks, this.lights, far, ...this.memories]) {
      this.corridor.add(e)
    }
    for (const e of [sky, this.corridor, this.city, this.aura, this.beacon]) this.root.add(e)
    this.root.traverse((o) => (o.frustumCulled = false))
    this.root.visible = false
  }

  start(room: Gallery, chapter: Chapter) {
    this.root.visible = true
    this.entry = room.game.canEscape ? [0, -0.08, -3.008] : Layout.arch
    this.departure = room.parts.get('outer')?.quaternion.clone() ?? new THREE.Quaternion()
    this.arrival = room.parts.get('inner')?.quaternion.clone() ?? new THREE.Quaternion()
    const tint = new B.Illumination(chapter).tint
    this.memories.forEach((relic, i) => (relic.visible = i === room.game.chapter))
    const hues: V[] = [
      [1, 1, 1],
      [0.22, 1, 1],
      [0.97, 0.57, 1],
      [1, 0.41, 0.24],
      [1, 0.94, 0.63],
      [0.46, 0.92, 1],
    ]
    const old = [this.mouth.material, this.beacon.material] as THREE.Material[]
    this.mouth.material = this.palette.tinted(this.palette.corridor, hues[chapter])
    this.beacon.material = this.palette.tinted(this.palette.corona, add(mul(tint, 0.74), [0.26, 0.26, 0.26]), 1)
    old.forEach((m) => m.dispose())
    room.enable('cargo', false)
    this.render(new PassageClock(false), room)
  }

  render(time: PassageClock, room: Gallery) {
    const t = time.seconds
    const align = time.rise(0, 0.52)
    const spin = time.rise(0.18, 1.49)
    if (time.outgoing > 0) {
      room.parts.get('outer')?.quaternion.copy(this.departure.clone().slerp(new THREE.Quaternion(), align).multiply(q(spin * 2.75, FRONT)))
      room.parts.get('inner')?.quaternion.copy(this.arrival.clone().slerp(new THREE.Quaternion(), align).multiply(q(-spin * 3.5, FRONT)))
    }
    const opening = time.rise(0.17, 0.64)
    const entryTravel = time.rise(0.52, 1.46)
    const width = 0.04 + 0.96 * opening + 1.7 * time.rise(0.62, 1.56)
    this.corridor.position.set(...add(mul(this.entry, 1 - entryTravel), mul(FRONT, time.distance)))
    this.corridor.scale.set(width, width, DEPTH_SCALE)
    reveal(this.corridor, opening * (1 - time.rise(4.18, 4.7)))
    this.rim.quaternion.copy(q(-spin * 1.46, FRONT))
    this.first.quaternion.copy(q(0.28 * t, FRONT))
    this.second.quaternion.copy(q(-0.25 * t, FRONT))
    this.cords.quaternion.copy(q(t * 0.18, FRONT))
    this.sparks.quaternion.copy(q(-t * 0.14, FRONT))
    this.lights.quaternion.copy(q(t * 0.24, FRONT))
    this.memories[room.game.chapter]?.quaternion.copy(q(-0.21 * t, FRONT))

    const ignition = time.rise(0, 0.46) - time.rise(0.54, 1.49)
    const dawn = time.rise(2.73, 3.47) - time.rise(3.52, 4.4)
    const flare = ignition + dawn
    this.beacon.position.set(...(t < 2 ? add(this.entry, mul(FRONT, 0.42)) : ([0, 0, -3.24] as V)))
    this.beacon.scale.setScalar(0.13 + 2.15 * ignition + 2.7 * dawn)
    reveal(this.beacon, flare * 0.81)
    const city = add(mul(Layout.carrier, 1 - time.carried), mul([0, -0.07, -2.41], time.carried))
    city[1] += 0.29 * Math.sin(time.carried * Math.PI) + 0.062 * Math.sin(t * 3) * time.inFlight
    this.city.position.set(...city)
    this.city.quaternion.copy(q(TAU * time.rise(0.27, 4.31)))
    this.city.scale.setScalar(1 + 1.67 * time.inFlight)
    this.aura.position.set(city[0], city[1], city[2] - 0.1)
    this.aura.scale.setScalar(0.26 + 0.66 * time.inFlight)
    reveal(this.aura, 0.8 * time.carried)
    reveal(this.city, 1 - time.rise(4.57, 4.72))
    if (time.done) this.root.visible = false
  }
}

// Ownership stays with the outgoing room until the reveal finishes. An unusually
// slow room load can pause the clock only in the covered part of the flight.
export class Crossing {
  destination: Gallery | null = null
  time: PassageClock

  constructor(
    private readonly source: Gallery,
    chapter: Chapter,
    private readonly scenery: PassageScene | null,
  ) {
    source.targetsEnabled = false
    this.time = new PassageClock(scenery == null)
    scenery?.start(source, chapter)
  }

  prepare(next: Gallery) {
    next.root.visible = false
    next.targetsEnabled = false
    next.enable('cargo', this.time.reduced)
    this.destination = next
  }

  update(dt: number) {
    if (this.time.done) return
    this.time.advance(dt, this.destination != null)
    reveal(this.source.root, this.time.outgoing)
    this.scenery?.render(this.time, this.source)
    const destination = this.destination
    if (destination) {
      if (this.time.incoming > 0 && !this.time.reduced) destination.animate(dt)
      reveal(destination.root, this.time.incoming)
      if (!this.time.reduced && this.time.seconds >= 4.65) destination.enable('cargo', true)
    }
    if (this.time.done) {
      this.source.root.removeFromParent()
      this.source.dispose()
      if (destination) destination.targetsEnabled = true
    }
  }
}
