// The console, folio, status and site labels, ported from Game/Interface.
import {
  Chapter,
  chapterInfo,
  CHAPTERS,
  FRAGMENTS,
  isRoom,
  Measure,
  measureLabel,
  operatorNote,
  Site,
  usesGravity,
  usesWater,
} from '../engine/archive'
import { RESIDENTS, residentsOf } from '../engine/choir'
import { Session } from '../session'
import { COLORS, drawIcon, Icon, Painter } from './panel'

const pad2 = (n: number) => String(n).padStart(2, '0')

interface Item {
  width: number
  draw: (x: number) => void
}

// MARK: Console.swift

export const CONSOLE_WIDTH = 754

export function drawConsole(p: Painter, session: Session): number {
  const game = session.game
  const W = CONSOLE_WIDTH
  const padX = 27
  const busy = session.busy
  // Measure the objective first so the card can grow to two lines.
  const message = session.notice || game.objective
  const lines = p.wrap(message, W - padX * 2, 21, 'sans', 500).slice(0, 2)
  const textHeight = Math.max(42, lines.length * 27)
  const H = 19 + 40 + 7 + textHeight + 7 + 1 + 7 + 62 + 19
  p.enamel(1, 1, W - 2, H - 2)
  let y = 19
  // Header
  const label = isRoom(game.chapter) ? `${pad2(game.chapter + 1)}  /  04` : 'Origin'
  p.inscription(label, padX, y + 20, 15)
  const labelWidth = p.inscriptionWidth(label, 15)
  p.text(chapterInfo.title(game.chapter), padX + labelWidth + 12, y + 21, { size: 25, family: 'serif', weight: 500 })
  let tag = 'PELAGOS'
  if (game.sealed) tag = 'STORED'
  else if (isRoom(game.chapter)) tag = chapterInfo.archive(game.chapter).toUpperCase()
  const tagWidth = p.measure(tag, 14, 'mono', 500, 1.5)
  p.text(tag, W - padX, y + 20, { size: 14, family: 'mono', weight: 500, color: COLORS.tide, tracking: 1.5, align: 'right' })
  const crystalWidth = 13 * 2 + 4 * 15 + 3 * 7
  const cx = W - padX - tagWidth - 12 - crystalWidth
  const crystal = p.area('crystal', cx, y, crystalWidth, 40, !busy, () => session.inspectCrystal())
  p.roundRect(cx, y, crystalWidth, 40, 20)
  p.ctx.fillStyle = crystal.hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)'
  p.ctx.fill()
  for (let i = 0; i < 4; i++) {
    const done = i < game.completed
    p.diamond(cx + 13 + 7.5 + i * 22, y + 20, 17, done, done ? COLORS.tide : COLORS.gold)
  }
  y += 40 + 7
  // Objective or notice
  p.paragraph(lines, padX, y + (textHeight - lines.length * 27) / 2, {
    size: 21,
    weight: 500,
    leading: 27,
    color: session.notice ? COLORS.gold : COLORS.parchment,
  })
  y += textHeight + 7
  p.divider(padX, y, W - padX * 2)
  y += 1 + 7
  // Controls
  p.dimmed = busy
  const rowY = y + 6
  p.round('Pause', 'pause', padX, rowY, { action: () => (session.sheet = { kind: 'settings' }) })
  p.round('Fragments', session.unread ? 'bookFill' : 'book', padX + 60, rowY, {
    action: () => session.openJournal(),
    badge: session.unread,
  })
  p.round('Clue', 'question', W - padX - 50, rowY, { action: () => (session.sheet = { kind: 'hint' }) })
  p.dimmed = false
  const items = controls(p, session, rowY)
  const total = items.reduce((s, i) => s + i.width, 0) + 10 * Math.max(0, items.length - 1)
  const left = padX + 120
  const right = W - padX - 60
  let x = left + (right - left - total) / 2
  for (const item of items) {
    item.draw(x)
    x += item.width + 10
  }
  return H
}

// The shrink and enlarge controls with the current measure between them.
function scaleControls(p: Painter, session: Session, y: number): Item[] {
  const game = session.game
  const busy = session.busy
  const table = game.chapter === Chapter.table
  const label = table ? game.bodyLabel : measureLabel(game.measure)
  return [
    {
      width: 50,
      draw: (x) =>
        p.round('Shrink', 'minus', x, y, {
          enabled: !busy && (table ? game.bodyStep < 2 : game.measure !== Measure.small),
          action: () => session.scale(-1),
        }),
    },
    {
      width: 53,
      draw: (x) => p.text(label, x + 26.5, y + 26, { size: 23, weight: 600, color: COLORS.gold, align: 'center' }),
    },
    {
      width: 50,
      draw: (x) =>
        p.round('Enlarge', 'plus', x, y, {
          enabled: !busy && (table ? game.bodyStep > 0 : game.measure !== Measure.large),
          action: () => session.scale(1),
        }),
    },
  ]
}

function controls(p: Painter, session: Session, y: number): Item[] {
  const game = session.game
  const busy = session.busy
  const command = (title: string, icon: Icon, action: () => void, primary = false): Item => ({
    width: p.commandWidth(title),
    draw: (x) => p.command(title, icon, x, y + 2, { primary, enabled: !busy, action }),
  })
  const scale = () => scaleControls(p, session, y)
  if (session.transferring) {
    const text = `Serializing  /  ${chapterInfo.archive(game.chapter)}`
    return [{ width: p.inscriptionWidth(text), draw: (x) => p.inscription(text, x, y + 25) }]
  }
  if (game.sealed) return [command('Cross passage', 'arrowUpRight', () => session.act({ kind: 'cross' }), true)]
  if (game.solved) {
    return [
      command(`Serialize ${chapterInfo.archive(game.chapter).toLowerCase()}`, 'save', () => session.act({ kind: 'serialize' }), true),
    ]
  }
  if (game.chapter === Chapter.table) {
    const items: Item[] = [{ width: p.inscriptionWidth('Self'), draw: (x) => p.inscription('Self', x, y + 25) }, ...scale()]
    if (game.canEscape) items.push(command('Escape', 'arrowUpRight', () => session.act({ kind: 'cross' }), true))
    return items
  }
  if (!isRoom(game.chapter)) return []
  const items: Item[] = []
  if (game.site === 'hand') items.push(...scale())
  else if (game.chapter === Chapter.scriptorium) {
    items.push(command('Lift prism', 'hand', () => session.act({ kind: 'tap', site: game.site }), true))
  }
  if (usesWater(game.chapter)) {
    items.push(command(game.flooded ? 'Drain' : 'Flood', 'waves', () => session.act({ kind: 'water' })))
  }
  if (usesGravity(game.chapter)) {
    items.push(
      command(game.inverted ? 'Gravity down' : 'Gravity up', game.inverted ? 'arrowDown' : 'arrowUp', () =>
        session.act({ kind: 'gravity' }),
      ),
    )
  }
  return items
}

// MARK: SiteButton

export const SITE_WIDTH = 197

export function siteTitle(session: Session, site: Site) {
  const game = session.game
  if (game.site === site) return chapterInfo.artifact(game.chapter)
  switch (site) {
    case 'cradle':
      return game.site === 'hand' ? 'Put back' : 'Cradle'
    case 'middle':
      return chapterInfo.middle(game.chapter)
    case 'receiver':
      return chapterInfo.receiver(game.chapter)
    case 'hand':
      return chapterInfo.artifact(game.chapter)
  }
}

export function drawSite(p: Painter, session: Session, site: Site): number {
  const game = session.game
  const title = siteTitle(session, site)
  const enabled = (game.site === site || game.site === 'hand') && !session.busy
  const x = 8
  const y = 4
  const w = 181
  const h = 41
  const state = p.area(site, x, y, w, h, enabled, () => session.act({ kind: 'tap', site }))
  const c = p.ctx
  c.globalAlpha = enabled ? 1 : 0.5
  p.roundRect(x, y, w, h, h / 2)
  c.fillStyle = state.hovered ? 'rgba(20, 60, 62, 0.97)' : 'rgba(6, 21, 24, 0.95)'
  c.fill()
  c.strokeStyle = state.hovered ? 'rgba(255, 207, 132, 0.9)' : 'rgba(255, 207, 132, 0.46)'
  c.lineWidth = 1.2
  c.stroke()
  c.globalAlpha = 1
  const color = game.site === site ? COLORS.gold : COLORS.tide
  let size = 19
  while (size > 15 && p.measure(title, size, 'sans', 600) > w - 58) size -= 1
  const textWidth = p.measure(title, size, 'sans', 600)
  const start = x + (w - textWidth - 30) / 2
  p.ctx.globalAlpha = enabled ? 1 : 0.5
  drawIcon(p.ctx, game.site === site ? 'hand' : 'dotted', start + 10, y + h / 2, 20, color)
  p.ctx.globalAlpha = 1
  p.text(title, start + 30, y + h / 2 + 1, { size, weight: 600, color, alpha: enabled ? 1 : 0.5 })
  return h + 8
}

// MARK: Folio.swift

export const FOLIO_WIDTH = 628

export function drawFolio(p: Painter, session: Session, leave: () => void): number {
  const sheet = session.sheet
  if (!sheet) return 1
  const W = FOLIO_WIDTH
  const pad = 36
  const inner = W - pad * 2
  const game = session.game
  // Draw twice: once to measure, once on the card. Drawing is cheap at this size.
  const pass = (draw: boolean) => {
    let y = pad
    const ops: (() => void)[] = []
    const at = (f: () => void) => {
      if (draw) ops.push(f)
    }
    const header = (eyebrow: string, title: string, close = true) => {
      const top = y
      at(() => p.inscription(eyebrow, pad, top + 25, 15))
      if (close) {
        at(() =>
          p.round('Close', 'close', W - pad - 50, top, {
            action: () => (session.sheet = game.chapter === Chapter.escaped ? { kind: 'farewell' } : null),
          }),
        )
      }
      y += 50 + 12
      const titleTop = y
      at(() => p.text(title, pad, titleTop + 24, { size: 40, family: 'serif' }))
      y += 50 + 21
    }
    const prose = (body: string) => {
      const lines = p.wrap(body, inner, 24, 'serif')
      const top = y
      at(() => p.paragraph(lines, pad, top, { size: 24, family: 'serif', leading: 34 }))
      y += lines.length * 34 + 21
    }
    const text = (body: string, size: number, color: string, weight = 400) => {
      const lines = p.wrap(body, inner, size, 'sans', weight)
      const top = y
      at(() => p.paragraph(lines, pad, top, { size, weight, leading: size * 1.35, color }))
      y += lines.length * size * 1.35 + 21
    }
    const divider = (alpha = 0.3) => {
      const top = y
      at(() => p.divider(pad, top, inner, alpha))
      y += 1 + 21
    }
    const row = (items: { title: string; icon: Icon; primary?: boolean; action: () => void }[], spread = false) => {
      const top = y
      at(() => {
        if (spread && items.length === 2) {
          p.command(items[0].title, items[0].icon, pad, top, items[0])
          const w = p.commandWidth(items[1].title)
          p.command(items[1].title, items[1].icon, W - pad - w, top, items[1])
          return
        }
        let x = pad
        for (const item of items) x += p.command(item.title, item.icon, x, top, item) + 12
      })
      y += 46 + 21
    }

    switch (sheet.kind) {
      case 'record': {
        const index = sheet.index
        const record = FRAGMENTS[index]
        header(`Fragment   ${pad2(index + 1)}  /  ${pad2(FRAGMENTS.length)}`, record.owner)
        y -= 10
        text(record.source, 18, COLORS.tide, 500)
        prose(`“${record.text}”`)
        divider(0.42)
        const top = y
        at(() => {
          p.round('Previous fragment', 'left', pad, top, { enabled: index > 0, action: () => session.showLog(index - 1) })
          p.round('Next fragment', 'right', W - pad - 50, top, {
            enabled: index < session.latest,
            action: () => session.showLog(index + 1),
          })
          const count = session.latest + 1
          const spacing = 22
          const start = W / 2 - ((count - 1) * spacing) / 2
          for (let n = 0; n < count; n++) {
            const x = start + n * spacing
            const s = p.area(`fragment-${n}`, x - 10, top + 10, 20, 30, n !== index, () => session.showLog(n))
            p.diamond(x, top + 25, s.hovered ? 18 : 14, n === index, COLORS.gold)
          }
        })
        y += 50
        break
      }
      case 'manifest':
        header('Life support   /   Archivist 07', 'Carry crystal')
        for (const room of CHAPTERS.filter(isRoom)) {
          const saved = room < game.completed
          const top = y
          const lines = p.wrap(saved ? operatorNote(room) : 'Awaiting transfer', inner - 40, 21, 'serif')
          at(() => {
            p.diamond(pad + 9, top + 12, 18, saved, saved ? COLORS.tide : COLORS.gold)
            p.inscription(chapterInfo.archive(room), pad + 40, top + 10, 16)
            const heard = session.choir.count(room)
            const voices = `${heard} / ${residentsOf(room).length} voices`
            p.text(voices, W - pad, top + 10, { size: 16, color: COLORS.gold, align: 'right', alpha: heard > 0 ? 1 : 0.5 })
            p.paragraph(lines, pad + 40, top + 24, { size: 21, family: 'serif', leading: 29, alpha: saved ? 1 : 0.6 })
          })
          y += 24 + lines.length * 29 + 18
        }
        break
      case 'hint':
        header('Operator assistance', chapterInfo.title(game.chapter))
        prose(game.hint)
        divider()
        if (isRoom(game.chapter)) text(session.choir.whisper(game), 20, COLORS.gold, 500)
        text(
          'Hold the trigger or pinch to carry. Release at a green rim to place. Flick the thumbstick, use two hands or the dial to change scale. Let go mid-swing to throw. Shake or tap a held object to ring it.',
          20,
          COLORS.tide,
        )
        break
      case 'settings': {
        header('Progress saved on device', 'Passage paused')
        const top = y
        at(() => {
          p.toggle('Sound', session.sound, pad, top, inner, () => (session.sound = !session.sound))
          p.toggle('Reduce motion', session.still, pad, top + 56, inner, () => (session.still = !session.still))
        })
        y += 112 + 14
        const actions = [
          {
            title: 'Recenter',
            icon: 'scope' as Icon,
            action: () => {
              session.recenter += 1
              session.sheet = null
            },
          },
        ]
        if (!game.sealed && game.chapter !== Chapter.escaped) {
          actions.push({ title: 'Reset chamber', icon: 'reset', action: () => (session.sheet = { kind: 'reset' }) })
        }
        row(actions)
        divider()
        row(
          [
            { title: 'Return to title', icon: 'house', action: leave },
            { title: 'Resume', icon: 'play', primary: true, action: () => (session.sheet = null) },
          ],
          true,
        )
        break
      }
      case 'reset':
        header('Local restoration', 'Reset this chamber?')
        prose('Earlier archives and recovered fragments will be kept.')
        row([
          { title: 'Keep playing', icon: 'back', action: () => (session.sheet = null) },
          {
            title: 'Reset room',
            icon: 'reset',
            primary: true,
            action: () => {
              session.sheet = null
              session.act({ kind: 'restart' })
            },
          },
        ])
        break
      case 'farewell':
        header('Passage complete   /   04 of 04', 'The last index', false)
        prose(
          `The city fits in your hand. A kettle coming to the boil. A wheel skipping a tooth. A thousand people holding the same note.\n\nYou send the usual roll call. This time, you leave the line open.${
            session.choir.answer && `\n\n${session.choir.answer}`
          }`,
        )
        row([
          { title: 'Read fragments', icon: 'book', action: () => session.showLog(session.latest) },
          { title: 'Return to title', icon: 'arrowRight', primary: true, action: leave },
        ])
        break
    }
    return { height: y - 21 + pad, ops }
  }
  const measured = pass(false)
  p.enamel(1, 1, W - 2, measured.height - 2)
  for (const op of pass(true).ops) op()
  return measured.height
}

// MARK: Residents

export const CAPTION_WIDTH = 470

export function drawCaption(p: Painter, session: Session, id: number): number {
  const who = RESIDENTS[id]
  const pad = 26
  const lines = p.wrap(`“${who.line}”`, CAPTION_WIDTH - pad * 2, 23, 'serif')
  const H = pad + 32 + 26 + lines.length * 31 + pad - 6
  p.enamel(1, 1, CAPTION_WIDTH - 2, H - 2, 26)
  p.text(who.name, pad, pad + 13, { size: 25, family: 'serif', weight: 500, color: COLORS.gold })
  const tally = `${session.choir.count(who.chapter)} / ${residentsOf(who.chapter).length}`
  p.text(tally, CAPTION_WIDTH - pad, pad + 13, { size: 16, color: COLORS.gold, align: 'right', alpha: 0.8 })
  p.text(who.trade, pad, pad + 40, { size: 17, weight: 500, color: COLORS.tide })
  p.paragraph(lines, pad, pad + 58, { size: 23, family: 'serif', leading: 31 })
  return H
}

// MARK: Status

export function drawStatus(p: Painter, session: Session, failed: boolean, spin: number, leave: () => void): number {
  const W = 520
  if (failed) {
    const lines = p.wrap('This chamber couldn’t be opened. Your progress is saved.', W - 64, 20, 'sans', 500)
    const H = 32 + lines.length * 28 + 16 + 46 + 32
    p.enamel(1, 1, W - 2, H - 2)
    p.paragraph(lines, W / 2, 32, { size: 20, weight: 500, leading: 28, align: 'center' })
    const w = p.commandWidth('Return to title')
    p.command('Return to title', 'house', (W - w) / 2, 32 + lines.length * 28 + 16, { action: leave })
    return H
  }
  const H = 150
  p.enamel(1, 1, W - 2, H - 2)
  const c = p.ctx
  c.beginPath()
  c.arc(W / 2, 54, 14, spin, spin + Math.PI * 1.4)
  c.strokeStyle = COLORS.parchment
  c.lineWidth = 3
  c.lineCap = 'round'
  c.stroke()
  p.inscription(`Reconstructing  /  ${chapterInfo.title(session.game.chapter)}`, W / 2, 104, 14, 'center')
  return H
}
