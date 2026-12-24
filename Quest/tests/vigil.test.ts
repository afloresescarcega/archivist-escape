import { describe, expect, test } from 'vitest'
import { Archive, Chapter, CHAPTERS } from '../src/engine/archive'
import { V } from '../src/engine/math'
import { Echo, SIGHTINGS, sightingsIn, TWINS, Vigil } from '../src/engine/vigil'
import { Blueprint } from '../src/world/blueprint'

const EYE: V = [0, 0, 0]
const look = (vigil: Vigil, chapter: Chapter, at: V, seconds: number) => {
  const found = []
  for (let t = 0; t < seconds; t += 0.05) {
    const sight = vigil.study(chapter, EYE, at, 0.05)
    if (sight) found.push(sight.id)
  }
  return found
}

describe('the vigil', () => {
  test('every place has something outside it', () => {
    for (const chapter of CHAPTERS) expect(sightingsIn(chapter).length).toBeGreaterThanOrEqual(2)
    expect(new Set(SIGHTINGS.map((s) => s.id)).size).toBe(SIGHTINGS.length)
  })

  test('a steady look logs a sight once, and a glance does not', () => {
    for (const s of SIGHTINGS) {
      expect(look(new Vigil(), s.chapter, s.at, 0.8)).toEqual([])
      const vigil = new Vigil()
      expect(look(vigil, s.chapter, s.at, 5)).toEqual([s.id])
      expect(vigil.seen).toEqual([s.id])
      // Looking away and back repeats the line without counting it twice.
      vigil.lower()
      expect(look(vigil, s.chapter, s.at, 5)).toEqual([s.id])
      expect(vigil.count(s.chapter)).toBe(1)
    }
  })

  test('sights belong to their room', () => {
    const street = SIGHTINGS.find((s) => s.id === 'street')!
    expect(look(new Vigil(), Chapter.table, street.at, 3)).not.toContain('street')
    expect(look(new Vigil(), Chapter.scriptorium, [0, -1, 0], 3)).toEqual([])
  })

  test('the log survives a save, and damage to it', () => {
    const vigil = new Vigil()
    look(vigil, Chapter.meridian, sightingsIn(Chapter.meridian)[0].at, 2)
    expect(Vigil.fromJSON(JSON.parse(JSON.stringify(vigil))).seen).toEqual(vigil.seen)
    expect(Vigil.fromJSON({ nope: 1 }).seen).toEqual([])
    expect(Vigil.fromJSON(['street', 'street', 7, 'elsewhere']).seen).toEqual(['street'])
  })

  test('whispers stop once a room has nothing left to show', () => {
    const vigil = new Vigil()
    for (const chapter of CHAPTERS) {
      expect(vigil.whisper(chapter)).not.toBe('')
      vigil.seen.push(...sightingsIn(chapter).map((s) => s.id))
      expect(vigil.whisper(chapter)).toBe('')
    }
  })

  test('the twin draws nearer and answers sooner', () => {
    const rooms = [Chapter.scriptorium, Chapter.cistern, Chapter.meridian, Chapter.confluence].map((c) => TWINS[c]!)
    for (let i = 1; i < rooms.length; i++) {
      expect(Math.hypot(...rooms[i].at)).toBeLessThan(Math.hypot(...rooms[i - 1].at))
      expect(rooms[i].delay).toBeLessThan(rooms[i - 1].delay)
    }
    expect(TWINS[Chapter.table]!.lit).toBe(false)
  })

  test('an echo repeats what happened its delay ago', () => {
    const echo = new Echo(1)
    for (let i = 0; i <= 40; i++) echo.record({ t: i / 10, at: [i, 0, 0], scale: 1, glass: false, water: false })
    expect(echo.replay()!.at[0]).toBeCloseTo(30, 0)
    const present = new Echo(0)
    for (let i = 0; i <= 5; i++) present.record({ t: i, at: [i, 0, 0], scale: 1, glass: false, water: false })
    expect(present.replay()!.at[0]).toBe(5)
  })
})

// A clue nobody can see isn't a clue. The fixed architecture must leave each one in view.
describe('sightlines from the seat', () => {
  const FIXED = ['hall', 'installation', 'desk', 'model', 'cradle', 'middle', 'receiver', 'wards']
  for (const s of SIGHTINGS.filter((s) => s.chapter !== Chapter.escaped)) {
    test(s.id, () => {
      const distance = Math.hypot(...s.at)
      const layers = new Blueprint(new Archive(s.chapter)).layers.filter((l) => !l.parent && FIXED.includes(l.part))
      // Sample the middle of the sight. Something thin may cross it, but not hide it.
      let clear = 0
      const rays = 25
      for (let i = 0; i < rays; i++) {
        const r = 0.02 * Math.sqrt(i / rays) * distance
        const a = i * 2.39996
        const side = Math.hypot(s.at[0], s.at[2])
        const target: V = [
          s.at[0] + (r * Math.cos(a) * -s.at[2]) / side,
          s.at[1] + r * Math.sin(a),
          s.at[2] + (r * Math.cos(a) * s.at[0]) / side,
        ]
        const hit = layers.some((l) => blocks(l.mesh.positions, l.mesh.triangles, l.position, target))
        if (!hit) clear++
      }
      expect(clear / rays).toBeGreaterThan(0.6)
    })
  }
})

// Whether any triangle crosses the segment from the eye to just short of the target.
function blocks(p: number[], index: number[], at: V, d: V): boolean {
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]
    const ax = p[a] + at[0]
    const ay = p[a + 1] + at[1]
    const az = p[a + 2] + at[2]
    const ux = p[b] + at[0] - ax
    const uy = p[b + 1] + at[1] - ay
    const uz = p[b + 2] + at[2] - az
    const vx = p[c] + at[0] - ax
    const vy = p[c + 1] + at[1] - ay
    const vz = p[c + 2] + at[2] - az
    const hx = d[1] * vz - d[2] * vy
    const hy = d[2] * vx - d[0] * vz
    const hz = d[0] * vy - d[1] * vx
    const det = ux * hx + uy * hy + uz * hz
    if (Math.abs(det) < 1e-12) continue
    const u = -(ax * hx + ay * hy + az * hz) / det
    if (u < 0 || u > 1) continue
    const qx = -(ay * uz - az * uy)
    const qy = -(az * ux - ax * uz)
    const qz = -(ax * uy - ay * ux)
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
    if (v < 0 || u + v > 1) continue
    const t = (vx * qx + vy * qy + vz * qz) / det
    if (t > 0.001 && t < 0.9) return true
  }
  return false
}
