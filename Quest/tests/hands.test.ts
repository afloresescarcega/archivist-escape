import { expect, test } from 'vitest'
import { cupped, haul, Twist, Valve, ValveEvent, wrap } from '../src/engine/hands'

// Turns until an event arrives, then a little further, the way a person reacts.
function until(valve: Valve, direction: number, wanted: ValveEvent, overshoot = 0) {
  const events: ValveEvent[] = []
  for (let i = 0; i < 2000 && !events.includes(wanted); i++) events.push(...valve.turn(direction * 0.05))
  for (let t = 0; t < overshoot; t += 0.05) events.push(...valve.turn(direction * 0.05))
  return events
}

test('three catches open the valve', () => {
  const valve = new Valve()
  let direction = 1
  for (let pin = 1; pin <= Valve.need; pin++) {
    expect(until(valve, direction, 'skip', 0.6)).toContain('skip')
    direction = -direction
    const events = until(valve, direction, 'catch')
    expect(events.includes('open')).toBe(pin === Valve.need)
  }
})

test('cranking without listening never opens it, and a missed tooth comes round again', () => {
  const valve = new Valve()
  const events = Array.from({ length: 2000 }, () => valve.turn(0.05)).flat()
  expect(events).not.toContain('catch')
  expect(events.filter((e) => e === 'skip').length).toBeGreaterThan(5)
  const wiggle = new Valve()
  const shaken = Array.from({ length: 4000 }, (_, i) => wiggle.turn(Math.sin(i / 20) * 0.05)).flat()
  expect(shaken).not.toContain('open')
})

test('turning back too soon drops a pin, a tremor does not', () => {
  const valve = new Valve()
  until(valve, 1, 'skip')
  until(valve, -1, 'catch')
  for (let i = 0; i < 20; i++) valve.turn(-0.05)
  for (let i = 0; i < 6; i++) valve.turn(i % 2 ? 0.2 : -0.2)
  expect(valve.pins).toBe(1)
  expect(until(valve, 1, 'slip')).toContain('slip')
  expect(valve.pins).toBe(0)
})

test('a full turn drains', () => {
  const valve = new Valve()
  let turns = 0
  while (!valve.release(0.1).includes('open')) turns += 0.1
  expect(turns).toBeGreaterThan(6)
  expect(turns).toBeLessThan(6.4)
})

test('circling and rolling the wrist are one turn', () => {
  const at = (a: number): [number, number] => [0.09 * Math.cos(a), 0.09 * Math.sin(a)]
  const total = (move: (a: number) => [[number, number] | null, number | null]) => {
    const twist = new Twist()
    let sum = 0
    for (let a = 0; a <= 7.001; a += 0.1) sum += twist.move(...move(a))
    return sum
  }
  expect(total((a) => [at(a), null])).toBeCloseTo(7)
  expect(total((a) => [null, a])).toBeCloseTo(7)
  expect(total((a) => [at(a), a])).toBeCloseTo(7)
  expect(total((a) => [[0.005 * Math.cos(a * 9), 0], null])).toBe(0)
  expect(wrap(6.2)).toBeCloseTo(6.2 - 2 * Math.PI)
})

test('hauling is toward you, down, or a tip of the wrist', () => {
  const from = { hand: [0.2, -0.3, -0.6] as [number, number, number], pitch: 0 }
  expect(haul(from, from)).toBe(0)
  expect(haul(from, { hand: [0.12, -0.18, -0.36], pitch: 0 })).toBe(1)
  expect(haul(from, { hand: [0.2, -0.51, -0.6], pitch: 0 })).toBe(1)
  expect(haul(from, { ...from, pitch: -0.41 })).toBe(1)
  expect(haul(from, { hand: [0.3, -0.2, -0.8], pitch: 0.2 })).toBe(0)
})

test('a hand at either ear is heard, a hand at work is not', () => {
  expect(cupped([0.14, -0.05, 0.03])).toBe(true)
  expect(cupped([-0.14, -0.05, 0.03])).toBe(true)
  expect(cupped([0.2, -0.3, -0.4])).toBe(false)
  expect(cupped([0, -0.1, -0.3])).toBe(false)
})
