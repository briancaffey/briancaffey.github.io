// Small pictures of trees, for the collection list and for choosing a new
// one. Each is the real thing: the tree is generated, potted and drawn with
// the same code as the ones in the room, off to one side.

import {
  Scene, PerspectiveCamera, WebGLRenderTarget, DirectionalLight, HemisphereLight, Color, Vector3, MeshBasicMaterial,
  type WebGLRenderer
} from 'three'
import type { TreeAssets } from './assets'
import { Specimen, type SpecimenData } from './specimen'
import { newCare } from './care'
import type { Season, SpeciesId, StyleId } from './species'

const SIZE = 224

export class Thumbnailer {
  private scene = new Scene()
  private camera = new PerspectiveCamera(30, 1, 0.05, 30)
  private target = new WebGLRenderTarget(SIZE, SIZE)
  private blob = new MeshBasicMaterial({ visible: false })
  private canvas = document.createElement('canvas')
  private pixels = new Uint8Array(SIZE * SIZE * 4)
  private cache = new Map<string, string>()
  private queue: Array<{ key: string, make: () => SpecimenData | Specimen, done: (url: string) => void }> = []

  constructor (private renderer: WebGLRenderer, private assets: TreeAssets) {
    this.scene.background = new Color('#2a241c')
    const sun = new DirectionalLight('#fff2dc', 2.6)
    sun.position.set(-2, 3, 2.5)
    const fill = new DirectionalLight('#cfe0ff', 0.7)
    fill.position.set(3, 1, -2)
    this.scene.add(sun, fill, new HemisphereLight('#fff4e0', '#5a4a36', 1.1))
    this.canvas.width = this.canvas.height = SIZE
  }

  get busy () { return this.queue.length > 0 }

  /** A picture of a tree that does not exist yet. */
  preview (species: SpeciesId, style: StyleId, seed: number, season: Season): Promise<string> {
    const key = `${species}/${style}/${seed}/${season}`
    return this.ask(key, () => ({ id: -1, species, style, seed, yaw: 0, where: 'table', slot: 0, care: newCare(), cuts: 0, born: 0 }), season)
  }

  /** A picture of a tree in the collection, as it is now. */
  portrait (spec: Specimen, stamp: string): Promise<string> {
    return this.ask(`own/${spec.id}/${stamp}`, () => spec, 'spring')
  }

  private season: Season = 'spring'
  private ask (key: string, make: () => SpecimenData | Specimen, season: Season): Promise<string> {
    const hit = this.cache.get(key)
    if (hit) { return Promise.resolve(hit) }
    this.season = season
    return new Promise((resolve) => {
      this.queue.push({ key, make, done: resolve })
    })
  }

  /** Draw one waiting picture. Called once a frame, so the room never stalls for long. */
  step () {
    const job = this.queue.shift()
    if (!job) { return }
    const hit = this.cache.get(job.key)
    if (hit) { job.done(hit); return }
    let url = ''
    try {
      const made = job.make()
      const own = made instanceof Specimen
      const spec = own ? made : new Specimen(this.assets, made, this.season, this.blob)
      // A tree from the room is borrowed: drawn here and put straight back.
      const parent = spec.group.parent
      const at = spec.group.position.clone()
      this.scene.add(spec.group)
      spec.group.position.set(0, 0, 0)
      spec.group.updateMatrixWorld(true)
      const mid = spec.mid(new Vector3())
      const lowest = Math.min(0, mid.y - spec.radius)
      const top = mid.y + spec.radius * 0.9
      const cy = (lowest + top) / 2
      const span = Math.max(top - lowest, spec.radius * 2.1, spec.pot.radius * 2.4)
      const dist = span / 2 / Math.tan(15 * Math.PI / 180) * 1.08
      this.camera.position.set(dist * 0.42, cy + dist * 0.2, dist * 0.88)
      this.camera.lookAt(0, cy, 0)
      const r = this.renderer
      const was = r.getRenderTarget()
      r.setRenderTarget(this.target)
      r.render(this.scene, this.camera)
      r.readRenderTargetPixels(this.target, 0, 0, SIZE, SIZE, this.pixels)
      r.setRenderTarget(was)
      if (own && parent) { parent.add(spec.group); spec.group.position.copy(at); spec.group.updateMatrixWorld(true) } else { spec.dispose() }

      // The target holds linear light, upside down: tone it and flip it.
      const ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D
      const img = ctx.createImageData(SIZE, SIZE)
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const s = ((SIZE - 1 - y) * SIZE + x) * 4; const d = (y * SIZE + x) * 4
          for (let c = 0; c < 3; c++) {
            const v = (this.pixels[s + c] as number) / 255
            img.data[d + c] = Math.pow(v / (v + 0.35) * 1.35, 1 / 2.2) * 255
          }
          img.data[d + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
      url = this.canvas.toDataURL('image/jpeg', 0.86)
      this.cache.set(job.key, url)
      if (this.cache.size > 120) { this.cache.delete(this.cache.keys().next().value as string) }
    } catch (e) {
      console.error('thumbnail failed', e)
    }
    job.done(url)
  }

  dispose () { this.target.dispose(); this.blob.dispose() }
}
