// The immersive stage, ported from the Stage and Observatory in Game/Interface/Observatory.swift.
// It runs as an immersive-vr WebXR session on Quest 3, or on a flat screen with a mouse.
import * as THREE from 'three'
import { Archive, Chapter, ArchiveData, isRoom, Measure, Site } from './engine/archive'
import { RESIDENTS } from './engine/choir'
import { impact } from './engine/fluid'
import { Layout } from './engine/handling'
import { V } from './engine/math'
import { Session } from './session'
import { BuiltRoom, buildRoom, loadLightmapWords } from './world/build'
import { Part } from './world/blueprint'
import { Gallery, isShown } from './world/gallery'
import { lightmapURL, loadTexture, Palette, reveal } from './world/palette'
import { ChoirView } from './world/choir'
import { Crossing, PassageScene } from './world/passage'
import { Button, Panel } from './ui/panel'
import { CAPTION_WIDTH, CONSOLE_WIDTH, drawCaption, drawConsole, drawFolio, drawSite, drawStatus, FOLIO_WIDTH, SITE_WIDTH } from './ui/views'
import { Illumination } from './world/builders'

type Hover =
  | { kind: 'panel'; panel: Panel; button: Button | null; distance: number; point: THREE.Vector3 }
  | { kind: 'part'; part: Part; distance: number; point: THREE.Vector3 }
  | { kind: 'light'; id: number; distance: number; point: THREE.Vector3 }

interface Pointer {
  id: string
  source: XRInputSource | null
  ray: THREE.Ray
  grip: THREE.Vector3 | null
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

interface Drag {
  pointer: Pointer
  distance: number
  start: THREE.Vector3
}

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
  private readonly panels: { console: Panel; folio: Panel; status: Panel; caption: Panel; sites: Record<Site, Panel> }
  private readonly pointers = new Map<string, Pointer>()
  private drag: Drag | null = null
  private magnify: { pointer: Pointer; distance: number; start: number | null } | null = null
  private mode: 'xr' | 'flat' | null = null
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
  private caption: { id: number; until: number } | null = null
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
      console: new Panel('console', CONSOLE_WIDTH, 280, (p) => drawConsole(p, session)),
      folio: new Panel('folio', FOLIO_WIDTH, 900, (p) => drawFolio(p, session, leave)),
      status: new Panel('status', 520, 260, (p) => drawStatus(p, session, this.failed, this.elapsed * 6, leave)),
      caption: new Panel('caption', CAPTION_WIDTH, 260, (p) => drawCaption(p, session, this.caption?.id ?? 0), true),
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
    return [p.console, p.folio, p.status, p.caption, p.sites.cradle, p.sites.middle, p.sites.receiver]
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
      session.addEventListener('selectstart', (e) => this.selectStart(this.pointerFor(e.inputSource)))
      session.addEventListener('selectend', (e) => this.selectEnd(this.pointerFor(e.inputSource)))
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
    this.updateChoir(dt)
    session.soundscape.listen(this.listener())
    this.renderer.render(this.scene, this.camera)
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

  private readRay(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace, pointer: Pointer) {
    const pose = frame.getPose(source.targetRaySpace, space)
    pointer.tracked = !!pose
    if (!pose) return
    const m = new THREE.Matrix4().fromArray(pose.transform.matrix)
    pointer.ray.origin.setFromMatrixPosition(m)
    pointer.ray.direction.set(0, 0, -1).transformDirection(m)
  }

  private readGrip(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace, pointer: Pointer) {
    pointer.grip = null
    if (!source.gripSpace) return
    const g = frame.getPose(source.gripSpace, space)
    if (g) pointer.grip = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(g.transform.matrix))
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
        if (name === 'index-finger-tip') {
          const tip = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(pose.transform.matrix))
          const local = this.anchor.worldToLocal(tip).toArray() as V
          if (source.handedness === 'left') this.fingertips.left = local
          else this.fingertips.right = local
        }
      }
      mesh.setMatrixAt(i, matrix)
    })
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
    attach(this.panels.console, [0, -0.434, -1.035], 0.815, playing, v)
    attach(this.panels.folio, [0, 0, -0.955], 0.73, !!session.sheet && !this.failed, v)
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
    const at = caption && caption.until > this.elapsed ? this.choir?.position(caption.id) : null
    // Beside the light, but always at a comfortable reading distance.
    const beside = at && new THREE.Vector3(...at).setLength(1.2).add(new THREE.Vector3(0, -0.21, 0))
    // Keep clear of the farewell.
    if (beside && game.chapter === Chapter.escaped) beside.x = (beside.x < 0 ? -1 : 1) * Math.max(0.74, Math.abs(beside.x))
    attach(this.panels.caption, (beside?.toArray() ?? [0, 0, -1]) as V, 0.46, !!beside && !session.crossing, `${v}|${caption?.id}`)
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
    this.caption = { id, until: this.elapsed + 3 + RESIDENTS[id].line.length * 0.05 }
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
    choir.ripple(at, 3.4)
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
    else if (hover?.kind === 'light') target = `light-${hover.id}`
    else if (hover?.kind === 'part' && this.tappable(hover.part)) target = hover.part
    else if (hover?.kind === 'panel' && hover.button?.enabled) target = `${hover.panel.name}-${hover.button.id}`
    if (target && target !== pointer.felt) this.feel(pointer, target.startsWith('dock') ? 0.5 : 0.15, target.startsWith('dock') ? 40 : 12)
    pointer.felt = target
  }

  // MARK: Pointers

  private keyFor(source: XRInputSource) {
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
    if (this.drag?.pointer === p) this.endDrag(true)
    if (this.magnify?.pointer === p) this.magnify = null
    for (const o of [p.line, p.dot, p.hand, p.body]) if (o) this.scene.remove(o)
    this.pointers.delete(key)
  }

  private pick(ray: THREE.Ray): Hover | null {
    let best: Hover | null = null
    const raycaster = new THREE.Raycaster()
    raycaster.ray.copy(ray)
    for (const panel of this.allPanels()) {
      if (panel === this.panels.caption || !isShown(panel.mesh)) continue
      const hit = raycaster.intersectObject(panel.mesh, false)[0]
      if (!hit?.uv) continue
      if (!best || hit.distance < best.distance) {
        best = { kind: 'panel', panel, button: panel.buttonAt(hit.uv), distance: hit.distance, point: hit.point }
      }
    }
    const light = this.choir?.pick(ray)
    if (light && (!best || light.distance < best.distance)) best = { kind: 'light', ...light }
    // A folio holds the player's attention, as a sheet does on visionOS.
    if (this.session.sheet) return best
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
    const holding = this.drag?.pointer === pointer
    pointer.hover = holding ? null : this.pick(pointer.ray)
    const hover = pointer.hover
    let length = 1.6
    if (hover) length = hover.distance
    else if (holding) length = this.drag!.distance
    pointer.line.visible = pointer.id !== 'mouse'
    pointer.line.position.copy(pointer.ray.origin)
    pointer.line.lookAt(pointer.ray.origin.clone().sub(pointer.ray.direction))
    pointer.line.scale.set(1, 1, length)
    ;(pointer.line.material as THREE.LineBasicMaterial).opacity = hover || holding ? 0.85 : 0.35
    pointer.dot.visible = !!hover && pointer.id !== 'mouse'
    if (hover) pointer.dot.position.copy(hover.point)
  }

  private cursor() {
    if (this.drag) return 'grabbing'
    const h = this.pointers.get('mouse')?.hover
    const clickable = (h?.kind === 'panel' && h.button?.enabled) || h?.kind === 'light' || (h?.kind === 'part' && this.tappable(h.part))
    if (clickable) return 'pointer'
    return this.look.dragging ? 'grabbing' : 'grab'
  }

  private tappable(part: Part) {
    return ['artifact', 'cradle', 'middle', 'receiver', 'journal', 'carrier', 'passage', 'model'].includes(part)
  }

  private selectStart(pointer: Pointer) {
    const session = this.session
    pointer.hover = this.pick(pointer.ray)
    const hover = pointer.hover
    // A second hand stretches or compresses the object in the first hand.
    if (this.drag && this.drag.pointer !== pointer) {
      const a = this.drag.pointer.grip ?? this.drag.pointer.ray.origin
      const b = pointer.grip ?? pointer.ray.origin
      this.magnify = { pointer, distance: Math.max(0.05, a.distanceTo(b)), start: null }
      return
    }
    if (hover?.kind === 'part' && hover.part === 'artifact' && this.current && !session.sheet && !session.busy) {
      this.drag = { pointer, distance: hover.distance, start: hover.point.clone() }
      this.carry(false)
      this.feel(pointer, 0.45, 35)
      return
    }
    pointer.press = hover
  }

  private selectEnd(pointer: Pointer) {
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
    const hover = this.pick(pointer.ray)
    if (!press && !hover) this.dabble(pointer)
    if (!press || !hover) return
    if (press.kind === 'panel' && hover.kind === 'panel' && press.panel === hover.panel) {
      const button = hover.button
      if (button && button.enabled && button.id === press.button?.id) button.action()
    } else if (press.kind === 'part' && hover.kind === 'part' && press.part === hover.part) {
      this.tap(hover.part)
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

  private tap(part: Part) {
    const session = this.session
    if (session.sheet || session.busy) return
    switch (part) {
      case 'cradle':
      case 'middle':
      case 'receiver':
        session.act({ kind: 'tap', site: part })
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

  // MARK: Carrying

  private translation(): V {
    const drag = this.drag!
    const room = this.current!
    const p = drag.pointer.ray.origin.clone().add(drag.pointer.ray.direction.clone().multiplyScalar(drag.distance))
    const now = room.architecture.worldToLocal(p)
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
    this.carry(false)
    const magnify = this.magnify
    if (!magnify) return
    const a = this.drag.pointer.grip ?? this.drag.pointer.ray.origin
    const b = magnify.pointer.grip ?? magnify.pointer.ray.origin
    const ratio = a.distanceTo(b) / magnify.distance
    this.resizeBy(ratio, magnify)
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
    const steps = Math.round(Math.log2(Math.max(0.1, magnification)) / 0.85)
    const size = Math.max(0, Math.min(2, start + steps)) as Measure
    if (size !== session.game.measure) session.act({ kind: 'resize', size })
  }

  private endDrag(cancel: boolean) {
    if (!this.drag) return
    if (cancel) this.cancelGrip()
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
      if (!this.drag && !mouse.press) this.look.dragging = true
      this.look.moved = 0
      this.look.x = event.clientX
      this.look.y = event.clientY
    })
    el.addEventListener('pointermove', (event) => {
      if (this.mode !== 'flat') return
      this.aimMouse(mouse, event)
      if (this.look.dragging || (mouse.press && !this.drag)) this.lookAround(mouse, event)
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
      if (event.key === 'Escape') this.session.sheet = this.session.sheet ? null : { kind: 'settings' }
    })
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
