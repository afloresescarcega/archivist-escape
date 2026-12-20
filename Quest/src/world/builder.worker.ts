import { ArchiveData } from '../engine/archive'
import { buildRoom, loadLightmapWords, transferables } from './build'

self.onmessage = async (event: MessageEvent<{ id: number; game: ArchiveData; lightmap: string | null }>) => {
  const { id, game, lightmap } = event.data
  try {
    const words = lightmap ? await loadLightmapWords(lightmap) : null
    const room = buildRoom(game, words)
    ;(self as unknown as Worker).postMessage({ id, room }, transferables(room))
  } catch (error) {
    ;(self as unknown as Worker).postMessage({ id, error: String(error) })
  }
}
