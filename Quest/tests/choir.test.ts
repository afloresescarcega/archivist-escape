import { expect, test } from 'vitest'
import { Archive, Chapter, Command, Measure, tap } from '../src/engine/archive'
import { Choir, coaxed, RESIDENTS, residentsOf } from '../src/engine/choir'
import { Grip, Layout, REACH, Toss } from '../src/engine/handling'
import { length, V } from '../src/engine/math'

const ROOMS = [Chapter.scriptorium, Chapter.cistern, Chapter.meridian, Chapter.confluence]
const COMMANDS: Command[] = [
  tap('cradle'),
  tap('middle'),
  tap('receiver'),
  ...[0, 1, 2].map((size) => ({ kind: 'resize', size }) as Command),
  { kind: 'water' },
  { kind: 'gravity' },
]

test('every resident can be coaxed out of a room before it is sealed', () => {
  expect(RESIDENTS.map((r) => r.id)).toEqual(RESIDENTS.map((_, i) => i))
  for (const chapter of ROOMS) {
    const seen = new Map<string, Archive>()
    const queue = [new Archive(chapter)]
    while (queue.length) {
      const state = queue.pop()!
      if (seen.has(state.key())) continue
      seen.set(state.key(), state)
      for (const command of COMMANDS) {
        const next = state.clone()
        next.play(command)
        queue.push(next)
      }
    }
    const states = [...seen.values()]
    for (const r of residentsOf(chapter)) {
      const reachable = r.coax === 'rung' ? states.some((s) => s.site === 'hand') : states.some((s) => coaxed(r.coax, s))
      expect(reachable, r.name).toBe(true)
    }
  }
})

test('residents appear, stay, and are met once', () => {
  const choir = new Choir()
  const game = new Archive(Chapter.cistern)
  choir.notice(game)
  expect(choir.present(game.chapter)).toEqual([6, 10])
  expect(choir.meet(7, game.chapter)).toBe(false)
  game.flooded = true
  choir.notice(game)
  game.flooded = false
  choir.notice(game)
  expect(choir.meet(7, game.chapter)).toBe(true)
  expect(choir.meet(7, game.chapter)).toBe(false)
  choir.notice(game, true)
  expect(choir.present(game.chapter)).toContain(11)
  choir.enter()
  expect(choir.present(game.chapter)).toEqual([7])
  expect(choir.present(Chapter.escaped)).toEqual([7])
})

test('the song follows meeting order, scale and gravity', () => {
  const choir = Choir.fromJSON([3, 0, 5, 12])
  const ids = (inverted: boolean) => choir.song(Chapter.scriptorium, Measure.trueSize, inverted).map((b) => b.id)
  expect(ids(false)).toEqual([3, 0, 5])
  expect(ids(true)).toEqual([5, 0, 3])
  const small = choir.song(Chapter.scriptorium, Measure.small, false)
  const large = choir.song(Chapter.scriptorium, Measure.large, false)
  expect(small[2].delay).toBeLessThan(large[2].delay)
  expect(small[0].octave).toBeGreaterThan(large[0].octave)
  expect(Choir.fromJSON([0, 1, 2, 3, 4, 5]).song(Chapter.scriptorium, 1, false)).toHaveLength(10)
})

test('damaged saves and the ending are handled', () => {
  expect(Choir.fromJSON({ no: 1 }).met).toEqual([])
  expect(Choir.fromJSON([1, 1, -4, 99, 'x', 2.5, 2]).met).toEqual([1, 2])
  expect(new Choir().answer).toBe('')
  expect(Choir.fromJSON(RESIDENTS.map((r) => r.id)).answer).toContain('Twenty-four')
})

test('a flick throws, a pause does not', () => {
  const move = (still: number) => {
    const grip = new Grip([0, 0, -1.2], 'hand')
    let t = 0
    for (let i = 0; i < 10; i++, t += 1 / 72) grip.track([i * 0.03, 0, -1.2], t)
    for (let i = 0; i < still; i++, t += 1 / 72) grip.track([0.27, 0, -1.2], t)
    return Toss.from([0.27, 0, -1.2], grip.velocity(t))
  }
  expect(move(0)).not.toBeNull()
  expect(move(12)).toBeNull()
})

test('a throw rebounds inside the room and comes to rest', () => {
  const toss = Toss.from([1.4, 0.2, -1.2], [30, 4, 0])!
  expect(length(toss.velocity)).toBeCloseTo(Toss.limit)
  let struck = 0
  for (let i = 0; i < 600 && !toss.done; i++) {
    struck = Math.max(struck, toss.step(1 / 60))
    toss.position.forEach((x, k) => {
      expect(x).toBeGreaterThanOrEqual(REACH.low[k])
      expect(x).toBeLessThanOrEqual(REACH.high[k])
    })
  }
  expect(struck).toBeGreaterThan(1)
  expect(toss.velocity[0]).toBeLessThan(0)
  expect(toss.done).toBe(true)
  expect(toss.age).toBeLessThan(3)
})

test('shaking rings but carrying does not', () => {
  const rings = (path: (t: number) => V) => {
    const grip = new Grip(Layout.socket('hand'), 'hand')
    let count = 0
    for (let t = 0; t < 1.5; t += 1 / 72) if (grip.track(path(t), t)) count++
    return count
  }
  expect(rings((t) => [0.09 * Math.sin(t * 24), 0, -1.2])).toBeGreaterThan(0)
  expect(rings((t) => [t * 0.9, 0, -1.2])).toBe(0)
  expect(rings((t) => [0.002 * Math.sin(t * 60), 0, -1.2])).toBe(0)
})
