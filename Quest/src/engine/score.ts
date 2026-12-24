// Which music fits the moment. Every piece shares one tempo, key and chord cycle, so
// the game can blend any of them. Scripts/Music/score.py composes them.
import { Archive, Chapter } from './archive'

export type Room = 'title' | 'scriptorium' | 'cistern' | 'meridian' | 'confluence' | 'table' | 'beyond'
export type Layer = 'flood' | 'inverted' | 'tension' | 'sealed'
export type Piece = Room | Layer

export const CYCLE = 48 // Seconds until the chords come around again.

// How long each piece runs before it loops. Always a whole number of cycles.
export const duration = (piece: Piece) =>
  piece === 'title' || piece === 'table' || isLayer(piece) ? CYCLE : 2 * CYCLE

const LAYERS: Layer[] = ['flood', 'inverted', 'tension', 'sealed']
export const isLayer = (piece: Piece): piece is Layer => (LAYERS as Piece[]).includes(piece)

const ROOMS: Record<Chapter, Room> = {
  [Chapter.scriptorium]: 'scriptorium',
  [Chapter.cistern]: 'cistern',
  [Chapter.meridian]: 'meridian',
  [Chapter.confluence]: 'confluence',
  [Chapter.table]: 'table',
  [Chapter.escaped]: 'beyond',
}

export interface Arrangement {
  room: Room
  layers: Layer[]
  hushed: boolean // Someone is reading.
  next: Room | null // Worth loading now, because the arch is about to open.
}

export function arrange(game: Archive, playing: boolean, reading: boolean): Arrangement {
  if (!playing) return { room: 'title', layers: [], hushed: false, next: ROOMS[game.chapter] }
  const layers: Layer[] = []
  if (game.flooded) layers.push('flood')
  if (game.inverted) layers.push('inverted')
  if (game.draining) layers.push('tension')
  if (game.sealed) layers.push('sealed')
  const leaving = game.sealed || game.canEscape
  return {
    room: ROOMS[game.chapter],
    layers,
    hushed: reading,
    next: leaving ? ROOMS[(game.chapter + 1) as Chapter] : null,
  }
}
