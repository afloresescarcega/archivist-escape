// Ported from the Session in Game/Session.swift. Progress saves in localStorage.
import { Soundscape } from './audio'
import { Archive, Chapter, Command, Cue, Measure } from './engine/archive'
import { Beat, Choir, pitch } from './engine/choir'
import { impact, Impact } from './engine/fluid'
import { Layout, PassageClock } from './engine/handling'
import { mul, V } from './engine/math'

export type Sheet =
  | { kind: 'record'; index: number }
  | { kind: 'manifest' | 'hint' | 'settings' | 'reset' | 'farewell' }

const SAVE = 'lastIndex.passage.v1'
const CHOIR = 'lastIndex.choir.v1'
const AUDIO = 'lastIndex.audio'
const STILL = 'lastIndex.still'

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export class Session {
  game = new Archive()
  choir = new Choir()
  private lastRing = 0
  started = false
  transferring = false
  crossing = false
  notice = ''
  private _sheet: Sheet | null = null
  immersed = false
  recenter = 0
  private _sound: boolean
  private _still: boolean
  version = 0
  readonly soundscape = new Soundscape()
  private noticeTimer?: ReturnType<typeof setTimeout>
  private transferTimer?: ReturnType<typeof setTimeout>
  private readonly listeners = new Set<() => void>()
  onLeave?: () => void

  constructor() {
    const store = storage()
    this._sound = store?.getItem(AUDIO) !== 'false'
    this._still = store?.getItem(STILL) === 'true'
    try {
      const data = store?.getItem(SAVE)
      const restored = data ? Archive.fromJSON(JSON.parse(data)) : null
      if (restored) {
        this.game = restored
        this.started = true
      }
    } catch {
      // A damaged save starts a new passage.
    }
    try {
      this.choir = Choir.fromJSON(JSON.parse(store?.getItem(CHOIR) ?? '[]'))
    } catch {
      // The residents can be met again.
    }
    this.choir.notice(this.game)
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  changed() {
    this.version += 1
    for (const l of this.listeners) l()
  }

  get busy() {
    return this.transferring || this.crossing
  }

  get sheet() {
    return this._sheet
  }
  set sheet(value: Sheet | null) {
    this._sheet = value
    this.changed()
  }

  get sound() {
    return this._sound
  }
  set sound(value: boolean) {
    this._sound = value
    storage()?.setItem(AUDIO, String(value))
    this.soundscape.setPlaying(value)
    this.changed()
  }

  get still() {
    return this._still
  }
  set still(value: boolean) {
    this._still = value
    storage()?.setItem(STILL, String(value))
    this.changed()
  }

  get latest() {
    return this.game.availableFragments - 1
  }
  get unread() {
    return this.game.readFragments.size < this.game.availableFragments
  }

  splash(event: Impact) {
    if (this.sound) this.soundscape.splash(event)
  }

  openJournal() {
    if (this.busy) return
    let next = this.latest
    for (let i = 0; i <= this.latest; i++) {
      if (!this.game.readFragments.has(i)) {
        next = i
        break
      }
    }
    this.showLog(next)
  }

  inspectCrystal() {
    if (this.busy) return
    this.sheet = { kind: 'manifest' }
    if (this.sound) this.soundscape.play('tick', Layout.carrier)
  }

  music(active: boolean) {
    this.soundscape.setPlaying(active && this.sound)
  }

  begin(newGame: boolean) {
    if (newGame) {
      // Whoever came all the way round with you is still here when you start again.
      if (this.game.chapter !== Chapter.escaped) this.choir = new Choir()
      this.game = new Archive()
    }
    this.choir.enter()
    this.choir.notice(this.game)
    this.soundscape.sync(this.game)
    this.started = true
    this._sheet = null
    this.notice = ''
    this.save()
    if (this.sound) this.soundscape.play('passage')
    this.changed()
  }

  leave() {
    clearTimeout(this.transferTimer)
    clearTimeout(this.noticeTimer)
    this.transferring = false
    this.crossing = false
    this.notice = ''
    this._sheet = null
    this.immersed = false
    this.changed()
  }

  // Wipes the saved chamber and fragments, for Start over on the title page.
  reset() {
    this.game = new Archive()
    this.choir = new Choir()
    this.started = false
    storage()?.removeItem(SAVE)
    storage()?.removeItem(CHOIR)
    this.changed()
  }

  showLog(index: number) {
    if (index < 0 || index > this.latest) return
    this.game.read(index)
    this._sheet = { kind: 'record', index }
    this.save()
    if (this.sound) this.soundscape.play('tick')
    this.changed()
  }

  act(command: Command) {
    if (this.busy || this._sheet) return
    const response = this.game.play(command)
    this.soundscape.sync(this.game)
    if (command.kind === 'cross' && response.cue === 'passage') this.choir.enter()
    this.choir.notice(this.game)
    if (command.kind === 'cross' && response.cue === 'passage') {
      this.crossing = true
    } else if (response.cue === 'water') {
      this.splash(impact(Layout.socket('middle'), this.game.flooded ? 'sluice' : 'ebb', 1))
    } else if (this.sound) {
      this.soundscape.play(response.cue, this.source(response.cue))
    }
    if (response.cue !== 'blocked') this.save()
    clearTimeout(this.noticeTimer)
    this.notice = response.text
    if (this.notice) {
      this.noticeTimer = setTimeout(() => {
        this.notice = ''
        this.changed()
      }, 3400)
    }
    if (response.cue === 'transfer') {
      this.transferring = true
      this.transferTimer = setTimeout(
        () => {
          this.transferring = false
          this.showLog(this.latest)
        },
        this.still ? 500 : 2300,
      )
    }
    this.changed()
  }

  // Greets a light. Returns true the first time, when the resident introduces themselves.
  greet(id: number, at: V): boolean {
    const first = this.choir.meet(id, this.game.chapter)
    if (this.sound) this.soundscape.hum(pitch(id), at, first ? 1.3 : 1)
    if (!first) return false
    this.save()
    this.changed()
    return true
  }

  // Rings the held object. Returns the song the room answers with, or null if it's still ringing.
  ring(at: V, place: (id: number) => V | null): Beat[] | null {
    const now = performance.now()
    if (this.busy || this._sheet || now - this.lastRing < 320) return null
    this.lastRing = now
    const { chapter, measure, inverted } = this.game
    this.choir.notice(this.game, true)
    if (this.sound) this.soundscape.strike([587.33, 293.66, 146.83][measure], at, [0.45, 0.6, 0.85][measure], inverted)
    const beats = this.sing(this.choir.song(chapter, measure, inverted), place)
    this.changed()
    return beats
  }

  // Past the last room there's nothing to ring. The voices answer the roll call.
  rollCall(place: (id: number) => V | null): Beat[] {
    return this.sing(this.choir.song(this.game.chapter, Measure.trueSize, false), place)
  }

  private sing(beats: Beat[], place: (id: number) => V | null): Beat[] {
    const notes = beats.flatMap(({ id, delay, octave }) => {
      const at = place(id)
      return at ? [{ frequency: pitch(id) * octave, at, delay }] : []
    })
    if (this.sound) this.soundscape.chorus(notes)
    return beats
  }

  // A thrown object striking the edge of the fold.
  rebound(at: V, speed: number) {
    if (this.sound) this.soundscape.strike([880, 440, 220][this.game.measure], at, Math.min(0.4, 0.13 * speed), this.game.inverted)
  }

  // A resident nobody has met yet, humming so the player can find them by ear.
  beacon(id: number, at: V) {
    if (this.sound) this.soundscape.hum(pitch(id), at, 0.38)
  }

  travel(before: PassageClock, now: PassageClock) {
    if (this.sound && now.seconds > before.seconds) this.soundscape.travel(before, now)
  }

  arrive() {
    this.crossing = false
    if (this.game.chapter === Chapter.escaped) this._sheet = { kind: 'farewell' }
    this.changed()
  }

  private source(cue: Cue): V {
    switch (cue) {
      case 'lift':
      case 'socket':
      case 'tick':
        return Layout.position(this.game)
      case 'water':
        return Layout.socket('middle')
      case 'gravity':
        return [0.58, this.game.inverted ? 0.98 : -0.66, -1.21]
      case 'blocked':
        return [0, -0.39, -1.02]
      default:
        return mul(Layout.arch, 0.5)
    }
  }

  scale(delta: number) {
    if (this.game.chapter === Chapter.table) {
      this.act({ kind: delta < 0 ? 'shrink' : 'grow' })
    } else {
      const size = this.game.measure + delta
      if (size >= Measure.small && size <= Measure.large) this.act({ kind: 'resize', size })
    }
  }

  private save() {
    try {
      storage()?.setItem(SAVE, JSON.stringify(this.game))
      storage()?.setItem(CHOIR, JSON.stringify(this.choir))
    } catch {
      // Storage can be full or disabled. Play continues.
    }
  }
}
