// Procedural architecture, ported line for line from Game/World/*.swift.
// Face order matters: the baked lightmaps index vertices by position in each layer.
import { Chapter, Site } from '../engine/archive'
import { Layout } from '../engine/handling'
import {
  add,
  cross,
  Dice,
  dial,
  FRONT,
  mix,
  mul,
  neg,
  normalize,
  radial,
  RIGHT,
  sub,
  TAU,
  turn,
  UP,
  V,
  ZERO,
} from '../engine/math'
import { Finish, Workshop } from './workshop'

const F = Finish
const up = (s: number): V => mul(UP, s)
const front = (s: number): V => mul(FRONT, s)
const right = (s: number): V => mul(RIGHT, s)
const f32 = Math.fround

// MARK: Chambers.swift

export function gate(w: Workshop) {
  for (let i = 0; i < 6; i++) {
    const y = i * 0.13
    w.box([0, -1.4 + y, -3.61 - y], [3.15 - y, 0.13, 1.08], F.slate)
    w.box([0, -1.35 + y, -3.068 - y], [3.15 - y, 0.016, 0.033], F.gilt)
  }
  w.local(Layout.arch, () => {
    const rings: [number, number, Finish][] = [
      [1.31, 0.14, F.bronze],
      [1.23, 0.04, F.gilt],
      [1.13, 0.13, F.slate],
      [1.06, 0.017, F.brass],
    ]
    for (const [r, wd, f] of rings) {
      w.ring(ZERO, r, wd, 0.16, f, undefined, { segments: 96, start: -0.8, sweep: Math.PI + 1.6 })
    }
    w.local(front(0.084), () => w.ticks(1.129, 150, 0.051, 0.012))
    for (const side of [-1, 1]) {
      for (const x of [1.06, 1.23, 1.33]) {
        const dx = x * side
        w.box([dx, -0.514, 0], [0.053, 1.04, 0.21], F.brass)
        w.star([dx, 0, 0.148], 0.051, 0.137, F.gilt)
      }
      lamp(w, [1.55 * side, -1.72, 0.13], 1.42)
      for (let i = 0; i < 5; i++) {
        const h = i * 0.119
        w.box([side * (1.29 + h), -0.35, 0], [0.078, 1.63 - h, 0.105], F.jade)
        w.star([side * (1.29 + h), 0.47 - h / 2, 0], 0.04, 0.106, F.gilt)
      }
    }
    for (let j = -2; j <= 2; j++) {
      const y = 1.36 - Math.abs(j) * 0.09
      w.star([j * 0.167, y, 0.055], 0.076, 0.24, F.brass)
    }
  })
}

export function orbit(w: Workshop, outer: boolean) {
  const r = outer ? 0.936 : 0.768
  w.ring(ZERO, r, 0.035, 0.045, F.brass, undefined, { segments: 96 })
  w.ring(ZERO, r - 0.07, 0.009, 0.012, F.gilt, undefined, { segments: 96 })
  w.ticks(r - 0.041, 100, 0.039, 0.006)
  for (let j = 0; j < 8; j++) {
    w.local(ZERO, turn((TAU * j) / 8, FRONT), () => {
      w.star(up(r), 0.049, 0.082, F.gilt)
      w.star(add(up(r), front(0.054)), 0.017, 0.034, outer ? F.amber : F.mint)
    })
  }
}

export function vessel(w: Workshop, completed: number) {
  // The city stays in the carrier when the surrounding machinery opens.
  const dice = new Dice(47)
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8
    const edge = mul(radial(a), 0.31)
    w.rod(edge, up(0.47), 0.009, F.flame)
    w.rod(edge, up(-0.47), 0.009, F.amber)
    w.rod(edge, mul(radial(a + TAU / 8), 0.31), 0.009, F.flame)
    w.star(edge, 0.018, 0.025, F.gilt)
  }
  w.drum(up(-0.027), 0.22, 0.044, F.bronze, { sides: 16, top: 0.263 })
  w.band(up(-0.023), 0.261, 0.01, F.flame, 32)
  w.star(up(-0.151), 0.175, 0.204, F.amber, 8)
  for (let i = 0; i < 31; i++) {
    const radius = 0.207 * Math.sqrt(i / 31)
    const h = dice.value(0.6, 1.1) * (0.334 - 1.29 * radius)
    const p = mul(radial(2.39996 * i), radius)
    const wd = i < 5 ? 0.045 : 0.029
    w.box(add(p, up(h / 2)), [wd, h, wd], i % 3 === 0 ? F.brass : F.jade)
    w.box(add(p, up(h)), [wd * 0.67, 0.032, wd * 0.67], F.gilt)
    w.star(add(p, up(h + 0.033)), wd * 0.31, 0.033, i % 3 === 0 ? F.mint : F.flame)
    for (let floor = 1; floor <= 3; floor++) {
      const left = add(p, [-wd * 0.09, h * floor * 0.23, wd * 0.51])
      w.box(left, [wd * 0.59, 0.007, 0.003], F.flame)
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4
    w.star(mul(dial(a), 0.537), 0.039, 0.076, i < completed ? F.mint : F.gilt)
  }
  w.light(ZERO, 1.38)
}

export function dataStream(w: Workshop) {
  const dice = new Dice(22)
  for (let i = 0; i < 95; i++) {
    const p = add(mul(radial(dice.value(0, TAU)), dice.value(0.2, 0.73)), up(dice.value(-0.57, 0.57)))
    const width = dice.value(0.006, 0.017)
    w.box(p, [width, dice.value(0.012, 0.091), width], dice.value() > 0.5 ? F.mint : F.flame)
  }
}

export function theme(w: Workshop, chapter: Chapter) {
  for (const side of [-1, 1]) {
    w.local(ZERO, turn(side * 0.87), () => {
      switch (chapter) {
        case Chapter.scriptorium:
          shelves(w, side > 0 ? 32 : 31)
          lamp(w, [0, -1.45, -3.67], 1.23)
          break
        case Chapter.cistern:
          aqueduct(w)
          break
        case Chapter.meridian:
          carillon(w)
          break
        case Chapter.confluence:
          w.local(ZERO, turn(0.4 * side), () => aqueduct(w))
          carillon(w)
          break
      }
    })
  }
  if (chapter === Chapter.confluence) {
    const dice = new Dice(18)
    for (let i = 0; i < 12; i++) {
      w.local(ZERO, turn((TAU * i) / 12 + 0.34), () => {
        let p: V = [0, 4.2, -4]
        for (let k = 0; k < 11; k++) {
          const q = add(p, [dice.value(-0.41, 0.41), -0.42, dice.value(-0.19, 0.19)])
          const margin = right(dice.value(0.003, 0.04))
          const shard = add(q, [dice.value(-0.21, 0.21), 0.18, 0.007])
          w.face(sub(p, margin), add(p, margin), add(q, margin), sub(q, margin), F.ink)
          w.face(sub(p, margin), sub(q, margin), shard, shard, F.indigo, -2)
          w.rod(add(p, margin), add(q, margin), 0.009, F.coral)
          w.rod(sub(q, margin), shard, 0.004, F.amber)
          if (dice.value() > 0.5) {
            const tip = add(shard, [0.12, -0.32, 0])
            w.rod(shard, tip, 0.006, F.coral)
            w.star(tip, 0.011, 0.028, F.flame)
          }
          p = q
        }
      })
    }
  }
}

function aqueduct(w: Workshop) {
  for (let j = 0; j <= 5; j++) {
    const x = (j - 2.5) * 0.28
    const h = 1.82 + j * 0.31
    w.local([x, -1.45, -3.42], () => {
      w.drum(up(h / 2), 0.118, h, F.oxidized, { sides: 16 })
      for (const level of [0.7, 1.12, h - 0.09]) w.drum(up(level), 0.136, 0.065, F.brass, { sides: 16 })
      w.box([0, h * 0.5, 0.119], [0.024, h * 0.78, 0.006], F.mint)
      w.ring([0, h, -0.26], 0.26, 0.21, 0.24, F.bronze, turn(Math.PI / 2), { segments: 18, sweep: Math.PI })
    })
  }
}

export function waterwheel(w: Workshop) {
  w.ring(ZERO, 0.39, 0.055, 0.067, F.leather)
  w.ring(front(0.036), 0.41, 0.012, 0.014, F.brass)
  for (let j = 0; j < 16; j++) {
    const a = (j * TAU) / 16
    const spoke = dial(a)
    if (j % 2 === 0) w.rod(ZERO, mul(spoke, 0.39), 0.033, F.brass)
    if (j !== 9) w.box(mul(spoke, 0.44), [0.077, 0.061, 0.14], F.jade, turn(a, FRONT))
    w.star(add(mul(spoke, 0.386), front(0.04)), 0.014, 0.019, F.gilt)
  }
  w.star(ZERO, 0.101, 0.105, F.gilt)
}

export function carillon(w: Workshop) {
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 0.19
    const y = 0.22 + Math.sin(j * 0.68) * 0.55
    w.local([x, y, -3.22 + Math.abs(x) * 0.53], () => {
      w.rod(up(0.8), up(4.1), 0.009, F.brass)
      w.drum(up(0.5), 0.069, 1, F.bronze, { sides: 12 })
      w.drum(ZERO, 0.097, 0.15, F.brass, { sides: 12, top: 0.056 })
      w.band(up(-0.07), 0.091, 0.009, F.flame, 16)
      w.star(up(-0.151), 0.033, 0.08, F.gilt)
    })
  }
}

export function passage(w: Workshop) {
  for (let i = 0; i <= 6; i++) {
    const u = i * 0.33
    const r = 0.99 - u * 0.36
    w.local([0, 0, -u], () => {
      w.ring(ZERO, r, 0.028, 0.045, i % 2 === 0 ? F.mint : F.gilt, undefined, { segments: 48 })
      for (const x of [-r, r]) w.box([x, -0.54, 0], [0.02, 1.1, 0.04], F.brass)
    })
  }
  w.light([0, 0, -1.1], 2.41, false)
}

// MARK: Instruments.swift

export function table(w: Workshop, completed: number) {
  w.local(Layout.table, () => {
    w.drum([0, -0.5, 0], 0.75, 0.91, F.slate, { sides: 64, top: 1.07 })
    const rims: [number, number, number, Finish][] = [
      [-0.76, 0.93, 0.17, F.bronze],
      [-0.631, 0.825, 0.024, F.gilt],
      [-0.26, 1.14, 0.061, F.brass],
      [-0.21, 1.12, 0.038, F.ink],
      [-0.138, 1.18, 0.12, F.jade],
      [-0.08, 1.191, 0.017, F.brass],
      [-0.051, 1.24, 0.038, F.bronze],
      [-0.028, 1.25, 0.009, F.gilt],
      [-0.012, 1.229, 0.024, F.slate],
    ]
    for (const [y, r, h, f] of rims) w.drum(up(y), r, h, f, { sides: 80 })
    for (const r of [0.29, 0.33, 0.8, 0.824, 1.12, 1.19, 1.21]) w.band(up(0.004), r, 0.007, F.brass, 80)
    w.local(up(0.005), turn(Math.PI / 2, RIGHT), () => w.ticks(1.055, 180, 0.04, 0.005))
    for (let i = 0; i < 48; i++) {
      const a = (TAU * i) / 48
      w.box(sub(mul(radial(a), 1.184), up(0.14)), [0.042, 0.099, 0.016], F.brass, turn(a))
      const end = add(mul(radial(a), 1.188), up(0.007))
      w.star(end, 0.009, 0.007, i % 4 === 0 ? F.flame : F.gilt)
      if (i % 4 === 0) {
        const dir = radial(a)
        w.rod(add(mul(dir, 0.34), up(0.003)), add(mul(dir, 0.79), up(0.003)), 0.005, F.brass)
      }
    }
    // The broken kettle mark and two pins identify the table on the return.
    const scar: V = [-0.389, 0.0055, 0.879]
    w.ring(scar, 0.086, 0.006, 0.001, F.cedar, turn(Math.PI / 2, RIGHT), { segments: 50, sweep: 5.69 })
    for (const dx of [0, 0.042]) w.drum(add(scar, [dx, 0.009, 0.113]), 0.009, 0.012, F.gilt, { sides: 10 })
    for (let i = 0; i < 4; i++) {
      const p = Layout.bezel(i)
      w.drum(p, 0.047, 0.026, F.bronze, { sides: 8 })
      w.band(add(p, up(0.014)), 0.041, 0.005, F.gilt, 16)
      w.star(add(p, up(0.029)), 0.031, 0.023, i < completed ? F.mint : F.ink, 4)
    }
    for (let i = 0; i < 3; i++) {
      w.local([0.91, 0.024 + i * 0.049, 0.24], turn(1.4 + i * 0.19), () => {
        book(w, ZERO, i === 1 ? F.jade : F.leather)
        w.band(up(0.026), 0.041, 0.003, F.gilt, 24)
      })
    }
    w.local([-0.917, 0.016, 0.24], turn(-0.28), () => {
      w.box(ZERO, [0.24, 0.003, 0.31], F.paper)
      for (let j = 0; j < 14; j++) {
        w.box([0, 0.002, j * 0.016 - 0.12], [j % 4 === 3 ? 0.12 : 0.18, 0.001, 0.002], F.bronze)
      }
      w.drum([0.069, 0.006, 0.113], 0.023, 0.01, F.leather, { sides: 18 })
    })
    for (const dx of [-1, 1]) lamp(w, [dx * 1.01, 0, -0.34], 0.52)
  })
}

export function carrier(w: Workshop, saved: number) {
  w.local(ZERO, Layout.carrierTilt, () => {
    w.ring(ZERO, 0.11, 0.018, 0.022, F.jade)
    for (const r of [0.098, 0.12]) w.ring(ZERO, r, 0.005, 0.026, F.gilt)
    w.local(front(0.012), () => w.ticks(0.109, 60, 0.006, 0.0018))
    for (const side of [-1, 1]) {
      const p = right(0.089 * side)
      for (const end of [-1, 1]) w.rod(p, up(0.151 * end), 0.005, F.brass)
      w.star(right(0.121 * side), 0.012, 0.028, F.brass)
      w.star(up(0.151 * side), 0.011, 0.022, F.gilt)
    }
    w.ring(up(-0.153), 0.03, 0.005, 0.012, F.gilt, undefined, { segments: 24 })
    w.star(up(-0.183), 0.013, 0.031, F.amber)
  })
  for (let i = 0; i < 4; i++) w.star(Layout.stud(i), 0.011, 0.017, i < saved ? F.mint : F.brass)
}

export function receipt(w: Workshop, index: number) {
  w.star(add(add(Layout.table, Layout.bezel(index)), up(0.029)), 0.032, 0.024, F.mint, 4)
  w.star(add(Layout.carrier, Layout.stud(index)), 0.012, 0.018, F.mint)
}

export function lamp(w: Workshop, foot: V, height: number) {
  w.local(foot, () => {
    w.drum(up(0.035), 0.1, 0.07, F.bronze, { sides: 16, top: 0.066 })
    w.drum(up(height / 2), 0.027, height, F.brass, { sides: 12 })
    w.drum(up(height), 0.04, 0.227, F.flame, { sides: 12 })
    for (const h of [-0.12, 0.12]) w.drum(up(height + h), 0.057, 0.023, F.brass, { sides: 12 })
    for (let j = 0; j < 4; j++) {
      w.box(add(up(height), mul(radial((j * TAU) / 4), 0.042)), [0.009, 0.24, 0.009], F.bronze)
    }
    w.star(up(height + 0.18), 0.042, 0.084, F.gilt)
    w.light(up(height), 0.84)
  })
}

export function mount(w: Workshop, site: Site, chapter: Chapter) {
  const p = Layout.socket(site)
  const finish = site === 'cradle' ? F.brass : F.mint
  w.local(p, () => {
    w.drum(up(-0.211), 0.221, 0.032, F.bronze, { sides: 40 })
    w.drum(up(-0.178), 0.198, 0.051, F.jade, { sides: 40, top: 0.15 })
    w.drum(up(-0.103), 0.143, 0.12, F.slate, { sides: 32 })
    for (let j = 0; j < 24; j++) {
      const a = (j * TAU) / 24
      w.box(sub(mul(radial(a), 0.145), up(0.102)), [0.009, 0.107, 0.014], F.brass, turn(a))
    }
    w.drum(up(-0.046), 0.158, 0.06, F.brass, { top: 0.208 })
    w.drum(up(-0.011), 0.214, 0.021, F.ink)
    w.band(ZERO, 0.202, 0.013, F.gilt)
    w.band(up(0.004), 0.18, 0.005, finish)
    w.band(up(0.002), 0.083, 0.012, finish)
    w.local(up(0.003), turn(Math.PI / 2, RIGHT), () => w.ticks(0.151, 45, 0.025, 0.004))
    if (site === 'cradle') return
    mountFixture(w, site, chapter)
    w.light(up(0.084), 0.44, false)
  })
}

// What stands on a mount besides its plinth: the needle eye, a plate or the cage.
function mountFixture(w: Workshop, site: Site, chapter: Chapter) {
  if (chapter === Chapter.scriptorium) {
    w.local([0, 0.156, 0], turn(-0.31), () => {
      w.ring(ZERO, 0.106, 0.03, 0.057, F.brass)
      w.ring(front(0.029), 0.094, 0.005, 0.004, F.mint)
      w.local(front(0.032), () => w.ticks(0.109, 40, 0.009, 0.003))
      w.star(up(-0.117), 0.044, 0.068, F.brass)
      for (const dx of [-0.133, 0.133]) w.star(right(dx), 0.018, 0.037, F.mint)
    })
  } else if (chapter === Chapter.meridian && site === 'middle') {
    w.drum(up(0.026), 0.16, 0.045, F.bronze, { sides: 8 })
    w.band(up(0.054), 0.119, 0.008, F.amber, 8)
    for (const dx of [-0.052, 0, 0.052]) w.box([dx, 0.052, 0], [0.018, 0.005, 0.106], F.gilt)
  } else if (site === 'middle') {
    for (let dx = -2; dx <= 2; dx++) w.box([0.026 * dx, 0.006, 0], [0.01, 0.012, 0.104], F.brass)
    w.band(up(0.014), 0.081, 0.01, F.bronze)
  } else {
    cage(w, chapter)
  }
}

function cage(w: Workshop, chapter: Chapter) {
  for (const x of [-0.239, 0.239]) {
    w.box([x, 0.439, -0.071], [0.021, 0.9, 0.028], F.bronze)
    for (let i = 0; i <= 10; i++) {
      w.box([x, 0.081 * i, -0.051], [i % 5 === 0 ? 0.041 : 0.023, 0.004, 0.009], F.gilt)
    }
    w.star([x, 0.87, -0.071], 0.033, 0.078, F.brass)
  }
  w.band(up(0.87), 0.229, 0.023, F.brass)
  w.band(up(0.848), 0.204, 0.008, F.mint)
  if (chapter === Chapter.meridian) {
    w.drum(up(0.932), 0.126, 0.14, F.gilt, { top: 0.06 })
    w.star(up(0.859), 0.039, 0.08, F.bronze)
  }
}

export function artifact(w: Workshop, chapter: Chapter) {
  w.exposure = 1
  switch (chapter) {
    case Chapter.scriptorium:
      prism(w)
      break
    case Chapter.cistern:
      w.drum(up(-0.02), 0.111, 0.116, F.brass, { sides: 24, top: 0.052 })
      w.drum(up(0.058), 0.054, 0.042, F.jade, { sides: 24, top: 0.033 })
      w.ring(up(0.092), 0.028, 0.009, 0.014, F.gilt, undefined, { segments: 24 })
      for (const r of [0.108, 0.115]) w.band(up(-0.072), r, 0.012, F.gilt)
      w.band(up(-0.054), 0.103, 0.007, F.amber)
      w.star(up(-0.083), 0.034, 0.043, F.flame)
      for (let j = 0; j < 12; j++) {
        w.local(ZERO, turn((j * TAU) / 12), () => w.rod([0, 0.04, 0.053], [0, -0.07, 0.113], 0.006, F.bronze))
      }
      break
    case Chapter.meridian:
      w.star(up(-0.032), 0.098, 0.108, F.indigo, 8)
      for (let i = 0; i < 5; i++) {
        const y = i * 0.016 - 0.043
        w.band(up(y), 0.103 - i * 0.006, 0.011, i === 2 ? F.mint : F.gilt, 8)
      }
      w.drum(up(0.06), 0.042, 0.041, F.brass, { sides: 8 })
      w.ring(up(0.096), 0.028, 0.013, 0.014, F.gilt, undefined, { segments: 20 })
      break
    default:
      w.star(ZERO, 0.053, 0.113, F.flame)
      for (let i = 0; i < 6; i++) {
        const angle = (TAU * i) / 6
        w.local(ZERO, turn(angle), () => {
          w.rod([0, 0.083, 0.054], [0, -0.083, 0.054], 0.009, F.brass)
          w.rod([0, 0.083, 0.054], [0, 0.133, 0], 0.009, F.gilt)
        })
      }
      for (const y of [-0.082, 0.082]) w.drum(up(y), 0.08, 0.028, F.bronze, { sides: 6 })
      w.band(ZERO, 0.085, 0.009, F.gilt)
  }
  w.light(ZERO, 0.41, chapter !== Chapter.meridian)
}

export function prism(w: Workshop) {
  w.star(ZERO, 0.113, 0.164, F.amber, 8)
  for (let j = 0; j < 8; j++) {
    const dir = radial((j * TAU) / 8)
    const waist = mul(dir, 0.115)
    for (const sign of [-1, 1]) {
      w.rod(waist, up(sign * 0.166), 0.003, F.flame)
      const tip = up(sign * 0.149)
      w.rod(add(mul(dir, 0.023), up(0.132 * sign)), tip, 0.007, F.gilt)
    }
    const h = j % 2 === 0 ? 0.049 : 0.021
    w.rod(sub(waist, up(0.004)), add(mul(dir, 0.083), up(h)), 0.009, F.flame)
  }
  w.band(ZERO, 0.116, 0.006, F.flame, 8)
}

export function record(w: Workshop) {
  w.local(ZERO, turn(0.6).mul(turn(-0.31, RIGHT)), () => {
    for (const x of [-0.068, 0.068]) {
      w.box([x, 0, 0], [0.133, 0.169, 0.016], F.leather)
      w.box([x, 0, 0.012], [0.123, 0.16, 0.011], F.paper)
      for (let j = 0; j < 6; j++) {
        w.box([x, j * 0.017 - 0.038, 0.019], [j % 3 === 0 ? 0.062 : 0.093, 0.003, 0.002], F.bronze)
      }
    }
    w.box([0, 0, 0.014], [0.01, 0.18, 0.008], F.gilt)
    w.box([0.086, -0.073, 0.023], [0.017, 0.069, 0.003], F.leather)
  })
  w.light(ZERO, 0.41)
}

// MARK: Grasp.swift

export function clasp(w: Workshop) {
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4
    const point = mul(radial(a), 0.143)
    w.ring(ZERO, 0.143, 0.003, 0.003, F.flame, turn(Math.PI / 2, RIGHT), { segments: 11, start: a + 0.119, sweep: 1.31 })
    w.star(point, 0.008, 0.023, F.mint)
    for (const sign of [-1, 1]) w.rod(point, add(mul(point, 0.88), up(sign * 0.052)), 0.003, F.gilt)
  }
}

export function dockingGuide(w: Workshop, color: Finish) {
  for (let i = 0; i < 4; i++) {
    const a = (i * TAU) / 4
    w.ring(ZERO, 0.244, 0.015, 0.008, color, turn(Math.PI / 2, RIGHT), { segments: 14, start: a + 0.12, sweep: 1.33 })
    const p = mul(radial(a), 0.244)
    w.star(p, 0.015, 0.031, color)
    for (let j = 0; j < 4; j++) {
      const h = (j + 1) * 0.035
      w.box(add(p, up(h)), [0.004, 0.016, 0.004], color)
    }
  }
}

// MARK: Illumination.swift

export class Illumination {
  readonly daylight: V
  readonly direction: V
  readonly tint: V

  constructor(chapter: Chapter) {
    // Light comes through one bay of the arcade at a different hour in each chamber.
    const table: [number, V][] = [
      [1.047, [1, 0.68, 0.32]],
      [-1.047, [0.28, 0.94, 1]],
      [0.524, [0.76, 0.52, 1]],
      [-0.524, [1, 0.32, 0.15]],
      [1.047, [1, 0.84, 0.56]],
      [1.047, [1, 0.84, 0.56]],
    ]
    const [angle, tint] = table[chapter]
    this.tint = tint
    this.daylight = turn(angle).act([0, 2.64, -5.31])
    this.direction = normalize(add(this.daylight, up(0.85)))
  }

  static file(chapter: Chapter) {
    return `Vault${Math.min(chapter, Chapter.table)}`
  }
  static readonly dimension = 2048
}

// Each sheet starts in a different window and follows the key light in the bake.
export function shafts(w: Workshop, chapter: Chapter) {
  const light = new Illumination(chapter)
  const sideways = normalize(cross(UP, light.direction))
  for (const offset of [-2.42, 0, 2.42]) {
    const origin = add(add(light.daylight, mul(sideways, offset)), up(0.47))
    const foot = sub(origin, mul(light.direction, 5.84))
    const spread = normalize(cross(light.direction, neg(origin)))
    const edge = mul(spread, offset === 0 ? 1.06 : 0.78)
    w.raw(sub(foot, mul(edge, 1.5)), add(foot, mul(edge, 1.5)), add(origin, edge), sub(origin, edge), [0, 0], [1, 1])
  }
}

// MARK: Miniature.swift

export function miniature(w: Workshop) {
  w.local(Layout.table, () => {
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 === 0 ? -1 : 1) * (i < 2 ? 0.318 : 0.66)
      const z = i < 2 ? 0.34 : -0.25
      w.local([x, 0.078, z], turn(i % 2 === 0 ? 0.44 : -0.44), 0.044, () => pavilion(w, i))
      for (const offset of [-0.035, 0.035]) w.rod([0, 0.02, z + offset], [x, 0.02, z + offset], 0.006, F.gilt)
    }
    causeway(w)
    w.local([0, 0.095, 0.315], turn(0), 0.063, () => {
      w.local(neg(Layout.arch), () => gate(w))
      passage(w)
      for (let i = 0; i < 4; i++) w.star([(i - 1.5) * 0.265, 1.008, 0.107], 0.061, 0.108, F.mint)
    })
  })
}

// The railed walkway down the middle of the table.
function causeway(w: Workshop) {
  w.box([0, 0.01, 0.012], [0.184, 0.022, 0.82], F.jade)
  for (let i = 0; i < 21; i++) {
    const z = 0.415 - i * 0.04
    w.box([0, 0.022, z], [0.166, 0.002, 0.002], F.brass)
    for (const x of [-0.089, 0.089]) {
      w.box([x, 0.037, z], [0.003, 0.031, 0.003], F.gilt)
      if (i % 2 === 0) w.star([x, 0.057, z], 0.004, 0.009, F.amber)
    }
  }
  for (const x of [-0.089, 0.089]) w.box([x, 0.05, 0.015], [0.006, 0.004, 0.825], F.brass)
}

function pavilion(w: Workshop, index: number) {
  w.drum([0, -1.45, 0], 5.72, 0.39, F.slate)
  w.band([0, -1.26, 0], 5.58, 0.12, F.brass)
  for (let i = 0; i < 12; i++) {
    w.local(ZERO, turn((TAU * (i + 0.5)) / 12), () => {
      w.box([0, 0.54, -5.41], [0.21, 3.62, 0.21], F.bronze)
      w.box([0, 0.54, -5.53], [0.1, 3.62, 0.1], F.gilt)
      w.star([0, 2.26, -5.41], 0.2, 0.56, F.gilt)
    })
    w.local(ZERO, turn((TAU * i) / 12), () => {
      w.ring([0, 2.1, -5.29], 1.4, 0.131, 0.24, F.brass, undefined, { segments: 13, sweep: Math.PI })
    })
  }
  w.band(up(3.44), 5.39, 0.18, F.gilt)
  w.band(up(3.6), 5.39, 0.05, F.mint)
  for (let i = 0; i < 6; i++) {
    const spin = turn((i * TAU) / 6).mul(turn(Math.PI / 2))
    w.ring(up(3.48), 5.28, 0.084, 0.087, F.bronze, spin, { segments: 12, start: 0, sweep: Math.PI / 2 })
  }
  w.star(up(8.71), 0.38, 0.91, F.gilt)
  w.local(Layout.arch, () => {
    w.ring(ZERO, 1.31, 0.204, 0.34, F.brass, undefined, { segments: 28 })
    w.ring(ZERO, 0.91, 0.088, 0.14, F.gilt, turn(0.47), { segments: 28 })
    w.star(ZERO, 0.29, 0.47, F.amber)
  })
  w.drum(sub(Layout.table, up(0.39)), 1.23, 0.81, F.jade)
  w.band(add(Layout.table, up(0.021)), 1.19, 0.059, F.gilt, 24)
  pavilionRoom(w, index)
}

// Each pavilion carries a token of its room.
function pavilionRoom(w: Workshop, index: number) {
  switch (index) {
    case 0:
      for (const x of [-3, 3]) {
        for (let j = 0; j < 6; j++) w.box([x, j * 0.54 - 1, -2], [0.9, 0.35, 0.41], j % 2 === 0 ? F.leather : F.cedar)
      }
      break
    case 1:
      w.drum(up(-0.67), 5.1, 0.08, F.sea)
      for (let i = 0; i < 6; i++) w.drum([-3.4 + i * 0.29, 0, -1.6], 0.123, 3.2, F.oxidized, { sides: 8 })
      break
    case 2:
      carillon(w)
      break
    default:
      for (let i = 0; i < 5; i++) w.ring([0, 0.24, -i * 0.4], 1.65, 0.07, 0.05, F.mint, undefined, { segments: 18 })
  }
}

// MARK: Rotunda.swift

export function horizon(w: Workshop) {
  // Mirrored rear half hides both seams behind the east and west piers.
  for (let i = 0; i < 96; i++) {
    const a = mul(radial(Math.PI * (1.5 - i / 48)), 45)
    const b = mul(radial(Math.PI * (1.5 - (i + 1) / 48)), 45)
    const u = 1 - Math.abs(i / 48 - 1)
    const v = 1 - Math.abs((i + 1) / 48 - 1)
    w.raw(sub(a, up(30)), sub(b, up(30)), add(b, up(18)), add(a, up(18)), [u, 0], [v, 0.85])
    w.raw(add(a, up(18)), add(b, up(18)), add(b, up(66)), add(a, up(66)), [u, 0.85], [v, 1])
  }
}

export function rotunda(w: Workshop) {
  w.exposure = -0.8
  w.drum([0, -1.56, 0], 5.94, 0.2, F.slate, { sides: 96 })
  w.drum([0, 6.42, 0], 6.2, 0.3, F.ink, { sides: 48 })
  for (const r of [0.58, 0.62, 1.25, 1.3, 2.8, 2.93, 3.02, 4.7, 4.85, 5.01]) {
    w.band([0, -1.453, 0], r, 0.016, F.brass, 96)
  }
  for (const r of [0.8, 1.16, 1.35, 2.86, 4.28]) {
    w.band([0, 6.18, 0], r, 0.12, F.brass)
    w.band([0, 6.11, 0], r - 0.09, 0.025, F.amber)
  }
  for (let i = 0; i < 12; i++) {
    w.local(ZERO, turn((TAU * (i + 0.5)) / 12), () => {
      pier(w)
      w.rod([0, 3, -5.4], [0, 6.15, -2.8], 0.15, F.bronze)
      w.rod([0, 6.15, -2.8], [0, 6.15, -0.6], 0.1, F.brass)
      if (i >= 2 && i <= 9) shelves(w, i)
    })
    w.local(ZERO, turn((TAU * i) / 12), () => {
      w.local([0, 2.2, -5.31], () => vault(w))
      parapet(w)
      for (let j = -2; j <= 2; j++) {
        const dir = radial(Math.PI + (j * TAU) / 60)
        w.rod(sub(mul(dir, 0.67), up(1.456)), sub(mul(dir, 4.86), up(1.456)), 0.014, j === 0 ? F.brass : F.ink)
      }
      const a: V = [0, -1.448, -1.38]
      const b: V = [0, -1.448, -2.7]
      for (const dx of [-0.13, 0.13]) {
        const tip: V = [dx, -1.448, -2.01]
        w.rod(a, tip, 0.012, F.brass)
        w.rod(tip, b, 0.012, F.brass)
      }
    })
  }
  w.exposure = 0
}

function pier(w: Workshop) {
  w.local([0, 0, -5.5], () => {
    w.box([0, 2.36, 0], [0.36, 7.64, 0.41], F.ink)
    for (const dx of [-0.19, -0.13, 0, 0.13, 0.19]) {
      const width = dx === 0 ? 0.11 : 0.043
      w.box([dx, 2.36, 0.22], [width, 7.64, 0.075], dx === 0 ? F.jade : F.brass)
    }
    for (const y of [-1.28, -0.66, 1.94, 2.04, 2.24, 4.05]) {
      w.box([0, y, 0], [0.54, 0.076, 0.64], F.bronze)
      w.box([0, y + 0.047, 0], [0.56, 0.022, 0.655], F.gilt)
    }
    w.box([0, 0.42, 0.32], [0.2, 1.46, 0.17], F.slate)
    w.box([0, 0.42, 0.42], [0.066, 1.06, 0.04], F.flame)
    for (const y of [-0.1, 0.94]) w.star([0, y, 0.45], 0.135, 0.24, F.brass)
    w.light([0, 0.42, 0.5], 1.65)
  })
}

function vault(w: Workshop) {
  const rings: [number, number, Finish][] = [
    [1.42, 0.26, F.slate],
    [1.27, 0.056, F.brass],
    [1.19, 0.015, F.gilt],
    [1.61, 0.065, F.bronze],
  ]
  for (const [radius, width, finish] of rings) {
    w.ring(ZERO, radius, width, 0.22, finish, undefined, { segments: 32, sweep: Math.PI })
  }
  for (const side of [-1, 1]) {
    for (const x of [1.19, 1.27]) w.box([side * x, -1.79, 0], [0.028, 3.58, 0.07], F.brass)
    w.rod([side * 1.24, 0.04, 0], [side * 0.98, 0.35, 0], 0.023, F.brass)
    w.rod([side * 0.98, 0.35, 0], [side * 0.98, 0.75, 0], 0.023, F.brass)
  }
  for (let j = -3; j <= 3; j++) {
    const h = 1.16 - Math.abs(j) * 0.22
    w.box([j * 0.13, 1.35 + h / 2, 0], [0.077, h, 0.29], F.bronze)
  }
  w.star([0, 1.31, 0.21], 0.09, 0.25, F.amber)
}

function parapet(w: Workshop) {
  w.box([0, -1.26, -5.27], [2.9, 0.4, 0.45], F.slate)
  for (const y of [-1.06, -0.93, -0.51, -0.46]) w.box([0, y, -5.18], [2.84, 0.035, 0.08], F.brass)
  for (let j = -6; j <= 6; j++) {
    const x = j * 0.203
    w.box([x, -0.74, -5.18], [0.017, 0.55, 0.018], F.bronze)
    w.box([x, -0.71, -5.18], [0.085, 0.085, 0.036], F.brass, turn(Math.PI / 4, FRONT))
  }
}

const SHELF_COLORS = [F.leather, F.indigo, F.jade, F.cedar, F.bronze]

export function shelves(w: Workshop, index: number) {
  const dice = new Dice(index)
  w.local([0, 0, -4.65], () => {
    w.box(ZERO, [1.46, 3.04, 0.25], F.ink)
    for (const side of [-0.74, 0.74]) {
      w.box([side, 0, 0.09], [0.07, 3.24, 0.48], F.cedar)
      w.box([side, 0, 0.34], [0.026, 3.24, 0.02], F.brass)
    }
    for (let j = 0; j <= 7; j++) {
      const y = j * 0.39 - 1.38
      w.box([0, y, 0.11], [1.48, 0.04, 0.48], F.bronze)
      if (j === 7) continue
      let x = f32(-0.68)
      while (x < f32(0.58)) {
        const h = dice.value(0.2, 0.34)
        const wd = dice.value(0.041, 0.108)
        const color = SHELF_COLORS[Math.floor(dice.value(0, 5))]
        const z = dice.value(0.19, 0.226)
        w.box([x + wd / 2, y + 0.02 + h / 2, z], [wd - 0.006, h, 0.21], color)
        w.box([x + wd / 2, y + 0.8 * h, z + 0.107], [wd - 0.008, 0.011, 0.005], F.gilt)
        x = f32(x + wd)
      }
    }
  })
}

export function wreckage(w: Workshop, chapter: Chapter) {
  const dice = new Dice(90)
  for (let i = 0; i < 185 + 72 * chapter; i++) {
    const angle = dice.value(0, TAU)
    const pos = add(mul(radial(angle), dice.value(7.5, 24)), up(dice.value(-6, 10)))
    const s = dice.value(0.02, 0.5)
    const spin = turn(dice.value(0, TAU)).mul(turn(dice.value(0, TAU), RIGHT))
    const size = s * dice.value(0.6, 2.6)
    // Keep the bay behind the player clear, where the night comes apart.
    if (pos[2] > 0 && Math.abs(pos[0]) < 0.2 * pos[2]) continue
    w.box(pos, [s, size, s], i % 5 === 0 ? F.bronze : F.slate, spin)
    if (i % 8 === 0) w.box(add(pos, up(s * 1.44)), [s * 0.42, 0.022, s * 0.5], F.amber, spin)
  }
}

export function flotsam(w: Workshop, chapter: Chapter) {
  const dice = new Dice(42)
  for (let i = 0; i < 24 + chapter * 9; i++) {
    const p = add(mul(radial(dice.value(0, TAU)), dice.value(2.9, 4.3)), up(dice.value(-1.2, 3.5)))
    w.local(p, turn(dice.value(0, TAU)).mul(turn(dice.value(0, TAU), RIGHT)), () => {
      if (i % 3 === 0) {
        book(w, ZERO, F.leather)
      } else {
        w.box(ZERO, [0.165, 0.002, 0.227], F.paper)
        for (let line = 0; line < 5; line++) {
          w.box([-0.01, 0.0015, line * 0.012 - 0.075], [dice.value(0.06, 0.11), 0.001, 0.003], F.cedar)
        }
      }
    })
  }
  for (let k = 0; k < 380; k++) {
    const p = add(mul(radial(dice.value(0, TAU)), dice.value(1.7, 5)), up(dice.value(-1.45, 3.8)))
    w.star(p, 0.003, dice.value(0.003, 0.013), dice.value() > 0.4 ? F.flame : F.mint, 3)
  }
}

export function book(w: Workshop, at: V, finish: Finish) {
  w.box(at, [0.159, 0.037, 0.214], F.paper)
  for (const y of [-0.021, 0.021]) w.box(add(at, up(y)), [0.17, 0.005, 0.23], finish)
  w.box(sub(at, right(0.081)), [0.013, 0.044, 0.23], finish)
  for (const z of [-0.092, 0.092]) w.box(add(sub(at, right(0.083)), front(z)), [0.015, 0.045, 0.008], F.gilt)
}

// MARK: Pelagos.swift

export function fogBank(w: Workshop, radius: number, height: number, thickness: number, repeats: number) {
  for (let i = 0; i < 96; i++) {
    const lo = (i * TAU) / 96
    const hi = ((i + 1) * TAU) / 96
    const a = add(mul(radial(lo), radius), up(height + 0.47 * Math.sin(3 * lo)))
    const b = add(mul(radial(hi), radius), up(height + 0.47 * Math.sin(3 * hi)))
    const vertical = up(thickness / 2)
    const segments = Math.floor(96 / repeats)
    const u = (i % segments) / segments
    w.raw(sub(a, vertical), sub(b, vertical), add(b, vertical), add(a, vertical), [u, 0], [u + 1 / segments, 1])
  }
}

// The raised railway and its neighboring wards have real depth between the windows and the horizon.
export function neighborhoods(w: Workshop, chapter: Chapter) {
  const dice = new Dice(580)
  for (let i = 0; i < 64; i++) {
    const angle = (TAU * (i + dice.value(-0.36, 0.34))) / 64
    const radius = dice.value(13.4, 31)
    const crown = dice.value(-1.65, 1.34) + (i % 7 === 0 ? 2.31 : 0)
    // Low ahead, so the arch stands clear, and lower behind, where the sky has a hem.
    const ceiling = Math.cos(angle) < 0 ? -4.2 : -1.72
    const summit = Math.abs(Math.sin(angle)) < 0.15 ? Math.min(ceiling, crown) : crown
    const width = dice.value(0.36, 1.22)
    const tint = radius > 20 ? F.oxidized : F.slate
    w.local(ZERO, turn(angle), () => {
      w.local([0, summit, -radius], () => {
        const height = 8 + summit
        w.box(up(-height / 2), [width, height, width], tint)
        w.box(up(0.18), [width * 0.78, 0.36, width * 0.73], F.jade)
        w.box(up(0.413), [width * 0.49, 0.19, width * 0.49], tint)
        const antenna = dice.value(0.48, 1.71)
        w.box(up(0.51 + antenna * 0.5), [0.055, antenna, 0.053], F.slate)
        for (const side of [-1, 1]) {
          w.box([side * width * 0.43, -1.85, width * 0.51], [width * 0.069, 3.91, 0.086], F.jade)
        }
        const powered = (i * 7 + 1) % 5 >= chapter
        if (powered) {
          w.star(up(0.52 + antenna), 0.045, 0.09, F.flame)
          for (let j = 0; j < 12; j++) {
            if (dice.value() <= 0.36) continue
            const x = (j % 2) * 0.42 - 0.21
            const y = -0.14 - Math.floor(j / 2) * 0.34
            const wd = width * dice.value(0.075, 0.29)
            const p: V = [width * x, y, width * 0.503]
            const a = right(wd / 2)
            const b = up(0.032)
            w.face(sub(sub(p, a), b), sub(add(p, a), b), add(add(p, a), b), add(sub(p, a), b), i % 3 === 0 ? F.amber : F.mint)
          }
        }
      })
    })
  }
  for (let j = 0; j < 52; j++) {
    const a = (j * TAU) / 52
    const b = ((j + 1) * TAU) / 52
    const start = sub(mul(radial(a), 12.34), up(1.13))
    const end = sub(mul(radial(b), 12.34), up(1.13))
    if (j % 13 < chapter) continue
    w.rod(start, end, 0.116, F.slate)
    w.rod(add(start, up(0.077)), add(end, up(0.077)), 0.025, F.oxidized)
    if (j % 2 === 0) {
      w.box(sub(start, up(2.1)), [0.133, 4.2, 0.133], F.slate)
      w.rod(sub(start, up(0.79)), mix(start, end, 0.47), 0.072, F.slate)
      w.star(add(start, up(0.12)), 0.038, 0.075, F.amber)
    }
  }
}

// Empty ferry cars circle on their last route. Their benches survive the passengers.
export function ferries(w: Workshop) {
  for (let i = 0; i < 6; i++) {
    w.local(ZERO, turn((i * TAU) / 6 + 0.38), () => {
      const h = 0.76 + (i % 3) * 0.73
      w.local([0, h, -10.6], () => {
        w.box(ZERO, [0.86, 0.077, 0.29], F.jade)
        w.box(up(0.24), [0.92, 0.048, 0.33], F.brass)
        for (let j = -2; j <= 2; j++) {
          const x = j * 0.183
          w.box([x, 0.115, 0.127], [0.023, 0.219, 0.026], F.bronze)
          w.box([x, 0.074, 0], [0.061, 0.09, 0.19], F.leather)
          if (j < 2) w.box([x + 0.0915, 0.18, -0.115], [0.132, 0.073, 0.013], F.amber)
        }
        for (const sign of [-1, 1]) {
          w.rod([sign * 0.32, 0.24, 0], up(0.48), 0.016, F.brass)
          w.star([sign * 0.443, 0.033, 0], 0.044, 0.073, F.mint)
        }
        w.box(up(0.48), [0.21, 0.044, 0.095], F.gilt)
        w.light([0, 0.16, 0.03], 0.94)
        for (let k = 0; k < 14; k++) {
          const f = k / 14
          const y = 0.03 + 0.104 * f * Math.sin(f * 7)
          const p: V = [0.55 + f * 1.5, y, f * f * 0.19]
          w.star(p, 0.02 * (1 - f), 0.037 * (1 - f), k % 4 === 0 ? F.amber : F.mint, 3)
        }
      })
    })
  }
}

export function liftedWindows(w: Workshop, chapter: Chapter) {
  const dice = new Dice(952)
  for (let i = 0; i < 120 + chapter * 55; i++) {
    const p = add(mul(radial(dice.value(0, TAU)), dice.value(9, 22)), up(dice.value(-2, 5.3)))
    const wd = dice.value(0.011, 0.058)
    const dx = right(wd)
    const dy = up(wd * dice.value(0.81, 2.08))
    const color = i % 5 === 0 ? F.mint : F.amber
    w.face(sub(p, dx), sub(p, dy), add(p, dx), add(p, dy), color)
    w.face(add(p, dx), sub(p, dy), sub(p, dx), add(p, dy), color)
  }
}

// A piece of the old ferry landing is still solid on the far side of the last arch.
export function landing(w: Workshop) {
  w.drum(up(-1.56), 2.72, 0.2, F.slate, { sides: 72 })
  for (const r of [0.62, 1.25, 1.3, 2.41, 2.57, 2.66]) w.band(up(-1.451), r, 0.016, F.brass, 96)
  for (let i = 0; i < 24; i++) {
    const dir = radial((TAU * (i + 0.5)) / 24)
    const base = sub(mul(dir, 2.55), up(1.45))
    w.rod(sub(mul(dir, 0.63), up(1.452)), base, 0.009, F.bronze)
    w.rod(base, add(base, up(0.59)), 0.031, F.brass)
    w.star(add(base, up(0.63)), 0.038, 0.083, i % 3 === 0 ? F.flame : F.gilt)
    if (i % 3 === 0) w.light(add(base, up(0.64)), 0.54)
  }
  for (const y of [-0.86, -0.95, -1.34]) w.band(up(y), 2.55, 0.03, F.brass, 72)
}

// MARK: PassageScene.swift

export const CORRIDOR_LENGTH = 16

export function firmament(w: Workshop) {
  for (let row = 0; row < 24; row++) {
    const v = row / 24
    const vv = (row + 1) / 24
    for (let j = 0; j < 64; j++) {
      const a = j / 64
      const b = (j + 1) / 64
      const point = (u: number, t: number): V => {
        const h = (t - 0.5) * Math.PI
        return mul(add(mul(radial(TAU * u), Math.cos(h)), up(Math.sin(h))), 80)
      }
      w.raw(point(a, v), point(b, v), point(b, vv), point(a, vv), [a, v], [b, vv])
    }
  }
}

export function tunnel(w: Workshop) {
  for (let j = 0; j < 128; j++) {
    const a = j / 128
    const b = (j + 1) / 128
    const p = dial(a * TAU)
    const q = dial(b * TAU)
    w.raw(p, q, sub(q, front(CORRIDOR_LENGTH)), sub(p, front(CORRIDOR_LENGTH)), [a, 0], [b, 1])
  }
}

// The rim repeats the index marks, fins and diamonds of the physical arch.
export function threshold(w: Workshop) {
  w.ring(ZERO, 0.982, 0.041, 0.071, F.bronze, undefined, { segments: 96 })
  w.ring(front(0.037), 0.987, 0.008, 0.011, F.flame, undefined, { segments: 96 })
  w.ring(ZERO, 0.955, 0.016, 0.041, F.mint, undefined, { segments: 96 })
  w.ring(ZERO, 0.852, 0.003, 0.015, F.gilt, undefined, { segments: 96 })
  w.local(front(0.016), () => w.ticks(0.921, 120, 0.047, 0.006))
  for (let j = 0; j < 12; j++) {
    w.local(ZERO, turn((TAU * j) / 12, FRONT), () => {
      for (const sign of [1, -1]) {
        const a: V = [0, 0.81, 0.017]
        const b: V = [sign * 0.051, 0.915, 0.019]
        w.rod(a, b, 0.012, F.brass)
        w.rod(b, up(0.981), 0.015, F.gilt)
      }
      w.star([0, 0.883, 0.023], 0.019, 0.049, j % 3 === 0 ? F.flame : F.mint, 4)
    })
  }
}

// Perforated rings at different distances give the transit a physical sense of scale.
export function hoops(w: Workshop, even: boolean) {
  for (let i = 1; i <= 7; i++) {
    if ((i % 2 === 0) !== even) continue
    w.local(front(-i * 2), turn(i * 0.29, FRONT), () => {
      w.ring(ZERO, 0.958, 0.016, 0.03, F.brass, undefined, { segments: 80 })
      w.ring(ZERO, 0.934, 0.005, 0.008, even ? F.flame : F.mint, undefined, { segments: 80 })
      for (let j = 0; j < 8; j++) {
        const a = (TAU * j) / 8
        w.ring(ZERO, 0.784, 0.008, 0.012, F.gilt, undefined, { segments: 10, start: a + 0.068, sweep: 0.651 })
        const p = dial(a)
        const l = dial(a - 0.066)
        const r = dial(a + 0.066)
        w.face(mul(p, 0.947), mul(r, 0.778), mul(p, 0.72), mul(l, 0.778), F.bronze)
        w.rod(mul(p, 0.95), mul(l, 0.784), 0.009, F.brass)
        w.rod(mul(p, 0.95), mul(r, 0.784), 0.009, F.brass)
        w.local(mul(p, 0.814), turn(a - Math.PI / 2, FRONT), () => {
          w.star(front(0.017), 0.017, 0.067, even ? F.amber : F.mint, 4)
        })
        for (let k = 1; k <= 5; k++) {
          const spoke = dial(a + (k * TAU) / 48)
          w.rod(mul(spoke, k === 3 ? 0.86 : 0.894), mul(spoke, 0.935), 0.008, F.gilt)
        }
      }
    })
  }
}

export function strands(w: Workshop) {
  for (let line = 0; line < 18; line++) {
    const a = (TAU * line) / 18
    const warm = line % 3 === 0
    const width = warm ? 0.0038 : 0.0016
    const point = (f: number): V => {
      const angle = a + (warm ? -1.36 : 1.67) * f + 0.11 * Math.sin(9 * f + a)
      const radius = 0.811 + 0.09 * Math.sin(12 * f + 5 * a)
      return sub(mul(dial(angle), radius), front(f * CORRIDOR_LENGTH))
    }
    for (let i = 0; i < 64; i++) {
      const p = point(i / 64)
      const q = point((i + 1) / 64)
      const offset = mul(normalize(cross(FRONT, p)), width)
      w.face(sub(p, offset), add(p, offset), add(q, offset), sub(q, offset), warm ? F.flame : F.mint)
      if (i % 4 === 0) w.star(p, 0.009, 0.013, warm ? F.flame : F.mint, 4)
    }
  }
}

export function relics(w: Workshop, from: Chapter) {
  const random = new Dice(87)
  const count = from === Chapter.scriptorium ? 97 : 53
  for (let i = 0; i < count; i++) {
    const angle = random.value(0, TAU)
    const p = sub(mul(dial(angle), random.value(0.59, 0.93)), front(random.value(0.3, 15.9)))
    const pose = turn(angle, FRONT).mul(turn(random.value(-1.2, 1.2), RIGHT)).mul(turn(random.value(-1.2, 1.2)))
    w.local(p, pose, random.value(0.54, 1.24), () => {
      if (i % 4 === 0) {
        w.star(ZERO, 0.029, 0.089, F.amber, 4)
        return
      }
      switch (from) {
        case Chapter.cistern:
          // The same little rings a touch left on the water.
          w.ring(ZERO, 0.044, 0.002, 0.002, F.mint, undefined, { segments: 18 })
          w.ring(ZERO, 0.038, 0.003, 0.003, F.flame, undefined, { segments: 7, start: 1.2, sweep: 1.64 })
          w.star([0.014, 0.021, 0], 0.006, 0.009, F.mint, 4)
          return
        case Chapter.meridian:
          w.drum(up(0.033), 0.018, 0.11, F.bronze, { sides: 8 })
          w.drum(up(-0.029), 0.043, 0.048, F.gilt, { sides: 8, top: 0.017 })
          w.band(up(-0.053), 0.046, 0.004, F.flame, 10)
          w.star(up(-0.064), 0.013, 0.027, F.gilt, 4)
          return
        case Chapter.confluence: {
          const a: V = [0, -0.109, 0]
          const b: V = [0.027, 0.04, -0.015]
          const c: V = [-0.048, 0.122, 0.04]
          w.face(a, b, c, c, F.slate)
          w.rod(a, b, 0.004, F.coral)
          w.rod(b, c, 0.002, F.flame)
          return
        }
        case Chapter.table:
        case Chapter.escaped:
          // The broken transport grid reforms into miniature, lighted towers.
          w.box(ZERO, [0.045, 0.121, 0.037], F.jade)
          for (let k = -2; k <= 2; k++) w.box([0, k * 0.019, 0.019], [0.031, 0.005, 0.003], F.flame)
          w.star(up(0.069), 0.014, 0.043, F.mint)
          return
      }
      const material = i % 5 === 0 ? F.oxidized : F.paper
      // A folded sheet, with writing on one side.
      const left: V = [-0.042, -0.056, 0.008]
      const fold: V = [0, -0.056, -0.008]
      const right: V = [0.042, -0.056, 0.003]
      const h = up(0.112)
      w.face(left, fold, add(fold, h), add(left, h), material)
      w.face(fold, right, add(right, h), add(fold, h), material)
      for (let j = 0; j < 4; j++) {
        const start = add(left, up(0.098 - j * 0.012))
        const end = add(start, mul(sub(fold, left), 0.85))
        const ink = front(0.0007)
        w.face(add(start, ink), add(end, ink), add(add(end, up(0.003)), ink), add(add(start, up(0.003)), ink), F.bronze)
      }
    })
  }
}

export function meteorField(w: Workshop) {
  const dice = new Dice(58)
  for (let i = 0; i < 840; i++) {
    const theta = dice.value(0, TAU)
    const p = sub(mul(dial(theta), dice.value(0.49, 0.99)), front(dice.value(0.18, 15.94)))
    const wing = mul(dial(theta + Math.PI / 2), dice.value(0.0006, 0.0023))
    const tail = add(p, front(dice.value(0.016, 0.17)))
    w.face(p, add(add(p, wing), front(0.012)), tail, add(sub(p, wing), front(0.012)), i % 4 === 0 ? F.amber : F.mint)
  }
}

export function flares(w: Workshop) {
  for (let i = 0; i <= 8; i++) {
    const phase = i * 0.47
    for (let j = 0; j < 8; j++) {
      const theta = phase + (TAU * j) / 8
      const radius = j % 2 === 0 ? 0.25 : 0.14
      const p = add(mul(dial(theta), 0.922), front(0.069 - i * 2))
      const x = right(radius)
      const y = up(radius)
      w.raw(sub(sub(p, x), y), sub(add(p, x), y), add(add(p, x), y), add(sub(p, x), y), [0, 0], [1, 1])
    }
  }
}
