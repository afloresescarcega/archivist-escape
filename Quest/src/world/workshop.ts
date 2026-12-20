// Ported from Game/World/Geometry.swift. A whole architectural layer shares one
// texture, one mesh and one draw material. Shading is evaluated once in the
// room's coordinate system, never per frame.
import {
  add,
  cross,
  dial,
  dot,
  FRONT,
  length,
  mul,
  normalize,
  Q,
  radial,
  RIGHT,
  sub,
  TAU,
  turn,
  UP,
  UV,
  V,
  ZERO,
} from '../engine/math'

export enum Finish {
  ink,
  slate,
  jade,
  oxidized,
  bronze,
  brass,
  gilt,
  paper,
  leather,
  indigo,
  sea,
  cedar,
  amber,
  flame,
  mint,
  coral,
}

export class MeshData {
  positions: number[] = []
  uv: number[] = []
  triangles: number[] = []
  get vertexCount() {
    return this.positions.length / 3
  }
}

export interface Lamp {
  position: V
  width: number
  warm: boolean
}

export class Workshop {
  mesh = new MeshData()
  origin: V = ZERO
  rotation: Q = new Q()
  scale = 1
  exposure = 0
  lamps: Lamp[] = []

  local(offset: V, spin: Q | null, factor: number, build: () => void): void
  local(offset: V, spin: Q | null, build: () => void): void
  local(offset: V, build: () => void): void
  local(offset: V, a: Q | null | (() => void), b?: number | (() => void), c?: () => void) {
    let spin: Q | null = null
    let factor = 1
    let build: () => void
    if (typeof a === 'function') build = a
    else if (typeof b === 'function') {
      spin = a
      build = b
    } else {
      spin = a
      factor = b ?? 1
      build = c!
    }
    const saved = [this.origin, this.rotation, this.scale] as const
    this.origin = this.point(offset)
    if (spin) this.rotation = this.rotation.mul(spin)
    this.scale *= factor
    build()
    ;[this.origin, this.rotation, this.scale] = saved
  }

  point(v: V): V {
    return add(this.origin, this.rotation.act(mul(v, this.scale)))
  }

  raw(a: V, b: V, c: V, d: V, lo: UV, hi: UV) {
    const m = this.mesh
    const i = m.positions.length / 3
    m.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2])
    m.uv.push(lo[0], lo[1], hi[0], lo[1], hi[0], hi[1], lo[0], hi[1])
    m.triangles.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  face(a: V, b: V, c: V, d: V, finish: Finish, bias = 0) {
    const p = this.point(a)
    const q = this.point(b)
    const r = this.point(c)
    const s = this.point(d)
    const normal = normalize(cross(sub(r, p), sub(s, q)))
    const center = mul(add(add(p, q), add(r, s)), 0.25)
    const key = dot(normal, [0.52, 0.76, -0.38])
    const metal = finish >= 4 && finish <= 6
    let light = 3 + this.exposure + key * 2.3 + bias
    if (metal) {
      light += 1.25 * Math.sin(13 * normal[0] - 4 * normal[2] + center[0])
      light += 2 * Math.pow(Math.max(0, dot(normal, [-0.6, 0, 0.8])), 12)
    }
    if (finish >= 12) light = 6.4 + key + bias
    const level = Number.isFinite(light) ? Math.min(7, Math.max(0, Math.round(light))) : 3
    const tx = level
    const ty = 15 - finish
    this.raw(p, q, r, s, [(tx + 0.024) / 8, (ty + 0.024) / 16], [(tx + 0.976) / 8, (ty + 0.976) / 16])
  }

  box(at: V, size: V, finish: Finish, spin: Q = new Q()) {
    const x = mul(spin.act(RIGHT), size[0] / 2)
    const y = mul(spin.act(UP), size[1] / 2)
    const z = mul(spin.act(FRONT), size[2] / 2)
    const a = sub(sub(at, x), y)
    const b = sub(add(at, x), y)
    const c = add(add(at, x), y)
    const d = add(sub(at, x), y)
    const az = add(a, z),
      bz = add(b, z),
      cz = add(c, z),
      dz = add(d, z)
    const a_ = sub(a, z),
      b_ = sub(b, z),
      c_ = sub(c, z),
      d_ = sub(d, z)
    this.face(az, bz, cz, dz, finish)
    this.face(b_, a_, d_, c_, finish)
    this.face(a_, az, dz, d_, finish)
    this.face(bz, b_, c_, cz, finish)
    this.face(dz, cz, c_, d_, finish)
    this.face(a_, b_, bz, az, finish)
  }

  rod(from: V, to: V, width: number, finish: Finish) {
    const delta = sub(to, from)
    const len = length(delta)
    if (!(len > 0.00001)) return
    this.box(mul(add(from, to), 0.5), [width, len, width], finish, Q.fromTo(UP, mul(delta, 1 / len)))
  }

  drum(
    at: V,
    radius: number,
    height: number,
    finish: Finish,
    opts: { sides?: number; top?: number; caps?: boolean } = {},
  ) {
    const sides = opts.sides ?? 32
    const caps = opts.caps ?? true
    const top = opts.top ?? radius
    const lower = sub(at, mul(UP, height * 0.5))
    const upper = add(lower, mul(UP, height))
    let prev = FRONT
    for (let i = 1; i <= sides; i++) {
      const next = radial((TAU * i) / sides)
      const lowPrev = add(lower, mul(prev, radius))
      const lowNext = add(lower, mul(next, radius))
      const highPrev = add(upper, mul(prev, top))
      const highNext = add(upper, mul(next, top))
      this.face(lowPrev, lowNext, highNext, highPrev, finish)
      if (caps) {
        this.face(highPrev, highNext, upper, upper, finish)
        if (opts.top === undefined) this.face(lowNext, lowPrev, lower, lower, finish)
      }
      prev = next
    }
  }

  ring(
    at: V,
    radius: number,
    width: number,
    depth: number,
    finish: Finish,
    spin: Q = new Q(),
    opts: { segments?: number; start?: number; sweep?: number } = {},
  ) {
    const segments = opts.segments ?? 64
    const start = opts.start ?? 0
    const sweep = opts.sweep ?? TAU
    const z = mul(spin.act(FRONT), depth / 2)
    let prev = spin.act(dial(start))
    const inner = radius - width / 2
    const outer = radius + width / 2
    for (let i = 1; i <= segments; i++) {
      const next = spin.act(dial(start + (sweep * i) / segments))
      const a = add(at, mul(prev, inner))
      const b = add(at, mul(prev, outer))
      const c = add(at, mul(next, outer))
      const d = add(at, mul(next, inner))
      this.face(add(a, z), add(b, z), add(c, z), add(d, z), finish)
      this.face(sub(c, z), sub(b, z), sub(a, z), sub(d, z), finish)
      this.face(add(b, z), sub(b, z), sub(c, z), add(c, z), finish)
      this.face(sub(a, z), add(a, z), add(d, z), sub(d, z), finish)
      prev = next
    }
  }

  band(at: V, radius: number, width: number, finish: Finish, segments = 48) {
    this.ring(at, radius, width, width * 0.55, finish, turn(Math.PI / 2, RIGHT), { segments })
  }

  star(at: V, radius: number, height: number, finish: Finish, sides = 6) {
    const north = add(at, mul(UP, height))
    const south = sub(at, mul(UP, height))
    for (let i = 0; i < sides; i++) {
      const rim0 = add(at, mul(radial((TAU * i) / sides), radius))
      const rim1 = add(at, mul(radial((TAU * (i + 1)) / sides), radius))
      this.face(rim0, rim1, north, north, finish, (i % 3) - 1)
      this.face(rim1, rim0, south, south, finish, (i % 3) - 2)
    }
  }

  light(at: V, width: number, warm = true) {
    this.lamps.push({ position: this.point(at), width: width * this.scale, warm })
  }

  ticks(radius: number, count: number, len: number, width: number, finish: Finish = Finish.gilt) {
    for (let i = 0; i < count; i++) {
      const angle = (TAU * i) / count
      const major = i % 5 === 0
      this.box(mul(dial(angle), radius), [len * (major ? 1.8 : 1), width, width], finish, turn(angle, FRONT))
    }
  }
}
