// The title page, ported from Game/Interface/Cover.swift. On Quest 3 it is the
// browser window; Begin passage opens the immersive session.
import cover from '../../Game/Assets.xcassets/Observatory.imageset/Observatory.png?url'
import { Chapter, chapterInfo } from './engine/archive'
import { Session } from './session'
import type { Stage } from './stage'
import './style.css'

// Load the stage right away so Begin can open the headset session while the
// click still counts as a user gesture.
const stageModule = import('./stage')
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const session = new Session()
let stage: Stage | null = null
let entering = false
let failed = false
let xrSupported = false

document.querySelector<HTMLElement>('.cover-art')!.style.backgroundImage = `url("${cover}")`

const SPEAKER_BODY = 'M3 9h4l5-5v16l-5-5H3Z'
const icons = {
  speaker: ['M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13'],
  mute: ['m16 9 6 6m0-6-6 6'],
}

function icon(strokes: string[]) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const body = document.createElementNS(ns, 'path')
  body.setAttribute('class', 'fill')
  body.setAttribute('d', SPEAKER_BODY)
  svg.append(body)
  for (const d of strokes) {
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', d)
    svg.append(path)
  }
  return svg
}

function beginLabel() {
  if (entering) return 'Opening…'
  if (resume()) return 'Continue'
  return session.started ? 'Begin again' : 'Begin passage'
}

const resume = () => session.started && session.game.chapter !== Chapter.escaped

function render() {
  const sound = $('sound')
  sound.replaceChildren(icon(session.sound ? icons.speaker : icons.mute))
  sound.setAttribute('aria-label', session.sound ? 'Mute sound' : 'Enable sound')
  $('summary').textContent = resume()
    ? `${session.game.completed} of 4 archives secured.\n${chapterInfo.title(session.game.chapter)} awaits.`
    : 'You are Archivist 07, the last machine on the life-support grid. Save the city’s memory before the void takes it.'
  $('begin-label').textContent = beginLabel()
  for (const id of ['begin', 'guide-open', 'flat']) ($(id) as HTMLButtonElement).disabled = entering
  $('restart').hidden = !resume()
  const status = $('status')
  if (failed) status.textContent = 'Close any other immersive experience, then try again.'
  else if (xrSupported) status.textContent = 'Full immersion  ·  Play seated or standing'
  else status.textContent = 'Open this page in the Meta Quest Browser on Quest 3 for full immersion.'
  status.classList.toggle('warning', failed)
  $('flat').hidden = xrSupported && !import.meta.env.DEV
}

// Browsers only start audio after a gesture. Music plays while the title is open, as on visionOS.
function wake() {
  session.soundscape.resume()
  void session.soundscape.load()
  session.music(true)
}
document.addEventListener('pointerdown', wake, { once: true })
document.addEventListener('keydown', wake, { once: true })

async function enter(mode: 'xr' | 'flat', restart = false) {
  if (entering || session.immersed) return
  entering = true
  failed = false
  render()
  wake()
  try {
    if (!stage) {
      const { Stage } = await stageModule
      stage = new Stage(session, document.body)
      stage.onExit = () => {
        $('cover').hidden = false
        $('flat-hud').hidden = true
        render()
      }
    }
    await stage.enter(mode)
    session.begin(restart || !resume())
    session.immersed = true
    if (mode === 'flat') {
      $('cover').hidden = true
      $('flat-hud').hidden = false
    }
  } catch (error) {
    console.error(error)
    failed = true
  } finally {
    entering = false
    render()
  }
}

$('begin').addEventListener('click', () => void enter(xrSupported ? 'xr' : 'flat'))
$('flat').addEventListener('click', () => void enter('flat'))
$('sound').addEventListener('click', () => {
  session.sound = !session.sound
  if (session.sound) wake()
  render()
})
$('guide-open').addEventListener('click', () => ($('guide').hidden = false))
$('guide-close').addEventListener('click', () => ($('guide').hidden = true))
$('restart').addEventListener('click', () => ($('confirm').hidden = false))
$('confirm-cancel').addEventListener('click', () => ($('confirm').hidden = true))
$('confirm-ok').addEventListener('click', () => {
  $('confirm').hidden = true
  void enter(xrSupported ? 'xr' : 'flat', true)
})
for (const id of ['guide', 'confirm']) {
  $(id).addEventListener('click', (event) => {
    if (event.target === event.currentTarget) $(id).hidden = true
  })
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    $('guide').hidden = true
    $('confirm').hidden = true
  }
})

// ?debug exposes the session and stage to automated checks.
const params = new URLSearchParams(location.search)
if (params.has('debug')) {
  Object.assign(window, { lastIndex: { session, stage: () => stage } })
}
// In development, ?emulate runs an emulated Quest 3 (Meta's IWER) so the headset
// path can be tried on a desktop browser. It never ships in a build.
if (import.meta.env.DEV && params.has('emulate')) {
  const { XRDevice, metaQuest3 } = await import('iwer')
  const device = new XRDevice(metaQuest3)
  device.installRuntime({ forceInstall: true })
  Object.assign(window, { xrDevice: device })
}

render()
try {
  xrSupported = (await navigator.xr?.isSessionSupported('immersive-vr')) ?? false
  render()
} catch {
  // Without WebXR the cover keeps offering the flat view.
}
