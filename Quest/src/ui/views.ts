// The console, folio, status and site labels, ported from Game/Interface.
import {
  Chapter,
  chapterInfo,
  CHAPTERS,
  FRAGMENTS,
  isRoom,
  operatorNote,
  Site,
} from '../engine/archive'
import { RESIDENTS, residentsOf } from '../engine/choir'
import { Sighting, SIGHTINGS, sightingsIn } from '../engine/vigil'
import { Session } from '../session'
import { COLORS, Icon, Painter } from './panel'

const pad2 = (n: number) => String(n).padStart(2, '0')

// MARK: Plaque

export const PLAQUE_WIDTH = 520

// A line of engraved text. Nothing on it can be pressed: the room is the interface.
export function drawPlaque(p: Painter, session: Session): number {
  const game = session.game
  const W = PLAQUE_WIDTH
  const message = session.transferring ? 'Hold still. The crystal is writing.' : session.notice || game.objective
  const lines = p.wrap(message, W - 60, 23, 'serif', 500)
  const tally = session.choir.tally(game)
  const H = 48 + lines.length * 30 + 20 + (tally ? 24 : 0)
  p.enamel(1, 1, W - 2, H - 2, 24)
  p.inscription(chapterInfo.title(game.chapter), 30, 32, 13)
  for (let i = 0; i < 4; i++) {
    const done = i < game.completed
    p.diamond(W - 36 - (3 - i) * 18, 31, 14, done, done ? COLORS.tide : COLORS.gold)
  }
  p.paragraph(lines, W / 2, 48, {
    size: 23,
    family: 'serif',
    weight: 500,
    leading: 30,
    align: 'center',
    color: session.notice ? COLORS.gold : COLORS.parchment,
  })
  if (tally) p.text(tally, W / 2, H - 26, { size: 17, weight: 500, color: COLORS.tide, align: 'center' })
  return H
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

// A nameplate for the mount, not a button.
export function drawSite(p: Painter, session: Session, site: Site): number {
  const title = siteTitle(session, site)
  const color = session.game.site === site ? COLORS.gold : COLORS.tide
  let size = 19
  while (size > 15 && p.measure(title, size, 'sans', 600) > 160) size -= 1
  const w = p.measure(title, size, 'sans', 600) + 32
  const x = (SITE_WIDTH - w) / 2
  p.roundRect(x, 6, w, 32, 6)
  p.ctx.fillStyle = 'rgba(6, 21, 24, 0.85)'
  p.ctx.fill()
  p.text(title, SITE_WIDTH / 2, 23, { size, weight: 600, color, align: 'center' })
  return 44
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
    const header = (eyebrow: string, title: string) => {
      const top = y
      at(() => p.inscription(eyebrow, pad, top + 25, 15))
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
        text(
          game.chapter === Chapter.escaped ? 'Toss this page away.' : 'Toss this page away. Pull another from the book.',
          17,
          COLORS.gold,
          500,
        )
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
            const sights = session.vigil.count(room)
            const tally = `${heard} / ${residentsOf(room).length} voices   ${sights} / ${sightingsIn(room).length} sights`
            p.text(tally, W - pad, top + 10, { size: 16, color: COLORS.gold, align: 'right', alpha: heard + sights > 0 ? 1 : 0.5 })
            p.paragraph(lines, pad + 40, top + 24, { size: 21, family: 'serif', leading: 29, alpha: saved ? 1 : 0.6 })
          })
          y += 24 + lines.length * 29 + 18
        }
        text('Toss this page away when you’re done.', 17, COLORS.gold, 500)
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
        header('Passage complete   /   04 of 04', 'The last index')
        prose(
          `The city fits in your hand. A kettle coming to the boil. A wheel skipping a tooth. A thousand people holding the same note.\n\nYou send the usual roll call. This time, you leave the line open.${
            session.choir.answer && `\n\n${session.choir.answer}`
          }`,
        )
        row([
          { title: 'Fragments', icon: 'book', action: () => session.openJournal() },
          { title: 'Look around', icon: 'scope', action: () => (session.sheet = null) },
          { title: 'Title', icon: 'arrowRight', primary: true, action: leave },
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

export type Caption = { kind: 'resident'; id: number } | { kind: 'whisper'; text: string } | { kind: 'sight'; sight: Sighting }

export function drawCaption(p: Painter, session: Session, caption: Caption | null): number {
  if (!caption) return 1
  if (caption.kind === 'sight') return drawSight(p, session, caption.sight)
  const who = caption.kind === 'resident' ? RESIDENTS[caption.id] : null
  const pad = 26
  const lines = p.wrap(`“${caption.kind === 'whisper' ? caption.text : who!.line}”`, CAPTION_WIDTH - pad * 2, 23, 'serif')
  const H = pad + 32 + 26 + lines.length * 31 + pad - 6
  p.enamel(1, 1, CAPTION_WIDTH - 2, H - 2, 26)
  p.text(who?.name ?? 'A voice at your ear', pad, pad + 13, { size: 25, family: 'serif', weight: 500, color: COLORS.gold })
  if (who) {
    const tally = `${session.choir.count(who.chapter)} / ${residentsOf(who.chapter).length}`
    p.text(tally, CAPTION_WIDTH - pad, pad + 13, { size: 16, color: COLORS.gold, align: 'right', alpha: 0.8 })
  }
  p.text(who?.trade ?? 'Keep listening for more', pad, pad + 40, { size: 17, weight: 500, color: COLORS.tide })
  p.paragraph(lines, pad, pad + 58, { size: 23, family: 'serif', leading: 31 })
  return H
}

// A line in the archivist's own log. It says what was seen, and never what it means.
function drawSight(p: Painter, session: Session, sight: Sighting): number {
  const pad = 26
  const lines = p.wrap(sight.line, CAPTION_WIDTH - pad * 2, 23, 'serif')
  const H = pad + 34 + lines.length * 31 + pad - 6
  p.enamel(1, 1, CAPTION_WIDTH - 2, H - 2, 26)
  p.inscription('Archivist 07   /   Log', pad, pad + 8, 14)
  p.text(`${session.vigil.seen.length} / ${SIGHTINGS.length}`, CAPTION_WIDTH - pad, pad + 8, { size: 16, color: COLORS.gold, align: 'right', alpha: 0.8 })
  p.paragraph(lines, pad, pad + 34, { size: 23, family: 'serif', leading: 31 })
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
