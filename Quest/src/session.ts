// Ported from the Session in Game/Session.swift. Progress saves in localStorage.
import { Soundscape } from './audio'
import { Archive, Chapter, CHARGE, Command, Cue, Measure, murmur } from './engine/archive'
import { Beat, Choir, pitch } from './engine/choir'
import { Valve } from './engine/hands'
import { impact, Impact } from './engine/fluid'
import { Layout, PassageClock } from './engine/handling'
import { length, mul, V } from './engine/math'
import { arrange } from './engine/score'
import { Sighting, TWINS, Vigil } from './engine/vigil'

export type Sheet =
  | { kind: 'record'; index: number }
  | { kind: 'manifest' | 'settings' | 'reset' | 'farewell' }

const SAVE = 'lastIndex.passage.v1'
const CHOIR = 'lastIndex.choir.v1'
const VIGIL = 'lastIndex.vigil.v1'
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
  vigil = new Vigil()
  valve = new Valve()
  private page = 0
  private lastRing = 0
  private charge = CHARGE
  private nextTick = 0
  private asked = { key: '', depth: 0 }
  started = false
  private seated = false // In a room, rather than on the title page.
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
    try {
      this.vigil = Vigil.fromJSON(JSON.parse(store?.getItem(VIGIL) ?? '[]'))
    } catch {
      // The windows are still there to look out of.
    }
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  changed() {
    this.version += 1
    this.score()
    for (const l of this.listeners) l()
  }

  private score() {
    const reading = this._sheet != null && this._sheet.kind !== 'farewell'
    this.soundscape.music.follow(arrange(this.game, this.seated, reading))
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
    // Once they're all read, the book turns its own pages.
    let next = this.page < this.latest ? this.page + 1 : 0
    for (let i = 0; i <= this.latest; i++) {
      if (!this.game.readFragments.has(i)) {
        next = i
        break
      }
    }
    this.showLog(next)
  }

  // Puts away the open page. After the last room, the farewell waits underneath.
  dismiss() {
    if (this._sheet?.kind === 'farewell') return
    this.sheet = this.game.chapter === Chapter.escaped ? { kind: 'farewell' } : null
    if (this.sound) this.soundscape.play('tick')
  }

  inspectCrystal() {
    if (this.busy) return
    this.sheet = { kind: 'manifest' }
    if (this.sound) this.soundscape.play('tick', Layout.carrier)
  }

  music(active: boolean) {
    this.score()
    this.soundscape.setPlaying(active && this.sound)
  }

  begin(newGame: boolean) {
    if (newGame) {
      // Whoever came all the way round with you is still here when you start again.
      if (this.game.chapter !== Chapter.escaped) {
        this.choir = new Choir()
        this.vigil = new Vigil()
      }
      this.game = new Archive()
    }
    this.choir.enter()
    this.choir.notice(this.game)
    this.soundscape.sync(this.game)
    this.started = true
    this.seated = true
    this._sheet = null
    this.notice = ''
    this.valve = new Valve()
    this.charge = CHARGE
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
    this.seated = false
    this.changed()
  }

  // Wipes the saved chamber and fragments, for Start over on the title page.
  reset() {
    this.game = new Archive()
    this.choir = new Choir()
    this.vigil = new Vigil()
    this.started = false
    storage()?.removeItem(SAVE)
    storage()?.removeItem(CHOIR)
    storage()?.removeItem(VIGIL)
    this.changed()
  }

  showLog(index: number) {
    if (index < 0 || index > this.latest) return
    this.game.read(index)
    this.page = index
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
    if (response.cue === 'passage') this.valve = new Valve()
    this.announce(response.text)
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

  // Shows a line on the plaque for a few seconds.
  say(text: string) {
    this.announce(text)
    this.changed()
  }

  private announce(text: string) {
    clearTimeout(this.noticeTimer)
    this.notice = text
    if (!text) return
    this.noticeTimer = setTimeout(() => {
      this.notice = ''
      this.changed()
    }, 3400)
  }

  // Runs the spring or the roof lock down. The ticking hurries as time gets short.
  unwind(dt: number) {
    if (this.busy || this._sheet) return
    if (!this.game.draining) {
      this.charge = CHARGE
      this.nextTick = 0
      return
    }
    this.charge -= dt
    this.nextTick -= dt
    if (this.nextTick <= 0) {
      this.nextTick = 0.2 + 0.8 * Math.max(0, this.charge / CHARGE)
      this.click([0, -0.25, -1.9], 1 - this.charge / CHARGE)
    }
    if (this.charge > 0) return
    this.charge = CHARGE
    this.act({ kind: 'lapse' })
  }

  // What a voice at the player's ear says. Asking again in the same spot says more.
  overhear(): string {
    const key = this.game.key()
    this.asked = { key, depth: key === this.asked.key ? this.asked.depth + 1 : 0 }
    const { depth } = this.asked
    const turn = depth % 4
    if (turn === 2) return this.choir.whisper(this.game) || murmur(this.game, turn)
    if (turn === 3) return this.vigil.whisper(this.game.chapter) || murmur(this.game, turn)
    return murmur(this.game, turn)
  }

  // Studies whatever the reading glass is centered on. Returns it when it goes in the log.
  study(eye: V, direction: V, dt: number): Sighting | null {
    const known = this.vigil.seen.length
    const sight = this.vigil.study(this.game.chapter, eye, direction, dt)
    if (!sight) return null
    if (this.vigil.seen.length > known) {
      this.save()
      if (this.sound) this.soundscape.strike(880, mul(direction, 1.2), 0.22)
    }
    this.changed()
    return sight
  }

  // The other archive rings back, an octave down, from across the water.
  private answer(frequency: number) {
    const twin = TWINS[this.game.chapter]
    if (!twin?.lit || !this.sound) return
    this.soundscape.strike(frequency / 2, mul(twin.at, 5 / length(twin.at)), 0.3, this.game.inverted, twin.delay + 0.35)
  }

  gull(at: V, level: number) {
    if (this.sound) this.soundscape.gull(at, level)
  }

  // Closes the story once the player has had time to look around.
  farewell() {
    if (this.game.chapter === Chapter.escaped && !this.busy) this.sheet = { kind: 'farewell' }
  }

  // One tooth of a wheel or one tick of a spring. Higher and sharper as `strain` nears 1.
  click(at: V, strain = 0) {
    if (this.sound) this.soundscape.click(at, strain)
  }

  thunk(at: V, frequency: number) {
    if (this.sound) this.soundscape.strike(frequency, at, 0.35)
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
    const heard = this.game.rung.length
    const heldOut = !this.game.tuned
    const response = this.game.play({ kind: 'ring' })
    if (response.text) this.announce(response.text)
    if (heldOut && this.game.tuned && this.sound) this.soundscape.play('socket', Layout.socket('receiver'))
    if (heldOut && (this.game.tuned || this.game.rung.length !== heard)) this.save()
    const note = [587.33, 293.66, 146.83][measure]
    if (this.sound) this.soundscape.strike(note, at, [0.45, 0.6, 0.85][measure], inverted)
    this.answer(note)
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
      storage()?.setItem(VIGIL, JSON.stringify(this.vigil))
    } catch {
      // Storage can be full or disabled. Play continues.
    }
  }
}
