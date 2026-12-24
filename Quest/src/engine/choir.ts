// The choir: residents of Pelagos who linger in the rooms as lights. The puzzle's own
// verbs coax them out, and ringing the artifact makes the ones you have met sing back.
import { Archive, Chapter, isRoom, Measure } from './archive'
import { V } from './math'

export type Coax = 'always' | 'small' | 'large' | 'flooded' | 'upright' | 'inverted' | 'storm' | 'rung'

export interface Resident {
  id: number
  chapter: Chapter
  name: string
  trade: string
  line: string
  coax: Coax
  home: V
}

type Entry = [name: string, trade: string, coax: Coax, home: V, line: string]

// Homes ring the player, so meeting everyone means looking around.
const ROLL: Record<number, Entry[]> = {
  [Chapter.scriptorium]: [
    ['Oren Quill', 'Sign painter', 'always', [0.62, 0.3, -1.75], 'I painted every street name twice. Once for the street, once for whoever got lost.'],
    ['Bettany Marsh', 'School bell', 'always', [-1.9, 0.42, -0.9], 'I rang it early on Fridays. Nobody ever told.'],
    ['Ansel Roe', 'Locksmith', 'small', [1.75, 0.1, -0.95], 'You went small. I like a person who tries the keyhole.'],
    ['Dov Pell', 'Stage carpenter', 'large', [-1.25, 0.85, -1.9], 'Look at the size of it! I built a moon that big once. It squeaked.'],
    ['Marguerite Osei', 'Seamstress', 'always', [1.1, 0.7, 1.7], 'You turned around. Most people only look at the desk.'],
    ['Little Finn', 'Aged six', 'rung', [-0.7, 0.05, 1.6], 'Do it again! Do the ringing again!'],
  ],
  [Chapter.cistern]: [
    ['Kesh Sol', 'Intake crew', 'always', [-0.72, 0.68, -1.85], 'The wheel skips a tooth when I’m on it. My sister says she can always tell.'],
    ['Ruth Amadi', 'Swimming teacher', 'flooded', [1.7, -0.12, -1.1], 'There it is. Float first. Everything else comes after.'],
    ['Ivo Tarn', 'Eel seller', 'flooded', [-1.75, -0.12, -0.5], 'Finally, some water. I was starting to look foolish.'],
    ['Pia Lund', 'Tuba, second chair', 'large', [1.45, 0.8, -1.75], 'Now that’s a low note. I felt that in a coat I don’t have.'],
    ['Sam Okoro', 'Plumber', 'always', [-1.0, 0.6, 1.75], 'Everyone thanks the water. Nobody thanks the pipe.'],
    ['Vesna Crowe', 'Bell founder', 'rung', [0.9, 0.12, 1.55], 'That’s one of mine. I left a thumbprint inside the rim.'],
  ],
  [Chapter.meridian]: [
    ['Halima Noor', 'Switchboard', 'always', [0.7, 0.85, -1.8], 'Hold the line, please. I’ve been saying that for eleven days.'],
    ['Jonah Vale', 'Roofer', 'upright', [-1.75, -0.05, -1.0], 'Down is down again. You don’t know how long I’ve been holding this gutter.'],
    ['Edda Finch', 'Trapeze', 'inverted', [1.55, 0.95, -1.1], 'Up here, falling is just a slow way of leaving.'],
    ['Corin Ash', 'Watch repair', 'small', [-1.35, 0.7, -1.75], 'Small enough for my bench. Mind the spring, it bites.'],
    ['Teo Marsh', 'Alto', 'always', [1.35, 0.35, 1.6], 'I held my note after the relay went quiet. It seemed rude to stop.'],
    ['Ida Brandt', 'Choir desk', 'rung', [-1.1, 0.15, 1.6], 'Any note will do, I said. That was a very good one.'],
  ],
  [Chapter.confluence]: [
    ['Bram Ostrander', 'Ferry pilot', 'always', [-0.72, 0.95, -1.8], 'She’ll fit in your palm now. She still pulls to the left.'],
    ['Lucia Venn', 'Kettle owner', 'flooded', [1.75, -0.1, -1.0], 'I saw the water rise and I thought: tea.'],
    ['Nour Haddad', 'Kite maker', 'inverted', [-1.55, 0.9, -1.15], 'No string! Look, no string at all!'],
    ['Gus Pereira', 'Lighthouse', 'storm', [1.3, 0.85, -1.8], 'Sea on the ceiling. I knew it. I wrote that in the log in spring.'],
    ['Wren Adeyemi', 'Lamplighter', 'large', [1.2, 0.5, 1.65], 'You turned it up. Somebody across the water will see that.'],
    ['Abel Thorne', 'Last on the list', 'rung', [-1.0, 0.1, 1.6], 'I heard you from the pier. Is there room for one more?'],
  ],
}

export const RESIDENTS: Resident[] = Object.entries(ROLL).flatMap(([chapter, entries]) =>
  entries.map(([name, trade, coax, home, line], i) => ({ id: +chapter * 6 + i, chapter: +chapter, name, trade, coax, home, line })),
)

export const residentsOf = (chapter: Chapter) => RESIDENTS.filter((r) => r.chapter === chapter)

// D major pentatonic, the key of the score. Any order the player finds is a tune.
const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33]
export const pitch = (id: number) => SCALE[id % 6]

export function coaxed(kind: Coax, game: Archive): boolean {
  const held = game.site === 'hand'
  switch (kind) {
    case 'always':
      return true
    case 'small':
      return held && game.measure === Measure.small
    case 'large':
      return held && game.measure === Measure.large
    case 'flooded':
      return game.flooded
    case 'upright':
      return !game.inverted
    case 'inverted':
      return game.inverted
    case 'storm':
      return game.flooded && game.inverted
    case 'rung':
      return false // Only a ring brings these out.
  }
}

const WHISPERS: Record<Coax, string> = {
  always: 'Someone is already here.',
  small: 'Someone is waiting for a smaller thing in your hand.',
  large: 'Someone is waiting for a larger thing in your hand.',
  flooded: 'Someone is waiting for high water.',
  upright: 'Someone is waiting for the floor to be the floor.',
  inverted: 'Someone is waiting for the ceiling.',
  storm: 'Someone is waiting for the sea to hang overhead.',
  rung: 'Someone would come if you rang. Tap or shake what you’re holding.',
}

// Where a resident waits, for someone facing the table.
export function whereabouts(r: Resident): string {
  const angle = (Math.atan2(r.home[0], -r.home[2]) * 180) / Math.PI
  const side = angle < 0 ? 'left' : 'right'
  if (Math.abs(angle) < 30) return `ahead, to the ${side}`
  return Math.abs(angle) < 115 ? `to your ${side}` : `behind you, to the ${side}`
}

export interface Beat {
  id: number
  delay: number
  octave: number
}

export class Choir {
  // Kept in the order the player met them. That order is their song.
  met: number[] = []
  private out = new Set<number>()

  static fromJSON(data: unknown): Choir {
    const choir = new Choir()
    if (Array.isArray(data)) {
      choir.met = [...new Set(data)].filter((n) => Number.isInteger(n) && n >= 0 && n < RESIDENTS.length)
    }
    return choir
  }

  toJSON() {
    return this.met
  }

  knows(id: number) {
    return this.met.includes(id)
  }

  count(chapter: Chapter) {
    return this.met.filter((id) => RESIDENTS[id].chapter === chapter).length
  }

  get complete() {
    return this.met.length === RESIDENTS.length
  }

  enter() {
    this.out.clear()
  }

  // Residents who have shown themselves stay until the player leaves the room. Once life
  // support is on, everyone comes out, so nobody can be missed for good.
  notice(game: Archive, rung = false) {
    for (const r of residentsOf(game.chapter)) {
      if (game.solved || game.sealed || coaxed(r.coax, game) || (rung && r.coax === 'rung')) this.out.add(r.id)
    }
  }

  // The lights in view. Past the last room, everyone you met has come along.
  present(chapter: Chapter): number[] {
    if (!isRoom(chapter)) return this.met.slice()
    return residentsOf(chapter)
      .filter((r) => this.out.has(r.id) || this.knows(r.id))
      .map((r) => r.id)
  }

  meet(id: number, chapter: Chapter): boolean {
    if (this.knows(id) || !this.present(chapter).includes(id)) return false
    this.met.push(id)
    return true
  }

  // Scale sets the octave and tempo. Upside down, the song runs backwards.
  song(chapter: Chapter, measure: Measure, inverted: boolean): Beat[] {
    const singers = isRoom(chapter) ? this.met.filter((id) => RESIDENTS[id].chapter === chapter) : this.met.slice()
    if (inverted) singers.reverse()
    const beat = [0.19, 0.3, 0.46][measure]
    const octave = [2, 1, 0.5][measure]
    const beats = singers.map((id, i) => ({ id, delay: 0.35 + i * beat, octave }))
    // A full room resolves on a chord.
    if (isRoom(chapter) && singers.length === 6) {
      const end = 0.35 + 6.6 * beat
      for (const id of singers) if ([0, 2, 3, 5].includes(id % 6)) beats.push({ id, delay: end, octave })
    }
    return beats
  }

  whisper(game: Archive): string {
    if (!isRoom(game.chapter)) return ''
    const missing = residentsOf(game.chapter).filter((r) => !this.knows(r.id))
    if (missing.length === 0) return 'Everyone here has been heard. Ring, and they’ll sing.'
    const waiting = missing.find((r) => this.out.has(r.id))
    if (waiting) return `${WHISPERS.always} Face the table, then look ${whereabouts(waiting)}.`
    return WHISPERS[missing[0].coax]
  }

  // The plaque's running count. Once everyone is out, it also says where to look.
  tally(game: Archive): string {
    if (!isRoom(game.chapter)) return ''
    const everyone = residentsOf(game.chapter)
    const missing = everyone.filter((r) => !this.knows(r.id))
    const count = `${everyone.length - missing.length} / ${everyone.length} voices`
    if (missing.length === 0 || !(game.solved || game.sealed)) return count
    return `${count}. Look ${whereabouts(missing[0])}.`
  }

  get answer(): string {
    const n = this.met.length
    if (n === 0) return ''
    if (this.complete) return 'Twenty-four voices answer. Not one of them is yours.'
    return n === 1 ? 'One voice answers.' : `${n} voices answer.`
  }
}
