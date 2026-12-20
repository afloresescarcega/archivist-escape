// Ported from Game/Engine/Fluid.swift.
import { Archive, Chapter, factor } from './archive'
import { distance, distanceSq, UV, uvDistanceSq, V } from './math'

export enum ContactSource {
  shell = 0,
  leftHand = 1,
  rightHand = 2,
  artifact = 3,
}

export type WaterVoice =
  | 'chassis'
  | 'fingertip'
  | 'sweep'
  | 'droplets'
  | 'submergedBell'
  | 'wetGlass'
  | 'swell'
  | 'sluice'
  | 'ebb'

export const WATER_VOICES: WaterVoice[] = [
  'chassis',
  'fingertip',
  'sweep',
  'droplets',
  'submergedBell',
  'wetGlass',
  'swell',
  'sluice',
  'ebb',
]

export interface Impact {
  point: V
  voice: WaterVoice
  energy: number
  rate: number
}

export const impact = (point: V, voice: WaterVoice, energy: number, rate = 1): Impact => ({
  point,
  voice,
  energy,
  rate,
})

// Use different entry and exit depths so a hand resting at the waterline stays quiet.
export class WetContact {
  wet = false
  private previous: V | null = null
  private depth = 0
  private lastSound = -1
  private origin: V = [0, 0, 0]
  private lastSeen = 0

  loseTracking(time: number) {
    if (time - this.lastSeen > 0.24) Object.assign(this, new WetContact())
  }

  sample(point: V, surface: number, source: ContactSource, state: Archive, time: number, dt: number): Impact | null {
    this.lastSeen = time
    const next = surface - point[1]
    const travel = this.previous ? distance(point, this.previous) : 0
    const speed = this.previous == null ? 0 : Math.max(Math.abs(next - this.depth), travel) / Math.max(0.008, dt)
    const energy = Math.min(1, 0.21 + speed * 0.49)
    this.previous = point
    this.depth = next
    const crossing = this.wet ? next < -0.04 : next > 0.006
    if (crossing) {
      this.wet = !this.wet
      this.origin = point
    }
    // Sensor noise travels a long path without moving far from the last splash.
    const stirring =
      this.wet &&
      source !== ContactSource.shell &&
      speed > 0.08 &&
      next < 0.24 &&
      distanceSq(this.origin, point) > 0.105 * 0.105
    if (!crossing && !stirring) return null
    if (time - this.lastSound <= (crossing ? 0.11 : 0.27)) return null
    this.lastSound = time
    this.origin = point
    const at: V = [point[0], surface, point[2]]
    if (!this.wet) return impact(at, 'droplets', energy)
    return voiced(at, source, state, crossing, speed, energy)
  }
}

// The sound a contact makes as it enters or moves through the water.
function voiced(at: V, source: ContactSource, state: Archive, crossing: boolean, speed: number, energy: number): Impact {
  switch (source) {
    case ContactSource.shell:
      return impact(at, 'chassis', 0.75)
    case ContactSource.artifact: {
      if (!crossing) return impact(at, 'sweep', 0.6 * energy, 0.88)
      const rate = [1.34, 1, 0.71][state.measure]
      const voice: WaterVoice = state.chapter === Chapter.cistern ? 'submergedBell' : 'wetGlass'
      return impact(at, voice, Math.min(1, energy * factor(state.measure) + 0.14), rate)
    }
    default:
      return impact(at, crossing && speed < 0.55 ? 'fingertip' : 'sweep', energy)
  }
}

export class Wave {
  age = 0
  constructor(
    readonly center: UV,
    readonly strength: number,
  ) {}
  get radius() {
    return 0.036 + this.age * 0.89
  }
  get decay() {
    return Math.max(0, 1 - this.age / 1.62)
  }

  height(p: UV): number {
    const r = this.radius
    const d2 = uvDistanceSq(p, this.center)
    if (d2 >= (r + 0.16) * (r + 0.16)) return 0
    const offset = Math.sqrt(d2) - r
    if (offset <= -0.32) return 0
    const phase = offset * 10
    const envelope = Math.max(0, 1 - Math.abs(phase + 0.8) / 2.4)
    return Math.cos(phase * 2.6) * envelope * this.strength * this.decay * 0.052
  }
}

export const Waterline = {
  // A shallow trough around the instrument desk keeps the controls above the surface.
  desk(p: UV): number {
    const d = uvDistanceSq(p, [0, -1.56])
    return -0.168 * Math.min(1, Math.max(0, (1.44 - d) / 0.94))
  },
  level(flooded: boolean, inverted: boolean): number {
    if (inverted) return flooded ? 1.31 : 6.68
    return flooded ? -0.465 : -1.58
  },
}
