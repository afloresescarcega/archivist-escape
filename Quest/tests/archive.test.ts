import { expect, test } from 'vitest'
import { Archive, Chapter, CHAPTERS, Command, FRAGMENTS, isRoom, Measure, resize, simple, tap } from '../src/engine/archive'

// Ported from Tests/ArchiveTests.swift.
const lift = tap('cradle')
const fit = tap('receiver')
const center = tap('middle')
const small = resize(Measure.small)
const large = resize(Measure.large)
const water = simple('water')
const gravity = simple('gravity')
const solutions: Command[][] = [
  [lift, small, fit],
  [lift, small, center, water, center, large, fit],
  [gravity, lift, large, center, center, small, fit, gravity],
  [lift, small, center, water, center, fit, gravity, water],
]

test('from first pinch to escape', () => {
  let game = new Archive()
  solutions.forEach((path, number) => {
    expect(game.completed).toBe(number)
    expect(game.availableFragments).toBe(number * 2 + 1)
    game.read(number * 2)
    for (const command of path) {
      expect(game.solved).toBe(false)
      expect(game.play(simple('cross')).cue).toBe('blocked')
      expect(game.play(simple('serialize')).cue).toBe('blocked')
      expect(game.play(command).cue).not.toBe('blocked')
    }
    expect(game.solved).toBe(true)
    expect(game.play(simple('serialize')).cue).toBe('transfer')
    game.read(number * 2 + 1)
    expect(game.readFragments.size).toBe(2 * (number + 1))
    expect(game.play(simple('restart')).cue).toBe('blocked')
    expect(game.play(simple('cross')).cue).toBe('passage')
    game = Archive.fromJSON(JSON.parse(JSON.stringify(game)))!
  })
  expect(game.chapter).toBe(Chapter.table)
  expect(game.availableFragments).toBe(FRAGMENTS.length)
  for (let i = 0; i < 2; i++) {
    expect(game.play(simple('cross')).cue).toBe('blocked')
    game.play(simple('shrink'))
  }
  game.play(simple('grow'))
  expect(game.canEscape).toBe(false)
  game.play(simple('shrink'))
  game.play(simple('cross'))
  expect(game.chapter).toBe(Chapter.escaped)
  expect(game.completed).toBe(4)
})

test('inverse scale and tide are coupled', () => {
  const game = new Archive(Chapter.confluence)
  for (const command of [lift, small, fit, gravity]) game.play(command)
  expect(game.apparent).toBe(Measure.large)
  expect(game.measure).toBe(Measure.small)
  expect(game.primed).toBe(false)
  expect(game.play(water).cue).toBe('blocked')
  game.play(gravity)
  for (const command of [fit, center, water, center, fit, gravity]) game.play(command)
  expect(game.primed && !game.solved).toBe(true)
  game.play(gravity)
  expect(game.primed).toBe(false)
  game.play(water)
  expect(game.solved).toBe(false)
})

test('no soft locks', () => {
  const actions: Command[] = [water, gravity, lift, center, fit, tap('hand'), large, small, resize(Measure.trueSize)]
  for (const chapter of CHAPTERS.filter(isRoom)) {
    const queue = [new Archive(chapter)]
    const index = new Map([[queue[0].key(), 0]])
    const links = new Map<number, Set<number>>()
    for (let i = 0; i < queue.length; i++) {
      for (const command of actions) {
        const next = queue[i].clone()
        if (next.play(command).cue === 'blocked') {
          expect(next.equals(queue[i])).toBe(true)
          continue
        }
        if (!index.has(next.key())) {
          index.set(next.key(), queue.length)
          queue.push(next)
        }
        const destination = index.get(next.key())!
        if (!links.has(destination)) links.set(destination, new Set())
        links.get(destination)!.add(i)
      }
    }
    const solvable = new Set(queue.flatMap((s, i) => (s.solved ? [i] : [])))
    let frontier = [...solvable]
    while (frontier.length) {
      frontier = [...new Set(frontier.flatMap((d) => [...(links.get(d) ?? [])]))].filter((s) => !solvable.has(s))
      frontier.forEach((s) => solvable.add(s))
    }
    expect(solvable.size).toBe(queue.length)
  }
})

test('saved games round-trip and reject damage', () => {
  const game = new Archive(Chapter.meridian)
  game.play(gravity)
  game.read(3)
  const restored = Archive.fromJSON(JSON.parse(JSON.stringify(game)))!
  expect(restored.equals(game)).toBe(true)
  expect(Archive.fromJSON({ ...game.toJSON(), bodyStep: 7 })).toBeNull()
  for (const chapter of ['table', 'toString', 'constructor', -1, 6, 2.5, '2'] as unknown[]) {
    expect(Archive.fromJSON({ ...game.toJSON(), chapter: chapter as Chapter })).toBeNull()
  }
})
