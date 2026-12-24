import * as THREE from 'three'
import { beforeEach, expect, test, vi } from 'vitest'
import { Archive, Chapter, Measure, tap } from '../src/engine/archive'

vi.stubGlobal('document', { createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {} })
vi.stubGlobal('window', { addEventListener() {} })
const { Stage } = await import('../src/stage')

// The input handling alone, with no renderer. Sources look the way visionOS may report them.
let stage: any
let game: Archive

const source = (mode: string, hand = false, handedness = 'none') =>
  ({ handedness, targetRayMode: mode, hand: hand ? new Map() : undefined }) as unknown as XRInputSource

beforeEach(() => {
  game = new Archive(Chapter.scriptorium)
  game.play(tap('cradle'))
  stage = Object.create(Stage.prototype)
  Object.assign(stage, {
    pointers: new Map(), pinchIds: new WeakMap(), nextPinch: 0, scene: new THREE.Scene(),
    session: { game, sheet: null, busy: false, act: (c: any) => game.play(c) },
    drag: null, magnify: null, hold: null, squeeze: null, mode: 'xr',
    current: { parts: new Map(), releaseGrip: vi.fn() },
    pick: () => ({ kind: 'part', part: 'artifact', distance: 1, point: new THREE.Vector3(0, 0, -1) }),
    carry: vi.fn(), feel() {}, grasp: () => false, reachesArtifact: () => false,
  })
})

const hands = (apart: number, gap = 0.01) => {
  for (const [side, x] of [['left', -apart / 2], ['right', apart / 2]] as const) {
    const key = `${side}-hand-tracked-pointer`
    const p = stage.pointers.get(key) ?? stage.makePointer(key, source('tracked-pointer', true, side))
    p.pinch = new THREE.Vector3(x, 0, 0)
    p.gap = gap
    stage.pointers.set(key, p)
  }
}

test('two gaze pinches that look alike still squeeze the object', () => {
  hands(0.4)
  const first = stage.pointerFor(source('transient-pointer'))
  const second = stage.pointerFor(source('transient-pointer'))
  expect(second).not.toBe(first)
  stage.selectStart(first)
  stage.selectStart(second)
  expect(stage.magnify.pointer).toBe(second)
  hands(0.3)
  stage.continueDrag()
  expect(game.measure).toBe(Measure.small)
  stage.selectEnd(first)
  expect(stage.current.releaseGrip).toHaveBeenCalledWith(game, true, expect.anything())
  expect(game.site).toBe('hand')
})

test('two pinching hands resize even if the browser reports one pinch', () => {
  hands(0.3)
  stage.selectStart(stage.pointerFor(source('transient-pointer')))
  stage.continueDrag()
  hands(0.4)
  stage.continueDrag()
  expect(game.measure).toBe(Measure.large)
  hands(0.4, 0.08)
  stage.continueDrag()
  expect(stage.magnify).toBeNull()
})
