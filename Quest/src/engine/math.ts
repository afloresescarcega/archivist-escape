// Small vector and quaternion helpers that mirror the simd calls in the Swift
// sources. Geometry is generated without three.js so the tests can run in Node.

export type V = [number, number, number]
export type UV = [number, number]

export const TAU = 2 * Math.PI
export const ZERO: V = [0, 0, 0]
export const RIGHT: V = [1, 0, 0]
export const UP: V = [0, 1, 0]
export const FRONT: V = [0, 0, 1]

export const v3 = (x: number, y: number, z: number): V => [x, y, z]
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s]
export const neg = (a: V): V => [-a[0], -a[1], -a[2]]
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const length = (a: V) => Math.hypot(a[0], a[1], a[2])
export const lengthSq = (a: V) => dot(a, a)
export const normalize = (a: V): V => mul(a, 1 / length(a))
export const distance = (a: V, b: V) => length(sub(a, b))
export const distanceSq = (a: V, b: V) => lengthSq(sub(a, b))
export const mix = (a: V, b: V, t: number): V => add(a, mul(sub(b, a), t))
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const clampV = (p: V, lo: V, hi: V): V => [
  clamp(p[0], lo[0], hi[0]),
  clamp(p[1], lo[1], hi[1]),
  clamp(p[2], lo[2], hi[2]),
]
export const sum = (...vs: V[]): V => vs.reduce((a, b) => add(a, b), [0, 0, 0] as V)

export const uvDistanceSq = (a: UV, b: UV) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

export const radial = (angle: number): V => [Math.sin(angle), 0, Math.cos(angle)]
export const dial = (angle: number): V => [Math.cos(angle), Math.sin(angle), 0]

export class Q {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1,
  ) {}

  static axis(angle: number, axis: V): Q {
    const n = normalize(axis)
    const s = Math.sin(angle / 2)
    return new Q(n[0] * s, n[1] * s, n[2] * s, Math.cos(angle / 2))
  }

  // Shortest arc between two unit vectors, like simd_quatf(from:to:).
  static fromTo(a: V, b: V): Q {
    const d = dot(a, b)
    if (d < -0.999999) {
      let axis = cross(RIGHT, a)
      if (lengthSq(axis) < 1e-6) axis = cross(UP, a)
      return Q.axis(Math.PI, axis)
    }
    const c = cross(a, b)
    const q = new Q(c[0], c[1], c[2], 1 + d)
    const n = Math.hypot(q.x, q.y, q.z, q.w)
    return new Q(q.x / n, q.y / n, q.z / n, q.w / n)
  }

  mul(b: Q): Q {
    const a = this
    return new Q(
      a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
      a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
      a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
      a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    )
  }

  act(v: V): V {
    const { x, y, z, w } = this
    // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
    const tx = 2 * (y * v[2] - z * v[1])
    const ty = 2 * (z * v[0] - x * v[2])
    const tz = 2 * (x * v[1] - y * v[0])
    return [
      v[0] + w * tx + (y * tz - z * ty),
      v[1] + w * ty + (z * tx - x * tz),
      v[2] + w * tz + (x * ty - y * tx),
    ]
  }

  slerp(b: Q, t: number): Q {
    let { x, y, z, w } = b
    let d = this.x * x + this.y * y + this.z * z + this.w * w
    if (d < 0) {
      x = -x
      y = -y
      z = -z
      w = -w
      d = -d
    }
    if (d > 0.9995) {
      const q = new Q(
        this.x + (x - this.x) * t,
        this.y + (y - this.y) * t,
        this.z + (z - this.z) * t,
        this.w + (w - this.w) * t,
      )
      const n = Math.hypot(q.x, q.y, q.z, q.w)
      return new Q(q.x / n, q.y / n, q.z / n, q.w / n)
    }
    const theta = Math.acos(d)
    const s = Math.sin(theta)
    const a = Math.sin((1 - t) * theta) / s
    const c = Math.sin(t * theta) / s
    return new Q(this.x * a + x * c, this.y * a + y * c, this.z * a + z * c, this.w * a + w * c)
  }
}

export const IDENTITY = new Q()
export const turn = (angle: number, axis: V = UP) => Q.axis(angle, axis)

// The Swift generator runs in Float. Loops that accumulate random widths must
// round the same way or the lightmap's vertex counts drift.
const f = Math.fround

// Same 64-bit linear congruential generator as the Swift Dice.
export class Dice {
  private state: bigint
  constructor(seed: number) {
    this.state = BigInt.asUintN(64, BigInt(seed) + 823n)
  }
  value(low = 0, high = 1): number {
    this.state = BigInt.asUintN(64, this.state * 6364136223846793005n + 1442695040888963407n)
    const unit = f(Number(this.state >> 40n) / 16777216)
    return f(f(low) + f(f(f(high) - f(low)) * unit))
  }
}
