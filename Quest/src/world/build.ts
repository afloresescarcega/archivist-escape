// Builds a room's layers as typed arrays. Runs in a worker so a crossing never
// stalls the headset's frame loop, with a main-thread fallback.
import { Archive, ArchiveData, Chapter } from '../engine/archive'
import { V } from '../engine/math'
import { applyLightmapUVs, Blueprint, Part } from './blueprint'

export interface BuiltLayer {
  part: Part
  parent?: Part
  position: V
  positions: Float32Array
  uv: Float32Array
  index: Uint32Array
}

export interface BuiltRoom {
  layers: BuiltLayer[]
  mapped: boolean
}

export async function loadLightmapWords(url: string): Promise<Uint16Array | null> {
  try {
    const response = await fetch(url)
    if (!response.ok || !response.body) return null
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
    const buffer = await new Response(stream).arrayBuffer()
    return new Uint16Array(buffer)
  } catch {
    return null
  }
}

export function buildRoom(data: ArchiveData, words: Uint16Array | null): BuiltRoom {
  const game = Archive.fromJSON(data) ?? new Archive(data.chapter)
  const blueprint = new Blueprint(game)
  const mapped = game.chapter !== Chapter.escaped && words != null && applyLightmapUVs(words, blueprint.layers)
  const layers = blueprint.layers.map((layer) => ({
    part: layer.part,
    parent: layer.parent,
    position: layer.position,
    positions: new Float32Array(layer.mesh.positions),
    uv: new Float32Array(layer.mesh.uv),
    index: new Uint32Array(layer.mesh.triangles),
  }))
  return { layers, mapped }
}

export function transferables(room: BuiltRoom): Transferable[] {
  return room.layers.flatMap((l) => [l.positions.buffer, l.uv.buffer, l.index.buffer])
}
