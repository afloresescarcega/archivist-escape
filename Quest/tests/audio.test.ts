import { expect, test } from 'vitest'
import { tail } from '../src/audio'

const RATE = 48_000
const samples = tail(RATE, 1.3)

function loudness(from: number, to: number) {
  const part = samples.slice(Math.round(from * RATE), Math.round(to * RATE))
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
}

test('a room lets a sound through before it answers', () => {
  expect(loudness(0, 0.011)).toBe(0)
  expect(loudness(0.02, 0.1)).toBeGreaterThan(0.1)
})

test('a room falls quiet steadily', () => {
  const levels = [0.05, 0.3, 0.55, 0.8, 1.05].map((t) => loudness(t, t + 0.2))
  for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeLessThan(levels[i - 1] * 0.5)
  expect(loudness(1.2, 1.3)).toBeLessThan(0.002)
})
