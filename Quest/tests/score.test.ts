import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { Archive, Chapter, CHAPTERS, Measure, resize, simple, tap } from '../src/engine/archive'
import { arrange, CYCLE, duration, Piece } from '../src/engine/score'

const PIECES: Piece[] = [
  'title',
  'scriptorium',
  'cistern',
  'meridian',
  'confluence',
  'table',
  'beyond',
  'flood',
  'inverted',
  'tension',
  'sealed',
]

test('every piece ships and loops in step with the others', () => {
  for (const piece of PIECES) {
    expect(existsSync(new URL(`../../Game/Music/${piece}.m4a`, import.meta.url)), piece).toBe(true)
    expect(duration(piece) % CYCLE).toBe(0)
  }
})

test('each chapter has its own music', () => {
  const rooms = CHAPTERS.map((c) => arrange(new Archive(c), true, false).room)
  expect(new Set(rooms).size).toBe(CHAPTERS.length)
  expect(arrange(new Archive(), false, false).room).toBe('title')
  expect(arrange(new Archive(), false, false).next).toBe('scriptorium')
})

test('water, gravity and a winding spring add their layers', () => {
  const water = new Archive(Chapter.cistern)
  expect(arrange(water, true, false).layers).toEqual([])
  water.flooded = true
  expect(arrange(water, true, false).layers).toEqual(['flood'])

  const spring = new Archive(Chapter.meridian)
  expect(arrange(spring, true, false).layers).toEqual(['inverted'])
  spring.play(simple('gravity'))
  spring.play(tap('cradle'))
  spring.play(resize(Measure.large))
  spring.play(tap('middle'))
  expect(arrange(spring, true, false).layers).toEqual([])
  spring.play(tap('middle'))
  expect(arrange(spring, true, false).layers).toEqual(['tension'])
  spring.play(simple('lapse'))
  expect(arrange(spring, true, false).layers).toEqual([])
})

test('a saved room readies the next one, and crossing moves on', () => {
  const game = new Archive()
  expect(arrange(game, true, false).next).toBeNull()
  game.sealed = true
  expect(arrange(game, true, true)).toEqual({ room: 'scriptorium', layers: ['sealed'], hushed: true, next: 'cistern' })
  game.play(simple('cross'))
  expect(arrange(game, true, false)).toEqual({ room: 'cistern', layers: [], hushed: false, next: null })
})
