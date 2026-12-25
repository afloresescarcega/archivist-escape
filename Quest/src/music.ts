// Plays the score. Everything runs against one clock, so a piece that fades in joins
// at the same bar and chord as the one fading out.
import { Arrangement, duration, isLayer, Piece } from './engine/score'

const files = import.meta.glob('../../Game/Music/*.m4a', { query: '?url', import: 'default', eager: true }) as Record<string, string>

const PAD = 0.25 // Seconds of extra loop on each end of a file. Matches score.py.
const RATE = 32000 // Decoding below the device rate saves a third of the memory.
const LEVEL = 0.8
const HUSH = 0.5

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
}

export class Music {
  private readonly out: GainNode
  private readonly buffers = new Map<Piece, Promise<AudioBuffer | null>>()
  private readonly voices = new Map<Piece, Voice>()
  private wanted: Arrangement | null = null
  private enabled = false
  private epoch = 0

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode,
  ) {
    this.out = new GainNode(context, { gain: LEVEL })
    this.out.connect(destination)
  }

  setPlaying(enabled: boolean) {
    if (this.enabled === enabled) return
    this.enabled = enabled
    if (enabled) this.epoch = this.context.currentTime
    this.update()
  }

  follow(arrangement: Arrangement) {
    this.wanted = arrangement
    this.update()
  }

  private update() {
    const { wanted } = this
    if (!wanted) return
    if (!this.enabled) {
      for (const piece of [...this.voices.keys()]) this.fade(piece, 0.05)
      return
    }
    const { context, out } = this
    out.gain.setTargetAtTime(wanted.hushed ? LEVEL * HUSH : LEVEL, context.currentTime, 0.6)
    const cast = new Set<Piece>([wanted.room, ...wanted.layers])
    for (const piece of cast) if (!this.voices.has(piece)) void this.enter(piece)
    this.release()
    if (wanted.next) void this.load(wanted.next)
    for (const piece of this.buffers.keys()) {
      if (!cast.has(piece) && !this.voices.has(piece) && piece !== wanted.next) this.buffers.delete(piece)
    }
  }

  // Lets go of anything the moment no longer calls for. The old room keeps
  // playing until the new one has loaded, so there's never a gap.
  private release() {
    const { wanted } = this
    if (!wanted) return
    const arrived = this.voices.has(wanted.room)
    for (const piece of [...this.voices.keys()]) {
      if (piece === wanted.room || (isLayer(piece) && wanted.layers.includes(piece))) continue
      if (isLayer(piece) || arrived) this.fade(piece, isLayer(piece) ? 1.4 : 1.8)
    }
  }

  private async enter(piece: Piece) {
    const buffer = await this.load(piece)
    const { wanted, context } = this
    const called = wanted && (piece === wanted.room || (isLayer(piece) && wanted.layers.includes(piece)))
    if (!buffer || !called || !this.enabled || this.voices.has(piece)) return
    const length = duration(piece)
    const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: PAD, loopEnd: PAD + length })
    const gain = new GainNode(context, { gain: 0 })
    source.connect(gain).connect(this.out)
    const start = context.currentTime + 0.05
    source.start(start, PAD + ((start - this.epoch) % length))
    gain.gain.setTargetAtTime(1, start, isLayer(piece) ? 0.9 : 1.2)
    this.voices.set(piece, { source, gain })
    this.release()
  }

  private fade(piece: Piece, seconds: number) {
    const voice = this.voices.get(piece)
    if (!voice) return
    this.voices.delete(piece)
    const now = this.context.currentTime
    // A target ramp starts from wherever the gain is, even partway through a fade in.
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setTargetAtTime(0, now, seconds)
    voice.source.stop(now + seconds * 7)
    voice.source.onended = () => voice.gain.disconnect()
  }

  private load(piece: Piece): Promise<AudioBuffer | null> {
    let buffer = this.buffers.get(piece)
    if (!buffer) {
      buffer = this.fetch(piece).catch((error) => {
        console.warn(`Could not load ${piece} music`, error)
        this.buffers.delete(piece)
        return null
      })
      this.buffers.set(piece, buffer)
    }
    return buffer
  }

  private async fetch(piece: Piece) {
    const response = await fetch(files[`../../Game/Music/${piece}.m4a`])
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const decoder = new OfflineAudioContext(2, 1, RATE)
    return decoder.decodeAudioData(await response.arrayBuffer())
  }
}
