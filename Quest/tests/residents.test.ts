import * as THREE from 'three'
import { describe, expect, test, vi } from 'vitest'
import { Archive, Chapter, Measure, tap } from '../src/engine/archive'
import { Choir, RESIDENTS, residentsOf } from '../src/engine/choir'
import { buildRoom } from '../src/world/build'

const canvas = new Proxy({}, {
  get: (_, key) => () => (String(key).endsWith('Gradient') ? { addColorStop() {} } : { data: new Uint8ClampedArray(1 << 22) }),
  set: () => true,
})
vi.stubGlobal('document', { createElement: () => ({ getContext: () => canvas }), addEventListener() {} })
vi.stubGlobal('window', { addEventListener() {} })
const { Gallery } = await import('../src/world/gallery')
const { Stage } = await import('../src/stage')

const ROOMS = [Chapter.scriptorium, Chapter.cistern, Chapter.meridian, Chapter.confluence]
vi.spyOn(console, 'warn').mockImplementation(() => {}) // The stand-in palette has no textures.
const palette = { material: () => new THREE.MeshBasicMaterial() } as any
// Light and mist, which can be seen through.
const SHEER = ['sky', 'warm', 'cool', 'mist', 'highMist', 'shafts']

const solved = (chapter: Chapter) => {
  const game = new Archive(chapter)
  Object.assign(game, {
    site: 'receiver', tuned: true, primed: true, flooded: chapter === Chapter.cistern, inverted: chapter >= Chapter.meridian,
    measure: chapter === Chapter.cistern ? Measure.large : Measure.small,
  })
  expect(game.solved).toBe(true)
  return game
}

describe.each(ROOMS)('room %i', (chapter) => {
  test('everyone comes out once it is solved, and stays findable once sealed', () => {
    const game = solved(chapter)
    for (const sealed of [false, true]) {
      game.sealed = sealed
      const choir = new Choir() // As after a reload.
      choir.notice(game)
      for (const r of residentsOf(chapter)) {
        expect(choir.tally(game)).toContain('Look ')
        expect(choir.meet(r.id, chapter), r.name).toBe(true)
      }
      expect(choir.tally(game)).toBe('6 / 6 voices')
    }
  })

  test('nothing solid stands between the player and a resident', () => {
    const game = solved(chapter)
    const room = new Gallery(game, buildRoom(game.toJSON(), null), palette, null)
    const solid: THREE.Object3D[] = []
    room.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || SHEER.includes(o.name)) return
      for (const m of [o.material].flat()) m.side = THREE.DoubleSide
      let shown = true
      for (let p: THREE.Object3D | null = o; p; p = p.parent) shown &&= p.visible
      if (shown && o.name !== 'artifact') solid.push(o)
    })
    room.root.updateMatrixWorld(true)
    for (const r of residentsOf(chapter)) {
      const home = new THREE.Vector3(...r.home)
      const ray = new THREE.Raycaster(new THREE.Vector3(), home.clone().normalize(), 0.05, home.length())
      expect(ray.intersectObjects(solid, false).map((h) => h.object.name), r.name).toEqual([])
    }
    // The object itself, wherever it rests and whatever its size.
    for (const site of ['cradle', 'hand', 'middle', 'receiver'] as const) {
      for (const measure of [0, 1, 2]) for (const inverted of chapter >= Chapter.meridian ? [false, true] : [false]) {
        // Only the lift basin takes anything but a small object.
        if (site === 'receiver' && measure !== Measure.small && chapter !== Chapter.cistern) continue
        const state = game.clone()
        Object.assign(state, { site, measure, inverted })
        room.sync(state, false)
        for (const r of residentsOf(chapter)) {
          const home = new THREE.Vector3(...r.home)
          const hit = room.pick(new THREE.Ray(new THREE.Vector3(), home.clone().normalize()))
          expect(hit && hit.distance < home.length() ? hit.part : null, `${r.name} ${site} ${measure} ${inverted}`).toBeNull()
        }
      }
    }
  }, 30000)
})

test('before a room is solved its secrets keep', () => {
  const choir = new Choir()
  const game = new Archive(Chapter.scriptorium)
  game.play(tap('cradle'))
  choir.notice(game)
  expect(choir.present(game.chapter)).toEqual([0, 1, 4])
  expect(choir.tally(game)).toBe('0 / 6 voices')
})

test('a gaze pinch greets the light it began on, even if the hand drifts', () => {
  const stage: any = Object.create(Stage.prototype)
  const greet = vi.fn()
  const pick = vi.fn(() => null)
  Object.assign(stage, { greet, pick })
  stage.selectEnd({ source: { targetRayMode: 'transient-pointer' }, press: { kind: 'light', id: RESIDENTS[3].id }, ray: new THREE.Ray() })
  expect(greet).toHaveBeenCalledWith(3)
})
