import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { Archive, Chapter } from '../src/engine/archive'
import { applyLightmapUVs, Blueprint, receivesLightmap } from '../src/world/blueprint'

// The baked UV files record each lit layer's vertex count. Matching them proves
// the TypeScript generator emits the same faces in the same order as Swift.
describe('procedural geometry matches the visionOS bake', () => {
  for (const chapter of [Chapter.scriptorium, Chapter.cistern, Chapter.meridian, Chapter.confluence, Chapter.table]) {
    test(`Vault${chapter}`, () => {
      const file = new URL(`../lightmaps/Vault${chapter}.uvz`, import.meta.url)
      const bytes = gunzipSync(readFileSync(file))
      const words = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2)
      const blueprint = new Blueprint(new Archive(chapter))
      const expected: number[] = []
      for (let i = 0; i < words.length; ) {
        const n = words[i] | (words[i + 1] << 16)
        expected.push(n)
        i += 2 + 2 * n
      }
      const actual = blueprint.layers.filter((l) => receivesLightmap(l.part)).map((l) => l.mesh.vertexCount)
      expect(actual).toEqual(expected)
      expect(applyLightmapUVs(words, blueprint.layers)).toBe(true)
    })
  }

  test('escape scene builds', () => {
    const layers = new Blueprint(new Archive(Chapter.escaped)).layers
    expect(layers.map((l) => l.part)).toContain('landing')
  })
})
