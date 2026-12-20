// Ported from the Palette in Game/World/Gallery.swift. Every surface is unlit:
// shading lives in the finish atlas and the baked lightmaps.
import * as THREE from 'three'
import { Chapter } from '../engine/archive'
import { V } from '../engine/math'
import type { Part } from './blueprint'
import { Illumination } from './builders'

export const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`

const lightmaps = import.meta.glob('../../lightmaps/*.uvz', { query: '?url', import: 'default', eager: true }) as Record<
  string,
  string
>

export const lightmapURL = (chapter: Chapter): string | null => {
  const name = Illumination.file(chapter)
  const key = Object.keys(lightmaps).find((k) => k.endsWith(`/${name}.uvz`))
  return key ? new URL(lightmaps[key], location.href).href : null
}

// Decode off the main thread, then hand the bitmap to the renderer.
export async function loadTexture(
  name: string,
  opts: { mipmaps?: boolean; repeat?: boolean; renderer?: THREE.WebGLRenderer } = {},
): Promise<THREE.Texture> {
  const response = await fetch(asset(name))
  if (!response.ok) throw new Error(`Missing ${name}`)
  const blob = await response.blob()
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  const texture = new THREE.Texture(bitmap)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  const mipmaps = opts.mipmaps ?? true
  texture.generateMipmaps = mipmaps
  texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 4
  if (opts.repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.needsUpdate = true
  opts.renderer?.initTexture(texture)
  return texture
}

export const color = (c: V) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace)

export class Palette {
  private constructor(
    readonly sky: THREE.Texture,
    readonly surfaces: THREE.Texture,
    readonly halo: THREE.Texture,
    readonly water: THREE.Texture,
    readonly clouds: THREE.Texture,
    readonly shaft: THREE.Texture,
    readonly corridor: THREE.Texture,
    readonly corona: THREE.Texture,
  ) {}

  static async load(renderer: THREE.WebGLRenderer): Promise<Palette> {
    const [sky, surfaces, halo, water, clouds, shaft, corridor, corona] = await Promise.all([
      loadTexture('Pelagos.png', { renderer }),
      loadTexture('Finishes.png', { renderer }),
      loadTexture('Halo.png', { renderer }),
      loadTexture('Undertow.png', { renderer, repeat: true }),
      loadTexture('Cloudbank.png', { renderer }),
      loadTexture('Daybreak.png', { renderer }),
      loadTexture('Aether.png', { renderer }),
      loadTexture('Corona.png', { renderer }),
    ])
    return new Palette(sky, surfaces, halo, water, clouds, shaft, corridor, corona)
  }

  tinted(texture: THREE.Texture, tint: V, opacity?: number): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      color: color(tint),
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    if (opacity !== undefined) {
      material.transparent = true
      material.opacity = opacity
      material.depthWrite = false
    }
    return material
  }

  material(part: Part, chapter: Chapter): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({ map: this.surfaces, toneMapped: false })
    material.side = ['sky', 'warm', 'cool', 'mist'].includes(part) ? THREE.DoubleSide : THREE.FrontSide
    switch (part) {
      case 'sky': {
        const tints: V[] = [
          [0.82, 0.9, 0.92],
          [0.52, 0.82, 1],
          [0.94, 0.69, 0.86],
          [1, 0.51, 0.37],
          [0.7, 0.85, 0.95],
          [0.7, 0.85, 0.95],
        ]
        material.map = this.sky
        material.color = color(tints[chapter])
        break
      }
      case 'warm':
      case 'cool':
        material.map = this.halo
        material.color = part === 'warm' ? color([1, 0.68, 0.19]) : color([0.25, 1, 0.88])
        material.transparent = true
        material.depthWrite = false
        break
      case 'beyond':
        return this.tinted(this.corridor, [0.17, 0.29, 0.53])
      case 'shafts':
        return this.tinted(this.shaft, new Illumination(chapter).tint, 0.31)
      case 'mist':
        material.map = this.clouds
        material.transparent = true
        material.opacity = 0.57
        material.depthWrite = false
        break
    }
    return material
  }
}

// OpacityComponent equivalent: fades every material under a node. Base values
// are remembered on first sight, so materials may be swapped between calls.
export function reveal(node: THREE.Object3D, alpha: number) {
  if (alpha <= 0) {
    node.visible = false
    return
  }
  node.visible = true
  node.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh || !mesh.material) return
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of materials) {
      const base = (m.userData.base ??= { opacity: m.opacity, transparent: m.transparent })
      const transparent = base.transparent || alpha < 1
      if (m.transparent !== transparent) {
        m.transparent = transparent
        m.needsUpdate = true
      }
      m.opacity = base.opacity * Math.min(1, alpha)
    }
  })
}
