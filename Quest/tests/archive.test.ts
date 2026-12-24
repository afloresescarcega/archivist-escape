import { expect, test } from 'vitest'
import { Archive, Chapter, CHAPTERS, Command, FRAGMENTS, isRoom, Measure, murmur, phrase, resize, simple, tap } from '../src/engine/archive'

// Ported from Tests/ArchiveTests.swift.
const lift = tap('cradle')
const fit = tap('receiver')
const center = tap('middle')
const small = resize(Measure.small)
const large = resize(Measure.large)
const water = simple('water')
const gravity = simple('gravity')
const ring = simple('ring')
const play = (notes: Measure[]) => notes.flatMap((m) => [resize(m), ring])
const backwards = (c: Chapter) => play(phrase(c).reverse())
const solutions: Command[][] = [
  [lift, ...play(phrase(Chapter.scriptorium)), small, fit],
  [lift, small, center, water, center, large, fit],
  [lift, ...backwards(Chapter.meridian), gravity, large, center, center, small, fit, gravity],
  [lift, ...play(phrase(Chapter.confluence)), small, center, water, center, fit, gravity, water],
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
  for (const command of [lift, ...play(phrase(Chapter.confluence)), small, fit, gravity]) game.play(command)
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
  const actions: Command[] = [water, gravity, lift, center, fit, tap('hand'), large, small, resize(Measure.trueSize), ring, simple('lapse')]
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

test('listening locks need their phrase, backwards when gravity is', () => {
  const game = new Archive(Chapter.scriptorium)
  game.play(lift)
  game.play(small)
  expect(game.play(fit).cue).toBe('blocked')
  // A wrong note only costs what no longer fits, and a long shake is one note.
  for (const c of play([Measure.large, Measure.small, Measure.large])) game.play(c)
  game.play(ring)
  expect(game.rung).toEqual([Measure.large])
  expect(Archive.fromJSON(JSON.parse(JSON.stringify(game)))!.equals(game)).toBe(true)
  for (const c of play([Measure.small, Measure.trueSize])) game.play(c)
  expect(game.tuned).toBe(true)
  for (const chapter of [Chapter.meridian, Chapter.confluence]) {
    const notes = phrase(chapter)
    expect(notes).not.toEqual(notes.slice().reverse())
    const forward = new Archive(chapter)
    forward.inverted = true
    forward.play(lift)
    for (const c of play(notes)) forward.play(c)
    expect(forward.tuned).toBe(false)
    for (const c of play(notes.slice().reverse())) forward.play(c)
    expect(forward.tuned).toBe(true)
  }
})

test('a wound spring runs down only once the weight is off', () => {
  const game = new Archive(Chapter.meridian)
  for (const c of [lift, ...backwards(Chapter.meridian), gravity, large, center]) game.play(c)
  expect(game.primed).toBe(true)
  expect(game.draining).toBe(false)
  game.play(center)
  expect(game.draining).toBe(true)
  game.play(simple('lapse'))
  expect(game.primed).toBe(false)
  for (const c of [center, center, small, fit, gravity]) game.play(c)
  expect(game.solved).toBe(true)
  expect(game.play(simple('lapse')).cue).toBe('blocked')
  expect(game.solved).toBe(true)
})

test('older saves load, and a voice always has something to say', () => {
  const { rung, tuned, ...old } = new Archive(Chapter.meridian).toJSON()
  expect([rung, tuned]).toEqual([[], false])
  expect(Archive.fromJSON(old as never)!.tuned).toBe(false)
  expect(Archive.fromJSON({ ...old, rung: [9 as Measure], tuned: false })!.rung).toEqual([])
  for (const chapter of CHAPTERS) for (const depth of [0, 1]) expect(murmur(new Archive(chapter), depth)).not.toBe('')
})
