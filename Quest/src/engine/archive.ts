// Puzzle rules, ported from Game/Engine/Archive.swift.

export enum Chapter {
  scriptorium = 0,
  cistern = 1,
  meridian = 2,
  confluence = 3,
  table = 4,
  escaped = 5,
}

export const CHAPTERS = [
  Chapter.scriptorium,
  Chapter.cistern,
  Chapter.meridian,
  Chapter.confluence,
  Chapter.table,
  Chapter.escaped,
]

export const chapterInfo = {
  title: (c: Chapter) =>
    [
      'The Scriptorium',
      'The Cistern',
      'The Meridian',
      'The Confluence',
      'The Starting Table',
      'Beyond the Index',
    ][c],
  artifact: (c: Chapter) =>
    ['Index prism', 'Tide bell', 'Plumb weight', 'Ferry lantern', 'Archivist', 'Archivist'][c],
  archive: (c: Chapter) => ['Names', 'Watersheds', 'Voices', 'Passage', 'Pelagos', 'Pelagos'][c],
  middle: (c: Chapter) => (c === Chapter.meridian ? 'Pressure plate' : 'Drain'),
  receiver: (c: Chapter) => ['Needle eye', 'Lift basin', 'Bell cage', 'Roof lock', 'Exit', 'Exit'][c],
}

export const usesWater = (c: Chapter) => c === Chapter.cistern || c === Chapter.confluence
export const usesGravity = (c: Chapter) => c === Chapter.meridian || c === Chapter.confluence
export const isRoom = (c: Chapter) => c < Chapter.table

export enum Measure {
  small = 0,
  trueSize = 1,
  large = 2,
}

export const reflected = (m: Measure) => (2 - m) as Measure
export const measureLabel = (m: Measure) => ['¼×', '1×', '4×'][m]
export const factor = (m: Measure) => [0.47, 1, 1.65][m]

// Some locks listen. Ring the object at these scales, in order, to open them.
export const phrase = (c: Chapter): Measure[] => {
  switch (c) {
    case Chapter.scriptorium:
      return [Measure.large, Measure.small, Measure.trueSize]
    case Chapter.meridian:
      return [Measure.trueSize, Measure.small, Measure.large, Measure.small]
    case Chapter.confluence:
      return [Measure.small, Measure.large, Measure.trueSize, Measure.large]
    default:
      return []
  }
}

// How long a wound spring or a charged lock holds, in seconds.
export const CHARGE = 40

export type Site = 'cradle' | 'hand' | 'middle' | 'receiver'

export type Command =
  | { kind: 'tap'; site: Site }
  | { kind: 'resize'; size: Measure }
  | { kind: 'water' | 'gravity' | 'serialize' | 'cross' | 'shrink' | 'grow' | 'restart' | 'ring' | 'lapse' }

export const tap = (site: Site): Command => ({ kind: 'tap', site })
export const resize = (size: Measure): Command => ({ kind: 'resize', size })
export const simple = (kind: 'water' | 'gravity' | 'serialize' | 'cross' | 'shrink' | 'grow' | 'restart' | 'ring' | 'lapse'): Command => ({
  kind,
})

export type Cue =
  | 'lift'
  | 'tick'
  | 'socket'
  | 'water'
  | 'gravity'
  | 'transfer'
  | 'passage'
  | 'blocked'
  | 'unfold'
  | 'slipstream'
  | 'arrival'

export const CUES: Cue[] = [
  'lift',
  'tick',
  'socket',
  'water',
  'gravity',
  'transfer',
  'passage',
  'blocked',
  'unfold',
  'slipstream',
  'arrival',
]

export interface Response {
  cue: Cue
  text: string
}

const respond = (cue: Cue, text = ''): Response => ({ cue, text })

export interface ArchiveData {
  chapter: Chapter
  site: Site
  measure: Measure
  flooded: boolean
  inverted: boolean
  primed: boolean
  sealed: boolean
  bodyStep: number
  readFragments: number[]
  rung: Measure[]
  tuned: boolean
}

export class Archive {
  chapter: Chapter
  site: Site = 'cradle'
  measure: Measure = Measure.trueSize
  flooded = false
  inverted = false
  primed = false
  sealed = false
  bodyStep = 0
  readFragments = new Set<number>()
  rung: Measure[] = [] // The notes the lock has accepted so far.
  tuned = false

  constructor(chapter: Chapter = Chapter.scriptorium) {
    this.chapter = chapter
    this.tuned = phrase(chapter).length === 0
    this.inverted = chapter === Chapter.meridian
  }

  clone(): Archive {
    const a = new Archive(this.chapter)
    Object.assign(a, this.toJSON(), { readFragments: new Set(this.readFragments) })
    return a
  }

  toJSON(): ArchiveData {
    return {
      chapter: this.chapter,
      site: this.site,
      measure: this.measure,
      flooded: this.flooded,
      inverted: this.inverted,
      primed: this.primed,
      sealed: this.sealed,
      bodyStep: this.bodyStep,
      readFragments: [...this.readFragments].sort((a, b) => a - b),
      rung: this.rung.slice(),
      tuned: this.tuned,
    }
  }

  static fromJSON(data: ArchiveData): Archive | null {
    if (typeof data !== 'object' || data == null) return null
    const validChapter =
      Number.isInteger(data.chapter) && data.chapter >= Chapter.scriptorium && data.chapter <= Chapter.escaped
    if (!validChapter || ![0, 1, 2].includes(data.measure) || ![0, 1, 2].includes(data.bodyStep)) {
      return null
    }
    if (!['cradle', 'hand', 'middle', 'receiver'].includes(data.site)) return null
    const a = new Archive(data.chapter)
    a.site = data.site
    a.measure = data.measure
    a.flooded = !!data.flooded
    a.inverted = !!data.inverted
    a.primed = !!data.primed
    a.sealed = !!data.sealed
    a.bodyStep = data.bodyStep
    a.readFragments = new Set((data.readFragments ?? []).filter((n) => Number.isInteger(n)))
    // Saves from before the locks learned to listen have neither field.
    a.tuned ||= !!data.tuned
    if (!a.tuned && Array.isArray(data.rung)) {
      const expected = a.expected
      if (data.rung.length < expected.length && data.rung.every((m, i) => m === expected[i])) a.rung = data.rung.slice()
    }
    return a
  }

  // Compares puzzle state, the way Swift's synthesized Equatable does.
  equals(other: Archive): boolean {
    return JSON.stringify(this.toJSON()) === JSON.stringify(other.toJSON())
  }

  key(): string {
    return JSON.stringify(this.toJSON())
  }

  get completed() {
    return Math.min(4, this.chapter + (this.sealed ? 1 : 0))
  }
  get availableFragments() {
    return Math.min(9, 2 * this.chapter + (this.sealed ? 2 : 1))
  }
  get bodyLabel() {
    return ['1×', '¼×', '¹⁄₁₆×'][this.bodyStep]
  }
  get canEscape() {
    return this.chapter === Chapter.table && this.bodyStep === 2
  }

  // Only a seated object crosses the fold. Its scale on the hand side is conserved.
  get apparent(): Measure {
    return this.site === 'receiver' && this.inverted ? reflected(this.measure) : this.measure
  }

  // Upside down, sound runs backwards, and so does the lock's phrase.
  get expected(): Measure[] {
    const notes = phrase(this.chapter)
    return this.inverted ? notes.reverse() : notes
  }

  // The intake can only hold water behind a plugged drain.
  get watertight() {
    return !this.inverted && this.site === 'middle' && this.measure === Measure.small
  }

  // The spring unwinds once the weight comes off. The roof lock starts leaking at once.
  get draining() {
    return isRoom(this.chapter) && this.primed && !this.sealed && !this.solved && this.site !== 'middle'
  }

  get solved(): boolean {
    if (this.site !== 'receiver') return false
    switch (this.chapter) {
      case Chapter.scriptorium:
        return this.measure === Measure.small
      case Chapter.cistern:
        return this.flooded && this.apparent === Measure.large
      case Chapter.meridian:
        return this.primed && this.inverted && this.apparent === Measure.large
      case Chapter.confluence:
        return this.primed && this.inverted && !this.flooded && this.apparent === Measure.large
      default:
        return false
    }
  }

  read(index: number) {
    if (index >= 0 && index < this.availableFragments) this.readFragments.add(index)
  }

  play(command: Command): Response {
    if (command.kind === 'restart' && !this.sealed && this.chapter !== Chapter.escaped) {
      this.begin(this.chapter)
      return respond('passage', 'Local conditions restored.')
    }
    if (command.kind === 'cross') return this.cross()
    if (this.chapter === Chapter.table) return this.changeBody(command)
    if (!isRoom(this.chapter) || this.sealed) return respond('blocked', 'The passage is open.')
    const artifact = chapterInfo.artifact(this.chapter).toLowerCase()
    switch (command.kind) {
      case 'tap':
        return this.touch(command.site)
      case 'resize':
        if (this.site !== 'hand') return respond('blocked', `Lift the ${artifact} first.`)
        this.measure = command.size
        return respond('tick')
      case 'gravity':
        return this.reverse()
      case 'water':
        return this.valve()
      case 'ring':
        return this.ring()
      case 'lapse':
        if (!this.draining) return respond('blocked')
        this.primed = false
        return respond('socket', this.chapter === Chapter.meridian ? 'The spring has run down.' : 'The roof lock lost its charge.')
      case 'serialize':
        if (!this.solved) return respond('blocked', this.objective)
        this.sealed = true
        return respond('transfer', `${chapterInfo.archive(this.chapter)} written to the carry crystal.`)
      default:
        return respond('blocked')
    }
  }

  private ring(): Response {
    if (this.site !== 'hand') return respond('blocked')
    const last = this.rung[this.rung.length - 1]
    // A long shake is still one note.
    if (this.tuned || last === this.measure) return respond('tick')
    const expected = this.expected
    const heard = [...this.rung, this.measure]
    // A wrong note keeps whatever ending still fits the start of the phrase.
    while (heard.some((m, i) => m !== expected[i])) heard.shift()
    this.rung = heard
    if (heard.length < expected.length) return respond('tick')
    this.rung = []
    this.tuned = true
    return respond('socket', 'The lock heard its own name. It’s open.')
  }

  private begin(next: Chapter) {
    const history = this.readFragments
    const fresh = new Archive(next)
    Object.assign(this, fresh)
    this.readFragments = history
  }

  private cross(): Response {
    const next = this.chapter + 1
    if (!(this.sealed || this.canEscape) || next > Chapter.escaped) {
      return respond('blocked', this.chapter === Chapter.table ? 'The exit is smaller than you.' : this.objective)
    }
    this.begin(next as Chapter)
    return respond('passage')
  }

  private changeBody(command: Command): Response {
    if (command.kind === 'shrink' && this.bodyStep < 2) this.bodyStep += 1
    else if (command.kind === 'grow' && this.bodyStep > 0) this.bodyStep -= 1
    else return respond('blocked', this.objective)
    return respond('passage')
  }

  private touch(target: Site): Response {
    const artifact = chapterInfo.artifact(this.chapter).toLowerCase()
    if (this.site === target && target !== 'hand') {
      if (this.chapter === Chapter.confluence && this.primed) {
        return respond('blocked', 'The charged roof lock holds the lantern.')
      }
      this.site = 'hand'
      return respond('lift')
    }
    if (this.site !== 'hand') return respond('blocked', `Lift the ${artifact} first.`)
    switch (target) {
      case 'hand':
      case 'cradle':
        this.site = 'cradle'
        return respond('socket')
      case 'middle':
        return this.fitMiddle()
      case 'receiver':
        return this.fitReceiver()
    }
  }

  private fitMiddle(): Response {
    if (this.chapter === Chapter.scriptorium) return respond('blocked')
    if (this.chapter === Chapter.meridian) {
      if (this.inverted) return respond('blocked', 'The weight falls up. The plate is on the floor.')
      this.site = 'middle'
      if (this.measure === Measure.large) {
        this.primed = true
        return respond('socket', 'Spring wound. The weight can come off.')
      }
      return respond('socket', 'The plate needs more mass.')
    }
    if (this.inverted) return respond('blocked', 'The drain is on the floor.')
    if (this.measure !== Measure.small) return respond('blocked', 'Too wide for the drain.')
    this.site = 'middle'
    return respond('socket', 'Drain sealed. The intake can open.')
  }

  private fitReceiver(): Response {
    if (!this.tuned) return respond('blocked', 'The lock is listening. It shows you the sizes it wants to hear.')
    if (this.chapter === Chapter.scriptorium && this.measure !== Measure.small) {
      return respond('blocked', 'The prism catches on the rim. Try a smaller scale.')
    }
    if (this.chapter === Chapter.meridian || this.chapter === Chapter.confluence) {
      if (this.inverted) return respond('blocked', 'The cage opens only under downward gravity.')
      if (this.measure !== Measure.small) {
        return respond('blocked', 'Only a quarter-scale object fits through the grille.')
      }
    }
    this.site = 'receiver'
    return respond('socket')
  }

  private valve(): Response {
    if (!usesWater(this.chapter)) return respond('blocked')
    if (this.flooded) {
      this.flooded = false
      return respond('water')
    }
    if (!this.watertight) {
      return respond('blocked', 'Water escapes through the open floor drain.')
    }
    this.flooded = true
    return respond(
      'water',
      `Pressure holds the seal. You can lift the ${chapterInfo.artifact(this.chapter).toLowerCase()}.`,
    )
  }

  private reverse(): Response {
    if (!usesGravity(this.chapter)) return respond('blocked')
    this.inverted = !this.inverted
    this.rung = []
    if (this.chapter === Chapter.confluence) {
      // The roof turbine only latches on the rising tide with the lantern in place.
      this.primed = this.inverted && this.flooded && this.site === 'receiver' && this.apparent === Measure.large
      if (this.primed) return respond('gravity', 'Roof lock charged. Water is bleeding it away.')
    }
    return respond('gravity')
  }

  get objective(): string {
    return objective(this)
  }
}

// Writing from Game/Engine/Records.swift.

export interface Fragment {
  owner: string
  source: string
  text: string
}

export const FRAGMENTS: Fragment[] = [
  {
    owner: 'Ila Venn',
    source: 'Census clerk  /  21 days before',
    text: 'We took the kitchen door off its hinges. It’s the only table long enough for the whole street to write at once. Somebody’s brought a kettle. We’ll have the names by morning.',
  },
  {
    owner: 'Toma Sai',
    source: 'Night shift  /  18 days before',
    text: 'Three thousand names came through as one person. Turns out the register uses street numbers. When the east bank folded over the west, we all got the same address.',
  },
  {
    owner: 'Neri Sol',
    source: 'Waterworks union  /  11 days before',
    text: 'The roof gardens are taking seawater. Seventy of us are turning the old intake by hand. I can tell when my brother takes his turn. The wheel skips a tooth.',
  },
  {
    owner: 'Ila Venn',
    source: 'Kitchen radio  /  9 days before',
    text: 'We gave the archive our pump allotment. So did every street upstream. None of us could see the main reservoir. We thought the others still had water.',
  },
  {
    owner: 'Choir desk',
    source: 'Public exchange  /  4 days before',
    text: 'Please keep humming while you wait. The relay needs a continuous sound to find the other end of a folded line. Any note will do.',
  },
  {
    owner: 'Toma Sai',
    source: 'Return channel  /  2 days before',
    text: 'We cheered when the long line answered. Then I heard the click of my own false tooth. We’ve spent three days keeping a loop of ourselves alive.',
  },
  {
    owner: 'Neri Sol',
    source: 'Ferry collective  /  6 hours before',
    text: 'The ferries came back smaller than our hands. We’ve put the benches and the children’s coats back inside. Whatever fit through that crossing, it wasn’t us.',
  },
  {
    owner: 'Assembly minutes',
    source: 'Last quorum  /  8 minutes before',
    text: 'Motion carried, 86 districts present. Give the remaining current to the index. Leave the operator running. For the record, every district has already tried to get the others out.',
  },
  {
    owner: 'Ila Venn',
    source: 'Under the table  /  undated',
    text: 'I left a nick in the brass where the kettle sat. If you find it again, you’ve come all the way round. We built you a little door between the rooms. Take our names with you.',
  },
]

export const operatorNote = (c: Chapter) =>
  [
    'One address, three thousand residents. I kept every name.',
    'I joined the street maps at the seams. Every pipe leads here.',
    'I cut the echo from the recording. Someone is still humming.',
    'I found my own name on the last ferry list. They paid my fare.',
    '',
    '',
  ][c]

function objective(a: Archive): string {
  if (a.sealed) return 'The arch is open. Take hold of it and pull it over you.'
  if (a.solved) return `Life support online. The crystal in the arch is loose. Bring the ${chapterInfo.archive(a.chapter).toLowerCase()} home.`
  return roomObjective(a)
}

function roomObjective(a: Archive): string {
  switch (a.chapter) {
    case Chapter.scriptorium:
      if (!a.tuned) return a.site === 'hand' ? 'The needle eye is listening. Shake what you’re holding.' : 'Take the prism in your hand.'
      return 'The needle eye is open, and narrow.'
    case Chapter.cistern:
      if (!a.flooded) return a.watertight ? 'The wheel skips a tooth. Catch it as it skips.' : 'This room was built to float.'
      return a.site === 'receiver' ? 'The bell floats too low to reach the contact.' : 'Raise the contact in the lift basin.'
    case Chapter.meridian:
      if (a.site === 'receiver') return a.primed ? 'The bell is overhead. The weight isn’t falling that way.' : 'The bell has no spring behind it.'
      if (a.primed) return a.draining ? 'The spring is running down.' : 'The spring is wound. It runs when the weight comes off.'
      return a.tuned ? 'The bell needs a wound spring.' : 'The bell cage is listening.'
    case Chapter.confluence:
      if (a.primed) return 'The lock is charged and wet. It won’t stay charged.'
      if (!a.tuned) return 'The roof lock is listening.'
      return a.flooded ? 'The lantern wants to be up there while the tide is.' : 'The roof lock needs a rising tide.'
    case Chapter.table:
      return [
        'The same kettle mark. All four rooms are on your table.',
        'Your crystal fits the little door. You’re still too tall.',
        'The door fits. Pull it over you.',
      ][a.bodyStep]
    case Chapter.escaped:
      return 'Four archives carried. No living signal.'
  }
}

// What a voice at your ear says. Keep listening and it says more.
export function murmur(a: Archive, depth: number): string {
  return depth === 0 ? nudge(a) : hint(a)
}

function nudge(a: Archive): string {
  if (a.sealed || a.solved) return hint(a)
  if (!a.tuned && a.site === 'hand') {
    return a.inverted
      ? 'Watch which way the bead runs along the rings. Up here, everything is said backwards.'
      : 'Big things speak low. Little things speak high. Watch the bead run along the rings.'
  }
  switch (a.chapter) {
    case Chapter.scriptorium:
      return a.tuned ? 'Threads go through needles. Ropes don’t.' : 'Pick it up. You can’t hurt it.'
    case Chapter.cistern:
      if (a.watertight) return 'You’ll feel it in your fingers. The wheel jumps, and that’s your moment.'
      return a.flooded ? 'A big bell sits deep and lifts everything else.' : 'A bath doesn’t fill with the plug out.'
    case Chapter.meridian:
      if (a.primed) return 'Hear it ticking? Know what you’ll do before you lift the weight.'
      return a.inverted ? 'Nothing presses on a floor it’s falling away from.' : 'That plate wants something heavier.'
    case Chapter.confluence:
      if (a.primed) return 'Quick, let the water go.'
      return a.flooded ? 'Ride it up before you turn the world over.' : 'You’ve filled a room before.'
    default:
      return hint(a)
  }
}

function hint(a: Archive): string {
  if (a.sealed) return 'Grip the open arch and draw your hand toward you.'
  if (a.solved) return 'Grip the crystal in the arch and carry it to the brass cradle on your right.'
  if (!a.tuned && a.site === 'hand') {
    const names = a.expected.map((m) => ['small', 'middling', 'large'][m])
    return `Shake it once at each size: ${names.join(', then ')}. Stretch it between two hands to change it.`
  }
  switch (a.chapter) {
    case Chapter.scriptorium:
      return a.tuned ? 'Squeeze the prism to its smallest, then let go of it over the ring on the right.' : 'Lift the prism from the left.'
    case Chapter.cistern:
      if (a.watertight) return 'Crank the wheel. When it skips, turn back at once. Do that three times running.'
      return a.flooded
        ? 'Lift the bell back out, stretch it as large as it goes and set it in the basin on the right.'
        : 'Squeeze the bell to its smallest and set it in the center drain. Then try the wheel.'
    case Chapter.meridian:
      if (a.inverted) return 'Turn the hourglass over. A weight can only press on the floor when it falls toward it.'
      if (!a.tuned) return 'Take the weight in your hand. The cage wants to hear it.'
      return a.primed
        ? 'Lift the weight, squeeze it small, cage it on the right and turn the glass over. All before the ticking stops.'
        : 'Stretch the weight as large as it goes and set it on the center plate.'
    case Chapter.confluence:
      if (a.primed) return 'Give the wheel one full turn to drain the room.'
      if (a.inverted) return 'Turn the hourglass back. The lantern can’t go into the floor sockets from the ceiling.'
      if (!a.tuned && a.site !== 'middle') return 'Take the lantern in your hand. The roof lock wants to hear it.'
      if (a.flooded) return 'Set the small lantern in the lock on the right. Turn the glass over while the water’s still high.'
      return a.watertight ? 'Crank the wheel, and turn back each time it skips.' : 'Plug the center drain with the small lantern and work the wheel.'
    case Chapter.table:
      return a.canEscape ? 'Pull the little door over you.' : 'Take hold of the little model and pull. Or press your two hands together.'
    case Chapter.escaped:
      return 'The records are yours to keep.'
  }
}
