// Ported from Game/Engine/Handling.swift and the Layout constants in Game/World.
import { Archive, Chapter, factor, isRoom, Measure, Site } from './archive'
import { add, clampV, dial, distanceSq, FRONT, lengthSq, mul, turn, UP, V } from './math'

export const Layout = {
  socket(site: Site): V {
    switch (site) {
      case 'cradle':
        return [-0.635, -0.33, -1.58]
      case 'hand':
        return [-0.326, 0.018, -1.19]
      case 'middle':
        return [0, -0.33, -1.97]
      case 'receiver':
        return [0.635, -0.33, -1.58]
    }
  },

  position(game: Archive): V {
    const p = Layout.socket(game.site)
    if (game.site === 'hand') return p
    if (game.inverted && game.site !== 'middle') return add(p, mul(UP, 0.68))
    if (game.flooded && game.site === 'receiver' && game.chapter === Chapter.cistern) {
      return add(p, mul(UP, game.measure === Measure.large ? 0.61 : 0.39))
    }
    return add(p, mul(UP, 0.1 + 0.118 * factor(game.apparent)))
  },

  table: [0, -0.56, -2.02] as V,
  arch: [0, 0.27, -3.88] as V,
  journal: [-1.12, -0.03, -1.46] as V,
  carrier: [1.08, -0.018, -1.46] as V,
  carrierTilt: turn(-0.637),
  cargoScale: 0.15,

  bezel(index: number): V {
    return [(index - 1.5) * 0.113, 0.022, 0.854]
  },

  stud(index: number): V {
    return Layout.carrierTilt.act(add(mul(dial(Math.PI * (0.875 - index * 0.25)), 0.111), mul(FRONT, 0.019)))
  },
}

// A pinch owns the object's pose. The archive only changes at pickup, scale steps and release.
export class Grip {
  moved = false
  constructor(
    readonly origin: V,
    readonly source: Site,
  ) {}

  position(translation: V): V {
    if (lengthSq(translation) > 0.035 * 0.035) this.moved = true
    return clampV(add(this.origin, translation), [-1.65, -0.94, -2.55], [1.65, 1.08, -0.39])
  }

  // A remote pinch traces a viewing ray. Allow depth error so a seated player
  // can dock without physically reaching through the table.
  target(position: V, game: Archive): Site | null {
    if (!this.moved || game.site !== 'hand' || !isRoom(game.chapter) || game.sealed) return null
    // The inspection position sits in front of the cradle from the viewer's perspective.
    if (!(distanceSq(position, Layout.socket('hand')) > 0.14 * 0.14)) return null
    const depth = -position[2]
    if (!(depth > 0.87 && position[1] > -0.38)) return null
    let nearest: Site | null = null
    let best = 1
    for (const site of ['cradle', 'middle', 'receiver'] as Site[]) {
      if (site === 'middle' && game.chapter === Chapter.scriptorium) continue
      const base = Layout.socket(site)
      const d = -base[2]
      const projected = mul(position, d / depth)
      const dx = (projected[0] - base[0]) / 0.3
      const bottom = base[1] - 0.03
      const top = site === 'receiver' && game.chapter !== Chapter.scriptorium ? 0.51 : 0.055
      const dy = Math.max(0, bottom - projected[1], projected[1] - top) / 0.14
      const distance = dx * dx + dy * dy
      if (distance < best) {
        nearest = site
        best = distance
      }
    }
    return nearest
  }

  static restingPoint(p: V, size: Measure): V {
    // Keep the entire console usable even when a large object is released over it.
    const radius = factor(size) * 0.18
    const overConsole = Math.abs(p[0]) < 0.49 + radius && p[1] < -0.2 * Math.abs(p[2]) + radius
    if (overConsole || p[2] > -0.72 || p[1] < -0.48 || Math.abs(p[0]) > 1.25 || p[1] > 0.75) {
      return Layout.socket('hand')
    }
    return p
  }
}

// One clock drives the geometry, room handoff and audio cues.
export class PassageClock {
  static readonly length = 4.8
  seconds = 0
  constructor(readonly reduced: boolean) {}

  clone(): PassageClock {
    const c = new PassageClock(this.reduced)
    c.seconds = this.seconds
    return c
  }

  advance(delta: number, ready: boolean) {
    const end = this.reduced ? 0.62 : PassageClock.length
    const limit = ready ? end : end * 0.5
    this.seconds = Math.min(limit, this.seconds + Math.max(0, Math.min(0.1, delta)))
  }

  rise(start: number, end: number) {
    const f = Math.min(1, Math.max(0, (this.seconds - start) / (end - start)))
    return f * f * (3 - 2 * f)
  }

  get outgoing() {
    return 1 - (this.reduced ? this.rise(0, 0.28) : this.rise(0.65, 1.34))
  }
  get incoming() {
    return this.reduced ? this.rise(0.33, 0.62) : this.rise(3.4, 4.41)
  }
  get done() {
    return this.seconds >= (this.reduced ? 0.62 : PassageClock.length)
  }
  get inFlight() {
    return this.rise(0.59, 1.55) - this.rise(3.52, 4.68)
  }
  get carried() {
    return this.rise(0, 0.98) - this.rise(3.53, 4.66)
  }
  get distance() {
    return this.rise(1.08, 4.51) * 43.2 + this.rise(3.98, 4.75) * 6.2
  }
}
