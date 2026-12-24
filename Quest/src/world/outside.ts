// What lies beyond the windows, and where the last door leads. The clues agree with one
// another across rooms: the mountain, the hem of the sky and the shelf are one place.
import * as THREE from 'three'
import { Archive, Chapter } from '../engine/archive'
import { add, Dice, dial, FRONT, mul, radial, sub, TAU, turn, UP, V, ZERO } from '../engine/math'
import { bearing, CURTAIN, CURTAIN_DISTANCE, Echo, KETTLE, STREET, Twin, TWINS } from '../engine/vigil'
import { color, Palette } from './palette'
import { Finish as F, Workshop } from './workshop'

const up = (s: number): V => mul(UP, s)
const SKY_TINTS: V[] = [
  [0.2, 0.62, 0.6],
  [0.13, 0.57, 0.66],
  [0.24, 0.48, 0.56],
  [0.26, 0.36, 0.28],
  [0.18, 0.58, 0.6],
]

// MARK: Models

function lathe(w: Workshop, profile: [radius: number, y: number][], finish: F, sides = 40) {
  for (let i = 1; i < profile.length; i++) {
    const [r, y] = profile[i - 1]
    const [top, next] = profile[i]
    w.drum(up((y + next) / 2), r, next - y, finish, { sides, top, caps: false })
  }
}

// One meter across the shoulder, standing on its base.
function kettle(w: Workshop) {
  lathe(w, [[0.86, 0], [0.98, 0.08], [1.03, 0.3], [1, 0.58], [0.86, 0.84], [0.62, 1.02], [0.46, 1.08]], F.jade)
  w.band(up(0.05), 0.95, 0.05, F.brass, 48)
  w.band(up(1.07), 0.47, 0.05, F.brass, 40)
  lathe(w, [[0.44, 1.08], [0.3, 1.17], [0.06, 1.21]], F.jade, 32)
  w.star(up(1.29), 0.08, 0.09, F.gilt, 10)
  let last: V = [0.86, 0.42, 0]
  for (let i = 1; i <= 7; i++) {
    const f = i / 7
    const next: V = [0.86 + 0.72 * f, 0.42 + 0.62 * f * f + 0.12 * f, 0]
    w.rod(last, next, 0.32 - 0.17 * f, i === 7 ? F.brass : F.jade)
    last = next
  }
  w.ring(up(0.94), 0.8, 0.085, 0.1, F.bronze, undefined, { segments: 40, start: 0.12, sweep: Math.PI - 0.24 })
  for (const x of [-0.79, 0.79]) w.star([x, 1, 0], 0.075, 0.09, F.brass, 8)
}

// Every window on this street has the same address, so every window has the same person in it.
const PANES = { columns: 4, rows: 10, dx: 0.56, dy: 0.66, width: 0.38, height: 0.46 }
const pane = (i: number, j: number): V => [(i - (PANES.columns - 1) / 2) * PANES.dx, -0.75 - j * PANES.dy, 1.33]

function street(w: Workshop) {
  w.box([0, -8, 0], [2.6, 16, 2.6], F.ink)
  w.box([0, 0.12, 0], [2.86, 0.24, 2.86], F.slate)
  w.box([0, 0.5, 0], [1.9, 0.6, 1.9], F.ink)
  w.box([0, 0.84, 0], [2.06, 0.1, 2.06], F.slate)
  for (const x of [-1.22, 1.22]) w.box([x, -8, 1.3], [0.16, 16, 0.12], F.slate)
  for (let j = 0; j < PANES.rows; j++) {
    for (let i = 0; i < PANES.columns; i++) {
      const c = pane(i, j)
      w.box(c, [PANES.width, PANES.height, 0.02], F.amber)
      w.box(add(c, [0, -PANES.height / 2 - 0.03, 0.05]), [PANES.width + 0.08, 0.04, 0.12], F.bronze)
    }
  }
}

function pacers(w: Workshop) {
  for (let j = 0; j < PANES.rows; j++) {
    for (let i = 0; i < PANES.columns; i++) {
      const c = add(pane(i, j), [0, 0, 0.018])
      w.box(add(c, [0, -0.1, 0]), [0.1, 0.25, 0.006], F.ink)
      w.box(add(c, [0, 0.02, 0]), [0.075, 0.03, 0.006], F.ink)
      w.box(add(c, [0, 0.085, 0]), [0.068, 0.085, 0.006], F.ink, turn(0.2, FRONT))
    }
  }
}

function pavilion(w: Workshop, lit: boolean) {
  w.drum(up(-1.62), 4, 0.3, F.slate, { sides: 40 })
  for (const r of [3.98, 3.7]) w.band(up(-1.45), r, 0.06, F.brass, 40)
  // A stack of rock, deep enough to go down into the cloud.
  const dice = new Dice(77)
  for (let i = 0; i < 26; i++) {
    const y = -2.1 - i * 0.62
    const r = 3.3 - i * 0.045
    w.box([dice.value(-0.5, 0.5), y, dice.value(-0.5, 0.5)], [r * 1.7, 0.9, r * 1.7], i % 2 ? F.slate : F.ink, turn(dice.value(0, TAU)))
  }
  for (let i = 0; i < 10; i++) {
    const a = (TAU * (i + 0.5)) / 10
    const foot = mul(radial(a), 3.75)
    w.box(add(foot, up(0.75)), [0.3, 4.4, 0.3], F.bronze, turn(a))
    w.box(add(foot, up(2.75)), [0.5, 0.16, 0.5], F.gilt, turn(a))
    w.rod(add(foot, up(-0.7)), add(mul(radial(a + TAU / 10), 3.75), up(-0.7)), 0.07, F.brass)
  }
  w.drum(up(3.1), 4.15, 0.5, F.jade, { sides: 40 })
  w.band(up(3.32), 4.2, 0.1, F.gilt, 40)
  lathe(w, [[3.9, 3.35], [3.5, 4.2], [2.6, 5], [1.4, 5.5], [0.2, 5.75]], F.oxidized)
  w.star(up(6.3), 0.24, 0.8, F.gilt)
  // Lamplight on the far wall, so whoever stands at the table reads as a silhouette.
  for (let i = -7; i < 7; i++) {
    const p = mul(radial((i * Math.PI) / 14), 3.5)
    const q = mul(radial(((i + 1) * Math.PI) / 14), 3.5)
    w.face(add(q, up(-1.4)), add(p, up(-1.4)), add(p, up(2.9)), add(q, up(2.9)), lit ? F.amber : F.ink)
  }
  w.drum([0, -0.98, -2], 0.75, 0.84, F.ink, { sides: 28, top: 1.05 })
  w.band([0, -0.56, -2], 1.08, 0.06, F.brass, 32)
  if (lit) return
  // The way out, left standing open on the table.
  w.ring([0, -0.1, -2.2], 0.4, 0.07, 0.08, F.mint, undefined, { segments: 32 })
  w.box([0.56, -0.12, -2.4], [0.05, 0.72, 0.36], F.brass, turn(0.5))
}

// Archivist 07, or something built from the same drawings.
function machine(w: Workshop) {
  lathe(w, [[0.34, -1.45], [0.26, -0.95], [0.42, -0.45], [0.44, -0.2], [0.2, -0.06]], F.bronze, 20)
  w.drum(up(0.02), 0.09, 0.16, F.ink, { sides: 12 })
  w.drum(up(0.27), 0.23, 0.36, F.bronze, { sides: 20 })
  lathe(w, [[0.23, 0.45], [0.16, 0.56], [0.03, 0.6]], F.brass, 20)
  w.ring([0, 0.28, -0.23], 0.12, 0.05, 0.06, F.gilt, undefined, { segments: 24 })
  w.star([0, 0.28, -0.24], 0.075, 0.075, F.mint, 8)
  for (const x of [-0.44, 0.44]) w.star([x, -0.26, 0], 0.13, 0.16, F.brass, 8)
}

function readingGlass(w: Workshop) {
  w.ring(ZERO, 0.2, 0.05, 0.05, F.gilt, undefined, { segments: 32 })
  w.rod([0, -0.22, 0], [0, -0.6, 0], 0.06, F.brass)
}

export function cage(w: Workshop, number: number) {
  lathe(w, [[1.02, 0], [1.02, 0.1], [0.92, 0.16], [0.92, 0.22]], F.bronze)
  w.drum(up(0.19), 0.93, 0.04, F.slate, { sides: 40 })
  w.band(up(0.1), 1.03, 0.03, F.gilt, 48)
  const rib = (a: number, f: number): V => {
    const bend = Math.max(0, f - 0.5) * 2
    return add(mul(radial(a), 0.9 * Math.cos((bend * Math.PI) / 2)), up(0.2 + 1.25 * Math.min(f, 0.5) * 2 + 0.75 * Math.sin((bend * Math.PI) / 2)))
  }
  for (let i = 0; i < 12; i++) {
    const a = (TAU * (i + 0.5)) / 12
    for (let k = 0; k < 12; k++) w.rod(rib(a, k / 12), rib(a, (k + 1) / 12), 0.03, F.brass)
  }
  for (const y of [0.82, 1.45]) w.band(up(y), 0.91, 0.028, F.gilt, 48)
  w.star(up(2.28), 0.07, 0.17, F.gilt)
  w.ring(up(2.5), 0.12, 0.025, 0.025, F.brass, undefined, { segments: 24 })
  // The little door, swung out, and one stud for each time this has been tried.
  w.local([0, 0.5, -0.94], () => {
    w.ring(ZERO, 0.2, 0.035, 0.05, F.gilt, undefined, { segments: 28 })
    w.local([-0.2, 0, -0.02], turn(-2), () => w.ring([0.2, 0, 0], 0.17, 0.05, 0.03, F.brass, undefined, { segments: 28 }))
  })
  for (let i = 0; i < number; i++) w.star([(i - (number - 1) / 2) * 0.09, 0.05, -1.04], 0.025, 0.035, F.flame, 4)
}

function washing(w: Workshop) {
  w.exposure = 2.5
  const sag = (x: number) => 0.9 - 0.45 * (1 - (x / 4) ** 2)
  for (const x of [-4, 4]) w.box([x, -0.7, 0], [0.09, 3.4, 0.09], F.cedar)
  for (let i = -8; i < 8; i++) w.rod([i / 2, sag(i / 2), 0], [(i + 1) / 2, sag((i + 1) / 2), 0], 0.025, F.ink)
  const cloth: [x: number, width: number, drop: number, finish: F][] = [
    [-2.9, 1.3, 1.2, F.paper],
    [-1.4, 0.7, 0.8, F.coral],
    [-0.4, 0.5, 0.65, F.indigo],
    [1, 1.5, 1.3, F.paper],
    [2.6, 0.7, 0.9, F.amber],
  ]
  for (const [x, width, drop, finish] of cloth) {
    w.box([x, sag(x) - drop / 2, 0], [width, drop, 0.02], finish)
    for (const s of [-0.38, 0.38]) w.box([x + s * width, sag(x), 0.02], [0.04, 0.14, 0.04], F.cedar)
  }
}

function wing(w: Workshop, side: number) {
  const z = (s: number): V => [0, 0, s]
  const elbow: V = [side * 0.55, 0.12, -0.02]
  const tip: V = [side * 1.25, 0, 0.16]
  for (const flip of [1, -1]) {
    const [a, b] = flip * side > 0 ? [z(-0.14), z(0.16)] : [z(0.16), z(-0.14)]
    const [c, d] = flip * side > 0 ? [add(elbow, z(0.15)), add(elbow, z(-0.12))] : [add(elbow, z(-0.12)), add(elbow, z(0.15))]
    w.face(a, b, c, d, F.paper, 2)
    w.face(d, c, tip, tip, F.slate, 2)
  }
}

// MARK: Painted surfaces

function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// An ordinary morning. The horizon sits exactly halfway up.
function morning(): THREE.Texture {
  return canvasTexture(2048, 1024, (c) => {
    const dice = new Dice(611)
    const fill = (style: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
      c.fillStyle = style
      c.fillRect(x, y, w, h)
    }
    const sky = c.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0, '#6fb1e0')
    sky.addColorStop(0.65, '#bfe0ee')
    sky.addColorStop(1, '#fdf0d6')
    fill(sky, 0, 0, 2048, 512)
    for (let i = 0; i < 15; i++) {
      const x = dice.value(0, 2048)
      const y = dice.value(70, 400)
      for (let k = 0; k < 26; k++) {
        const r = dice.value(14, 46)
        c.fillStyle = `rgba(255, 252, 244, ${dice.value(0.05, 0.16)})`
        c.beginPath()
        c.ellipse(x + dice.value(-130, 130), y + dice.value(-14, 12), r * 1.8, r * 0.6, 0, 0, TAU)
        c.fill()
      }
    }
    const sea = c.createLinearGradient(0, 512, 0, 1024)
    sea.addColorStop(0, '#9fcfd8')
    sea.addColorStop(0.3, '#4f9db5')
    sea.addColorStop(1, '#2f7a96')
    fill(sea, 0, 512, 2048, 512)
    for (let i = 0; i < 1500; i++) {
      const f = dice.value()
      const y = 514 + 330 * f * f
      fill(`rgba(255, 255, 250, ${dice.value(0.08, 0.4)})`, dice.value(0, 2048), y, dice.value(4, 26) * (0.4 + f), 1 + 2 * f)
    }
    // A sail, a headland, and a village with nothing the matter with it.
    c.fillStyle = '#fffaf0'
    c.beginPath()
    c.moveTo(905, 509)
    c.lineTo(905, 482)
    c.lineTo(922, 509)
    c.fill()
    fill('#7a4a33', 897, 509, 28, 5)
    const land = (color: string, shore: number, points: [number, number][]) => {
      c.fillStyle = color
      c.beginPath()
      c.moveTo(points[0][0], shore)
      points.forEach(([x, y], i) => {
        const [px, py] = points[Math.max(0, i - 1)]
        c.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2)
      })
      c.lineTo(points[points.length - 1][0], points[points.length - 1][1])
      c.lineTo(points[points.length - 1][0], shore)
      c.fill()
    }
    land('#86a98c', 530, [[1030, 516], [1120, 496], [1240, 470], [1380, 452], [1600, 440], [2048, 410]])
    land('#6f9a5c', 1024, [[930, 600], [985, 566], [1100, 552], [1230, 530], [1420, 512], [1700, 500], [2048, 480]])
    for (let i = 0; i < 15; i++) {
      const x = 1108 + i * 56 + dice.value(-14, 14)
      const y = 550 - (x - 1108) * 0.075
      const s = dice.value(15, 24)
      fill(i % 4 === 1 ? '#f3d9b0' : '#fbf6ea', x, y - s, s * 1.3, s)
      c.fillStyle = i % 3 ? '#b4553c' : '#5b6b78'
      c.beginPath()
      c.moveTo(x - 3, y - s)
      c.lineTo(x + s * 0.65, y - s * 1.7)
      c.lineTo(x + s * 1.3 + 3, y - s)
      c.fill()
      fill('#48616e', x + s * 0.3, y - s * 0.7, s * 0.25, s * 0.3)
    }
    land('#7fae57', 1024, [[0, 578], [300, 572], [640, 580], [980, 590], [1300, 582], [1700, 570], [2048, 560]])
    for (let i = 0; i < 5200; i++) {
      const x = dice.value(0, 2048)
      const y = dice.value(596, 1024)
      const h = dice.value(5, 22)
      c.strokeStyle = ['#94c065', '#5f8f46', '#a9cc78', '#4d7d3c'][i % 4]
      c.lineWidth = 1.6
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + dice.value(-5, 7), y - h)
      c.stroke()
      if (i % 37 === 0) fill(i % 2 ? '#fff6d8' : '#f2b84b', x, y - h, 4, 4)
    }
  })
}

function wallpaper(): THREE.Texture {
  const texture = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#f3ead6'
    c.fillRect(0, 0, 512, 512)
    for (let x = 0; x < 512; x += 128) {
      c.fillStyle = 'rgba(214, 196, 158, 0.28)'
      c.fillRect(x, 0, 60, 512)
    }
    const sprig = (x: number, y: number) => {
      c.strokeStyle = '#7d9a78'
      c.lineWidth = 2.5
      c.beginPath()
      c.moveTo(x, y + 20)
      c.quadraticCurveTo(x - 5, y + 5, x + 1, y - 8)
      c.stroke()
      for (const [dx, dy, turned] of [[-9, 6, 0.6], [8, 0, -0.6]]) {
        c.fillStyle = '#9db592'
        c.beginPath()
        c.ellipse(x + dx, y + dy, 9, 4, turned, 0, TAU)
        c.fill()
      }
      c.fillStyle = '#c9705a'
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.arc(x + 1 + 6 * Math.cos((i * TAU) / 5), y - 13 + 6 * Math.sin((i * TAU) / 5), 4, 0, TAU)
        c.fill()
      }
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) sprig(30 + i * 128, 48 + j * 128 + (i % 2) * 64)
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

// The edge of the night, seen close: folds, stitched stars and a gilt hem.
function drapery(): THREE.Texture {
  return canvasTexture(512, 1024, (c) => {
    for (let x = 0; x < 512; x++) {
      const fold = 0.5 + 0.5 * Math.sin(x * 0.062 + 1.3 * Math.sin(x * 0.017))
      c.fillStyle = `rgb(${10 + 24 * fold}, ${24 + 40 * fold}, ${48 + 62 * fold})`
      c.fillRect(x, 0, 1, 1024)
    }
    const dice = new Dice(31)
    for (let i = 0; i < 120; i++) {
      const x = dice.value(0, 512)
      const y = dice.value(0, 960)
      const r = dice.value(1.5, 4.5)
      c.strokeStyle = 'rgba(255, 226, 160, 0.9)'
      c.lineWidth = 1.4
      c.beginPath()
      c.moveTo(x - r, y)
      c.lineTo(x + r, y)
      c.moveTo(x, y - r)
      c.lineTo(x, y + r)
      c.stroke()
    }
    c.fillStyle = '#b98a45'
    c.fillRect(0, 984, 512, 40)
    c.fillStyle = '#ffdf9e'
    for (let x = 6; x < 512; x += 26) c.fillRect(x, 994, 15, 5)
    // It fades into the painted sky away from the gap.
    const fade = c.createLinearGradient(0, 0, 512, 0)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(0.3, 'rgba(0,0,0,0.9)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = fade
    c.fillRect(0, 0, 512, 1024)
  })
}

// MARK: Scene

const ROOM = { z: -35, jamb: 9.5, lintel: 21, height: 40 }
const PATCH = { width: 96, height: 48 } // How much of the world the morning painting covers.

export class Outside {
  readonly root = new THREE.Group()
  // Light that falls inside the room, so it scales with the room.
  readonly spill = new THREE.Group()
  draws = 0
  glass = false // Whether the player is holding the reading glass up.
  private time = 0
  private readonly owned: { dispose(): void }[] = []
  private readonly twin: Twin | undefined
  private readonly echo: Echo
  private pacer: THREE.Object3D | null = null
  private double: { object: THREE.Object3D; glow: THREE.Object3D; arm: THREE.Object3D; glass: THREE.Object3D; water: THREE.Object3D } | null = null
  private readonly gulls: { body: THREE.Group; wings: THREE.Object3D[] }[] = []
  private readonly steam: THREE.Sprite[] = []
  private plume = { at: ZERO, size: 1, rise: 1 }
  private laundry: THREE.Object3D | null = null

  constructor(
    private readonly palette: Palette,
    readonly chapter: Chapter,
  ) {
    this.root.name = 'outside'
    this.twin = TWINS[chapter]
    this.echo = new Echo(this.twin?.delay ?? 0)
    if (chapter === Chapter.escaped) {
      this.kitchen()
    } else {
      if (chapter === Chapter.scriptorium) this.addStreet()
      if (chapter >= Chapter.cistern) this.addMountain()
      if (this.twin) this.addTwin(this.twin)
      const gap = CURTAIN[chapter]
      if (gap) this.addCurtain(gap)
    }
    this.pose()
  }

  dispose() {
    for (const o of this.owned) o.dispose()
  }

  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing)
    return thing
  }

  // Finishes seen through a depth of lit cloud, thicker toward the bottom.
  private hazed(amount: number, low: number, high: number, side: THREE.Side = THREE.FrontSide) {
    const material = this.own(new THREE.MeshBasicMaterial({ map: this.palette.surfaces, toneMapped: false, side }))
    const haze = { value: color(SKY_TINTS[Math.min(this.chapter, 4)]) }
    const range = { value: new THREE.Vector3(amount, low, high) }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { haze, range })
      shader.vertexShader = `varying float vRise;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRise = position.y;',
      )
      shader.fragmentShader = `uniform vec3 haze;\nuniform vec3 range;\nvarying float vRise;\n${shader.fragmentShader}`.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb = mix(haze, diffuseColor.rgb, (1.0 - range.x) * smoothstep(range.y, range.z, vRise));',
      )
    }
    material.customProgramCacheKey = () => 'last-index-haze'
    return material
  }

  // Above 1, a finish looks sunlit.
  private plain(light = 1) {
    const tint = new THREE.Color(light, light, light * 0.94)
    return this.own(new THREE.MeshBasicMaterial({ map: this.palette.surfaces, color: tint, toneMapped: false }))
  }

  // `smooth` samples only the middle of each finish, for curves and for things too big to show worn edges.
  private mesh(material: THREE.Material, build: (w: Workshop) => void, parent: THREE.Object3D = this.root, smooth = 1) {
    const w = new Workshop()
    build(w)
    if (smooth < 1) {
      w.mesh.uv = w.mesh.uv.map((x, i) => {
        const tiles = i % 2 ? 16 : 8
        const middle = (Math.floor(x * tiles) + 0.5) / tiles
        return middle + (x - middle) * smooth
      })
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(w.mesh.positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(w.mesh.uv, 2))
    geometry.setIndex(w.mesh.triangles)
    const mesh = new THREE.Mesh(geometry, material)
    parent.add(mesh)
    this.draws += 1
    return mesh
  }

  private glow(tint: number, size: number, opacity: number) {
    const material = this.own(
      new THREE.SpriteMaterial({ map: this.palette.halo, color: tint, opacity, transparent: true, depthWrite: false, toneMapped: false }),
    )
    const sprite = new THREE.Sprite(material)
    sprite.scale.setScalar(size)
    sprite.renderOrder = -3
    this.draws += 1
    return sprite
  }

  private addStreet() {
    const group = new THREE.Group()
    group.position.set(...bearing(STREET.degrees, STREET.distance, STREET.top))
    group.rotation.y = (-STREET.degrees * Math.PI) / 180
    this.root.add(group)
    const material = this.hazed(0.12, -15, -5)
    this.mesh(material, street, group)
    this.pacer = this.mesh(material, pacers, group)
  }

  private addMountain() {
    // Mostly cloud at first. Each crossing leaves less doubt about what it is.
    const haze = [1, 0.2, 0.16, 0.12, 0.08][this.chapter]
    const at = bearing(KETTLE.degrees, KETTLE.distance, KETTLE.base)
    const enamel = this.hazed(haze, -0.35, 0.45)
    enamel.color.setScalar(0.42)
    const mountain = this.mesh(enamel, kettle, this.root, 0.06)
    mountain.position.set(...at)
    mountain.scale.setScalar(KETTLE.scale)
    mountain.rotation.y = (-KETTLE.degrees * Math.PI) / 180 + Math.PI
    const spout = new THREE.Vector3(1.6, 1.25, 0).multiplyScalar(KETTLE.scale).applyEuler(mountain.rotation).add(mountain.position)
    this.addSteam(spout.toArray() as V, 6, 19, SKY_TINTS[Math.min(this.chapter, 4)])
  }

  private addSteam(at: V, size: number, rise: number, tint: V) {
    this.plume = { at, size, rise }
    for (let i = 0; i < 9; i++) {
      const puff = this.glow(0xffffff, size, 0.3)
      // In front of the low cloud, so the plume can be followed down to its source.
      puff.renderOrder = 2
      puff.material.color.copy(color(tint)).lerp(new THREE.Color(0xffffff), 0.6)
      this.steam.push(puff)
      this.root.add(puff)
    }
  }

  private addTwin(twin: Twin) {
    const group = new THREE.Group()
    group.position.set(...twin.at)
    group.scale.setScalar(twin.scale)
    // It faces this window.
    group.rotation.y = Math.PI - (twin.degrees * Math.PI) / 180
    this.root.add(group)
    const haze = [0.4, 0.32, 0.22, 0.1, 0.35][this.chapter]
    this.mesh(this.hazed(haze, -9, -2), (w) => pavilion(w, twin.lit), group)
    if (!twin.lit) return
    const near = this.hazed(haze * 0.5, -9, -2)
    this.mesh(near, machine, group)
    const object = this.mesh(near, (w) => w.star(ZERO, 0.2, 0.32, F.flame, 6), group)
    const arm = this.mesh(near, (w) => w.box([0, 0, 0.5], [0.12, 0.12, 1], F.brass), group)
    const glass = this.mesh(near, readingGlass, group)
    glass.position.set(0, 0.28, -0.75)
    glass.visible = false
    const water = this.mesh(near, (w) => w.drum(ZERO, 3.6, 0.08, F.sea, { sides: 40 }), group)
    const glow = this.glow(0xffb84d, 2.4, 0.75)
    group.add(glow)
    this.double = { object, glow, arm, glass, water }
  }

  private painting = () => {
    const texture = this.own(morning())
    return this.own(new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, side: THREE.DoubleSide }))
  }

  // A stretch of the morning painting with its horizon at eye level.
  private view(width: number, low: number, high: number, scale = 1) {
    const geometry = new THREE.PlaneGeometry(width, high - low)
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      const x = (uv.getX(i) - 0.5) * width
      const y = low + uv.getY(i) * (high - low)
      uv.setXY(i, 0.5 + x / (PATCH.width * scale), 0.5 + y / (PATCH.height * scale))
    }
    const mesh = new THREE.Mesh(geometry, this.painting())
    mesh.position.y = (low + high) / 2
    this.draws += 1
    return mesh
  }

  private addCurtain(gap: number) {
    const group = new THREE.Group()
    group.position.set(0, 0, CURTAIN_DISTANCE)
    group.rotation.y = Math.PI
    this.root.add(group)
    const low = -2.6
    const high = 34
    const daylight = this.view(gap, -4.4, high, 0.8)
    group.add(daylight)
    // Hides whatever passes behind the night, without hiding the night.
    const blind = this.own(new THREE.MeshBasicMaterial({ colorWrite: false }))
    const cloth = this.own(
      new THREE.MeshBasicMaterial({ map: this.own(drapery()), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    )
    for (const side of [-1, 1]) {
      const occluder = new THREE.Mesh(new THREE.PlaneGeometry(16, high + 8), blind)
      occluder.position.set(side * (gap / 2 + 8), (high - 8) / 2, 0.7)
      occluder.renderOrder = 1
      const fold = new THREE.Mesh(new THREE.PlaneGeometry(4.5, high - low), cloth)
      fold.position.set(side * (gap / 2 + 2.05), (high + low) / 2, 0.9)
      fold.scale.x = side
      fold.renderOrder = -4
      group.add(occluder, fold)
      this.draws += 2
    }
    if (this.chapter >= Chapter.confluence) this.addGulls(group, 1.5, 0.4, 3)
    if (this.chapter === Chapter.table) {
      this.laundry = this.mesh(this.plain(1.6), washing, group, 0.1)
      this.laundry.position.set(0.3, 0.9, 0.2)
      this.laundry.scale.setScalar(0.85)
      this.laundry.renderOrder = 2
    }
    this.addSpill(gap)
  }

  // Daylight on the floor and across the table. It's the only light in the room with no lamp.
  private addSpill(gap: number) {
    const material = this.own(
      new THREE.MeshBasicMaterial({ color: 0xdcefff, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, vertexColors: true }),
    )
    const half = 0.05 + gap * 0.035
    // The gap is dead behind, so the blade runs straight at the player and over the table.
    const strips: [y: number, z0: number, z1: number, near: number, far: number][] = [
      [-1.438, 4.95, -0.35, 1, 0.7],
      [-0.553, -0.8, -3.2, 0.8, 0],
    ]
    for (const [y, z0, z1, bright, dim] of strips) {
      const xs = [-1.6 * half, -half, half, 1.6 * half]
      const positions: number[] = []
      const colors: number[] = []
      for (const [z, level] of [[z0, bright], [z1, dim]]) {
        xs.forEach((x, i) => {
          positions.push(x, y, z)
          colors.push(1, 1, 1, i === 0 || i === 3 ? 0 : level)
        })
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
      geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6])
      const strip = new THREE.Mesh(geometry, material)
      this.spill.add(strip)
      this.draws += 1
    }
  }

  private addGulls(parent: THREE.Object3D, size: number, z: number, count: number) {
    const material = this.plain(1.5)
    for (let i = 0; i < count; i++) {
      const body = new THREE.Group()
      const trunk = this.mesh(material, (w) => w.star(ZERO, 0.09, 0.32, F.paper, 6), body)
      trunk.rotation.x = Math.PI / 2
      const wings = [-1, 1].map((side) => this.mesh(material, (w) => wing(w, side), body))
      for (const m of [trunk, ...wings]) m.renderOrder = 2
      body.scale.setScalar(size * (1 - 0.22 * i))
      body.userData.z = z - 0.1 * i
      parent.add(body)
      this.gulls.push({ body, wings })
    }
  }

  // MARK: Beyond the last door

  private kitchen() {
    const solid = this.plain(1.75)
    const top = -1.66
    const floor = -17
    this.mesh(solid, (w) => {
      // The table is a door, laid flat. Its panels, its knob and its bare hinge plates are all here.
      for (let i = 0; i < 8; i++) w.box([0, top - 0.45, -7.9 + i * 2.25], [42, 0.9, 2.25], F.cedar)
      for (const x of [-10.4, 10.4]) {
        for (const z of [-8, 7]) w.box([x, top + 0.04, z], [17, 0.16, 0.3], F.leather)
        for (const dx of [-8.4, 8.4]) w.box([x + dx, top + 0.04, -0.5], [0.3, 0.16, 15.3], F.leather)
      }
      w.local([19.6, top, -4.6], () => {
        w.drum(up(0.08), 0.95, 0.16, F.bronze)
        w.drum(up(0.5), 0.3, 0.8, F.brass, { sides: 20 })
        lathe(w, [[0.3, 0.8], [0.8, 1.05], [0.95, 1.4], [0.75, 1.75], [0.05, 1.9]], F.gilt, 28)
      })
      // The census. The whole street wrote at once.
      w.local([5.6, top + 0.02, -5.4], turn(-0.22), () => {
        w.box(ZERO, [5.4, 0.03, 4], F.paper)
        const dice = new Dice(3000)
        for (let row = 0; row < 15; row++) {
          for (let column = 0; column < 3; column++) {
            const width = dice.value(0.7, 1.4)
            w.box([-1.7 + column * 1.75 - (1.4 - width) / 2, 0.02, -1.72 + row * 0.245], [width, 0.012, 0.06], row % 5 === column ? F.indigo : F.ink)
          }
        }
      })
      w.rod([8.9, top + 0.2, -7.2], [12.2, top + 0.2, -5.6], 0.32, F.coral)
      w.rod([8.5, top + 0.2, -7.4], [8.9, top + 0.2, -7.2], 0.18, F.paper)
    }, this.root, 0.3)
    this.mesh(solid, (w) => {
      // A cup, put down in a hurry.
      w.local([-4.6, top, -7], () => {
        lathe(w, [[0.6, 0], [0.62, 0.1], [0.88, 0.9], [0.95, 1.35]], F.paper, 32)
        w.drum(up(1.16), 0.88, 0.02, F.leather)
        w.band(up(1.35), 0.95, 0.07, F.indigo, 40)
        w.ring([1.08, 0.75, 0], 0.32, 0.1, 0.1, F.paper, undefined, { segments: 24, start: -1.7, sweep: 3.4 })
      })
    }, this.root, 0.06)
    this.mesh(solid, (w) => this.walls(w, floor), this.root, 0.3)
    this.paper(floor)
    const pot = this.mesh(solid, kettle, this.root, 0.06)
    pot.position.set(-9.2, top, -6.4)
    pot.scale.setScalar(3)
    pot.rotation.y = 0.5
    const spout = new THREE.Vector3(1.6, 1.2, 0).multiplyScalar(3).applyEuler(pot.rotation).add(pot.position)
    this.addSteam(spout.toArray() as V, 1.5, 7, [0.95, 0.95, 0.92])

    // Where you came from. The night is still going on in there.
    const home = new THREE.Group()
    home.position.set(0, top, 5.4)
    home.scale.setScalar(2.5)
    this.root.add(home)
    this.mesh(solid, (w) => cage(w, 7), home)
    const night = this.own(new THREE.MeshBasicMaterial({ map: this.palette.sky, toneMapped: false, side: THREE.DoubleSide }))
    const sky = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.84, 1.24, 48, 1, true), night)
    sky.position.y = 0.83
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.8, 40, 12, 0, TAU, 0, Math.PI / 2), this.own(new THREE.MeshBasicMaterial({ color: 0x07182c, toneMapped: false })))
    dome.position.y = 1.45
    dome.scale.y = 0.9
    home.add(sky, dome)
    this.draws += 2

    const world = this.view(PATCH.width * 2, -34, 48, 2)
    world.position.z = -76
    this.root.add(world)
    this.laundry = this.mesh(solid, washing, this.root, 0.1)
    this.laundry.position.set(-3.6, -3.4, -58)
    this.laundry.scale.setScalar(1.9)
    const sky3 = new THREE.Group()
    sky3.position.set(0, 0, -56)
    this.root.add(sky3)
    this.addGulls(sky3, 1.25, 0, 3)
  }

  // Sprigged wallpaper, brightest around the doorway.
  private paper(floor: number) {
    const { z, jamb, lintel, height } = ROOM
    const texture = this.own(wallpaper())
    const wall = (width: number, tall: number, light: number, at: V, spin = 0) => {
      const geometry = new THREE.PlaneGeometry(width, tall)
      const uv = geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / 9, (uv.getY(i) * tall) / 9)
      const material = this.own(new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(light), toneMapped: false }))
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(...at)
      mesh.rotation.y = spin
      this.root.add(mesh)
      this.draws += 1
      return mesh
    }
    const middle = (floor + height) / 2
    const side = 52 - jamb
    wall(side, height - floor, 0.8, [-(jamb + side / 2), middle, z])
    wall(side, height - floor, 0.8, [jamb + side / 2, middle, z])
    wall(2 * jamb, height - lintel, 0.8, [0, (height + lintel) / 2, z])
    wall(84, height - floor, 0.92, [-52, middle, z + 42], Math.PI / 2)
    wall(84, height - floor, 0.92, [52, middle, z + 42], -Math.PI / 2)
    wall(104, height - floor, 1, [0, middle, z + 84], Math.PI)
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(108, 88), this.own(new THREE.MeshBasicMaterial({ color: 0xe6dcc4, toneMapped: false })))
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.set(0, height + 1, z + 42)
    this.root.add(ceiling)
    this.draws += 1
  }

  private walls(w: Workshop, floor: number) {
    const { z, jamb, lintel, height } = ROOM
    for (const side of [-1, 1]) {
      w.box([side * (jamb + 0.7), (floor + lintel) / 2, z + 0.4], [1.8, lintel - floor, 1.4], F.jade)
      // The curtain that had been the night.
      for (let i = 0; i < 6; i++) {
        const x = side * (jamb + 0.4 + i * 1.15)
        w.drum([x, 3.4, z + 2.1 + 0.35 * (i % 2)], 0.75, 38, F.indigo, { sides: 12 })
        for (let k = 0; k < 9; k++) w.star([x, -11 + k * 3.7 + 1.3 * (i % 3), z + 2.9 + 0.35 * (i % 2)], 0.1, 0.16, F.gilt, 4)
      }
    }
    w.box([0, lintel + 0.7, z + 0.4], [2 * jamb + 3.2, 1.8, 1.4], F.jade)
    w.rod([-17, 22.7, z + 2.3], [17, 22.7, z + 2.3], 0.35, F.brass)
    // Bare hinges. The door is under your feet.
    for (const y of [-9, 2, 14]) {
      w.box([-jamb + 0.24, y, z + 0.9], [0.1, 2.6, 0.9], F.brass)
      w.rod([-jamb + 0.35, y - 1.5, z + 1.25], [-jamb + 0.35, y + 1.5, z + 1.25], 0.26, F.gilt)
    }
    for (let i = 0; i < 18; i++) w.box([-51 + i * 6, floor - 0.5, 6], [5.9, 1, 84], F.leather)
    for (let i = 0; i < 9; i++) w.box([-48 + i * 12, height, 6], [2.4, 2.6, 84], F.cedar)
    // Six earlier archives.
    w.box([31.4, 4.6, z + 3.4], [33.5, 0.7, 6.4], F.cedar)
    for (const x of [17, 31, 45]) w.box([x, 3.2, z + 2], [0.7, 2.8, 3.6], F.leather)
    for (let i = 0; i < 6; i++) {
      w.local([17.4 + i * 5.55, 4.95, z + 3.6], turn(Math.PI - 0.62), 2.35, () => cage(w, i + 1))
    }
    // A chair, pushed back.
    w.local([-24, 0, 1], turn(Math.PI / 2 + 0.35), () => {
      for (const x of [-4, 4]) w.rod([x, floor, 0], [x * 1.08, 7.4, 1.6], 0.7, F.leather)
      for (const y of [1, 4, 6.6]) w.box([0, y, 1.1], [8.4, 1.3, 0.35], F.cedar)
    })
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 4
      w.rod([-9 + 18 * (i % 2), floor, -6 + 12 * Math.floor(i / 2)], add([-9 + 18 * (i % 2), -2.5, -6 + 12 * Math.floor(i / 2)], mul(dial(a), 0.4)), 1, F.leather)
    }
  }

  // MARK: Motion

  // Follows the player's hands. The twin repeats them after its delay.
  update(dt: number, game: Archive, artifact: THREE.Object3D | undefined) {
    this.time += dt
    const at = (artifact?.position.toArray() ?? [0, 0, -1.2]) as V
    this.echo.record({ t: this.time, at, scale: artifact?.scale.x ?? 1, glass: this.glass, water: game.flooded })
    this.pose()
  }

  private pose() {
    const t = this.time
    if (this.pacer) {
      // Paces the width of the room, pausing at each end.
      const walk = Math.max(-1, Math.min(1, 1.9 * Math.sin(t * 0.42)))
      this.pacer.position.set(0.12 * walk, 0.012 * Math.abs(Math.sin(t * 3.4)) * (Math.abs(walk) < 1 ? 1 : 0), 0)
    }
    this.poseTwin()
    this.gulls.forEach(({ body, wings }, i) => {
      const a = t * (0.23 + 0.04 * i) + i * 2.1
      body.position.set(4.6 * Math.sin(a), 5.2 + 1.7 * i + 0.8 * Math.sin(a * 1.7), body.userData.z)
      body.rotation.set(0, Math.cos(a) > 0 ? -Math.PI / 2.6 : Math.PI / 2.6, 0.25 * Math.cos(a))
      const beat = 0.5 * Math.sin(t * 5 + i) * Math.max(0, Math.sin(t * 0.6 + i))
      wings[0].rotation.z = -beat - 0.12
      wings[1].rotation.z = beat + 0.12
    })
    this.steam.forEach((puff, i) => {
      const f = (t * 0.045 + i / this.steam.length) % 1
      const { at, size, rise } = this.plume
      const sway = Math.sin(f * 5 + i) * size * 0.22
      puff.position.set(at[0] + sway + f * size * 0.4, at[1] + f * rise, at[2])
      puff.scale.setScalar(size * (0.35 + 1.3 * f))
      const base = 0.6 * Math.sin(Math.PI * Math.min(1, f * 1.05))
      puff.material.opacity = base
      // Keep a crossing's fade working on a material whose opacity is animated.
      if (puff.material.userData.base) puff.material.userData.base.opacity = base
    })
    if (this.laundry) this.laundry.rotation.x = 0.09 * Math.sin(t * 1.1) + 0.04 * Math.sin(t * 2.3)
  }

  private poseTwin() {
    const double = this.double
    const moment = this.echo.replay()
    if (!double) return
    const { object, glow, arm, glass, water } = double
    const seen = moment?.at ?? ([-0.635, -0.1, -1.58] as V)
    // Across the fold left and right agree with yours, as in a mirror. Wide gestures carry further.
    const p: V = [-1.5 * seen[0], 0.15 + 1.4 * seen[1], Math.min(-1, seen[2] * 0.95)]
    object.position.set(...p)
    object.scale.setScalar(0.6 + 0.6 * (moment?.scale ?? 1))
    glow.position.set(...p)
    const shoulder: V = [p[0] < 0 ? -0.44 : 0.44, -0.28, 0]
    const reach = sub(p, shoulder)
    arm.position.set(...shoulder)
    arm.lookAt(arm.parent!.localToWorld(new THREE.Vector3(...p)))
    arm.scale.set(1, 1, Math.hypot(...reach))
    glass.visible = moment?.glass ?? false
    water.visible = moment?.water ?? false
    water.position.y = -0.95
  }
}
