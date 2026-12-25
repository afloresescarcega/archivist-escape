// The immersive stage, ported from the Stage and Observatory in Game/Interface/Observatory.swift.
// It runs as an immersive-vr WebXR session on Quest 3, or on a flat screen with a mouse.
import * as THREE from 'three'
import { Archive, Chapter, ArchiveData, isRoom, Measure, Site } from './engine/archive'
import { RESIDENTS } from './engine/choir'
import { impact } from './engine/fluid'
import { cupped, haul, OVERTURNED, Twist } from './engine/hands'
import { Grip, Layout } from './engine/handling'
import { V } from './engine/math'
import { Session } from './session'
import { BuiltRoom, buildRoom, loadLightmapWords } from './world/build'
import { Part } from './world/blueprint'
import { Gallery, isShown } from './world/gallery'
import { lightmapURL, loadTexture, Palette, reveal } from './world/palette'
import { ChoirView } from './world/choir'
import { Instruments, Tool } from './world/instruments'
import { Lens } from './world/lens'
import { Crossing, PassageScene } from './world/passage'
import { Button, Panel } from './ui/panel'
import { Caption, CAPTION_WIDTH, drawCaption, drawFolio, drawPlaque, drawSite, drawStatus, FOLIO_WIDTH, PLAQUE_WIDTH, SITE_WIDTH } from './ui/views'
import { Illumination } from './world/builders'

type Hover =
  | { kind: 'panel'; panel: Panel; button: Button | null; distance: number; point: THREE.Vector3 }
  | { kind: 'part'; part: Part; distance: number; point: THREE.Vector3 }
  | { kind: 'light'; id: number; distance: number; point: THREE.Vector3 }
  | { kind: 'tool'; tool: Tool; distance: number; point: THREE.Vector3 }

interface Pointer {
  id: string
  source: XRInputSource | null
  ray: THREE.Ray
  grip: THREE.Vector3 | null
  gap: number // Between thumb and index fingertips, on a tracked hand.
  pinch: THREE.Vector3 | null // Between thumb and index finger, or the controller's grip.
  wrist: THREE.Quaternion
  down: boolean
  tracked: boolean
  hover: Hover | null
  press: Hover | null
  line: THREE.Line
  dot: THREE.Mesh
  hand: THREE.InstancedMesh | null
  body: THREE.Object3D | null
  stick: { flicked: boolean }
  felt: string // What the controller last ticked for, so each target is felt once.
}

// How far two hands must stretch or squeeze per scale step, in doublings of their distance.
// The first step comes at about 1.2 times the starting distance, the second at 1.8.
const STRETCH = 0.56

// Meters between finger and thumb when a tracked hand starts and stops counting as pinched.
const PINCHED = 0.02
const PARTED = 0.045

interface Drag {
  pointer: Pointer
  distance: number
  start: THREE.Vector3
}

type Hauled = 'passage' | 'model' | 'journal' | 'carrier' | 'seal'
const HAULED: Hauled[] = ['passage', 'model', 'journal', 'carrier', 'seal']

// Anything a hand has hold of besides the artifact.
type Hold = { pointer: Pointer } & (
  | { kind: 'twist'; tool: 'valve' | 'glass'; twist: Twist; near: boolean; turned: number; told: boolean }
  | { kind: 'haul'; target: Hauled; from: { hand: V; pitch: number }; pulled: number }
  | { kind: 'crystal'; distance: number; home: boolean }
  | { kind: 'lens'; keyed: boolean } // `keyed` means the space bar is holding it up.
  | { kind: 'page'; distance: number; start: THREE.Vector3; trail: Grip }
)

const SITES: Site[] = ['cradle', 'middle', 'receiver']
const JOINTS: XRHandJoint[] = [
  'wrist',
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-metacarpal',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-metacarpal',
  'middle-finger-phalanx-proximal',
  'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal',
  'middle-finger-tip',
  'ring-finger-metacarpal',
  'ring-finger-phalanx-proximal',
  'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal',
  'ring-finger-tip',
  'pinky-finger-metacarpal',
  'pinky-finger-phalanx-proximal',
  'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal',
  'pinky-finger-tip',
]

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.02, 400)
  readonly anchor = new THREE.Group()
  private palette: Palette | null = null
  current: Gallery | null = null
  private corridor: PassageScene | null = null
  private crossing: Crossing | null = null
  failed = false
  private stationary = false
  private requested: Chapter | null = null
  private token = 0
  private readonly worker: Worker | null = null
  private readonly jobs = new Map<number, (room: BuiltRoom | null) => void>()
  private nextJob = 1
  private readonly panels: { plaque: Panel; folio: Panel; status: Panel; caption: Panel; sites: Record<Site, Panel> }
  private readonly pointers = new Map<string, Pointer>()
  private drag: Drag | null = null
  private magnify: { pointer: Pointer | null; distance: number; start: number | null; at: THREE.Vector3 } | null = null
  private mode: 'xr' | 'flat' | null = null
  private gazes = false // Pinches follow the eyes, as on Vision Pro, and tracked hands only pose.
  private xrSession: XRSession | null = null
  private alignPending = true
  private recenter = 0
  private lastTime: number | null = null
  private readonly head = new THREE.Vector3()
  private fingertips: { left: V | null; right: V | null } = { left: null, right: null }
  private readonly look = { yaw: 0, pitch: 0, dragging: false, moved: 0, x: 0, y: 0 }
  private syncedVersion = -1
  private syncedRoom: Gallery | null = null
  private elapsed = 0
  private wheelTime = 0
  private choir: ChoirView | null = null
  private choirRoom: Gallery | null = null
  private caption: { says: Caption; until: number; about?: string; at?: V } | null = null
  private instruments: Instruments | null = null
  private lens: Lens | null = null
  private farewellAt: number | null = null
  private nextGull = 0
  private hold: Hold | null = null
  private squeeze: { a: Pointer; b: Pointer; distance: number } | null = null
  private readonly page = new THREE.Vector3() // How far the open page has been dragged.
  private fling: { velocity: THREE.Vector3; age: number } | null = null
  private ear = { held: 0, heard: false }
  private nextBeacon = 0
  private answerAt: number | null = null
  onExit?: () => void

  constructor(
    readonly session: Session,
    host: HTMLElement,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x061518)
    this.renderer.xr.enabled = true
    this.renderer.xr.setReferenceSpaceType('local-floor')
    this.renderer.xr.setFoveation(0.5)
    host.appendChild(this.renderer.domElement)
    this.renderer.domElement.className = 'stage'
    this.anchor.position.set(0, 1.62, 0)
    this.scene.add(this.anchor)
    this.scene.add(this.camera)
    session.soundscape.anchor = this.anchor

    const leave = () => this.exit()
    this.panels = {
      plaque: new Panel('plaque', PLAQUE_WIDTH, 220, (p) => drawPlaque(p, session)),
      folio: new Panel('folio', FOLIO_WIDTH, 900, (p) => drawFolio(p, session, leave)),
      status: new Panel('status', 520, 260, (p) => drawStatus(p, session, this.failed, this.elapsed * 6, leave)),
      caption: new Panel('caption', CAPTION_WIDTH, 260, (p) => drawCaption(p, session, this.caption?.says ?? null), true),
      sites: {
        cradle: new Panel('cradle', SITE_WIDTH, 60, (p) => drawSite(p, session, 'cradle'), true),
        middle: new Panel('middle', SITE_WIDTH, 60, (p) => drawSite(p, session, 'middle'), true),
        receiver: new Panel('receiver', SITE_WIDTH, 60, (p) => drawSite(p, session, 'receiver'), true),
        hand: new Panel('hand', SITE_WIDTH, 60, () => 1),
      },
    }
    for (const panel of this.allPanels()) this.anchor.add(panel.mesh)

    try {
      this.worker = new Worker(new URL('./world/builder.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (event: MessageEvent<{ id: number; room?: BuiltRoom; error?: string }>) => {
        const resolve = this.jobs.get(event.data.id)
        this.jobs.delete(event.data.id)
        if (event.data.error) console.warn('Room builder failed', event.data.error)
        resolve?.(event.data.room ?? null)
      }
    } catch {
      this.worker = null
    }

    this.renderer.xr.addEventListener('sessionend', () => {
      if (this.mode === 'xr') this.exit()
    })
    this.bindMouse()
    window.addEventListener('resize', () => this.resize())
    this.resize()
  }

  private allPanels(): Panel[] {
    const p = this.panels
    return [p.plaque, p.folio, p.status, p.caption, p.sites.cradle, p.sites.middle, p.sites.receiver]
  }

  private resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    if (this.renderer.xr.isPresenting) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  // MARK: Entering and leaving

  async enter(mode: 'xr' | 'flat') {
    this.mode = mode
    this.gazes = false
    this.alignPending = true
    this.recenter = this.session.recenter
    this.lastTime = null
    if (mode === 'xr') {
      const xr = navigator.xr
      if (!xr) throw new Error('WebXR is not available')
      const session = await xr.requestSession('immersive-vr', {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['hand-tracking'],
      })
      this.xrSession = session
      session.addEventListener('selectstart', (e) => {
        const pointer = this.pointerFor(e.inputSource)
        // On Vision Pro a pinch's pointer is born with this event, so no frame has read its aim yet.
        this.readSource(e.frame, e.inputSource, pointer)
        this.selectStart(pointer)
      })
      session.addEventListener('selectend', (e) => {
        // A pinch may end under a source object never seen before. Its removal then lets go instead.
        const pointer = this.pointers.get(this.keyFor(e.inputSource))
        if (pointer?.down) this.selectEnd(pointer)
      })
      session.addEventListener('inputsourceschange', (e) => {
        for (const source of e.removed) this.removePointer(this.keyFor(source))
      })
      await this.renderer.xr.setSession(session)
      const space = this.renderer.xr.getReferenceSpace()
      space?.addEventListener('reset', () => (this.alignPending = true))
    } else {
      this.camera.position.set(0, 1.62, 0)
      this.look.yaw = 0
      this.look.pitch = -0.12
      this.renderer.domElement.style.display = 'block'
      this.resize()
    }
    this.renderer.setAnimationLoop((time, frame) => this.frame(time, frame))
  }

  exit() {
    if (!this.mode) return
    const mode = this.mode
    this.mode = null
    this.cancelGrip()
    this.drag = null
    this.magnify = null
    this.dropHold()
    this.squeeze = null
    this.fling = null
    this.page.set(0, 0, 0)
    this.renderer.setAnimationLoop(null)
    if (mode === 'xr' && this.xrSession) {
      const s = this.xrSession
      this.xrSession = null
      void s.end().catch(() => undefined)
    }
    for (const key of Array.from(this.pointers.keys())) this.removePointer(key)
    this.renderer.domElement.style.display = 'none'
    // A fresh room is built on the next entry, as when visionOS reopens the space.
    this.token += 1
    this.requested = null
    this.crossing = null
    if (this.corridor) this.corridor.root.visible = false
    if (this.current) {
      this.current.root.removeFromParent()
      this.current.dispose()
      this.current = null
    }
    for (const child of this.anchor.children.slice()) {
      if (child.userData.room) this.anchor.remove(child)
    }
    this.failed = false
    this.choir?.clear()
    this.choirRoom = null
    this.farewellAt = null
    this.caption = null
    this.answerAt = null
    this.session.leave()
    this.onExit?.()
  }

  // MARK: Rooms

  private async build(game: Archive): Promise<BuiltRoom> {
    const lightmap = game.chapter === Chapter.escaped ? null : lightmapURL(game.chapter)
    const data: ArchiveData = game.toJSON()
    if (this.worker) {
      const id = this.nextJob++
      const room = await new Promise<BuiltRoom | null>((resolve) => {
        this.jobs.set(id, resolve)
        this.worker!.postMessage({ id, game: data, lightmap })
      })
      if (room) return room
    }
    const words = lightmap ? await loadLightmapWords(lightmap) : null
    return buildRoom(data, words)
  }

  private async prepare(game: Archive) {
    const token = ++this.token
    try {
      this.palette ??= await Palette.load(this.renderer)
      const palette = this.palette
      if (!this.instruments) {
        this.instruments = new Instruments(palette)
        this.anchor.add(this.instruments.root)
        this.lens = new Lens(palette)
        this.scene.add(this.lens.root)
      }
      if (token !== this.token) return
      this.beginCrossing(palette, game.chapter)
      const [built, texture] = await Promise.all([this.build(game), this.loadIllumination(game.chapter)])
      if (token !== this.token) {
        texture?.dispose()
        return
      }
      this.install(new Gallery(game, built, palette, texture))
    } catch (error) {
      if (token !== this.token) return
      this.crossing = null
      if (this.corridor) this.corridor.root.visible = false
      if (this.current) reveal(this.current.root, 1)
      this.failed = true
      console.error('Unable to assemble chamber', error)
    }
  }

  private beginCrossing(palette: Palette, chapter: Chapter) {
    if (!this.session.crossing || !this.current) return
    const reduced = this.reduced
    if (!reduced && !this.corridor) {
      this.corridor = new PassageScene(palette)
      this.anchor.add(this.corridor.root)
    }
    this.crossing = new Crossing(this.current, chapter, reduced ? null : this.corridor)
  }

  private loadIllumination(chapter: Chapter) {
    if (chapter === Chapter.escaped) return Promise.resolve(null)
    return loadTexture(`${Illumination.file(chapter)}.png`, { mipmaps: false, renderer: this.renderer }).catch(() => null)
  }

  private install(room: Gallery) {
    room.root.userData.room = true
    room.onRing = (at) => this.ring(at)
    room.onRebound = (at, speed) => {
      this.session.rebound(at, speed)
      this.choir?.ripple(at, 0.55)
    }
    if (room.tide) room.tide.onImpact = (event) => this.session.splash(event)
    this.anchor.add(room.root)
    if (this.crossing) {
      this.crossing.prepare(room)
      return
    }
    if (this.current) {
      this.current.root.removeFromParent()
      this.current.dispose()
    }
    this.current = room
    if (this.session.crossing) this.session.arrive()
  }

  private get reduced() {
    return this.session.still || matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  // MARK: Frame

  private frame(time: number, frame?: XRFrame) {
    const dt = this.lastTime == null ? 0 : Math.min(0.1, Math.max(0, (time - this.lastTime) / 1000))
    this.lastTime = time
    this.elapsed += dt
    const session = this.session
    if (this.requested !== session.game.chapter) {
      this.requested = session.game.chapter
      void this.prepare(session.game.clone())
    }
    if (this.recenter !== session.recenter) {
      this.recenter = session.recenter
      this.alignPending = true
    }
    if (frame) this.readXR(frame)
    else this.readFlat()
    this.present()
    this.updatePointers()
    if (!session.sheet) this.update(dt)
    else if (this.drag) this.cancelGrip()
    this.continueDrag()
    this.continueHold(dt)
    this.continueSqueeze()
    this.glide(dt)
    this.listenIn(dt)
    if (this.current && !session.crossing) session.unwind(dt)
    this.updateInstruments(dt)
    this.updateChoir(dt)
    this.lookOut(dt)
    session.soundscape.listen(this.listener())
    this.renderer.render(this.scene, this.camera)
  }

  // MARK: The reading glass

  private lookOut(dt: number) {
    const { lens, hold, session } = this
    const room = this.current
    const raised = hold?.kind === 'lens' && hold.pointer.tracked
    if (this.instruments) this.instruments.borrowed = hold?.kind === 'lens'
    if (room) room.outside.glass = raised
    this.passTime()
    if (!lens) return
    if (!raised || !room) {
      lens.lower()
      session.vigil.lower()
      return
    }
    const { pointer } = hold
    const eye = this.anchor.localToWorld(this.head.clone())
    // The hand closes on the handle, so the glass sits just above it.
    const at = pointer.source && pointer.pinch ? pointer.pinch.clone().add(new THREE.Vector3(0, 0.15, 0)) : pointer.ray.at(0.52, new THREE.Vector3())
    lens.raise(at, eye, dt)
    const direction = lens.direction.clone().transformDirection(this.anchor.matrixWorld.clone().invert())
    const sight = session.study(this.head.toArray() as V, direction.toArray() as V, dt)
    if (sight) {
      const spot = this.head.clone().addScaledVector(direction, 1.1)
      spot.y -= 0.33
      this.caption = { says: { kind: 'sight', sight }, until: this.elapsed + 4 + sight.line.length * 0.06, at: spot.toArray() as V }
      this.feel(pointer, 0.5, 60)
    }
    const pointers = [...this.pointers.values()].flatMap((p) => [p.line, p.dot, p.hand, p.body])
    lens.capture(this.renderer, this.scene, [this.instruments?.root, ...this.allPanels().map((p) => p.mesh), ...pointers])
  }

  // Gulls carry through the gap in the night. Past the last door, the farewell waits its turn.
  private passTime() {
    const { session } = this
    const { chapter } = session.game
    if (session.crossing || this.current?.game.chapter !== chapter) return
    const outdoors = chapter === Chapter.escaped
    if (chapter >= Chapter.meridian && this.elapsed >= this.nextGull) {
      if (this.nextGull > 0) session.gull(outdoors ? [1, 1, -4] : [0.4, 1, 4], [0, 0, 0.04, 0.08, 0.12, 0.2][chapter])
      this.nextGull = this.elapsed + 8 + 9 * Math.random()
    }
    if (this.farewellAt == null || session.sheet || this.hold?.kind === 'lens' || this.elapsed < this.farewellAt) return
    this.farewellAt = null
    session.farewell()
  }

  private listener(): THREE.Object3D {
    if (this.renderer.xr.isPresenting) {
      const head = new THREE.Object3D()
      head.matrixWorld.copy(this.headMatrix)
      return head
    }
    return this.camera
  }

  private readonly headMatrix = new THREE.Matrix4()

  private readXR(frame: XRFrame) {
    const space = this.renderer.xr.getReferenceSpace()
    if (!space) return
    const viewer = frame.getViewerPose(space)
    if (viewer) this.readHead(viewer)
    this.fingertips = { left: null, right: null }
    const seen = new Set<string>()
    for (const source of frame.session.inputSources) {
      const pointer = this.pointerFor(source)
      seen.add(pointer.id)
      this.readRay(frame, source, space, pointer)
      this.readGrip(frame, source, space, pointer)
      if (source.hand && pointer.hand) this.readHand(frame, source, space, pointer)
      this.readStick(source, pointer)
    }
    for (const key of Array.from(this.pointers.keys())) if (!seen.has(key) && key !== 'mouse') this.removePointer(key)
  }

  private readHead(viewer: XRViewerPose) {
    this.headMatrix.fromArray(viewer.transform.matrix)
    const world = new THREE.Vector3().setFromMatrixPosition(this.headMatrix)
    if (this.alignPending && world.y > 0.25) {
      // Sample only at entry and on explicit recenter. Do not tilt the floor with the viewer.
      const m = this.headMatrix.elements
      this.anchor.position.copy(world)
      this.anchor.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(m[8], m[10]))
      this.anchor.updateMatrixWorld(true)
      this.alignPending = false
    }
    this.head.copy(this.anchor.worldToLocal(world.clone()))
  }

  private readSource(frame: XRFrame, source: XRInputSource, pointer: Pointer) {
    const space = this.renderer.xr.getReferenceSpace()
    if (!space) return
    if (source.targetRayMode === 'transient-pointer') this.gazes = true
    this.readRay(frame, source, space, pointer)
    this.readGrip(frame, source, space, pointer)
  }

  private readRay(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace, pointer: Pointer) {
    const pose = frame.getPose(source.targetRaySpace, space)
    pointer.tracked = !!pose
    if (!pose) return
    const m = new THREE.Matrix4().fromArray(pose.transform.matrix)
    pointer.ray.origin.setFromMatrixPosition(m)
    pointer.ray.direction.set(0, 0, -1).transformDirection(m)
    pointer.wrist.setFromRotationMatrix(m)
  }

  private readGrip(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace, pointer: Pointer) {
    pointer.grip = null
    if (!source.gripSpace) return
    const g = frame.getPose(source.gripSpace, space)
    if (g) pointer.grip = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(g.transform.matrix))
    pointer.pinch = pointer.grip?.clone() ?? null
    if (!pointer.body) return
    pointer.body.visible = !!g
    if (!g) return
    // The brass ring at the controller's tip stirs the water, as a fingertip does.
    const tip = new THREE.Vector3(0, 0.01, -0.05).applyMatrix4(new THREE.Matrix4().fromArray(g.transform.matrix))
    const local = this.anchor.worldToLocal(tip).toArray() as V
    if (source.handedness === 'left') this.fingertips.left = local
    else this.fingertips.right = local
    pointer.body.matrix.fromArray(g.transform.matrix)
    pointer.body.matrixWorldNeedsUpdate = true
  }

  private readHand(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace, pointer: Pointer) {
    const hand = source.hand!
    const mesh = pointer.hand!
    const matrix = new THREE.Matrix4()
    let shown = 0
    const tips: THREE.Vector3[] = []
    JOINTS.forEach((name, i) => {
      const joint = hand.get(name)
      const pose = joint && frame.getJointPose?.(joint, space)
      if (!pose) {
        matrix.makeScale(0, 0, 0)
      } else {
        matrix.fromArray(pose.transform.matrix)
        const r = Math.max(0.004, (pose.radius ?? 0.008) * 0.6)
        matrix.scale(new THREE.Vector3(r, r, r))
        shown++
        const tip = new THREE.Vector3().setFromMatrixPosition(matrix)
        if (name === 'thumb-tip') tips.push(tip)
        if (name === 'index-finger-tip') {
          tips.push(tip)
          const local = this.anchor.worldToLocal(tip.clone()).toArray() as V
          if (source.handedness === 'left') this.fingertips.left = local
          else this.fingertips.right = local
        }
      }
      mesh.setMatrixAt(i, matrix)
    })
    pointer.gap = tips.length === 2 ? tips[0].distanceTo(tips[1]) : Infinity
    if (tips.length === 2) pointer.pinch = tips[0].clone().lerp(tips[1], 0.5)
    mesh.instanceMatrix.needsUpdate = true
    mesh.visible = shown > 0
  }

  // Flicking the thumbstick up or down while an object is lifted changes its scale.
  private readStick(source: XRInputSource, pointer: Pointer) {
    const pad = source.gamepad
    if (!pad || source.hand) return
    const y = pad.axes.length >= 4 ? pad.axes[3] : (pad.axes[1] ?? 0)
    if (Math.abs(y) < 0.3) pointer.stick.flicked = false
    else if (Math.abs(y) > 0.75 && !pointer.stick.flicked) {
      pointer.stick.flicked = true
      const game = this.session.game
      if (this.session.sheet || this.session.busy) return
      if (game.chapter === Chapter.table || game.site === 'hand') this.session.scale(y < 0 ? 1 : -1)
    }
  }

  private readFlat() {
    this.camera.rotation.set(this.look.pitch, this.look.yaw, 0, 'YXZ')
    this.camera.updateMatrixWorld()
    this.anchor.position.set(0, 1.62, 0)
    this.anchor.quaternion.identity()
    this.anchor.updateMatrixWorld(true)
    this.head.set(0, 0, 0)
    this.fingertips = { left: null, right: null }
  }

  private update(dt: number) {
    const crossing = this.crossing
    if (crossing) {
      const before = crossing.time.clone()
      crossing.update(dt)
      this.session.travel(before, crossing.time)
      if (crossing.time.done && crossing.destination) {
        this.crossing = null
        this.current = crossing.destination
        this.session.arrive()
      }
      return
    }
    const room = this.current
    if (!room) return
    if (!this.stationary) room.animate(dt)
    const tide = room.tide
    if (!tide?.active) return
    tide.tick(
      Math.min(dt, 0.05),
      room.game,
      this.head.toArray() as V,
      this.fingertips.left,
      this.fingertips.right,
      room.heldObjectBottom(),
    )
  }

  // MARK: Attachments

  private present() {
    const session = this.session
    const game = session.game
    const reduced = this.reduced
    const room = this.current
    const ready = room?.game.chapter === game.chapter
    const playing = ready && !session.sheet && !this.failed && !session.crossing
    if (room?.tide) room.tide.atRest = reduced
    if (room && ready && (session.version !== this.syncedVersion || room !== this.syncedRoom || reduced !== this.stationary)) {
      if (!room.game.equals(game) || reduced !== this.stationary) room.sync(game, !reduced)
      this.syncedVersion = session.version
      this.syncedRoom = room
    }
    this.stationary = reduced
    const attach = (panel: Panel, point: V, width: number, enabled: boolean, signature: string) => {
      panel.mesh.visible = enabled
      if (!enabled) return
      panel.update(signature)
      panel.setWidth(width)
      panel.mesh.position.set(...point)
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), new THREE.Vector3(...point), new THREE.Vector3(0, 1, 0))
      panel.mesh.quaternion.setFromRotationMatrix(m)
    }
    const v = `${session.version}`
    attach(this.panels.plaque, [0, -0.4, -1.035], 0.5, playing, v)
    this.instruments?.present(game, playing)
    attach(this.panels.folio, this.page.clone().add(new THREE.Vector3(0, 0, -0.955)).toArray() as V, 0.73, !!session.sheet && !this.failed, v)
    const loading = (!ready && !session.crossing) || this.failed
    attach(this.panels.status, [0, 0, -1.18], 0.58, loading, `${v}|${this.failed}|${Math.floor(this.elapsed * 12)}`)
    const choosing = playing && isRoom(game.chapter) && !game.sealed
    for (const site of SITES) {
      const p = Layout.socket(site)
      const available = site !== 'middle' || game.chapter !== Chapter.scriptorium
      attach(
        this.panels.sites[site],
        [p[0], -0.367, p[2] + 0.267],
        site === 'middle' ? 0.33 : 0.272,
        choosing && available,
        v,
      )
    }
    if (room) room.enable('artifact', playing && !game.sealed)
    const caption = this.caption
    // A whisper about something already done would only confuse.
    const stale = caption?.about != null && caption.about !== game.key()
    const speaking = caption && !stale && caption.until > this.elapsed ? caption.says : null
    const at = speaking?.kind === 'resident' ? this.choir?.position(speaking.id) : null
    // Beside the light, but always at a comfortable reading distance.
    const beside = at && new THREE.Vector3(...at).setLength(1.2).add(new THREE.Vector3(0, -0.21, 0))
    // Keep clear of the farewell.
    if (beside && game.chapter === Chapter.escaped) beside.x = (beside.x < 0 ? -1 : 1) * Math.max(0.74, Math.abs(beside.x))
    const whisper = speaking?.kind === 'whisper'
    const seen = speaking?.kind === 'sight' ? speaking.sight.id : null
    const words = speaking?.kind === 'resident' ? `${speaking.id}` : speaking?.kind === 'whisper' ? speaking.text : seen
    const spot = (beside?.toArray() ?? caption?.at ?? [0, 0.36, -1.1]) as V
    attach(this.panels.caption, spot, 0.46, (!!beside || ((whisper || seen != null) && playing)) && !session.crossing, `${v}|${words}`)
  }

  // MARK: Residents

  private updateChoir(dt: number) {
    const { session } = this
    const room = this.current
    const chapter = session.game.chapter
    const settled = room != null && room.game.chapter === chapter && !session.crossing
    if (!this.choir) {
      this.choir = new ChoirView()
      this.anchor.add(this.choir.root)
    }
    const choir = this.choir
    // Residents talk while the farewell is open, but wait behind any other folio.
    choir.root.visible = settled && (!session.sheet || chapter === Chapter.escaped)
    if (!choir.root.visible) return
    const arrived = room !== this.choirRoom
    if (arrived) {
      choir.clear()
      this.choirRoom = room
      this.caption = null
      this.nextBeacon = this.elapsed + 5
      this.answerAt = chapter >= Chapter.table ? this.elapsed + 1.6 : null
      this.farewellAt = chapter === Chapter.escaped ? this.elapsed + 24 : null
    }
    const fresh = choir.show(session.choir.present(chapter), chapter)
    const beckons = new Map<number, THREE.Ray>()
    const inverse = this.anchor.matrixWorld.clone().invert()
    for (const { hover, ray } of this.pointers.values()) {
      if (hover?.kind === 'light') beckons.set(hover.id, ray.clone().applyMatrix4(inverse))
    }
    const hands = [this.fingertips.left, this.fingertips.right].filter((p) => p != null)
    const touched = choir.update(dt, this.reduced, (id) => session.choir.knows(id), beckons, hands)
    for (const id of touched) this.greet(id)
    if (!arrived) for (const id of fresh) this.callOut(id)
    if (this.answerAt != null && this.elapsed >= this.answerAt) {
      this.answerAt = null
      choir.sing(session.rollCall((id) => choir.position(id)))
    }
    if (this.elapsed >= this.nextBeacon) {
      this.nextBeacon = this.elapsed + 6
      const waiting = session.choir.present(chapter).filter((id) => !session.choir.knows(id))
      if (waiting.length) this.callOut(waiting[Math.floor(this.elapsed / 6) % waiting.length])
    }
  }

  private callOut(id: number) {
    const at = this.choir?.position(id)
    if (!at) return
    this.choir!.flare(id)
    this.session.beacon(id, at)
  }

  private greet(id: number) {
    const at = this.choir?.position(id)
    if (!at) return
    const first = this.session.greet(id, at)
    this.choir!.flare(id)
    this.caption = { says: { kind: 'resident', id }, until: this.elapsed + 3 + RESIDENTS[id].line.length * 0.05 }
    this.nextBeacon = this.elapsed + 6
    if (first && !this.reduced) this.choir!.ripple(at, 0.45)
    this.feel(null, first ? 0.6 : 0.3, 70)
  }

  private ring(at: V) {
    const choir = this.choir
    if (!choir) return
    const beats = this.session.ring(at, (id) => choir.position(id))
    if (!beats) return
    choir.sing(beats)
    this.feel(this.drag?.pointer ?? null, 0.8, 90)
    if (this.reduced) return
    choir.ripple(at, 3.4, this.head.toArray() as V)
    this.current?.stir()
    this.current?.tide?.ripple(at, 1)
  }

  // Controller haptics. Null plays on every controller. Hands have none.
  private feel(pointer: Pointer | null, strength: number, ms: number) {
    for (const p of pointer ? [pointer] : this.pointers.values()) {
      const pad = p.source?.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, ms: number) => unknown }[] }) | undefined
      pad?.hapticActuators?.[0]?.pulse?.(strength, ms)
    }
  }

  // One tick as a pointer finds something to use, or a carried object finds its mount.
  private tickFor(pointer: Pointer) {
    const { hover } = pointer
    let target = ''
    if (this.drag?.pointer === pointer) target = this.current?.docking ? `dock-${this.current.docking}` : ''
    else if (this.hold?.pointer === pointer) target = this.hold.kind === 'crystal' && this.hold.home ? 'dock-carrier' : ''
    else if (hover?.kind === 'light') target = `light-${hover.id}`
    else if (hover?.kind === 'tool') target = hover.tool
    else if (hover?.kind === 'part' && this.tappable(hover.part)) target = hover.part
    else if (hover?.kind === 'panel' && hover.button?.enabled) target = `${hover.panel.name}-${hover.button.id}`
    if (target && target !== pointer.felt) this.feel(pointer, target.startsWith('dock') ? 0.5 : 0.15, target.startsWith('dock') ? 40 : 12)
    pointer.felt = target
  }

  // MARK: Pointers

  private readonly pinchIds = new WeakMap<XRInputSource, number>()
  private nextPinch = 0

  private keyFor(source: XRInputSource) {
    // Two gaze pinches can look alike, down to the handedness, so each source is its own pointer.
    if (source.targetRayMode === 'transient-pointer') {
      let id = this.pinchIds.get(source)
      if (id == null) this.pinchIds.set(source, (id = this.nextPinch++))
      return `pinch-${id}`
    }
    return `${source.handedness}-${source.hand ? 'hand' : 'controller'}-${source.targetRayMode}`
  }

  private pointerFor(source: XRInputSource): Pointer {
    const key = this.keyFor(source)
    let pointer = this.pointers.get(key)
    if (!pointer) {
      pointer = this.makePointer(key, source)
      this.pointers.set(key, pointer)
    }
    pointer.source = source
    return pointer
  }

  private makePointer(id: string, source: XRInputSource | null): Pointer {
    const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)])
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: 0xffcf84, transparent: true, opacity: 0.55, depthWrite: false }),
    )
    line.renderOrder = 20
    line.frustumCulled = false
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.006, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff5dd, depthTest: false, transparent: true }),
    )
    dot.renderOrder = 21
    let hand: THREE.InstancedMesh | null = null
    let body: THREE.Object3D | null = null
    if (source?.hand) {
      hand = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff5dd, transparent: true, opacity: 0.55, depthWrite: false }),
        JOINTS.length,
      )
      hand.frustumCulled = false
      this.scene.add(hand)
    } else if (source?.targetRayMode === 'tracked-pointer') {
      body = this.controllerModel()
      this.scene.add(body)
    }
    if (source) {
      this.scene.add(line)
      this.scene.add(dot)
    }
    return {
      id,
      source,
      ray: new THREE.Ray(),
      grip: null,
      gap: Infinity,
      pinch: null,
      wrist: new THREE.Quaternion(),
      down: false,
      tracked: false,
      hover: null,
      press: null,
      line,
      dot,
      hand,
      body,
      stick: { flicked: false },
      felt: '',
    }
  }

  // A small brass instrument stands in for each controller.
  private controllerModel() {
    const group = new THREE.Group()
    group.matrixAutoUpdate = false
    const dark = new THREE.MeshBasicMaterial({ color: 0x0b2a2c })
    const brass = new THREE.MeshBasicMaterial({ color: 0xc9a46a })
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.1, 16), dark)
    handle.rotation.x = Math.PI / 2 - 0.35
    handle.position.set(0, -0.012, 0.03)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.004, 8, 32), brass)
    ring.position.set(0, 0.01, -0.03)
    ring.rotation.x = 0.6
    group.add(handle, ring)
    return group
  }

  private removePointer(key: string) {
    const p = this.pointers.get(key)
    if (!p) return
    // A gaze pinch exists only while the fingers are closed, so losing one means letting go.
    if (this.mode && p.down && p.source?.targetRayMode === 'transient-pointer') this.selectEnd(p)
    if (this.drag?.pointer === p) this.endDrag(true)
    if (this.magnify?.pointer === p) this.magnify = null
    if (this.hold?.pointer === p) this.dropHold()
    if (this.squeeze?.a === p || this.squeeze?.b === p) this.squeeze = null
    for (const o of [p.line, p.dot, p.hand, p.body]) if (o) this.scene.remove(o)
    this.pointers.delete(key)
  }

  private pick(ray: THREE.Ray): Hover | null {
    let best: Hover | null = null
    const raycaster = new THREE.Raycaster()
    raycaster.ray.copy(ray)
    for (const panel of this.allPanels()) {
      // Only pages and the status card can be touched. Plaques are just engraved text.
      if ((panel !== this.panels.folio && panel !== this.panels.status) || !isShown(panel.mesh)) continue
      const hit = raycaster.intersectObject(panel.mesh, false)[0]
      if (!hit?.uv) continue
      if (!best || hit.distance < best.distance) {
        best = { kind: 'panel', panel, button: panel.buttonAt(hit.uv), distance: hit.distance, point: hit.point }
      }
    }
    const light = this.choir?.pick(ray, this.gazes)
    if (light && (!best || light.distance < best.distance)) best = { kind: 'light', ...light }
    // A folio holds the player's attention, as a sheet does on visionOS.
    if (this.session.sheet) return best
    const tool = this.instruments?.pick(ray)
    if (tool && (!best || tool.distance < best.distance)) best = { kind: 'tool', ...tool }
    const part = this.current?.pick(ray)
    if (part && (!best || part.distance < best.distance)) best = { kind: 'part', ...part }
    return best
  }

  private updatePointers() {
    const hovered = new Map<Panel, string | null>()
    const pressed = new Map<Panel, string | null>()
    for (const pointer of this.pointers.values()) {
      if (!pointer.tracked) {
        pointer.line.visible = pointer.dot.visible = false
        continue
      }
      this.aim(pointer)
      this.tickFor(pointer)
      const hover = pointer.hover
      if (hover?.kind === 'panel' && hover.button?.enabled) hovered.set(hover.panel, hover.button.id)
      if (pointer.press?.kind === 'panel' && pointer.press.button) pressed.set(pointer.press.panel, pointer.press.button.id)
    }
    for (const panel of this.allPanels()) {
      panel.painter.hover = hovered.get(panel) ?? null
      panel.painter.pressed = pressed.get(panel) ?? null
    }
    if (this.mode === 'flat') this.renderer.domElement.style.cursor = this.cursor()
  }

  // Picks what the pointer rests on and draws its ray and dot to match.
  private aim(pointer: Pointer) {
    const drag = this.drag?.pointer === pointer ? this.drag : null
    const holding = drag != null || this.hold?.pointer === pointer
    // Where the eyes choose the target, a hand's own ray would point at the wrong thing.
    const posing = this.gazes && pointer.source?.hand != null
    pointer.hover = holding || posing ? null : this.pick(pointer.ray)
    const hover = pointer.hover
    let length = 1.6
    if (hover) length = hover.distance
    else if (drag) length = drag.distance
    else if (this.hold && 'distance' in this.hold && holding) length = this.hold.distance
    const drawn = pointer.id !== 'mouse' && !posing && pointer.source?.targetRayMode !== 'transient-pointer'
    pointer.line.visible = drawn
    pointer.line.position.copy(pointer.ray.origin)
    pointer.line.lookAt(pointer.ray.origin.clone().sub(pointer.ray.direction))
    pointer.line.scale.set(1, 1, length)
    ;(pointer.line.material as THREE.LineBasicMaterial).opacity = hover || holding ? 0.85 : 0.35
    pointer.dot.visible = !!hover && drawn
    if (hover) pointer.dot.position.copy(hover.point)
  }

  private cursor() {
    if (this.drag || this.hold) return 'grabbing'
    const h = this.pointers.get('mouse')?.hover
    const graspable = h?.kind === 'tool' || (h?.kind === 'panel' && !h.button && this.tossable)
    if (graspable) return 'grab'
    const clickable = (h?.kind === 'panel' && h.button?.enabled) || h?.kind === 'light' || (h?.kind === 'part' && this.tappable(h.part))
    if (clickable) return 'pointer'
    return this.look.dragging ? 'grabbing' : 'grab'
  }

  private tappable(part: Part) {
    return ['artifact', 'prism', 'journal', 'carrier', 'passage', 'model'].includes(part)
  }

  private selectStart(pointer: Pointer) {
    const session = this.session
    pointer.down = true
    pointer.hover = this.pick(pointer.ray)
    const hover = pointer.hover
    // One hand can keep hold of the object while the other works a machine.
    if (!this.hold && this.grasp(pointer, hover, this.drag != null && this.drag.pointer !== pointer)) return
    // A second hand stretches or compresses the object in the first hand.
    if (this.drag && this.drag.pointer !== pointer) {
      this.magnify = { pointer, distance: this.span(this.drag.pointer, pointer), start: null, at: this.held(this.drag) }
      return
    }
    const reached = this.reachesArtifact(pointer)
    if ((reached || (hover?.kind === 'part' && hover.part === 'artifact')) && this.current && !session.sheet && !session.busy) {
      this.drag =
        reached || !hover
          ? { pointer, distance: 0, start: pointer.ray.origin.clone() }
          : { pointer, distance: hover.distance, start: hover.point.clone() }
      this.carry(false)
      this.feel(pointer, 0.45, 35)
      return
    }
    // At the table your own body is what you're holding. Two hands press it smaller.
    const other = [...this.pointers.values()].find((p) => p !== pointer && p.down)
    if (session.game.chapter === Chapter.table && other && !session.sheet) {
      this.dropHold()
      this.squeeze = { a: other, b: pointer, distance: this.span(other, pointer) }
      return
    }
    pointer.press = hover
  }

  private span(a: Pointer, b: Pointer) {
    // Two gaze pinches are always the two hands, and their joints say best where those are.
    const gazing = [a, b].every((p) => p.source?.targetRayMode === 'transient-pointer')
    return (gazing ? this.handSpan() : null) ?? Math.max(0.05, (a.grip ?? a.ray.origin).distanceTo(b.grip ?? b.ray.origin))
  }

  private trackedHands() {
    return [...this.pointers.values()].filter((p) => p.source?.hand && p.pinch && p.gap < Infinity)
  }

  private handSpan(): number | null {
    const [a, b] = this.trackedHands()
    return a && b ? Math.max(0.05, a.pinch!.distanceTo(b.pinch!)) : null
  }

  // Whether both tracked hands have finger and thumb within `gap` of each other.
  private bothPinch(gap: number) {
    const hands = this.trackedHands()
    return hands.length === 2 && hands.every((p) => p.gap < gap)
  }

  // A hand that closes right on the object takes it, wherever its ray points.
  private reachesArtifact(pointer: Pointer) {
    const model = this.current?.parts.get('artifact')
    if (!pointer.pinch || !model || !isShown(model)) return false
    return model.getWorldPosition(new THREE.Vector3()).distanceTo(pointer.pinch) < 0.06 + 0.12 * model.scale.x
  }

  // MARK: Taking hold

  private get tossable() {
    return this.session.sheet != null && this.session.sheet.kind !== 'farewell' && !this.fling
  }

  // Takes hold of whatever the hand has found. `machines` limits it to the valve and the glass.
  private grasp(pointer: Pointer, hover: Hover | null, machines: boolean): boolean {
    const session = this.session
    if (session.sheet) {
      if (!this.tossable || hover?.kind !== 'panel' || hover.panel !== this.panels.folio || hover.button) return false
      this.hold = { pointer, kind: 'page', distance: hover.distance, start: this.reach(pointer, hover.distance), trail: new Grip([0, 0, 0], 'hand') }
      return true
    }
    if (session.busy || !this.current) return false
    const near = pointer.pinch ? this.instruments?.near(pointer.pinch) : null
    const tool = near ?? (hover?.kind === 'tool' ? hover.tool : null)
    if (tool === 'valve' || tool === 'glass') {
      this.hold = { pointer, kind: 'twist', tool, twist: new Twist(), near: near != null, turned: 0, told: false }
      this.feel(pointer, 0.4, 30)
      return true
    }
    // The glass is light enough for the other hand while you carry something.
    if (tool === 'lens') {
      this.hold = { pointer, kind: 'lens', keyed: false }
      this.feel(pointer, 0.3, 25)
      return true
    }
    if (machines) return false
    const part = hover?.kind === 'part' ? hover.part : null
    if (part === 'prism') {
      this.hold = { pointer, kind: 'crystal', distance: hover!.distance, home: false }
      this.feel(pointer, 0.6, 60)
      return true
    }
    const target = HAULED.find((t) => t === (tool ?? part))
    // Reaching straight for the object wins over what lies behind it.
    if (!target || (!tool && this.reachesArtifact(pointer))) return false
    if (session.game.chapter === Chapter.table && [...this.pointers.values()].some((p) => p !== pointer && p.down)) return false
    this.hold = { pointer, kind: 'haul', target, from: this.stance(pointer), pulled: 0 }
    this.feel(pointer, 0.3, 25)
    return true
  }

  // A point along the pointer's ray, in the player's space.
  private reach(pointer: Pointer, distance: number) {
    return this.anchor.worldToLocal(pointer.ray.at(distance, new THREE.Vector3()))
  }

  private stance(pointer: Pointer): { hand: V; pitch: number } {
    const hand = this.anchor.worldToLocal((pointer.pinch ?? pointer.ray.origin).clone()).toArray() as V
    return { hand, pitch: Math.asin(Math.max(-1, Math.min(1, pointer.ray.direction.y))) }
  }

  private continueHold(dt: number) {
    const hold = this.hold
    if (!hold) return
    const session = this.session
    const blocked = session.busy || (hold.kind === 'page') !== (session.sheet != null)
    if (blocked) {
      this.dropHold()
      return
    }
    if (!hold.pointer.tracked) return
    switch (hold.kind) {
      case 'twist':
        this.twist(hold)
        break
      case 'haul': {
        hold.pulled = haul(hold.from, this.stance(hold.pointer))
        if (hold.target !== 'seal') this.current?.strain(hold.target, hold.pulled)
        if (hold.pulled < 1) break
        this.feel(hold.pointer, 0.7, 80)
        this.dropHold()
        this.hauled(hold.target)
        break
      }
      case 'crystal': {
        const berth = new THREE.Vector3(...Layout.carrier)
        hold.distance = berth.length() + (hold.distance - berth.length()) * Math.exp(-5 * dt)
        const p = this.reach(hold.pointer, hold.distance)
        hold.home = p.angleTo(berth) < 0.2
        this.current?.haulCrystal((hold.home ? berth : p).toArray() as V, !this.stationary)
        break
      }
      case 'page': {
        this.page.copy(this.reach(hold.pointer, hold.distance)).sub(hold.start)
        hold.trail.track(this.page.toArray() as V, performance.now() / 1000)
        break
      }
    }
  }

  private twist(hold: Extract<Hold, { kind: 'twist' }>) {
    const { session } = this
    const machines = this.instruments!
    const { pointer, tool } = hold
    const at = machines.place(tool)
    const turned = hold.twist.move(
      machines.face(tool, pointer.ray, hold.near ? pointer.pinch : null),
      // A gaze ray's tilt isn't a wrist's, so there only circling turns things.
      pointer.source && pointer.source.targetRayMode !== 'transient-pointer' ? machines.roll(tool, pointer.wrist) : null,
    )
    hold.turned += turned
    if (tool === 'glass') {
      machines.lean = hold.turned
      if (Math.abs(hold.turned) < OVERTURNED) return
      this.dropHold()
      this.feel(pointer, 0.9, 120)
      session.act({ kind: 'gravity' })
      return
    }
    const { game, valve } = session
    const ready = game.flooded || game.watertight
    const events = game.flooded ? valve.release(turned) : ready ? valve.turn(turned) : valve.spin(turned)
    if (ready) hold.told = true
    if (!ready && !hold.told && Math.abs(hold.turned) > 1) {
      hold.told = true
      session.say(game.inverted ? 'The wheel spins freely. The water has nowhere to stand.' : 'The wheel spins freely. Whatever comes in runs out through the drain.')
    }
    for (const event of events) {
      switch (event) {
        case 'tick':
          session.click(at)
          this.feel(pointer, 0.2, 10)
          break
        case 'skip':
          session.thunk(at, 98)
          machines.jolt(0.24)
          this.feel(pointer, 1, 60)
          break
        case 'catch':
          session.thunk(at, 440 + 110 * valve.pins)
          this.feel(pointer, 0.7, 40)
          break
        case 'slip':
          session.thunk(at, 146.83)
          session.say('A pin slipped back.')
          break
        case 'open':
          session.act({ kind: 'water' })
          this.feel(pointer, 1, 200)
          break
      }
    }
  }

  private hauled(target: Hauled) {
    const session = this.session
    switch (target) {
      case 'seal':
        this.pause()
        break
      case 'journal':
        session.openJournal()
        break
      case 'carrier':
        session.inspectCrystal()
        break
      case 'passage':
        session.act({ kind: 'cross' })
        break
      case 'model':
        session.act(session.game.canEscape ? { kind: 'cross' } : { kind: 'shrink' })
        break
    }
  }

  private pause() {
    this.farewellAt = null
    this.session.sheet = { kind: this.session.game.chapter === Chapter.escaped ? 'farewell' : 'settings' }
  }

  // Lets go without finishing. Everything returns to where it was.
  private dropHold() {
    const hold = this.hold
    this.hold = null
    if (!hold) return
    if (hold.kind === 'haul' && hold.target !== 'seal') this.current?.strain(hold.target, 0)
    if (hold.kind === 'twist' && this.instruments) this.instruments.lean = 0
    if (hold.kind === 'crystal') this.current?.haulCrystal(null, !this.stationary)
    if (hold.kind === 'page') this.page.set(0, 0, 0)
  }

  private releaseHold(hold: Hold) {
    if (hold.kind === 'crystal' && hold.home) {
      // Seal it before letting go, so the transfer starts from the hand.
      this.hold = null
      this.session.act({ kind: 'serialize' })
      this.feel(hold.pointer, 0.8, 90)
      this.present()
      this.current?.haulCrystal(null, true)
      return
    }
    if (hold.kind === 'page') {
      const velocity = new THREE.Vector3(...hold.trail.velocity(performance.now() / 1000))
      const thrown = velocity.length() > 0.7
      if (thrown || this.page.length() > 0.24) {
        this.hold = null
        this.fling = { velocity: thrown ? velocity : this.page.clone().setLength(1.6), age: 0 }
        return
      }
    }
    if (hold.kind === 'haul' && hold.pulled < 0.15) this.session.say('It gives a little. Keep hold and pull.')
    this.dropHold()
  }

  // Carries a thrown page out of sight, then closes it.
  private glide(dt: number) {
    const fling = this.fling
    if (!fling) return
    fling.age += dt
    this.page.addScaledVector(fling.velocity, dt)
    if (fling.age < 0.35 && !this.reduced && this.session.sheet) return
    this.fling = null
    this.page.set(0, 0, 0)
    if (this.session.sheet) this.session.dismiss()
  }

  private continueSqueeze() {
    const squeeze = this.squeeze
    if (!squeeze) return
    if (this.session.sheet || this.session.busy) {
      this.squeeze = null
      return
    }
    const ratio = this.span(squeeze.a, squeeze.b) / squeeze.distance
    if (ratio > 0.6 && ratio < 1.65) return
    squeeze.distance *= ratio
    this.session.scale(ratio < 1 ? -1 : 1)
    this.feel(null, 0.7, 80)
  }

  // A hand cupped to an ear for a moment hears a whisper.
  private listenIn(dt: number) {
    let cupping = false
    if (this.mode === 'xr' && !this.session.sheet && !this.session.busy) {
      const inverse = this.headMatrix.clone().invert()
      for (const p of this.pointers.values()) {
        if (!p.grip || p.down || this.drag?.pointer === p) continue
        if (cupped(p.grip.clone().applyMatrix4(inverse).toArray() as V)) cupping = true
      }
    }
    if (!cupping) {
      this.ear = { held: 0, heard: false }
      return
    }
    this.ear.held += dt
    if (this.ear.heard || this.ear.held < 0.6) return
    this.ear.heard = true
    this.whisper()
  }

  private whisper() {
    if (this.session.sheet || this.session.busy) return
    const text = this.session.overhear()
    this.caption = { says: { kind: 'whisper', text }, until: this.elapsed + 4 + text.length * 0.05, about: this.session.game.key() }
    this.session.beacon(4, [0.15, 0, 0])
    this.feel(null, 0.3, 40)
  }

  private updateInstruments(dt: number) {
    const lit = new Set<Tool>()
    for (const { hover, pinch } of this.pointers.values()) {
      if (hover?.kind === 'tool') lit.add(hover.tool)
      const near = pinch && this.instruments?.near(pinch)
      if (near) lit.add(near)
    }
    if (this.hold?.kind === 'twist') lit.add(this.hold.tool)
    this.instruments?.update(dt, this.session.game, this.session.valve, lit, this.reduced)
  }

  private selectEnd(pointer: Pointer) {
    pointer.down = false
    if (this.squeeze && (this.squeeze.a === pointer || this.squeeze.b === pointer)) {
      this.squeeze = null
      return
    }
    if (this.hold?.pointer === pointer && !(this.hold.kind === 'lens' && this.hold.keyed)) {
      this.releaseHold(this.hold)
      return
    }
    if (this.magnify?.pointer === pointer) {
      this.magnify = null
      return
    }
    if (this.drag?.pointer === pointer) {
      this.endDrag(false)
      return
    }
    const press = pointer.press
    pointer.press = null
    // The ray of a gaze pinch drifts with the hand, so the light it began on is the one it meant.
    if (press?.kind === 'light' && pointer.source?.targetRayMode === 'transient-pointer') {
      this.greet(press.id)
      return
    }
    const hover = this.pick(pointer.ray)
    if (!press && !hover) this.dabble(pointer)
    if (!press || !hover) return
    if (press.kind === 'panel' && hover.kind === 'panel' && press.panel === hover.panel) {
      const button = hover.button
      if (button && button.enabled && button.id === press.button?.id) button.action()
    } else if (press.kind === 'light' && hover.kind === 'light' && press.id === hover.id) {
      this.greet(hover.id)
    }
  }

  // Selecting open water sends a ripple out from that spot.
  private dabble(pointer: Pointer) {
    if (this.session.sheet || this.session.busy || (pointer.id === 'mouse' && this.look.moved > 6)) return
    const tide = this.current?.tide
    const ray = pointer.ray.clone().applyMatrix4(this.anchor.matrixWorld.clone().invert())
    const at = tide?.meet(ray)
    if (at) tide!.hit(impact(at, 'fingertip', 0.7))
  }

  // MARK: Carrying

  private held(drag: Drag) {
    return drag.pointer.ray.at(drag.distance, new THREE.Vector3())
  }

  private translation(): V {
    const drag = this.drag!
    const room = this.current!
    const now = room.architecture.worldToLocal(this.held(drag))
    const start = room.architecture.worldToLocal(drag.start.clone())
    return now.sub(start).toArray() as V
  }

  private carry(released: boolean) {
    const room = this.current
    const session = this.session
    if (!room || !this.drag) return
    if (session.sheet || session.busy) {
      if (released) this.cancelGrip()
      return
    }
    room.carry(this.translation(), session.game, released, !this.stationary, performance.now() / 1000, (command) => {
      session.act(command)
      return session.game
    })
  }

  private continueDrag() {
    if (!this.drag) return
    // The browser may not report the second pinch of a pair, so watch the fingers as well.
    if (!this.magnify && !this.hold && this.drag.pointer.source?.targetRayMode === 'transient-pointer' && this.bothPinch(PINCHED)) {
      this.magnify = { pointer: null, distance: this.handSpan()!, start: null, at: this.held(this.drag) }
    } else if (this.magnify && !this.magnify.pointer && !this.bothPinch(PARTED)) this.magnify = null
    const magnify = this.magnify
    if (magnify) {
      // The object stays put while two hands stretch it, so it can't drift onto a mount or ring.
      const at = this.held(this.drag)
      this.drag.start.add(at).sub(magnify.at)
      magnify.at = at
    }
    this.carry(false)
    if (magnify && this.drag) {
      const span = magnify.pointer ? this.span(this.drag.pointer, magnify.pointer) : this.handSpan()
      if (span) this.resizeBy(span / magnify.distance, magnify)
    }
  }

  // Two-handed stretch, as the MagnifyGesture on visionOS.
  private resizeBy(magnification: number, state: { start: number | null }) {
    const session = this.session
    const game = session.game
    if (session.sheet || session.busy) return
    if (game.chapter === Chapter.confluence && game.primed) return
    if (game.site !== 'hand') session.act({ kind: 'tap', site: game.site })
    if (session.game.site !== 'hand') return
    const start = state.start ?? session.game.measure
    state.start = start
    const steps = Math.round(Math.log2(Math.max(0.1, magnification)) / STRETCH)
    const size = Math.max(0, Math.min(2, start + steps)) as Measure
    if (size !== session.game.measure) session.act({ kind: 'resize', size })
  }

  private endDrag(cancel: boolean) {
    if (!this.drag) return
    if (cancel) this.cancelGrip()
    // Letting go mid-stretch leaves the object floating at its new size.
    else if (this.magnify) this.current?.releaseGrip(this.session.game, true, !this.stationary)
    else this.carry(true)
    this.drag = null
    this.magnify = null
  }

  private cancelGrip() {
    this.current?.releaseGrip(this.session.game, false, !this.stationary)
    this.drag = null
  }

  // MARK: Flat screen

  private bindMouse() {
    const el = this.renderer.domElement
    const mouse = this.makePointer('mouse', null)
    el.addEventListener('pointerdown', (event) => {
      if (this.mode !== 'flat' || event.button !== 0) return
      el.setPointerCapture(event.pointerId)
      this.aimMouse(mouse, event)
      this.selectStart(mouse)
      if (!this.drag && !this.handful && !mouse.press) this.look.dragging = true
      this.look.moved = 0
      this.look.x = event.clientX
      this.look.y = event.clientY
    })
    el.addEventListener('pointermove', (event) => {
      if (this.mode !== 'flat') return
      this.aimMouse(mouse, event)
      if (this.look.dragging || (mouse.press && !this.drag && !this.handful)) this.lookAround(mouse, event)
    })
    el.addEventListener('pointerup', (event) => {
      if (this.mode !== 'flat' || event.button !== 0) return
      this.aimMouse(mouse, event)
      this.selectEnd(mouse)
      this.look.dragging = false
    })
    el.addEventListener('wheel', (event) => this.wheel(event), { passive: false })
    window.addEventListener('keydown', (event) => {
      if (this.mode !== 'flat') return
      if (event.key.toLowerCase() === 'h' && !event.repeat) this.whisper()
      if (event.code === 'Space') {
        event.preventDefault()
        if (!this.hold && !this.drag && !this.session.sheet && !this.session.busy) this.hold = { pointer: mouse, kind: 'lens', keyed: true }
      }
      if (event.key !== 'Escape') return
      if (this.session.sheet?.kind === 'farewell') this.session.sheet = null
      else if (this.session.sheet) this.session.dismiss()
      else this.pause()
    })
    window.addEventListener('keyup', (event) => {
      if (event.code === 'Space' && this.hold?.kind === 'lens' && this.hold.keyed) this.dropHold()
    })
  }

  // Whether a mouse drag is busy with something other than turning the view.
  private get handful() {
    return this.hold != null && !(this.hold.kind === 'lens' && this.hold.keyed)
  }

  private aimMouse(mouse: Pointer, event: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(ndc, this.camera)
    mouse.ray.copy(raycaster.ray)
    mouse.tracked = true
    if (!this.pointers.has('mouse')) this.pointers.set('mouse', mouse)
  }

  // Dragging empty space, or a part before it lifts, turns the view.
  private lookAround(mouse: Pointer, event: PointerEvent) {
    const dx = event.clientX - this.look.x
    const dy = event.clientY - this.look.y
    this.look.moved += Math.abs(dx) + Math.abs(dy)
    if (this.look.moved > 6) {
      this.look.dragging = true
      if (mouse.press?.kind === 'part' || mouse.press?.kind === 'light') mouse.press = null
      this.look.yaw += dx * 0.004
      this.look.pitch = Math.max(-1.3, Math.min(1.3, this.look.pitch + dy * 0.004))
    }
    this.look.x = event.clientX
    this.look.y = event.clientY
  }

  private wheel(event: WheelEvent) {
    if (this.mode !== 'flat') return
    event.preventDefault()
    const now = performance.now()
    if (now - this.wheelTime < 220 || Math.abs(event.deltaY) < 4) return
    this.wheelTime = now
    const game = this.session.game
    if (this.session.sheet || this.session.busy) return
    if (game.chapter === Chapter.table || game.site === 'hand' || this.drag) this.session.scale(event.deltaY < 0 ? 1 : -1)
  }
}
