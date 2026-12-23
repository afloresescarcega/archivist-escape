// Ported from Game/World/Tide.swift. Two reusable meshes, rewritten at most 30 times a second.
import * as THREE from 'three'
import { Archive, Chapter } from '../engine/archive'
import { ContactSource, Impact, impact, Wave, Waterline, WetContact } from '../engine/fluid'
import { Layout } from '../engine/handling'
import { Dice, radial, RIGHT, TAU, UP, UV, V } from '../engine/math'
import { Palette } from './palette'

function dynamicGeometry(vertices: number, indices: number[]) {
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(vertices * 2), 2)
  position.setUsage(THREE.DynamicDrawUsage)
  uv.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(indices)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9)
  return { geometry, position, uv }
}

// Keep the topology fixed. Sample densely within arm's reach and more coarsely at the walls.
class WaveSheet {
  private readonly points: UV[] = []
  private readonly desks: number[] = []
  private readonly phases: V[] = []
  readonly geometry: THREE.BufferGeometry
  private readonly position: THREE.BufferAttribute
  private readonly uv: THREE.BufferAttribute
  readonly triangles: number

  constructor() {
    const count = 76
    const triangles: number[] = []
    const axis = (i: number) => {
      const a = (i * 2) / count - 1
      return a * (2.44 + 3.44 * Math.abs(a))
    }
    for (let j = 0; j <= count; j++) {
      for (let i = 0; i <= count; i++) {
        const xy: UV = [axis(i), axis(j)]
        const s = Math.min(1, 5.85 / Math.max(0.01, Math.hypot(xy[0], xy[1])))
        const p: UV = [xy[0] * s, xy[1] * s]
        this.points.push(p)
        this.desks.push(Waterline.desk(p))
        this.phases.push([3.8 * p[0] + 1.9 * p[1], 6.4 * p[1] - 3.7 * p[0], 10.2 * p[0] + 7.2 * p[1]])
        if (i < count && j < count && xy[0] * xy[0] + xy[1] * xy[1] < 39) {
          const a = j * (count + 1) + i
          const b = a + count + 1
          triangles.push(a, b, a + 1, b, b + 1, a + 1)
        }
      }
    }
    this.triangles = triangles.length / 3
    const built = dynamicGeometry(this.points.length, triangles)
    this.geometry = built.geometry
    this.position = built.position
    this.uv = built.uv
  }

  update(t: number, waves: Wave[], inverted: boolean) {
    const drift: UV = [t * 0.024, -t * 0.04]
    const clock: V = [1.62 * t, -2.27 * t, 3.45 * t]
    const pos = this.position.array as Float32Array
    const uv = this.uv.array as Float32Array
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i]
      const ph = this.phases[i]
      const a = Math.sin(ph[0] + clock[0])
      const b = Math.sin(ph[1] + clock[1] + a * 0.58)
      const c = Math.sin(ph[2] + clock[2] + b)
      let swell = 0.022 * a + 0.014 * b + 0.008 * c
      for (const wave of waves) swell += wave.height(p)
      const h = inverted ? -swell : this.desks[i] + swell
      pos[i * 3] = p[0]
      pos[i * 3 + 1] = h
      pos[i * 3 + 2] = p[1]
      uv[i * 2] = p[0] * 0.48 + drift[0] + 0.018 * b + 0.011 * c
      uv[i * 2 + 1] = p[1] * 0.48 + drift[1] + 0.54 * swell + 0.008 * c
    }
    this.position.needsUpdate = true
    this.uv.needsUpdate = true
  }
}

// One batch for every broken crest, pearl of spray and current streak.
class Whitecaps {
  private readonly capacity = 820
  readonly geometry: THREE.BufferGeometry
  private readonly position: THREE.BufferAttribute
  private readonly uv: THREE.BufferAttribute
  private readonly currents: { p: UV; rate: number; heading: number; width: number }[] = []

  constructor() {
    const indices: number[] = []
    for (let i = 0; i < this.capacity; i++) {
      const a = i * 4
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    }
    const built = dynamicGeometry(this.capacity * 4, indices)
    this.geometry = built.geometry
    this.position = built.position
    this.uv = built.uv
    const random = new Dice(316)
    for (let i = 0; i < 175; i++) {
      const angle = random.value(0, TAU)
      const r = random.value(0.48, 5.3)
      this.currents.push({
        p: [Math.sin(angle) * r, Math.cos(angle) * r],
        rate: random.value(0.6, 1.5),
        heading: angle,
        width: random.value(0.02, 0.17),
      })
    }
  }

  get triangles() {
    return this.capacity * 2
  }

  update(t: number, waves: Wave[], inverted: boolean) {
    const dir = inverted ? -1 : 1
    const pos = this.position.array as Float32Array
    const uvs = this.uv.array as Float32Array
    let offset = 0
    const streak: Streak = (center, across, width, uv) => {
      if (offset + 4 > this.capacity * 4) return
      const corners: [number, number][] = [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ]
      for (const [s, w] of corners) {
        const k = offset * 3
        pos[k] = center[0] + s * across[0] + w * width[0]
        pos[k + 1] = center[1] + s * across[1] + w * width[1]
        pos[k + 2] = center[2] + s * across[2] + w * width[2]
        uvs[offset * 2] = uv[0]
        uvs[offset * 2 + 1] = uv[1]
        offset += 1
      }
    }
    this.currents.forEach((current, i) => {
      const phase = current.heading * 13 + t * current.rate
      const length = Math.max(0, Math.sin(phase))
      if (length < 0.08) return
      const u: UV = [Math.cos(current.heading), -Math.sin(current.heading)]
      const p: UV = [current.p[0] + u[0] * 0.23 * Math.cos(phase), current.p[1] + u[1] * 0.23 * Math.cos(phase)]
      const lift = inverted ? 0 : Waterline.desk(p)
      const y = lift + dir * (0.024 + 0.018 * Math.sin(phase * 2))
      const l = current.width * length
      streak([p[0], y, p[1]], [u[0] * l, 0, u[1] * l], [-u[1] * 0.003, 0, u[0] * 0.003], i % 7 === 0 ? GOLD : PEARL)
    })
    for (const wave of waves) waveCaps(wave, t, inverted, streak)
    pos.fill(0, offset * 3)
    uvs.fill(0, offset * 2)
    this.position.needsUpdate = true
    this.uv.needsUpdate = true
  }
}

type Streak = (center: V, across: V, width: V, uv: UV) => void

const FROST: UV = [0.8125, 0.09375]
const GOLD: UV = [0.8125, 0.15625]
const PEARL: UV = [0.8125, 0.34375]

// A ring of foam around a splash, with droplets thrown out while it is young.
function waveCaps(wave: Wave, t: number, inverted: boolean, streak: Streak) {
  const dir = inverted ? -1 : 1
  const base = inverted ? 0 : Waterline.desk(wave.center)
  const center: V = [wave.center[0], base, wave.center[1]]
  const scale = wave.decay * wave.strength
  for (let i = 0; i < 44; i++) {
    const angle = (i * TAU) / 44
    const r = radial(angle)
    const edge: V = [r[2], 0, -r[0]]
    const radius = wave.radius + 0.012 * Math.sin(angle * 5 + t * 4)
    const lift = dir * (0.02 + 0.028 * scale)
    const width = (i % 4 === 0 ? 0.003 : 0.009) * scale
    const l = 0.068 * wave.radius
    streak(
      [center[0] + r[0] * radius, center[1] + lift, center[2] + r[2] * radius],
      [edge[0] * l, 0, edge[2] * l],
      [r[0] * width, 0, r[2] * width],
      FROST,
    )
    if (i % 2 !== 0 || wave.age >= 0.45) continue
    const speed = (1.2 + 1.21 * Math.abs(Math.sin(29 * angle))) * wave.strength
    const h = wave.age * (speed - 5.1 * wave.age)
    if (h <= 0) continue
    const reach = wave.age * (0.28 + 0.44 * speed)
    const drop: V = [center[0] + r[0] * reach, center[1] + dir * h, center[2] + r[2] * reach]
    streak(drop, [RIGHT[0] * 0.006 * scale, 0, 0], [0, UP[1] * 0.016 * scale, 0], i % 3 === 0 ? GOLD : FROST)
  }
}

export class Tide {
  readonly root = new THREE.Group()
  private readonly sheet = new WaveSheet()
  private readonly caps = new Whitecaps()
  private waves: Wave[] = []
  private contacts = [0, 1, 2, 3].map(() => new WetContact())
  private level = -1.58
  private target = -1.58
  private time = 0
  private sinceUpdate = 0
  private nextJet = 0
  private port = false
  atRest = false
  onImpact?: (impact: Impact) => void

  constructor(palette: Palette) {
    this.root.visible = false
    this.root.name = 'tide'
    const water = new THREE.MeshBasicMaterial({
      map: palette.water,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.69,
      depthWrite: false,
      toneMapped: false,
    })
    const foam = new THREE.MeshBasicMaterial({ map: palette.surfaces, side: THREE.DoubleSide, toneMapped: false })
    for (const [geometry, material] of [
      [this.sheet.geometry, water],
      [this.caps.geometry, foam],
    ] as const) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.frustumCulled = false
      this.root.add(mesh)
    }
  }

  get active() {
    return this.root.visible
  }

  get triangles() {
    return this.sheet.triangles + this.caps.triangles
  }

  private resetContacts() {
    this.contacts = [0, 1, 2, 3].map(() => new WetContact())
  }

  sync(state: Archive, previous: Archive, animated: boolean) {
    this.target = Waterline.level(state.flooded, state.inverted)
    if ((!animated && (this.level !== this.target || !this.root.visible)) || previous.inverted !== state.inverted) {
      this.level = this.target
      this.waves = []
      this.resetContacts()
      this.root.position.y = this.level
      this.redraw(state.inverted)
    }
    this.root.visible = state.flooded || this.level !== this.target
    if (state.flooded && !previous.flooded) this.nextJet = this.time + 0.32
    if (state.flooded && state.site === 'receiver' && state.site !== previous.site) {
      const p = Layout.socket('receiver')
      this.hit(
        impact(
          [p[0], this.target, p[2]],
          state.chapter === Chapter.cistern ? 'submergedBell' : 'wetGlass',
          0.8,
          [1.34, 1, 0.71][state.measure],
        ),
      )
    }
  }

  hit(event: Impact) {
    this.onImpact?.(event)
    if (this.atRest) return
    if (this.waves.length >= 7) this.waves.shift()
    this.waves.push(new Wave([event.point[0], event.point[2]], event.energy))
  }

  // A wave without its own sound, for a splash that something else is already voicing.
  ripple(point: V, energy: number) {
    if (this.atRest || !this.active) return
    if (this.waves.length >= 7) this.waves.shift()
    this.waves.push(new Wave([point[0], point[2]], energy))
  }

  // Where a ray meets the open water, clear of the desk.
  meet(ray: THREE.Ray): V | null {
    if (!this.active || Math.abs(ray.direction.y) < 0.02) return null
    const t = (this.level - ray.origin.y) / ray.direction.y
    if (t <= 0) return null
    const p = ray.at(t, new THREE.Vector3())
    const overDesk = this.level < 0 && Math.hypot(p.x, p.z + 1.56) < 1
    if (overDesk || Math.hypot(p.x, p.z) > 5.6) return null
    return [p.x, this.level, p.z]
  }

  private redraw(inverted: boolean) {
    this.sheet.update(this.time, this.waves, inverted)
    this.caps.update(this.time, this.waves, inverted)
  }

  private sample(source: ContactSource, point: V | null, game: Archive, dt: number) {
    if (!point) {
      if (source === ContactSource.artifact) this.contacts[source] = new WetContact()
      else this.contacts[source].loseTracking(this.time)
      return
    }
    const height = this.level + Waterline.desk([point[0], point[2]])
    const event = this.contacts[source].sample(point, height, source, game, this.time, dt)
    if (event) this.hit(event)
  }

  // The sluices on either side take turns pouring into the basin.
  private jet() {
    this.port = !this.port
    const p: V = [this.port ? -2.36 : 2.36, this.level, -1.94]
    this.hit(impact(p, 'sluice', this.port ? 0.48 : 0.65, this.port ? 0.86 : 1.09))
    this.nextJet = this.time + (this.port ? 2.17 : 3.38)
  }

  tick(dt: number, game: Archive, head: V, left: V | null, right: V | null, object: V | null) {
    if (!this.active) return
    this.time += dt
    let rate = 0.83
    if (game.inverted) rate = 3.8
    else if (game.flooded) rate = 0.54
    const travel = dt * rate
    this.level += Math.min(travel, Math.max(-travel, this.target - this.level))
    this.root.position.y = this.level
    if (!game.flooded && Math.abs(this.target - this.level) < 0.001) {
      this.root.visible = false
      this.waves = []
      this.resetContacts()
      return
    }
    if (!game.inverted) {
      this.sample(ContactSource.shell, [head[0], head[1] - 0.56, head[2]], game, dt)
      this.sample(ContactSource.leftHand, left, game, dt)
      this.sample(ContactSource.rightHand, right, game, dt)
      this.sample(ContactSource.artifact, object, game, dt)
    }
    if (this.atRest) return
    if (game.flooded && this.time >= this.nextJet) this.jet()
    for (const wave of this.waves) wave.age += dt
    this.waves = this.waves.filter((w) => w.decay > 0)
    this.sinceUpdate += dt
    if (this.sinceUpdate >= 1 / 30) {
      this.sinceUpdate %= 1 / 30
      this.redraw(game.inverted)
    }
  }
}
