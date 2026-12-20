// A canvas-backed panel in 3D space, standing in for the SwiftUI attachments.
// Views draw in points; the panel keeps the hit rectangles of every button.
import * as THREE from 'three'

export const COLORS = {
  abyss: 'rgb(6, 21, 24)',
  gold: 'rgb(255, 207, 132)',
  parchment: 'rgb(255, 245, 221)',
  tide: 'rgb(134, 238, 218)',
  enamelTop: 'rgb(11, 42, 44)',
}

export const FONTS = {
  serif: '"New York", "Noto Serif", "Source Serif Pro", Georgia, "Times New Roman", serif',
  sans: '-apple-system, "SF Pro Text", Roboto, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  mono: '"SF Mono", "Roboto Mono", "Droid Sans Mono", Menlo, Consolas, monospace',
}

export type Icon =
  | 'pause'
  | 'book'
  | 'bookFill'
  | 'question'
  | 'minus'
  | 'plus'
  | 'close'
  | 'left'
  | 'right'
  | 'arrowRight'
  | 'arrowUpRight'
  | 'arrowUp'
  | 'arrowDown'
  | 'waves'
  | 'hand'
  | 'save'
  | 'house'
  | 'play'
  | 'scope'
  | 'reset'
  | 'back'
  | 'dotted'
  | 'speaker'
  | 'mute'

interface Fills {
  rest: string
  hovered: string
  pressed: string
}

function fill(state: { hovered: boolean; pressed: boolean }, fills: Fills) {
  if (state.pressed) return fills.pressed
  return state.hovered ? fills.hovered : fills.rest
}

const PRIMARY_FILLS: Fills = { rest: COLORS.gold, hovered: 'rgb(255, 222, 168)', pressed: 'rgb(222, 176, 104)' }
const COMMAND_FILLS: Fills = { rest: 'rgba(255,255,255,0.13)', hovered: 'rgba(255,255,255,0.24)', pressed: 'rgba(255,255,255,0.08)' }
const ROUND_FILLS: Fills = { rest: 'rgba(255,255,255,0.13)', hovered: 'rgba(255,255,255,0.26)', pressed: 'rgba(255,255,255,0.08)' }

export interface Button {
  id: string
  x: number
  y: number
  w: number
  h: number
  enabled: boolean
  action: () => void
}

const SCALE = 2

export class Painter {
  buttons: Button[] = []
  hover: string | null = null
  pressed: string | null = null
  dimmed = false

  constructor(readonly ctx: CanvasRenderingContext2D) {}

  font(size: number, family: keyof typeof FONTS = 'sans', weight = 400) {
    this.ctx.font = `${weight} ${size}px ${FONTS[family]}`
  }

  measure(text: string, size: number, family: keyof typeof FONTS = 'sans', weight = 400, tracking = 0) {
    this.font(size, family, weight)
    this.ctx.letterSpacing = `${tracking}px`
    const w = this.ctx.measureText(text).width
    this.ctx.letterSpacing = '0px'
    return w
  }

  text(
    text: string,
    x: number,
    y: number,
    opts: {
      size: number
      family?: keyof typeof FONTS
      weight?: number
      color?: string
      tracking?: number
      align?: CanvasTextAlign
      alpha?: number
    },
  ) {
    const c = this.ctx
    this.font(opts.size, opts.family ?? 'sans', opts.weight ?? 400)
    c.letterSpacing = `${opts.tracking ?? 0}px`
    c.fillStyle = opts.color ?? COLORS.parchment
    c.globalAlpha = (opts.alpha ?? 1) * (this.dimmed ? 0.45 : 1)
    c.textAlign = opts.align ?? 'left'
    c.textBaseline = 'middle'
    c.fillText(text, x, y)
    c.globalAlpha = 1
    c.letterSpacing = '0px'
  }

  // Word wrap. Returns the lines so callers can size their rows first.
  wrap(text: string, width: number, size: number, family: keyof typeof FONTS = 'sans', weight = 400): string[] {
    this.font(size, family, weight)
    const lines: string[] = []
    for (const paragraph of text.split('\n')) {
      let line = ''
      for (const word of paragraph.split(' ')) {
        const next = line ? `${line} ${word}` : word
        if (this.ctx.measureText(next).width > width && line) {
          lines.push(line)
          line = word
        } else {
          line = next
        }
      }
      lines.push(line)
    }
    return lines
  }

  paragraph(
    lines: string[],
    x: number,
    y: number,
    opts: {
      size: number
      family?: keyof typeof FONTS
      weight?: number
      color?: string
      leading: number
      alpha?: number
      align?: CanvasTextAlign
    },
  ) {
    lines.forEach((line, i) => this.text(line, x, y + opts.leading * (i + 0.5), opts))
    return lines.length * opts.leading
  }

  inscription(text: string, x: number, y: number, size = 14, align: CanvasTextAlign = 'left') {
    this.text(text.toUpperCase(), x, y, { size, family: 'mono', weight: 500, color: COLORS.gold, tracking: size * 0.14, align })
  }

  inscriptionWidth(text: string, size = 14) {
    return this.measure(text.toUpperCase(), size, 'mono', 500, size * 0.14)
  }

  roundRect(x: number, y: number, w: number, h: number, r: number) {
    const c = this.ctx
    c.beginPath()
    c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  }

  enamel(x: number, y: number, w: number, h: number, r = 32) {
    const c = this.ctx
    const gradient = c.createLinearGradient(x, y, x + w, y + h)
    gradient.addColorStop(0, COLORS.enamelTop)
    gradient.addColorStop(1, COLORS.abyss)
    this.roundRect(x, y, w, h, r)
    c.fillStyle = gradient
    c.globalAlpha = 0.97
    c.fill()
    c.globalAlpha = 1
    c.strokeStyle = 'rgba(255, 207, 132, 0.46)'
    c.lineWidth = 1.6
    c.stroke()
    this.roundRect(x + 5, y + 5, w - 10, h - 10, r - 5)
    c.strokeStyle = 'rgba(255, 207, 132, 0.12)'
    c.lineWidth = 1
    c.stroke()
  }

  divider(x: number, y: number, w: number, alpha = 0.36) {
    const c = this.ctx
    c.fillStyle = `rgba(255, 207, 132, ${alpha})`
    c.fillRect(x, y, w, 1.2)
  }

  private register(id: string, x: number, y: number, w: number, h: number, enabled: boolean, action: () => void) {
    this.buttons.push({ id, x, y, w, h, enabled: enabled && !this.dimmed, action })
    return { hovered: this.hover === id && enabled && !this.dimmed, pressed: this.pressed === id && enabled }
  }

  commandWidth(title: string) {
    return this.measure(title, 18, 'sans', 600) + 34 + 26 + 14
  }

  command(title: string, icon: Icon, x: number, y: number, opts: { primary?: boolean; enabled?: boolean; action: () => void }) {
    const enabled = opts.enabled ?? true
    const w = this.commandWidth(title)
    const h = 46
    const state = this.register(title, x, y, w, h, enabled, opts.action)
    const c = this.ctx
    this.roundRect(x, y, w, h, h / 2)
    const alpha = enabled && !this.dimmed ? 1 : 0.4
    if (opts.primary) {
      c.fillStyle = fill(state, PRIMARY_FILLS)
    } else {
      c.fillStyle = fill(state, COMMAND_FILLS)
    }
    c.globalAlpha = alpha
    c.fill()
    if (state.hovered) {
      c.strokeStyle = 'rgba(255, 245, 221, 0.6)'
      c.lineWidth = 1.5
      c.stroke()
    }
    const ink = opts.primary ? COLORS.abyss : COLORS.parchment
    drawIcon(c, icon, x + 17 + 13, y + h / 2, 22, ink)
    c.globalAlpha = 1
    this.text(title, x + 17 + 26 + 8, y + h / 2 + 1, { size: 18, weight: 600, color: ink, alpha })
    return w
  }

  round(id: string, icon: Icon, x: number, y: number, opts: { enabled?: boolean; action: () => void; badge?: boolean; size?: number }) {
    const enabled = opts.enabled ?? true
    const d = opts.size ?? 50
    const state = this.register(id, x, y, d, d, enabled, opts.action)
    const c = this.ctx
    const alpha = enabled && !this.dimmed ? 1 : 0.35
    c.globalAlpha = alpha
    c.beginPath()
    c.arc(x + d / 2, y + d / 2, d / 2, 0, Math.PI * 2)
    c.fillStyle = fill(state, ROUND_FILLS)
    c.fill()
    if (state.hovered) {
      c.strokeStyle = 'rgba(255, 245, 221, 0.6)'
      c.lineWidth = 1.5
      c.stroke()
    }
    drawIcon(c, icon, x + d / 2, y + d / 2, 24, COLORS.parchment)
    c.globalAlpha = 1
    if (opts.badge) {
      c.beginPath()
      c.arc(x + d - 8, y + 8, 6, 0, Math.PI * 2)
      c.fillStyle = COLORS.tide
      c.fill()
    }
    return d
  }

  toggle(title: string, value: boolean, x: number, y: number, w: number, action: () => void) {
    const h = 48
    const state = this.register(title, x, y, w, h, true, action)
    const c = this.ctx
    if (state.hovered) {
      this.roundRect(x - 10, y, w + 20, h, 14)
      c.fillStyle = 'rgba(255,255,255,0.08)'
      c.fill()
    }
    this.text(title, x, y + h / 2, { size: 20, weight: 500 })
    const tw = 58
    const th = 32
    const tx = x + w - tw
    const ty = y + (h - th) / 2
    this.roundRect(tx, ty, tw, th, th / 2)
    c.fillStyle = value ? COLORS.tide : 'rgba(255,255,255,0.2)'
    c.fill()
    c.beginPath()
    c.arc(value ? tx + tw - th / 2 : tx + th / 2, ty + th / 2, th / 2 - 3, 0, Math.PI * 2)
    c.fillStyle = 'white'
    c.fill()
  }

  // A capture rectangle with no drawing, for custom controls.
  area(id: string, x: number, y: number, w: number, h: number, enabled: boolean, action: () => void) {
    return this.register(id, x, y, w, h, enabled, action)
  }

  diamond(x: number, y: number, size: number, filled: boolean, color: string) {
    const c = this.ctx
    c.beginPath()
    c.moveTo(x, y - size / 2)
    c.lineTo(x + size * 0.36, y)
    c.lineTo(x, y + size / 2)
    c.lineTo(x - size * 0.36, y)
    c.closePath()
    if (filled) {
      c.fillStyle = color
      c.fill()
    } else {
      c.strokeStyle = color
      c.lineWidth = 1.6
      c.stroke()
    }
  }
}

export function drawIcon(c: CanvasRenderingContext2D, icon: Icon, x: number, y: number, size: number, color: string) {
  const s = size / 24
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.strokeStyle = color
  c.fillStyle = color
  c.lineWidth = 2.2
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const line = (...points: number[]) => polyline(c, points)
  switch (icon) {
    case 'pause':
      c.fillRect(-6, -8, 4, 16)
      c.fillRect(2, -8, 4, 16)
      break
    case 'play':
      c.beginPath()
      c.moveTo(-5, -8)
      c.lineTo(8, 0)
      c.lineTo(-5, 8)
      c.closePath()
      c.fill()
      break
    case 'book':
    case 'bookFill':
      drawBook(c, icon === 'bookFill')
      break
    case 'question':
      c.font = `700 20px ${FONTS.sans}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('?', 0, 1)
      break
    case 'minus':
      line(-8, 0, 8, 0)
      break
    case 'plus':
      line(-8, 0, 8, 0)
      line(0, -8, 0, 8)
      break
    case 'close':
      line(-6, -6, 6, 6)
      line(6, -6, -6, 6)
      break
    case 'left':
      line(3, -7, -4, 0, 3, 7)
      break
    case 'right':
      line(-3, -7, 4, 0, -3, 7)
      break
    case 'arrowRight':
      line(-8, 0, 8, 0)
      line(2, -6, 8, 0, 2, 6)
      break
    case 'arrowUpRight':
      line(-6, 6, 6, -6)
      line(-3, -6, 6, -6, 6, 3)
      break
    case 'arrowUp':
      line(0, 8, 0, -8)
      line(-6, -2, 0, -8, 6, -2)
      break
    case 'arrowDown':
      line(0, -8, 0, 8)
      line(-6, 2, 0, 8, 6, 2)
      break
    case 'waves':
      drawWaves(c)
      break
    case 'hand':
      c.beginPath()
      c.arc(0, -5, 3.5, 0, Math.PI * 2)
      c.stroke()
      line(0, -1.5, 0, 8)
      c.beginPath()
      c.arc(0, -5, 8, Math.PI * 1.15, Math.PI * 1.85)
      c.stroke()
      break
    case 'save':
      line(-8, 3, -8, 8, 8, 8, 8, 3)
      line(0, -9, 0, 4)
      line(-5, -1, 0, 4, 5, -1)
      break
    case 'house':
      line(-8, -1, 0, -8, 8, -1)
      line(-6, -3, -6, 8, 6, 8, 6, -3)
      break
    case 'scope':
      c.beginPath()
      c.arc(0, 0, 7, 0, Math.PI * 2)
      c.stroke()
      line(0, -10, 0, -4)
      line(0, 4, 0, 10)
      line(-10, 0, -4, 0)
      line(4, 0, 10, 0)
      break
    case 'reset':
    case 'back':
      drawTurn(c, icon === 'reset')
      break
    case 'dotted':
      drawDots(c)
      break
    case 'speaker':
    case 'mute':
      drawSpeaker(c, icon === 'mute')
      break
  }
  c.restore()
}

function polyline(c: CanvasRenderingContext2D, points: number[]) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.stroke()
}

function drawBook(c: CanvasRenderingContext2D, filled: boolean) {
  c.beginPath()
  c.moveTo(0, -6)
  c.quadraticCurveTo(-5, -9, -10, -7)
  c.lineTo(-10, 7)
  c.quadraticCurveTo(-5, 5, 0, 8)
  c.quadraticCurveTo(5, 5, 10, 7)
  c.lineTo(10, -7)
  c.quadraticCurveTo(5, -9, 0, -6)
  c.closePath()
  if (filled) c.fill()
  c.stroke()
  if (!filled) polyline(c, [0, -6, 0, 8])
}

function drawWaves(c: CanvasRenderingContext2D) {
  for (const dy of [-5, 1, 7]) {
    c.beginPath()
    c.moveTo(-9, dy)
    c.bezierCurveTo(-5, dy - 4, -2, dy + 4, 0, dy)
    c.bezierCurveTo(2, dy - 4, 5, dy + 4, 9, dy)
    c.stroke()
  }
}

// A circular arrow: reset turns clockwise, back turns the other way.
function drawTurn(c: CanvasRenderingContext2D, reset: boolean) {
  c.beginPath()
  if (reset) c.arc(0, 1, 7, -Math.PI * 0.6, Math.PI * 1.2)
  else c.arc(0, 1, 7, -Math.PI * 0.9, Math.PI * 0.1)
  c.stroke()
  if (reset) polyline(c, [-6, -9, -3.5, -5.5, -8, -3.5])
  else polyline(c, [-10, -3, -6, 1, -2, -3])
}

function drawDots(c: CanvasRenderingContext2D) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    c.beginPath()
    c.arc(Math.cos(a) * 7, Math.sin(a) * 7, 1.2, 0, Math.PI * 2)
    c.fill()
  }
}

function drawSpeaker(c: CanvasRenderingContext2D, muted: boolean) {
  c.beginPath()
  c.moveTo(-9, -3)
  c.lineTo(-5, -3)
  c.lineTo(0, -8)
  c.lineTo(0, 8)
  c.lineTo(-5, 3)
  c.lineTo(-9, 3)
  c.closePath()
  c.fill()
  if (muted) {
    polyline(c, [4, -4, 10, 4])
    polyline(c, [10, -4, 4, 4])
    return
  }
  for (const r of [5, 9]) {
    c.beginPath()
    c.arc(1, 0, r, -0.9, 0.9)
    c.stroke()
  }
}

export class Panel {
  readonly mesh: THREE.Mesh
  readonly canvas: HTMLCanvasElement
  readonly painter: Painter
  private readonly texture: THREE.CanvasTexture
  private readonly material: THREE.MeshBasicMaterial
  private contentHeight = 1
  private signature = ''

  constructor(
    readonly name: string,
    readonly widthPt: number,
    readonly maxHeightPt: number,
    private readonly draw: (p: Painter) => number,
    overlay = false,
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = Math.ceil(widthPt * SCALE)
    this.canvas.height = Math.ceil(maxHeightPt * SCALE)
    const ctx = this.canvas.getContext('2d')!
    this.painter = new Painter(ctx)
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 4
    this.texture.minFilter = THREE.LinearMipmapLinearFilter
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      toneMapped: false,
      depthWrite: false,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material)
    this.mesh.name = name
    this.mesh.renderOrder = overlay ? 12 : 10
    // Labels sit beside the mounts and would otherwise cut into them.
    this.material.depthTest = !overlay
    this.mesh.visible = false
  }

  // Redraws when the view's inputs or the pointer state changed.
  update(signature: string, force = false) {
    const full = `${signature}|${this.painter.hover}|${this.painter.pressed}`
    if (!force && full === this.signature) return
    this.signature = full
    const c = this.painter.ctx
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0)
    this.painter.buttons = []
    this.contentHeight = Math.min(this.maxHeightPt, Math.max(1, this.draw(this.painter)))
    const fraction = this.contentHeight / this.maxHeightPt
    this.texture.repeat.set(1, fraction)
    this.texture.offset.set(0, 1 - fraction)
    this.texture.needsUpdate = true
  }

  // Width in meters, as on visionOS where each attachment was scaled to a width.
  setWidth(meters: number) {
    this.mesh.scale.set(meters, (meters * this.contentHeight) / this.widthPt, 1)
  }

  // Converts a ray hit to a point in the view's coordinates.
  locate(uv: THREE.Vector2): { x: number; y: number } {
    return { x: uv.x * this.widthPt, y: (1 - uv.y) * this.contentHeight }
  }

  buttonAt(uv: THREE.Vector2): Button | null {
    const { x, y } = this.locate(uv)
    for (const b of this.painter.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b
    }
    return null
  }

  dispose() {
    this.texture.dispose()
    this.material.dispose()
    this.mesh.geometry.dispose()
  }
}
