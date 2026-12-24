// The rules behind the machines you work by hand: a valve you crack like a safe, a glass
// you turn over, things you haul toward you, and a hand cupped to your ear.
import { dot, length, mul, normalize, sub, TAU, V } from './math'

export const wrap = (angle: number) => angle - TAU * Math.round(angle / TAU)

export type ValveEvent = 'tick' | 'skip' | 'catch' | 'slip' | 'open'

// The intake wheel skips a tooth. Feel for the skip, then turn back the other way to
// catch it. Each catch moves the bad tooth. Three in a row open the intake.
export class Valve {
  static readonly need = 3
  static readonly tooth = TAU / 12
  static readonly window = 1.1 // How far past the skip you can still turn back, in radians.
  private static readonly gaps = [5.2, 3.4, 7.1]
  angle = 0
  pins = 0
  private direction = 0
  private peak = 0
  private notch = 0
  private skipped = false
  private loosened = 0

  turn(delta: number): ValveEvent[] {
    const events = this.advance(delta)
    if (this.direction === 0) {
      if (Math.abs(this.angle - this.peak) < 0.15) return events
      this.direction = Math.sign(this.angle - this.peak)
      this.aim()
    }
    const d = this.direction
    if ((this.angle - this.peak) * d > 0) this.peak = this.angle
    const past = (this.peak - this.notch) * d
    if (!this.skipped && past >= 0) {
      this.skipped = true
      events.push('skip')
    }
    if (past > Valve.window) {
      // Missed it. The same tooth comes round again.
      this.notch = this.peak + d * TAU * 0.7
      this.skipped = false
    }
    // Small tremors aren't a change of direction.
    if ((this.peak - this.angle) * d <= 0.35) return events
    if (this.skipped) {
      this.pins += 1
      events.push('catch')
    } else if (this.pins > 0) {
      this.pins -= 1
      events.push('slip')
    }
    if (this.pins === Valve.need) {
      this.reset()
      events.push('open')
      return events
    }
    this.direction = -d
    this.peak = this.angle
    this.aim()
    return events
  }

  // With the intake open, one full turn either way lets the water go.
  release(delta: number): ValveEvent[] {
    const events = this.advance(delta)
    this.loosened += delta
    if (Math.abs(this.loosened) < TAU) return events
    this.reset()
    return [...events, 'open']
  }

  // Nothing to bite on: the wheel spins but the pins never set.
  spin(delta: number): ValveEvent[] {
    const events = this.advance(delta)
    this.reset()
    return events
  }

  private advance(delta: number): ValveEvent[] {
    const from = Math.floor(this.angle / Valve.tooth)
    this.angle += delta
    return Math.floor(this.angle / Valve.tooth) === from ? [] : ['tick']
  }

  private aim() {
    this.notch = this.peak + this.direction * Valve.gaps[this.pins]
    this.skipped = false
  }

  private reset() {
    this.pins = 0
    this.direction = 0
    this.peak = this.angle
    this.skipped = false
    this.loosened = 0
  }
}

// A hand can turn something by circling it or by rolling the wrist. Doing both at once
// is one turn, so the larger motion counts.
export class Twist {
  private bearing: number | null = null
  private roll: number | null = null

  // `offset` is the hand's position on the wheel's face. `roll` is the wrist's angle.
  move(offset: [number, number] | null, roll: number | null): number {
    let circled = 0
    let rolled = 0
    // Too close to the hub, a bearing is mostly noise.
    const bearing = offset && Math.hypot(...offset) > 0.03 ? Math.atan2(offset[1], offset[0]) : null
    if (bearing != null && this.bearing != null) circled = wrap(bearing - this.bearing)
    if (roll != null && this.roll != null) rolled = wrap(roll - this.roll)
    this.bearing = bearing
    this.roll = roll
    return Math.abs(circled) > Math.abs(rolled) ? circled : rolled
  }
}

// The glass goes over once it's well past level. Short of that it falls back.
export const OVERTURNED = 1.9

// 0 to 1. Draw a hand toward yourself or down, or tip the ray down from the wrist.
export function haul(from: { hand: V; pitch: number }, to: { hand: V; pitch: number }): number {
  const moved = sub(to.hand, from.hand)
  const toward = length(from.hand) > 0.01 ? dot(moved, normalize(mul(from.hand, -1))) : 0
  const pull = Math.max(toward, -moved[1]) / 0.2
  const tip = (from.pitch - to.pitch) / 0.4
  return Math.min(1, Math.max(0, pull, tip))
}

// `hand` is in the head's own space: x to the right, y up, z behind.
export function cupped(hand: V): boolean {
  return Math.hypot(Math.abs(hand[0]) - 0.11, hand[1] + 0.03, hand[2] - 0.01) < 0.12
}
