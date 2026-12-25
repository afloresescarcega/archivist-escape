// Spatial audio with Web Audio, ported from the Soundscape in Session.swift and WaterAudio.swift.
// Positions are given in the stage anchor's space and converted to world space on playback.
import * as THREE from 'three'
import { Archive, Cue, CUES } from './engine/archive'
import { Impact, WATER_VOICES, WaterVoice } from './engine/fluid'
import { Layout, PassageClock } from './engine/handling'
import { add, mul, TAU, UP, V } from './engine/math'
import { Music } from './music'
import { asset } from './world/palette'

const db = (gain: number) => Math.pow(10, gain / 20)

// The tail a stone and brass chamber leaves behind each sound. The highs die first.
export function tail(rate: number, seconds: number, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.ceil(rate * seconds))
  const delay = Math.round(rate * 0.012)
  let smooth = 0
  for (let i = delay; i < samples.length; i++) {
    const f = (i - delay) / (samples.length - delay)
    smooth += (random() * 2 - 1 - smooth) * (0.75 - 0.62 * f)
    samples[i] = smooth * Math.pow(10, -3 * f) * Math.min(1, (i - delay) / (rate * 0.004))
  }
  return samples
}

class Emitter {
  readonly panner: PannerNode
  readonly gain: GainNode
  private source: AudioBufferSourceNode | null = null
  local: V = [0, 0, -1]

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode,
    level = 0,
  ) {
    this.panner = new PannerNode(context, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 1,
      rolloffFactor: 0.6,
    })
    this.gain = new GainNode(context, { gain: db(level) })
    this.gain.connect(this.panner).connect(destination)
  }

  play(buffer: AudioBuffer, opts: { gain?: number; rate?: number; loop?: boolean } = {}) {
    this.stop()
    const source = new AudioBufferSourceNode(this.context, {
      buffer,
      loop: opts.loop ?? false,
      playbackRate: opts.rate ?? 1,
    })
    const level = new GainNode(this.context, { gain: db(opts.gain ?? 0) })
    source.connect(level).connect(this.gain)
    source.start()
    source.onended = () => {
      if (this.source === source) this.source = null
      level.disconnect()
    }
    this.source = source
  }

  get playing() {
    return this.source != null
  }

  stop() {
    try {
      this.source?.stop()
    } catch {
      // Already stopped.
    }
    this.source = null
  }

  place(world: THREE.Vector3) {
    const t = this.context.currentTime
    this.panner.positionX.setValueAtTime(world.x, t)
    this.panner.positionY.setValueAtTime(world.y, t)
    this.panner.positionZ.setValueAtTime(world.z, t)
  }
}

export class Soundscape {
  readonly context: AudioContext
  private readonly master: GainNode
  private readonly room: GainNode // Everything that sounds inside the chamber. The score doesn't.
  private readonly buffers = new Map<string, AudioBuffer>()
  private readonly cues = new Map<Cue, Emitter>()
  private readonly voices: Emitter[] = []
  private readonly pools: Emitter[] = []
  private cursor = 0
  readonly music: Music
  private enabled = false
  private flooded = false
  private inverted = false
  private loading: Promise<void> | null = null
  anchor: THREE.Object3D | null = null
  private song: GainNode | null = null

  constructor() {
    this.context = new AudioContext({ latencyHint: 'interactive' })
    this.master = new GainNode(this.context, { gain: 1 })
    this.master.connect(this.context.destination)
    this.room = new GainNode(this.context, { gain: 1 })
    this.room.connect(this.master)
    const { sampleRate } = this.context
    const ears = [tail(sampleRate, 1.3), tail(sampleRate, 1.3)]
    const echo = new AudioBuffer({ length: ears[0].length, numberOfChannels: 2, sampleRate })
    ears.forEach((ear, i) => echo.copyToChannel(ear, i))
    this.room
      .connect(new ConvolverNode(this.context, { buffer: echo }))
      .connect(new GainNode(this.context, { gain: db(-12) }))
      .connect(this.master)
    this.music = new Music(this.context, this.master)
    for (const cue of CUES) this.cues.set(cue, new Emitter(this.context, this.room))
    this.voices = Array.from({ length: 6 }, () => new Emitter(this.context, this.room, -3))
    this.pools = [new Emitter(this.context, this.room, -3), new Emitter(this.context, this.room, -3)]
  }

  // Loads every sample once. Missing files are skipped, as on visionOS.
  load(): Promise<void> {
    this.loading ??= (async () => {
      const names = [...CUES, ...WATER_VOICES]
      await Promise.all(
        names.map(async (name) => {
          try {
            const response = await fetch(asset(`${name}.m4a`))
            const data = await response.arrayBuffer()
            this.buffers.set(name, await this.context.decodeAudioData(data))
          } catch (error) {
            console.warn(`Could not load ${name} sound`, error)
          }
        }),
      )
      this.updateBed()
    })()
    return this.loading
  }

  resume() {
    if (this.context.state !== 'running') void this.context.resume()
  }

  setPlaying(enabled: boolean) {
    this.enabled = enabled
    if (enabled) this.resume()
    if (!enabled) {
      for (const e of [...this.cues.values(), ...this.voices]) e.stop()
      this.hush()
    }
    this.music.setPlaying(enabled)
    this.updateBed()
  }

  private world(local: V): THREE.Vector3 {
    const p = new THREE.Vector3(...local)
    if (this.anchor) {
      this.anchor.updateWorldMatrix(true, false)
      p.applyMatrix4(this.anchor.matrixWorld)
    }
    return p
  }

  // Keeps every emitter where it belongs as the player turns and recenters.
  listen(camera: THREE.Object3D) {
    const listener = this.context.listener
    const m = camera.matrixWorld
    const position = new THREE.Vector3().setFromMatrixPosition(m)
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(m)
    const up = new THREE.Vector3(0, 1, 0).transformDirection(m)
    const t = this.context.currentTime
    listener.positionX.setValueAtTime(position.x, t)
    listener.positionY.setValueAtTime(position.y, t)
    listener.positionZ.setValueAtTime(position.z, t)
    listener.forwardX.setValueAtTime(forward.x, t)
    listener.forwardY.setValueAtTime(forward.y, t)
    listener.forwardZ.setValueAtTime(forward.z, t)
    listener.upX.setValueAtTime(up.x, t)
    listener.upY.setValueAtTime(up.y, t)
    listener.upZ.setValueAtTime(up.z, t)
    for (const e of [...this.cues.values(), ...this.voices, ...this.pools]) {
      if (e.playing) e.place(this.world(e.local))
    }
  }

  play(cue: Cue, at: V = [0, 0, -1]) {
    const buffer = this.buffers.get(cue)
    const emitter = this.cues.get(cue)
    if (!this.enabled || !buffer || !emitter) return
    emitter.local = at
    emitter.place(this.world(at))
    emitter.play(buffer)
  }

  travel(before: PassageClock, now: PassageClock) {
    if (before.seconds === 0) this.play(now.reduced ? 'passage' : 'unfold', mul(Layout.arch, 0.59))
    if (now.reduced) return
    if (before.seconds < 0.61 && now.seconds >= 0.61) this.play('slipstream')
    if (before.seconds < 3.37 && now.seconds >= 3.37) this.play('arrival', [0, 0.21, -1.69])
    const angle = now.rise(0.62, 3.98) * TAU * 1.25
    const slip = this.cues.get('slipstream')!
    slip.local = [-1.42 * Math.sin(angle), 0.33 * Math.cos(angle * 2), -1.51 * Math.cos(angle)]
    const gate = now.rise(0.63, 1.84)
    this.cues.get('unfold')!.local = add(mul(Layout.arch, 0.61 - gate), mul(UP, 1.18 * Math.sin(gate * Math.PI)))
  }

  // MARK: Bells and voices, synthesized so they can take any pitch

  // A struck bell. Upside down, the sound arrives before the strike.
  strike(frequency: number, at: V, level: number, reversed = false, delay = 0) {
    if (!this.enabled) return
    const t = this.context.currentTime + 0.01 + delay
    const out = this.placed(at, this.room)
    const partials = [
      [1, 0.5, 2.6],
      [2.008, 0.2, 1.7],
      [3.24, 0.11, 0.9],
      [5.41, 0.05, 0.4],
    ]
    for (const [ratio, gain, decay] of partials) {
      const peak = gain * level
      const envelope = new GainNode(this.context, { gain: 0 })
      if (reversed) {
        envelope.gain.setValueAtTime(0.0001, t)
        envelope.gain.exponentialRampToValueAtTime(peak, t + 0.7)
        envelope.gain.linearRampToValueAtTime(0, t + 0.78)
      } else {
        envelope.gain.setValueAtTime(0, t)
        envelope.gain.linearRampToValueAtTime(peak, t + 0.006)
        envelope.gain.exponentialRampToValueAtTime(0.0001, t + decay)
      }
      this.oscillate('sine', frequency * ratio, t, t + (reversed ? 0.8 : decay), envelope)
      envelope.connect(out)
    }
    this.release(out, delay + 3)
  }

  // A gull, a long way off. It mews two or three times.
  gull(at: V, level: number) {
    if (!this.enabled) return
    const out = this.placed(at, this.room)
    const beak = new BiquadFilterNode(this.context, { type: 'bandpass', frequency: 1900, Q: 2.2 })
    beak.connect(out)
    const calls = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < calls; i++) {
      const t = this.context.currentTime + 0.02 + i * 0.46
      const envelope = new GainNode(this.context, { gain: 0 })
      envelope.gain.setValueAtTime(0, t)
      envelope.gain.linearRampToValueAtTime(level, t + 0.05)
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
      const voice = this.oscillate('sawtooth', 780, t, t + 0.42, envelope)
      voice.frequency.setValueAtTime(780, t)
      voice.frequency.linearRampToValueAtTime(1240 - 60 * i, t + 0.09)
      voice.frequency.exponentialRampToValueAtTime(690, t + 0.4)
      envelope.connect(beak)
    }
    this.release(out, 2.5)
  }

  // A dry mechanical click.
  click(at: V, strain: number) {
    if (!this.enabled) return
    const t = this.context.currentTime + 0.005
    const out = this.placed(at, this.room)
    const envelope = new GainNode(this.context, { gain: 0 })
    envelope.gain.setValueAtTime(0.3 + 0.2 * strain, t)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
    this.oscillate('square', 900 + 900 * strain, t, t + 0.06, envelope)
    envelope.connect(out)
    this.release(out, 0.2)
  }

  // One resident humming: two reeds a hair apart, softened, with a slow vibrato.
  hum(frequency: number, at: V, level = 1, delay = 0, destination: AudioNode = this.room) {
    if (!this.enabled) return
    const t = this.context.currentTime + 0.01 + delay
    const end = t + 1.7
    const out = this.placed(at, destination)
    const throat = new BiquadFilterNode(this.context, { type: 'lowpass', frequency: Math.min(2400, frequency * 2.6), Q: 1.4 })
    const envelope = new GainNode(this.context, { gain: 0 })
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(0.17 * level, t + 0.09)
    envelope.gain.setTargetAtTime(0, t + 0.45, 0.28)
    const vibrato = new GainNode(this.context, { gain: 7 })
    this.oscillate('sine', 5.2, t, end, vibrato)
    for (const [detune, type] of [
      [-5, 'triangle'],
      [6, 'sawtooth'],
    ] as const) {
      const reed = this.oscillate(type, frequency, t, end, throat, detune)
      vibrato.connect(reed.detune)
    }
    throat.connect(envelope).connect(out)
    this.release(out, delay + 2)
  }

  // Starts a new song, letting any earlier one fall away.
  chorus(notes: { frequency: number; at: V; delay: number }[]) {
    this.hush()
    if (!this.enabled || notes.length === 0) return
    const song = new GainNode(this.context, { gain: 0.85 })
    song.connect(this.room)
    this.song = song
    for (const note of notes) this.hum(note.frequency, note.at, 1, note.delay, song)
  }

  private hush() {
    const song = this.song
    if (!song) return
    this.song = null
    song.gain.setTargetAtTime(0, this.context.currentTime, 0.06)
    setTimeout(() => song.disconnect(), 500)
  }

  private placed(at: V, destination: AudioNode): PannerNode {
    const p = this.world(at)
    const panner = new PannerNode(this.context, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 1,
      rolloffFactor: 0.6,
      positionX: p.x,
      positionY: p.y,
      positionZ: p.z,
    })
    panner.connect(destination)
    return panner
  }

  private oscillate(type: OscillatorType, frequency: number, start: number, end: number, to: AudioNode, detune = 0) {
    const source = new OscillatorNode(this.context, { type, frequency, detune })
    source.connect(to)
    source.start(start)
    source.stop(end)
    return source
  }

  private release(node: AudioNode, seconds: number) {
    setTimeout(() => node.disconnect(), seconds * 1000 + 200)
  }

  // MARK: Water

  sync(state: Archive) {
    this.flooded = state.flooded
    this.inverted = state.inverted
    this.updateBed()
  }

  private updateBed() {
    const swell = this.buffers.get('swell')
    if (!this.flooded || !this.enabled || !swell) {
      for (const p of this.pools) p.stop()
      return
    }
    this.pools.forEach((pool, i) => {
      pool.local = [i === 0 ? -1.54 : 1.54, this.inverted ? 1.23 : -0.48, i === 0 ? -0.46 : 0.56]
      pool.place(this.world(pool.local))
      if (!pool.playing) pool.play(swell, { gain: -8, rate: i === 0 ? 0.96 : 1.08, loop: true })
    })
  }

  splash(event: Impact) {
    const sample = this.buffers.get(event.voice satisfies WaterVoice)
    if (!this.enabled || !sample) return
    const voice = this.voices[this.cursor % this.voices.length]
    this.cursor += 1
    voice.local = event.point
    voice.place(this.world(event.point))
    voice.play(sample, { gain: -11 + 11 * event.energy, rate: event.rate * (0.976 + 0.012 * (this.cursor % 5)) })
  }
}
