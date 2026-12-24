// Ported from the Gallery in Game/World/Gallery.swift and the drag handling in Grasp.swift.
import * as THREE from 'three'
import { Archive, Chapter, Command, factor, Site, usesWater } from '../engine/archive'
import { Grip, Layout, Toss } from '../engine/handling'
import { add, FRONT, length, mul, RIGHT, sub, TAU, turn, UP, V } from '../engine/math'
import { Part, receivesLightmap, travelsWithPlayer } from './blueprint'
import { BuiltLayer, BuiltRoom } from './build'
import { Outside } from './outside'
import { Palette } from './palette'
import { Tide } from './tide'

const quat = (q: { x: number; y: number; z: number; w: number }) => new THREE.Quaternion(q.x, q.y, q.z, q.w)
const qturn = (angle: number, axis: V = UP) => quat(turn(angle, axis))

interface Tween {
  from: THREE.Vector3
  to: THREE.Vector3
  fromScale: number
  toScale: number
  elapsed: number
  duration: number
}

export interface Target {
  part: Part
  box: THREE.Box3
}

export class Gallery {
  readonly root = new THREE.Group()
  readonly architecture = new THREE.Group()
  readonly parts = new Map<Part, THREE.Mesh>()
  readonly targets: Target[] = []
  game: Archive
  triangles = 0
  draws = 0
  lightmapped = false
  grip: Grip | null = null
  suspended: V | null = null
  toss: Toss | null = null
  docking: Site | null = null // The mount that would accept the held object now.
  onRing?: (at: V) => void
  onRebound?: (at: V, speed: number) => void
  private settle: ((c: Command) => Archive) | null = null
  private tumble = new THREE.Vector3(0, 1, 0)
  private gust = 0
  tide: Tide | null = null
  readonly outside: Outside
  private elapsed = 0
  private drift = 0
  private millAngle = 0
  private transferTime: number | null = null
  private transferFrom: V = Layout.arch
  private crystal: V | null = null
  private tween: Tween | null = null
  private readonly materials = new Map<string, THREE.Material>()

  constructor(initial: Archive, built: BuiltRoom, palette: Palette, lightmap: THREE.Texture | null) {
    this.game = initial.clone()
    this.lightmapped = built.mapped
    this.root.add(this.architecture)
    if (lightmap && built.mapped) {
      this.materials.set('hall', new THREE.MeshBasicMaterial({ map: lightmap, toneMapped: false }))
    }
    for (const layer of built.layers) this.addLayer(layer, palette, initial.chapter)
    if (usesWater(initial.chapter)) {
      const basin = new Tide(palette)
      this.architecture.add(basin.root)
      this.triangles += basin.triangles
      this.draws += 2
      this.tide = basin
    }
    this.outside = new Outside(palette, initial.chapter)
    this.root.add(this.outside.root)
    this.architecture.add(this.outside.spill)
    this.draws += this.outside.draws
    this.configureTargets()
    for (const p of ['clasp', 'accept', 'reject'] as Part[]) this.enable(p, false)
    this.sync(initial, false)
  }

  private addLayer(layer: BuiltLayer, palette: Palette, chapter: Chapter) {
    const key = materialKey(layer.part)
    if (!this.materials.has(key)) this.materials.set(key, palette.material(key, chapter))
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(layer.positions, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(layer.uv, 2))
    geometry.setIndex(new THREE.BufferAttribute(layer.index, 1))
    geometry.computeBoundingSphere()
    const model = new THREE.Mesh(geometry, this.materials.get(key)!)
    model.position.set(...layer.position)
    model.name = layer.part
    if (layer.parent) {
      this.parts.get(layer.parent)?.add(model)
    } else {
      this.parts.set(layer.part, model)
      ;(travelsWithPlayer(layer.part) ? this.root : this.architecture).add(model)
    }
    this.triangles += layer.index.length / 3
    this.draws += 1
  }

  dispose() {
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    for (const m of this.materials.values()) m.dispose()
    this.outside.dispose()
  }

  enable(part: Part, value: boolean) {
    const p = this.parts.get(part)
    if (p) p.visible = value
  }

  private configureTargets() {
    const target = (part: Part, size: V, center: V = [0, 0, 0]) => {
      if (!this.parts.has(part)) return
      const half = mul(size, 0.5)
      this.targets.push({ part, box: new THREE.Box3(new THREE.Vector3(...sub(center, half)), new THREE.Vector3(...add(center, half))) })
    }
    target('artifact', [0.296, 0.342, 0.285])
    target('journal', [0.291, 0.224, 0.104])
    target('carrier', [0.233, 0.337, 0.19])
    target('prism', [0.75, 1, 0.6])
    target('passage', [1.69, 1.88, 0.12])
    target('model', [0.178, 0.18, 0.093], add(Layout.table, [0, 0.095, 0.315]))
  }

  targetsEnabled = true

  // Life support frees the crystal in the arch.
  get loose() {
    return this.game.solved && !this.game.sealed
  }

  // Follows a hand that has hold of the crystal. Null lets it drift back to the arch.
  haulCrystal(at: V | null, animated: boolean) {
    this.crystal = at
    if (!animated) this.moveCrystal(at ?? Layout.arch, 1)
  }

  private moveCrystal(to: V, f: number) {
    const prism = this.parts.get('prism')
    if (!prism) return
    prism.position.lerp(new THREE.Vector3(...to), f)
    // It shrinks as it comes, from a landmark to something you can carry.
    const near = length(Layout.carrier)
    const away = Math.min(1, Math.max(0, (prism.position.length() - near) / (length(Layout.arch) - near)))
    prism.scale.setScalar(Layout.cargoScale + (1 - Layout.cargoScale) * away)
  }

  // Shows how far something has been hauled, from 0 to 1.
  strain(part: Part, amount: number) {
    const model = this.parts.get(part)
    if (!model) return
    if (part === 'model') model.position.y = 0.045 * amount
    else model.scale.setScalar(1 + (part === 'passage' ? 0.45 : 0.25) * amount)
  }

  // Ray test against the trigger boxes, in each part's own space.
  pick(ray: THREE.Ray): { part: Part; distance: number; point: THREE.Vector3 } | null {
    if (!this.targetsEnabled || !this.root.visible) return null
    let best: { part: Part; distance: number; point: THREE.Vector3 } | null = null
    const inverse = new THREE.Matrix4()
    const local = new THREE.Ray()
    const hit = new THREE.Vector3()
    for (const t of this.targets) {
      const model = this.parts.get(t.part)!
      if (!isShown(model) || (t.part === 'prism' && !this.loose)) continue
      model.updateWorldMatrix(true, false)
      inverse.copy(model.matrixWorld).invert()
      local.copy(ray).applyMatrix4(inverse)
      if (!local.intersectBox(t.box, hit)) continue
      const world = hit.clone().applyMatrix4(model.matrixWorld)
      const distance = world.distanceTo(ray.origin)
      if (!best || distance < best.distance) best = { part: t.part, distance, point: world }
    }
    return best
  }

  sync(state: Archive, animated: boolean) {
    const old = this.game
    this.game = state.clone()
    if (state.chapter === Chapter.escaped) return
    if (state.chapter === Chapter.table) {
      this.syncTable(state.bodyStep)
      return
    }
    if (state.sealed && !old.sealed && animated) {
      this.transferTime = 0
      this.transferFrom = (this.parts.get('prism')?.position.toArray() as V) ?? Layout.arch
    }
    else if (!animated) this.transferTime = null
    const transferring = this.transferTime != null
    this.enable('stream', transferring)
    this.enable('cargo', state.completed > (transferring ? 1 : 0))
    this.enable('receipt', state.sealed && !transferring)
    this.enable('passage', state.sealed && !transferring)
    this.enable('prism', !state.sealed || transferring)
    this.enable('artifact', !state.sealed)
    this.enable('signal', state.chapter === Chapter.meridian ? state.primed : state.flooded)
    this.tide?.sync(state, old, animated)
    this.turnWheels()
    this.syncArtifact(state, old, animated)
    const spin = state.inverted ? qturn(Math.PI, FRONT) : new THREE.Quaternion()
    this.parts.get('outer')?.quaternion.copy(spin.clone().multiply(qturn(-0.41)))
    this.parts.get('inner')?.quaternion.copy(spin.clone().multiply(qturn(0.74)).multiply(qturn(0.45, RIGHT)))
  }

  // At the table the room scales around you as your body steps down.
  private syncTable(step: number) {
    this.enable('cargo', true)
    const scales = [1, 4, 16]
    const eyes: V[] = [[0, 0, 0], add(Layout.table, [0, 0.328, 0.895]), add(Layout.table, [0, 0.1, 0.503])]
    const scale = scales[step]
    this.architecture.scale.setScalar(scale)
    this.architecture.position.set(...mul(eyes[step], -scale))
    this.enable('journal', step === 0)
  }

  private syncArtifact(state: Archive, old: Archive, animated: boolean) {
    const changed =
      state.site !== old.site ||
      state.measure !== old.measure ||
      state.flooded !== old.flooded ||
      state.inverted !== old.inverted
    const travel = animated && changed
    if (state.site !== 'hand') this.suspended = null
    if (this.toss && (state.site !== 'hand' || !animated)) this.endToss()
    if (this.suspended) this.suspended = Grip.restingPoint(this.suspended, state.measure)
    const model = this.parts.get('artifact')
    if (this.grip && model && state.site === 'hand') {
      const p = model.position.toArray() as V
      this.moveGrip(p, this.grip.target(p, state), state)
    } else if (!this.grip && !this.toss && (travel || !animated)) {
      this.place(this.suspended ?? Layout.position(state), factor(state.apparent), travel, 0.35)
    }
  }

  place(position: V, scale: number, animated: boolean, duration: number) {
    const entity = this.parts.get('artifact')
    if (!entity) return
    if (animated) {
      this.tween = {
        from: entity.position.clone(),
        to: new THREE.Vector3(...position),
        fromScale: entity.scale.x,
        toScale: scale,
        elapsed: 0,
        duration,
      }
    } else {
      this.tween = null
      entity.position.set(...position)
      entity.scale.setScalar(scale)
    }
  }

  private stepTween(dt: number) {
    const t = this.tween
    const entity = this.parts.get('artifact')
    if (!t || !entity) return
    t.elapsed += dt
    const f = Math.min(1, t.elapsed / t.duration)
    const e = f * f * (3 - 2 * f)
    entity.position.lerpVectors(t.from, t.to, e)
    entity.scale.setScalar(t.fromScale + (t.toScale - t.fromScale) * e)
    if (f >= 1) this.tween = null
  }

  animate(dt: number) {
    const step = Math.min(0.05, dt)
    this.stepTween(step)
    this.stepToss(step)
    this.outside.update(step, this.game, this.parts.get('artifact'))
    this.elapsed += step
    const t = this.elapsed
    const direction = this.game.inverted ? -1 : 1
    this.gust *= Math.exp(-1.4 * step)
    this.drift += step * direction * (1 + 26 * this.gust)
    const part = (p: Part) => this.parts.get(p)
    const mist = part('mist')
    if (mist) {
      mist.quaternion.copy(qturn(0.019 * t))
      mist.position.y = 0.3 * Math.sin(t * 0.19)
    }
    part('highMist')?.quaternion.copy(qturn(-0.008 * t))
    const ferries = part('ferries')
    if (ferries) {
      ferries.quaternion.copy(qturn(t * 0.046))
      ferries.position.y = 0.082 * Math.sin(t * 0.91)
    }
    const embers = part('embers')
    if (embers) {
      embers.quaternion.copy(qturn(-0.011 * t))
      embers.position.y = 0.53 * Math.sin(0.27 * t) + (this.game.sealed ? 1.8 : 0)
    }
    if (this.game.flooded) {
      this.millAngle += step * direction * 0.43
      this.turnWheels()
    }
    const papers = part('papers')
    if (papers) {
      papers.quaternion.copy(qturn(this.drift * 0.018))
      papers.position.y = 0.14 * Math.sin(t * 0.41) + (this.game.inverted ? 0.48 : 0) + 0.22 * this.gust
    }
    part('wreckage')?.quaternion.copy(qturn(-t * 0.004))
    part('outer')?.quaternion.copy(qturn(-0.46 + 0.36 * Math.sin(t * 0.23)).multiply(qturn(this.drift * 0.149, FRONT)))
    part('inner')?.quaternion.copy(
      qturn(0.83 + 0.32 * Math.sin(t * 0.29))
        .multiply(qturn(0.51, RIGHT))
        .multiply(qturn(-this.drift * 0.224, FRONT)),
    )
    if (this.transferTime != null) {
      this.serialize(this.transferTime + step)
    } else if (!this.game.sealed) {
      const prism = part('prism')
      if (prism) {
        prism.quaternion.copy(qturn(t * 0.16))
        // Once it's loose it bobs harder, asking to be taken.
        const bob = (this.loose ? 0.075 : 0.029) * Math.sin(t * (this.loose ? 2.1 : 0.97))
        this.moveCrystal(this.crystal ?? add(Layout.arch, mul(UP, bob)), 1 - Math.exp(-(this.crystal ? 18 : 5) * step))
      }
    }
    const journal = part('journal')
    if (journal) journal.position.y = Layout.journal[1] + 0.012 * Math.sin(t * 0.82)
  }

  private turnWheels() {
    if (!usesWater(this.game.chapter)) return
    const angle = this.game.chapter === Chapter.cistern ? 0.87 : 1.27
    this.parts.get('wheelLeft')?.quaternion.copy(qturn(angle).multiply(qturn(this.millAngle, FRONT)))
    this.parts.get('wheelRight')?.quaternion.copy(qturn(-angle).multiply(qturn(-this.millAngle, FRONT)))
  }

  private serialize(time: number) {
    const from = this.transferFrom
    const span = length(sub(Layout.carrier, from))
    const start = Math.min(1, span / 2) * (1 - Layout.cargoScale) + Layout.cargoScale
    const phase = Math.min(1, time / 1.84)
    const eased = phase * phase * (3 - 2 * phase)
    const offset = add(mul(sub(Layout.carrier, from), eased), mul(UP, Math.min(0.48, span * 0.2) * Math.sin(phase * Math.PI)))
    this.parts.get('stream')?.quaternion.copy(qturn(phase * TAU))
    for (const p of ['stream', 'prism'] as Part[]) {
      const m = this.parts.get(p)
      if (!m) continue
      m.position.set(...add(from, offset))
      m.scale.setScalar(start + (Layout.cargoScale - start) * eased)
    }
    if (phase >= 0.5) this.enable('passage', true)
    if (phase >= 1) {
      this.transferTime = null
      this.enable('stream', false)
      this.enable('prism', false)
      this.enable('cargo', true)
      this.enable('receipt', true)
    } else {
      this.transferTime = time
    }
  }

  // A ring sets the loose pages and the orrery moving.
  stir() {
    this.gust = 1
  }

  // MARK: Throwing

  private stepToss(dt: number) {
    const toss = this.toss
    const model = this.parts.get('artifact')
    if (!toss || !model) return
    const struck = toss.step(dt)
    model.position.set(...toss.position)
    const size = factor(this.game.measure)
    model.scale.setScalar(size + (model.scale.x - size) * Math.exp(-12 * dt))
    // Tumbles with its speed and comes upright as it slows.
    model.quaternion.setFromAxisAngle(this.tumble, Math.max(0, toss.speed - 0.1) * 1.9 * Math.min(1, toss.age / 0.2))
    if (struck > 0.3) this.onRebound?.(toss.position, struck)
    if (!toss.settling) return
    const reach = new Grip(toss.position, 'hand')
    reach.moved = true
    const site = reach.target(toss.position, this.game)
    const caught = site != null && this.game.clone().play({ kind: 'tap', site }).cue !== 'blocked'
    if (!caught && !toss.done) return
    const settle = this.settle
    this.endToss()
    if (caught && settle?.({ kind: 'tap', site }).site === site) return
    this.suspended = Grip.restingPoint(toss.position, this.game.measure)
    this.place(this.suspended, size, true, 0.5)
  }

  private endToss() {
    this.toss = null
    this.settle = null
    this.parts.get('artifact')?.quaternion.identity()
  }

  // MARK: Carrying (Grasp.swift)

  carry(translation: V, state: Archive, released: boolean, animated: boolean, now: number, apply: (c: Command) => Archive) {
    const model = this.parts.get('artifact')
    if (state.chapter !== this.game.chapter || state.chapter >= Chapter.table || state.sealed || !model) return
    let current = state
    if (!this.grip) {
      if (released) return
      if (state.chapter === Chapter.confluence && state.primed) return
      this.tween = null
      this.endToss()
      this.grip = new Grip(model.position.toArray() as V, state.site)
      if (state.site !== 'hand') current = apply({ kind: 'tap', site: state.site })
      this.suspended = null
    }
    const held = this.grip
    if (current.site !== 'hand' || !held) {
      this.releaseGrip(current, false, animated)
      return
    }
    const position = held.position(translation)
    const destination = held.target(position, current)
    this.moveGrip(position, destination, current)
    if (!released) {
      if (held.track(position, now)) this.onRing?.(position)
      return
    }
    // A tap on something already in hand rings it.
    if (!held.moved && held.source === 'hand') this.onRing?.(position)
    const toss = animated && !destination && held.moved ? Toss.from(position, held.velocity(now)) : null
    if (destination) current = apply({ kind: 'tap', site: destination })
    const keep = destination == null && (held.moved || held.source === 'hand')
    this.releaseGrip(current, keep, animated)
    if (!toss) return
    this.tween = null
    this.suspended = null
    this.settle = apply
    this.tumble.set(-toss.velocity[2], 0.4, -toss.velocity[0]).normalize()
    this.toss = toss
  }

  moveGrip(p: V, site: ReturnType<Grip['target']>, state: Archive) {
    const model = this.parts.get('artifact')
    if (!this.grip || !model) return
    model.position.set(...p)
    model.scale.setScalar(factor(state.measure))
    const clasp = this.parts.get('clasp')
    if (clasp) {
      clasp.visible = true
      clasp.position.copy(model.position)
      clasp.quaternion.copy(model.quaternion)
      clasp.scale.copy(model.scale)
    }
    this.enable('accept', false)
    this.enable('reject', false)
    this.docking = null
    if (!site) return
    const preview = state.clone()
    const valid = preview.play({ kind: 'tap', site }).cue !== 'blocked'
    if (valid) this.docking = site
    const guide = this.parts.get(valid ? 'accept' : 'reject')
    if (guide) {
      guide.position.set(...add(Layout.socket(site), mul(UP, 0.019)))
      guide.visible = true
    }
  }

  releaseGrip(game: Archive, suspend: boolean, animated: boolean) {
    if (!this.grip) return
    this.grip = null
    this.docking = null
    for (const p of ['clasp', 'accept', 'reject'] as Part[]) this.enable(p, false)
    const model = this.parts.get('artifact')
    if (suspend && game.site === 'hand' && model) {
      this.suspended = Grip.restingPoint(model.position.toArray() as V, game.measure)
    }
    this.place(this.suspended ?? Layout.position(game), factor(game.apparent), animated, 0.21)
  }

  // The point the water feels when the archivist carries an object.
  heldObjectBottom(): V | null {
    const model = this.parts.get('artifact')
    if (this.game.site !== 'hand' || !model) return null
    return [model.position.x, model.position.y - 0.115 * model.scale.y, model.position.z]
  }
}

export function isShown(object: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
  return true
}

function materialKey(part: Part): Part {
  switch (part) {
    case 'sky':
    case 'warm':
    case 'cool':
    case 'mist':
    case 'shafts':
      return part
    case 'highMist':
      return 'mist'
    default:
      return receivesLightmap(part) ? 'hall' : 'artifact'
  }
}
