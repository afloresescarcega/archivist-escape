// What can be seen outside. Nothing in the game explains these sights. The archivist only
// writes down what is there, and the player is left to work out where "there" is.
import { Chapter } from './archive'
import { dot, length, sub, V } from './math'

export type Subject = 'street' | 'twin' | 'kettle' | 'curtain' | 'shelf' | 'morning'

export interface Sighting {
  id: string
  chapter: Chapter
  subject: Subject
  at: V // Where to look, in the player's space.
  spread: number // How far off center still counts, in radians.
  line: string
}

// A point `distance` away, `degrees` to the right of straight ahead.
export const bearing = (degrees: number, distance: number, height: number): V => {
  const a = (degrees * Math.PI) / 180
  return [distance * Math.sin(a), height, -distance * Math.cos(a)]
}

// The other archive. It comes nearer with every crossing, and answers sooner.
export interface Twin {
  at: V
  degrees: number
  scale: number
  delay: number
  lit: boolean
}

const twin = (degrees: number, distance: number, height: number, scale: number, delay: number, lit = true): Twin => ({
  at: bearing(degrees, distance, height),
  degrees,
  scale,
  delay,
  lit,
})

export const TWINS: Partial<Record<Chapter, Twin>> = {
  [Chapter.scriptorium]: twin(-36, 36, 4.6, 0.55, 2.6),
  [Chapter.cistern]: twin(-30, 33, 4.2, 0.66, 1.9),
  [Chapter.meridian]: twin(-27.5, 30, 4, 0.8, 1.1),
  [Chapter.confluence]: twin(-26.5, 27, 3.8, 1, 0),
  [Chapter.table]: twin(-29, 27, 3.8, 1, 0, false),
}

export const STREET = { degrees: -27, distance: 23, top: 5.4 }
export const KETTLE = { degrees: 28.5, distance: 36, base: -1.9, scale: 4.9 }
// How far the night has been drawn back, in meters, directly behind the player.
export const CURTAIN: Partial<Record<Chapter, number>> = {
  [Chapter.meridian]: 1.7,
  [Chapter.confluence]: 4.4,
  [Chapter.table]: 8,
}
export const CURTAIN_DISTANCE = 42

// Where the handle meets the shoulder, clear of the lift basin's post.
const handle = bearing(KETTLE.degrees + 3.2, KETTLE.distance, KETTLE.base + 1.35 * KETTLE.scale)
// Behind the player: the hem of the night, then what shows as it opens.
const behind = (height: number): V => [0, height, CURTAIN_DISTANCE]

export const SIGHTINGS: Sighting[] = [
  {
    id: 'street',
    chapter: Chapter.scriptorium,
    subject: 'street',
    at: bearing(STREET.degrees, STREET.distance, 2.6),
    spread: 0.055,
    line: 'Forty windows lit. The same person paces behind every one, in step.',
  },
  {
    id: 'twin-far',
    chapter: Chapter.scriptorium,
    subject: 'twin',
    at: TWINS[Chapter.scriptorium]!.at,
    spread: 0.05,
    line: 'Another archive, across the water. Its light moves when mine does, a little late.',
  },
  {
    id: 'mountain',
    chapter: Chapter.cistern,
    subject: 'kettle',
    at: handle,
    spread: 0.11,
    line: 'All our weather comes off that mountain. I have never noted before that it has a handle.',
  },
  {
    id: 'twin-flood',
    chapter: Chapter.cistern,
    subject: 'twin',
    at: TWINS[Chapter.cistern]!.at,
    spread: 0.055,
    line: 'The other archive is closer than it was. When my water rises, so does theirs.',
  },
  {
    id: 'hem',
    chapter: Chapter.meridian,
    subject: 'curtain',
    at: behind(-0.9),
    spread: 0.06,
    line: 'There is daylight behind the night. The sky has a hem.',
  },
  {
    id: 'twin-glass',
    chapter: Chapter.meridian,
    subject: 'twin',
    at: TWINS[Chapter.meridian]!.at,
    spread: 0.06,
    line: 'A table, a lamp, a brass machine. The machine is holding up a reading glass.',
  },
  {
    id: 'gulls',
    chapter: Chapter.confluence,
    subject: 'curtain',
    at: behind(5.2),
    spread: 0.08,
    line: 'Gulls, on the far side of the night. Each one is wider than a street. They’re only gulls.',
  },
  {
    id: 'twin-near',
    chapter: Chapter.confluence,
    subject: 'twin',
    at: TWINS[Chapter.confluence]!.at,
    spread: 0.075,
    line: 'It isn’t late any more. When I look, it is already looking.',
  },
  {
    id: 'twin-dark',
    chapter: Chapter.table,
    subject: 'twin',
    at: TWINS[Chapter.table]!.at,
    spread: 0.075,
    line: 'The other archive is dark. It left its little door open.',
  },
  {
    id: 'washing',
    chapter: Chapter.table,
    subject: 'curtain',
    at: behind(1),
    spread: 0.09,
    line: 'It’s morning out there. Somebody has washing on the line.',
  },
  {
    id: 'morning',
    chapter: Chapter.escaped,
    subject: 'morning',
    at: [-1.6, -1.2, -34],
    spread: 0.15,
    line: 'Sea. Grass. A line of washing. Nothing has happened here.',
  },
  {
    id: 'kettle',
    chapter: Chapter.escaped,
    subject: 'kettle',
    at: [-9.2, 1.4, -6.4],
    spread: 0.2,
    line: 'The kettle is still warm.',
  },
  {
    id: 'shelf',
    chapter: Chapter.escaped,
    subject: 'shelf',
    at: [27, 9.6, -31],
    spread: 0.3,
    line: 'Six more archives, on the shelf. No lamps lit. Every little door is open.',
  },
]

export const sightingsIn = (chapter: Chapter) => SIGHTINGS.filter((s) => s.chapter === chapter)

// Keeps the archivist's log of the outside.
export class Vigil {
  static readonly dwell = 1.1
  seen: string[] = []
  private subject: string | null = null
  private held = 0

  static fromJSON(data: unknown): Vigil {
    const vigil = new Vigil()
    if (Array.isArray(data)) vigil.seen = SIGHTINGS.map((s) => s.id).filter((id) => data.includes(id))
    return vigil
  }

  toJSON() {
    return this.seen
  }

  knows(id: string) {
    return this.seen.includes(id)
  }

  count(chapter: Chapter) {
    return sightingsIn(chapter).filter((s) => this.knows(s.id)).length
  }

  // The sight centered in the glass, if there is one.
  static under(chapter: Chapter, eye: V, direction: V): Sighting | null {
    let best: Sighting | null = null
    let nearest = Infinity
    for (const s of sightingsIn(chapter)) {
      const to = sub(s.at, eye)
      const cosine = dot(to, direction) / (length(to) * length(direction))
      const off = Math.acos(Math.min(1, Math.max(-1, cosine)))
      if (off > s.spread || off >= nearest) continue
      best = s
      nearest = off
    }
    return best
  }

  // Holding the glass steady on something writes it down. Returns it once per look.
  study(chapter: Chapter, eye: V, direction: V, dt: number): Sighting | null {
    const sight = Vigil.under(chapter, eye, direction)
    if (sight?.id !== this.subject) {
      this.subject = sight?.id ?? null
      this.held = 0
    }
    if (!sight) return null
    const before = this.held
    this.held += dt
    if (before >= Vigil.dwell || this.held < Vigil.dwell) return null
    if (!this.knows(sight.id)) this.seen.push(sight.id)
    return sight
  }

  lower() {
    this.subject = null
    this.held = 0
  }

  // A nudge toward the windows, for a player who keeps listening.
  whisper(chapter: Chapter): string {
    const next = sightingsIn(chapter).find((s) => !this.knows(s.id))
    if (!next) return ''
    switch (next.subject) {
      case 'street':
        return 'Take the reading glass to the window on your left. Count the people. Then count them again.'
      case 'twin':
        return chapter === Chapter.table
          ? 'There was always a light across the water, on your left. Look for it now.'
          : 'Pick something up, and watch the light across the water on your left.'
      case 'kettle':
        return 'You’ve never looked hard at that mountain on your right. Use the reading glass.'
      default:
        return 'There’s daylight on the floor. It has to come from somewhere. Turn around.'
    }
  }
}

// What the twin saw you do, played back after its delay.
export interface Moment {
  t: number
  at: V
  scale: number
  glass: boolean
  water: boolean
}

export class Echo {
  private trail: Moment[] = []
  constructor(readonly delay: number) {}

  record(moment: Moment) {
    this.trail.push(moment)
    // Keep one moment older than the delay so there is always something to replay.
    while (this.trail.length > 1 && this.trail[1].t <= moment.t - this.delay) this.trail.shift()
  }

  replay(): Moment | null {
    return this.trail[0] ?? null
  }
}
