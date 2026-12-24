// The reading glass. Hold it up and look through it: the far side of the window comes close.
import * as THREE from 'three'
import { Chapter } from '../engine/archive'
import { FRONT, TAU, dial, mul, turn } from '../engine/math'
import { Palette } from './palette'
import { Finish as F, Workshop } from './workshop'

export const LENS_RADIUS = 0.085
const POWER = 3.2

export function readingGlass(w: Workshop) {
  w.ring([0, 0, 0], LENS_RADIUS + 0.004, 0.011, 0.016, F.brass, undefined, { segments: 64 })
  w.ring([0, 0, 0.007], LENS_RADIUS + 0.001, 0.003, 0.005, F.gilt, undefined, { segments: 64 })
  for (let i = 0; i < 24; i++) w.box(mul(dial((TAU * i) / 24), LENS_RADIUS + 0.011), [0.005, 0.004, 0.009], F.gilt, turn((TAU * i) / 24, FRONT))
  w.rod([0, -LENS_RADIUS - 0.006, 0], [0, -LENS_RADIUS - 0.034, 0], 0.009, F.gilt)
  w.rod([0, -LENS_RADIUS - 0.03, 0], [0, -LENS_RADIUS - 0.125, 0], 0.017, F.leather)
  w.star([0, -LENS_RADIUS - 0.132, 0], 0.011, 0.012, F.brass)
}

export function glassMesh(material: THREE.Material): THREE.Mesh {
  const w = new Workshop()
  readingGlass(w)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(w.mesh.positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(w.mesh.uv, 2))
  geometry.setIndex(w.mesh.triangles)
  return new THREE.Mesh(geometry, material)
}

function rim(): THREE.Texture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  const shade = c.createRadialGradient(128, 128, 84, 128, 128, 128)
  shade.addColorStop(0, 'rgba(3, 14, 18, 0)')
  shade.addColorStop(0.8, 'rgba(3, 14, 18, 0.35)')
  shade.addColorStop(1, 'rgba(3, 14, 18, 0.85)')
  c.fillStyle = shade
  c.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(canvas)
}

export class Lens {
  readonly root = new THREE.Group()
  // Where the glass is pointed, in world space.
  readonly eye = new THREE.Vector3()
  readonly direction = new THREE.Vector3(0, 0, -1)
  private readonly image = new THREE.WebGLRenderTarget(768, 768, { type: THREE.HalfFloatType, samples: 4 })
  private readonly camera = new THREE.PerspectiveCamera(5, 1, 0.3, 400)
  private raised = false

  constructor(palette: Palette) {
    const disc = new THREE.CircleGeometry(LENS_RADIUS, 64)
    const view = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: this.image.texture, toneMapped: false }))
    const shade = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: rim(), transparent: true, depthWrite: false, toneMapped: false }))
    shade.position.z = 0.001
    this.root.add(view, shade, glassMesh(palette.material('artifact', Chapter.scriptorium)))
    this.root.visible = false
  }

  lower() {
    this.root.visible = false
    this.raised = false
  }

  // Places the glass between the eye and whatever it's held up to.
  raise(at: THREE.Vector3, eye: THREE.Vector3, dt: number) {
    this.root.visible = true
    this.root.position.copy(at)
    this.root.lookAt(eye)
    const aim = at.clone().sub(eye)
    const distance = Math.max(0.12, aim.length())
    aim.normalize()
    // Magnified hands shake. Ease toward the aim, but keep up with a real turn.
    const settle = this.raised ? 1 - Math.exp(-(9 + 60 * aim.angleTo(this.direction)) * dt) : 1
    this.direction.lerp(aim, settle).normalize()
    this.eye.copy(eye)
    this.raised = true
    this.camera.fov = THREE.MathUtils.clamp((THREE.MathUtils.radToDeg(Math.atan(LENS_RADIUS / distance)) * 2) / POWER, 3, 14)
    this.camera.updateProjectionMatrix()
    this.camera.position.copy(eye)
    this.camera.lookAt(eye.clone().add(this.direction))
  }

  // Renders the view through the glass, leaving out whatever sits between the eye and the room.
  capture(renderer: THREE.WebGLRenderer, scene: THREE.Scene, hidden: (THREE.Object3D | null | undefined)[]) {
    const put = [this.root, ...hidden].filter((o) => o != null && o.visible) as THREE.Object3D[]
    for (const o of put) o.visible = false
    const target = renderer.getRenderTarget()
    const immersive = renderer.xr.enabled
    renderer.xr.enabled = false
    renderer.setRenderTarget(this.image)
    renderer.render(scene, this.camera)
    renderer.setRenderTarget(target)
    renderer.xr.enabled = immersive
    for (const o of put) o.visible = true
  }
}
