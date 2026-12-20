// Spatial audio with Web Audio, ported from the Soundscape in Session.swift and WaterAudio.swift.
// Positions are given in the stage anchor's space and converted to world space on playback.
import * as THREE from 'three'
import { Archive, Cue, CUES } from './engine/archive'
import { Impact, WATER_VOICES, WaterVoice } from './engine/fluid'
import { Layout, PassageClock } from './engine/handling'
import { add, mul, TAU, UP, V } from './engine/math'
import { asset } from './world/palette'

const db = (gain: number) => Math.pow(10, gain / 20)

class Emitter {
  readonly panner: PannerNode
  readonly gain: GainNode
  private source: AudioBufferSourceNode | null = null
  local: V = [0, 0, -1]

  constructor(
    private context: AudioContext,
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
  private master: GainNode
  private buffers = new Map<string, AudioBuffer>()
  private cues = new Map<Cue, Emitter>()
  private voices: Emitter[] = []
  private pools: Emitter[] = []
  private cursor = 0
  private music: AudioBufferSourceNode | null = null
  private musicGain: GainNode
  private enabled = false
  private flooded = false
  private inverted = false
  private loading: Promise<void> | null = null
  anchor: THREE.Object3D | null = null

  constructor() {
    this.context = new AudioContext({ latencyHint: 'interactive' })
    this.master = new GainNode(this.context, { gain: 1 })
    this.master.connect(this.context.destination)
    this.musicGain = new GainNode(this.context, { gain: 0.65 })
    this.musicGain.connect(this.master)
    for (const cue of CUES) this.cues.set(cue, new Emitter(this.context, this.master))
    this.voices = Array.from({ length: 6 }, () => new Emitter(this.context, this.master, -3))
    this.pools = [new Emitter(this.context, this.master, -3), new Emitter(this.context, this.master, -3)]
  }

  // Loads every sample once. Missing files are skipped, as on visionOS.
  load(): Promise<void> {
    this.loading ??= (async () => {
      const names = [...CUES, ...WATER_VOICES, 'Drift']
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
      this.updateMusic()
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
    }
    this.updateMusic()
    this.updateBed()
  }

  private updateMusic() {
    const drift = this.buffers.get('Drift')
    if (this.enabled && drift && !this.music) {
      this.music = new AudioBufferSourceNode(this.context, { buffer: drift, loop: true })
      this.music.connect(this.musicGain)
      this.music.start()
    } else if (!this.enabled && this.music) {
      this.music.stop()
      this.music = null
    }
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
    if (listener.positionX) {
      listener.positionX.setValueAtTime(position.x, t)
      listener.positionY.setValueAtTime(position.y, t)
      listener.positionZ.setValueAtTime(position.z, t)
      listener.forwardX.setValueAtTime(forward.x, t)
      listener.forwardY.setValueAtTime(forward.y, t)
      listener.forwardZ.setValueAtTime(forward.z, t)
      listener.upX.setValueAtTime(up.x, t)
      listener.upY.setValueAtTime(up.y, t)
      listener.upZ.setValueAtTime(up.z, t)
    } else {
      listener.setPosition(position.x, position.y, position.z)
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z)
    }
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
