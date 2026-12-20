// Ported from Game/World/Blueprint.swift.
import { Archive, Chapter, isRoom, usesWater } from '../engine/archive'
import { Layout } from '../engine/handling'
import { add, cross, mul, neg, normalize, sub, turn, UP, V, ZERO } from '../engine/math'
import * as B from './builders'
import { Finish, MeshData, Workshop } from './workshop'

export type Part =
  | 'sky'
  | 'hall'
  | 'wreckage'
  | 'papers'
  | 'installation'
  | 'desk'
  | 'model'
  | 'stream'
  | 'outer'
  | 'inner'
  | 'prism'
  | 'passage'
  | 'cradle'
  | 'middle'
  | 'receiver'
  | 'artifact'
  | 'journal'
  | 'mist'
  | 'signal'
  | 'warm'
  | 'cool'
  | 'carrier'
  | 'cargo'
  | 'receipt'
  | 'accept'
  | 'reject'
  | 'clasp'
  | 'landing'
  | 'beyond'
  | 'shafts'
  | 'wards'
  | 'highMist'
  | 'ferries'
  | 'embers'
  | 'wheelLeft'
  | 'wheelRight'

const TRAVELS = new Set<Part>(['sky', 'beyond', 'mist', 'highMist', 'wards', 'ferries', 'embers', 'journal', 'carrier', 'cargo'])
export const travelsWithPlayer = (p: Part) => TRAVELS.has(p)

// Static layers get a second, unique UV layout. Moving parts keep the shared finish atlas.
const LIGHTMAPPED = new Set<Part>(['hall', 'installation', 'desk', 'model', 'cradle', 'receiver', 'middle'])
export const receivesLightmap = (p: Part) => LIGHTMAPPED.has(p)

export interface Layer {
  part: Part
  mesh: MeshData
  position: V
  parent?: Part
}

export class Blueprint {
  layers: Layer[] = []

  constructor(game: Archive) {
    const chapter = game.chapter
    this.add('sky', ZERO, (w) => B.horizon(w))
    this.add('highMist', ZERO, (w) => B.fogBank(w, 35, 7.8, 17.1, 3))
    this.add('wards', ZERO, (w) => B.neighborhoods(w, chapter))
    this.add('mist', ZERO, (w) => {
      B.fogBank(w, 11.9, -0.21, 4.2, 3)
      if (chapter === Chapter.escaped) B.fogBank(w, 11.4, -4.4, 8.7, 3)
    })
    this.add('ferries', ZERO, (w) => B.ferries(w))
    this.add('embers', ZERO, (w) => B.liftedWindows(w, chapter))
    const cargo = (w: Workshop) => w.local(ZERO, Layout.carrierTilt, Layout.cargoScale, () => B.vessel(w, 4))
    if (chapter === Chapter.escaped) {
      this.add('beyond', ZERO, (w) => B.firmament(w))
      this.add('landing', ZERO, (w) => B.landing(w))
      this.add('cargo', Layout.carrier, cargo)
      return
    }
    this.add('hall', ZERO, (w) => B.rotunda(w))
    this.add('shafts', ZERO, (w) => B.shafts(w, chapter))
    this.add('wreckage', ZERO, (w) => B.wreckage(w, chapter))
    this.add('papers', ZERO, (w) => B.flotsam(w, chapter))
    const previous = Math.min(4, chapter)
    this.add('desk', ZERO, (w) => B.table(w, previous))
    this.add('carrier', Layout.carrier, (w) => B.carrier(w, previous))
    this.add('cargo', Layout.carrier, cargo)
    if (isRoom(chapter)) {
      this.add('clasp', ZERO, (w) => B.clasp(w))
      this.add('accept', ZERO, (w) => B.dockingGuide(w, Finish.mint))
      this.add('reject', ZERO, (w) => B.dockingGuide(w, Finish.coral))
      this.add('receipt', ZERO, (w) => B.receipt(w, previous))
      this.add('installation', ZERO, (w) => {
        B.gate(w)
        B.theme(w, chapter)
      })
      this.add('outer', Layout.arch, (w) => B.orbit(w, true))
      this.add('inner', Layout.arch, (w) => B.orbit(w, false))
      this.add('prism', Layout.arch, (w) => B.vessel(w, game.completed))
      this.add('stream', Layout.arch, (w) => B.dataStream(w))
      this.add('passage', Layout.arch, (w) => B.passage(w))
      this.add('cradle', ZERO, (w) => B.mount(w, 'cradle', chapter))
      if (chapter !== Chapter.scriptorium) this.add('middle', ZERO, (w) => B.mount(w, 'middle', chapter))
      this.add('receiver', ZERO, (w) => B.mount(w, 'receiver', chapter))
      this.add('artifact', Layout.position(game), (w) => B.artifact(w, chapter))
      if (usesWater(chapter)) {
        const wheels: [Part, number][] = [
          ['wheelLeft', 1],
          ['wheelRight', -1],
        ]
        for (const [part, sign] of wheels) {
          const angle = sign * (chapter === Chapter.cistern ? 0.87 : 1.27)
          const pivot = turn(angle).act([sign * 0.29, -0.07, -3.08])
          this.add(part, pivot, (w) => B.waterwheel(w))
        }
      }
      this.add('signal', Layout.socket('middle'), (w) => {
        w.band(mul(UP, 0.062), 0.153, 0.012, Finish.mint)
        w.light(mul(UP, 0.085), 0.38, false)
      })
    } else {
      this.add('model', ZERO, (w) => B.miniature(w))
    }
    this.add('journal', Layout.journal, (w) => B.record(w))
  }

  private add(part: Part, at: V, build: (w: Workshop) => void) {
    const w = new Workshop()
    build(w)
    this.layers.push({ part, mesh: w.mesh, position: at })
    for (const warm of [true, false]) {
      const glow = new Workshop()
      for (const lamp of w.lamps) {
        if (lamp.warm !== warm) continue
        const p = lamp.position
        const aim = normalize(sub(neg(p), at))
        const axis = normalize(cross(UP, aim))
        const y = mul(cross(aim, axis), lamp.width / 2)
        const x = mul(axis, lamp.width / 2)
        const c = add(p, mul(aim, lamp.width * 0.14))
        glow.raw(sub(sub(c, x), y), sub(add(c, x), y), add(add(c, x), y), add(sub(c, x), y), [0, 0], [1, 1])
      }
      if (glow.mesh.positions.length > 0) {
        this.layers.push({ part: warm ? 'warm' : 'cool', mesh: glow.mesh, position: ZERO, parent: part })
      }
    }
  }
}

// Half-texel coordinates include a guard pixel around each island. Counts are
// stored per layer so an out-of-date bake can't scramble the room's materials.
export function applyLightmapUVs(words: Uint16Array, layers: Layer[]): boolean {
  let index = 0
  for (const layer of layers) {
    if (!receivesLightmap(layer.part)) continue
    const count = layer.mesh.vertexCount
    if (index + 2 + count * 2 > words.length) return false
    if ((words[index] | (words[index + 1] << 16)) !== count) return false
    index += 2 + count * 2
  }
  if (index !== words.length) return false
  index = 0
  const scale = 1 / (B.Illumination.dimension * 2)
  for (const layer of layers) {
    if (!receivesLightmap(layer.part)) continue
    index += 2
    const uv = new Array<number>(layer.mesh.vertexCount * 2)
    for (let i = 0; i < uv.length; i++) uv[i] = words[index + i] * scale
    index += uv.length
    layer.mesh.uv = uv
  }
  return true
}
