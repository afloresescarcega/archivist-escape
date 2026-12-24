import { expect, test } from 'vitest'
import { Archive, Chapter, Measure, resize, tap } from '../src/engine/archive'
import { ContactSource, Wave, Waterline, WaterVoice, WetContact } from '../src/engine/fluid'
import { Grip, Layout, PassageClock } from '../src/engine/handling'
import { add, sub, V } from '../src/engine/math'

// Ported from Tests/ImmersionTests.swift.
test('grip uses depth and keeps scale', () => {
  const state = new Archive()
  const grip = new Grip(Layout.position(state), state.site)
  state.play(tap('cradle'))
  state.play(resize(Measure.small))
  const still = grip.position([0.001, 0, 0])
  expect(grip.target(still, state)).toBeNull()
  const raised = grip.position([0.04, 0.38, 0.21])
  expect(raised[1] > still[1] && raised[2] > still[2]).toBe(true)
  expect(grip.target(raised, state)).toBeNull()
  expect(grip.target(Layout.socket('hand'), state)).toBeNull()
  expect(grip.target([0, -0.18, -1.75], state)).toBeNull()
  expect(grip.target([0.46, -0.138, -1.16], state)).toBe('receiver')
  expect(state.measure).toBe(Measure.small)
  expect(Grip.restingPoint([0, -0.31, -1], Measure.large)).toEqual(Layout.socket('hand'))
  expect(Grip.restingPoint([0.52, 0.26, -1.17], Measure.small)).toEqual([0.52, 0.26, -1.17])
})

test('dipping and withdrawing do not chatter', () => {
  const contact = new WetContact()
  const game = new Archive(Chapter.cistern)
  const touch = (t: number, x: number, depth: number): WaterVoice | undefined =>
    contact.sample([x, -depth, -0.32], 0, ContactSource.rightHand, game, t, 0.02)?.voice
  expect(touch(0, 0, -0.002)).toBeUndefined()
  expect(touch(0.02, 0, 0.008)).toBe('fingertip')
  expect(touch(0.4, 0, -0.01)).toBeUndefined()
  expect(touch(0.5, 0, 0.002)).toBeUndefined()
  expect(touch(0.65, 0.17, 0.036)).toBe('sweep')
  expect(touch(0.68, 0.32, 0.04)).toBeUndefined()
  expect(touch(0.84, 0.32, -0.06)).toBe('droplets')
  expect(touch(1.5, 0.32, -0.21)).toBeUndefined()
})

test('water sounds reflect the material and size', () => {
  const immerse = (chapter: Chapter, size: Measure, source: ContactSource) => {
    const sensor = new WetContact()
    const state = new Archive(chapter)
    state.play(tap('cradle'))
    state.play(resize(size))
    const impact = sensor.sample([0, -0.5, -0.27], -0.46, source, state, 0, 0.011)
    expect(impact).not.toBeNull()
    return impact!
  }
  const bell = immerse(Chapter.cistern, Measure.large, ContactSource.artifact)
  const small = immerse(Chapter.cistern, Measure.small, ContactSource.artifact)
  expect(bell.voice === 'submergedBell' && bell.rate < small.rate && bell.energy > small.energy).toBe(true)
  expect(immerse(Chapter.confluence, Measure.small, ContactSource.artifact).voice).toBe('wetGlass')
  expect(immerse(Chapter.cistern, Measure.trueSize, ContactSource.shell).voice).toBe('chassis')
})

test('impacts travel and fade', () => {
  const wave = new Wave([1, 2], 1)
  const point: [number, number] = [1.53, 2]
  expect(wave.height(point)).toBe(0)
  wave.age = 0.55
  expect(wave.height(point)).toBeGreaterThan(0.01)
  wave.age = 1.7
  expect(wave.height([1 + wave.radius, 2])).toBe(0)
  const level = Waterline.level(true, false)
  expect(level + Waterline.desk([0, -1])).toBeLessThan(-0.6)
  expect(level + Waterline.desk([0, -0.15])).toBeGreaterThan(-0.5)
})

test('three-dimensional drops solve the cistern', () => {
  const state = new Archive(Chapter.cistern)
  for (const [size, target] of [
    [Measure.small, 'middle'],
    [Measure.large, 'receiver'],
  ] as const) {
    const grip = new Grip(Layout.position(state), state.site)
    state.play(tap(state.site))
    state.play(resize(size))
    const end: V = add(Layout.socket(target), [0.02, 0.22, 0.14])
    const p = grip.position(sub(end, grip.origin))
    const site = grip.target(p, state)
    expect(site).toBe(target)
    expect(state.play(tap(site!)).cue).toBe('socket')
    if (site === 'middle') state.play({ kind: 'water' })
  }
  expect(state.solved).toBe(true)
})

test('brief tracking gaps and small tremors stay quiet', () => {
  const state = new Archive(Chapter.cistern)
  const hand = new WetContact()
  const sample = (time: number, x: number) =>
    hand.sample([x, -0.48, -0.4], -0.46, ContactSource.leftHand, state, time, 0.011)?.voice
  expect(sample(0, 0)).toBe('fingertip')
  for (let frame = 1; frame <= 100; frame++) {
    expect(sample(frame / 90, frame % 2 === 0 ? 0.002 : -0.002)).toBeUndefined()
  }
  hand.loseTracking(1.2)
  expect(sample(1.22, 0)).toBeUndefined()
  hand.loseTracking(1.8)
  expect(sample(1.87, 0)).toBe('fingertip')
})

test('passage clock waits in the covered part of the flight', () => {
  const clock = new PassageClock(false)
  for (let i = 0; i < 200; i++) clock.advance(0.05, false)
  expect(clock.seconds).toBeCloseTo(2.4)
  expect(clock.outgoing).toBe(0)
  expect(clock.incoming).toBe(0)
  for (let i = 0; i < 100; i++) clock.advance(0.05, true)
  expect(clock.done).toBe(true)
  const reduced = new PassageClock(true)
  reduced.advance(1, true)
  expect(reduced.seconds).toBeCloseTo(0.1)
})

test('an object released beside its starting mount stays in hand', () => {
  const state = new Archive(Chapter.scriptorium)
  const grip = new Grip(Layout.position(state), 'cradle')
  state.play(tap('cradle'))
  const over = grip.position([0, 0.06, 0])
  expect(grip.target(over, state)).toBe('cradle')
  expect(grip.target(grip.position([0.18, 0.06, 0]), state)).toBeNull()
  expect(grip.target(grip.position([-0.18, 0.06, 0]), state)).toBeNull()
})
