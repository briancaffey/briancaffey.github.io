// Lapidary: any coloured triangle mesh as a surface to set with stones.
//
// The mesh is turned into a cloud of sample points, each with a position, a direction and
// a colour. Every question the engine asks is answered from that cloud, so nothing here
// depends on how the mesh was made: a scan, a sculpt or the output of an image-to-3D model.

import { CUT_INDEX, CUT_MIXES, SPECIES, SPECIES_INDEX, mixColor, mulberry32, oklab } from './stones'
import type { Vec3 } from './stones'
import { Grid } from './engine'
import type { Candidate, StoneStyle, Surface } from './engine'

export interface FigureMesh {
  position: Float32Array
  index: Uint32Array | Uint16Array
  // Vertex colours, sRGB 0..1, three per vertex. Optional: without them the figure is one colour.
  color: Float32Array | null
  // Vertex directions from the file. Optional: without them they are worked out from the triangles.
  normal?: Float32Array | null
}

export interface FigureOptions {
  palette: string
  cutMix: string
  // 0 = stones the same size everywhere; 1 = small where colour or shape changes quickly.
  detail: number
  // How far each stone's colour follows the model rather than its species.
  match: number
}

export const DEFAULT_FIGURE: FigureOptions = { palette: 'natural', cutMix: 'jeweller', detail: 1, match: 0.55 }

// The stones a figure may be set with. "Natural" picks whichever is closest to the model's colour.
export const FIGURE_PALETTES: Record<string, { name: string, species: string[] }> = {
  natural: {
    name: 'True colours',
    species: [
      'diamond', 'white-sapphire', 'onyx', 'black-diamond', 'grey-spinel', 'smoky-quartz', 'cognac-diamond', 'champagne-diamond',
      'ruby', 'red-spinel', 'rhodolite', 'pink-sapphire', 'morganite', 'spessartine', 'imperial-topaz', 'hessonite', 'fire-opal',
      'citrine', 'yellow-sapphire', 'heliodor', 'peridot', 'tsavorite', 'emerald', 'chrome-diopside', 'paraiba', 'aquamarine',
      'swiss-topaz', 'ceylon-sapphire', 'sapphire', 'midnight-sapphire', 'tanzanite', 'amethyst', 'kunzite', 'andalusite'
    ]
  },
  opaque: {
    name: 'Carved stones',
    species: ['onyx', 'lapis', 'turquoise', 'malachite', 'coral', 'jade', 'carnelian', 'tigers-eye', 'rose-quartz', 'chalcedony', 'moonstone', 'chrysoprase', 'blue-opal', 'black-opal', 'fire-opal']
  },
  diamonds: { name: 'All diamonds', species: ['diamond', 'champagne-diamond', 'cognac-diamond', 'black-diamond'] },
  sapphires: { name: 'Fancy sapphires', species: ['sapphire', 'ceylon-sapphire', 'midnight-sapphire', 'pink-sapphire', 'yellow-sapphire', 'white-sapphire', 'ruby'] }
}

export function figureSurface (mesh: FigureMesh, options: FigureOptions, count: number, seed = 1): Surface {
  const rng = mulberry32(seed * 977 + 5)
  const { position, index, color } = mesh
  const triangles = index.length / 3

  // ---- area of every triangle, and smooth vertex directions
  const cumulative = new Float64Array(triangles)
  const own = !mesh.normal
  const vnormal = mesh.normal || new Float32Array(position.length)
  let area = 0
  for (let t = 0; t < triangles; t++) {
    const a = index[t * 3]! * 3; const b = index[t * 3 + 1]! * 3; const c = index[t * 3 + 2]! * 3
    const ux = position[b]! - position[a]!; const uy = position[b + 1]! - position[a + 1]!; const uz = position[b + 2]! - position[a + 2]!
    const vx = position[c]! - position[a]!; const vy = position[c + 1]! - position[a + 1]!; const vz = position[c + 2]! - position[a + 2]!
    const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx
    area += Math.hypot(nx, ny, nz) / 2
    cumulative[t] = area
    if (own) {
      for (const k of [a, b, c]) { vnormal[k] = vnormal[k]! + nx; vnormal[k + 1] = vnormal[k + 1]! + ny; vnormal[k + 2] = vnormal[k + 2]! + nz }
    }
  }

  // ---- the cloud
  let rho = Math.sqrt(area / (7.85 * Math.max(40, count)))
  const drawn = Math.max(30000, Math.min(220000, Math.round(count * 16)))
  let pts: Vec3[] = new Array(drawn)
  let nrm: Vec3[] = new Array(drawn)
  let col: Vec3[] = new Array(drawn)
  for (let s = 0; s < drawn; s++) {
    const x = rng() * area
    let lo = 0; let hi = triangles - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cumulative[mid]! < x) { lo = mid + 1 } else { hi = mid }
    }
    const ia = index[lo * 3]!; const ib = index[lo * 3 + 1]!; const ic = index[lo * 3 + 2]!
    let u = rng(); let v = rng()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const w = 1 - u - v
    const at = (arr: Float32Array, k: number) => arr[ia * 3 + k]! * w + arr[ib * 3 + k]! * u + arr[ic * 3 + k]! * v
    pts[s] = [at(position, 0), at(position, 1), at(position, 2)]
    const n: Vec3 = [at(vnormal, 0), at(vnormal, 1), at(vnormal, 2)]
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    nrm[s] = [n[0] / l, n[1] / l, n[2] / l]
    col[s] = color ? [at(color, 0), at(color, 1), at(color, 2)] : [0.8, 0.7, 0.3]
  }
  const near: number[] = []

  // Models made by image-to-3D networks are often a skin with two sides: the outside, and
  // a copy underneath facing inward. Stones only belong on what can be seen. So look at the
  // model from 48 directions, keep the nearest point in every pixel, and keep a sample only
  // if it faces one of those views and is at the front of its pixel there.
  {
    const VIEWS = 48
    const RES = 176
    let extent = 0
    for (let s = 0; s < drawn; s++) { extent = Math.max(extent, Math.hypot(pts[s]![0], pts[s]![1] - 1, pts[s]![2])) }
    const pixel = extent * 2.05 / RES
    const depth = new Float32Array(RES * RES)
    const seen = new Uint8Array(drawn)
    const cell = new Int32Array(drawn)
    const dist = new Float32Array(drawn)
    for (let k = 0; k < VIEWS; k++) {
      // Directions spread evenly over a sphere.
      const y = 1 - 2 * (k + 0.5) / VIEWS
      const r = Math.sqrt(1 - y * y)
      const a = k * 2.399963
      const v: Vec3 = [r * Math.cos(a), y, r * Math.sin(a)]
      const u: Vec3 = Math.abs(y) < 0.95 ? [-v[2] / r, 0, v[0] / r] : [1, 0, 0]
      const w: Vec3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]
      depth.fill(Infinity)
      for (let s = 0; s < drawn; s++) {
        const p = pts[s]!
        const px = Math.floor((p[0] * u[0] + (p[1] - 1) * u[1] + p[2] * u[2]) / pixel + RES / 2)
        const py = Math.floor((p[0] * w[0] + (p[1] - 1) * w[1] + p[2] * w[2]) / pixel + RES / 2)
        const d = -(p[0] * v[0] + (p[1] - 1) * v[1] + p[2] * v[2])
        const c = Math.min(RES - 1, Math.max(0, py)) * RES + Math.min(RES - 1, Math.max(0, px))
        cell[s] = c; dist[s] = d
        if (d < depth[c]!) { depth[c] = d }
      }
      for (let s = 0; s < drawn; s++) {
        if (seen[s]) { continue }
        const n = nrm[s]!
        if (n[0] * v[0] + n[1] * v[1] + n[2] * v[2] > 0.25 && dist[s]! <= depth[cell[s]!]! + pixel * 2.2) { seen[s] = 1 }
      }
    }
    const keep: number[] = []
    for (let s = 0; s < drawn; s++) { if (seen[s]) { keep.push(s) } }
    area *= keep.length / drawn
    rho = Math.sqrt(area / (7.85 * Math.max(40, count)))
    pts = keep.map(s => pts[s]!); nrm = keep.map(s => nrm[s]!); col = keep.map(s => col[s]!)
  }
  const total = pts.length
  const grid = new Grid(pts, rho * 1.5)
  for (let s = 0; s < total; s++) { grid.add(s) }

  // ---- how small stones should be at each sample: small where colour or direction changes
  const detail = Math.max(0, Math.min(1.6, options.detail))
  const f = new Float32Array(total)
  const lab = col.map(oklab)
  let invF2 = 0
  for (let s = 0; s < total; s++) {
    near.length = 0
    grid.query(pts[s]!, rho * 1.4, near)
    let edge = 0; let bend = 0
    const stride = Math.max(1, Math.floor(near.length / 14))
    for (let k = 0; k < near.length; k += stride) {
      const j = near[k]!
      const d = Math.hypot(lab[j]![0] - lab[s]![0], lab[j]![1] - lab[s]![1], lab[j]![2] - lab[s]![2])
      if (d > edge) { edge = d }
      const turn = 1 - (nrm[j]![0] * nrm[s]![0] + nrm[j]![1] * nrm[s]![1] + nrm[j]![2] * nrm[s]![2])
      if (turn > bend) { bend = turn }
    }
    const size = 1.15 - 0.55 * Math.min(1, edge / 0.18) - 0.3 * Math.min(1, bend / 0.5)
    f[s] = Math.pow(Math.max(0.42, size), detail)
    invF2 += 1 / (f[s]! * f[s]!)
  }
  let fmin = Infinity
  for (let s = 0; s < total; s++) { fmin = Math.min(fmin, f[s]!) }

  const nearest = (p: Vec3): number => {
    let radius = rho * 1.5
    for (let attempt = 0; attempt < 8; attempt++) {
      near.length = 0
      grid.query(p, radius, near)
      if (near.length) {
        let best = near[0]!; let bd = Infinity
        for (const j of near) {
          const q = pts[j]!
          const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2
          if (d < bd) { bd = d; best = j }
        }
        return best
      }
      radius *= 2.5
    }
    return 0
  }

  const palette = (FIGURE_PALETTES[options.palette] || FIGURE_PALETTES.natural!).species.map(k => SPECIES_INDEX[k]!)
  const paletteLab = palette.map(k => oklab(SPECIES[k]!.color))
  const cuts: [number, number][] = (CUT_MIXES[options.cutMix] || CUT_MIXES.jeweller!).mix.map(([k, w]) => [CUT_INDEX[k]!, w])
  const domes: [number, number][] = [[CUT_INDEX.cabochon!, 4], [CUT_INDEX.bead!, 1.5], [CUT_INDEX.sugarloaf!, 1]]
  const match = Math.max(0, Math.min(1, options.match))

  return {
    area,
    meanInvF2: invF2 / total,
    candidate (r): Candidate {
      // Accept small-stone places more often, in proportion to how many stones they need.
      for (;;) {
        const s = Math.floor(r() * total)
        const keep = fmin / f[s]!
        if (r() < keep * keep) { return { p: pts[s]!, n: nrm[s]!, f: f[s]! } }
      }
    },
    pins () { return [] },
    project (p) {
      const s = nearest(p)
      return { p: pts[s]!, n: nrm[s]! }
    },
    sag (p, n, r) {
      near.length = 0
      grid.query(p, r * 0.85, near)
      let low = 0
      for (const j of near) {
        const q = pts[j]!
        // Ignore the far side of thin parts.
        if (nrm[j]![0] * n[0] + nrm[j]![1] * n[1] + nrm[j]![2] * n[2] < 0.3) { continue }
        const d = (q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1] + (q[2] - p[2]) * n[2]
        if (d < low) { low = d }
      }
      // The body is drawn slightly inset, so a stone only needs to settle a little.
      return Math.min(-low, r * 0.18)
    },
    style (p, _n, _r, r): StoneStyle {
      const s = nearest(p)
      const c = col[s]!
      const want = lab[s]!
      // The two closest stones, chosen between by how close each is, so flat areas are not one species.
      let best = 0; let second = 0; let bd = Infinity; let sd = Infinity
      for (let k = 0; k < palette.length; k++) {
        const q = paletteLab[k]!
        const d = Math.hypot((q[0] - want[0]) * 1.4, q[1] - want[1], q[2] - want[2])
        if (d < bd) { second = best; sd = bd; best = k; bd = d } else if (d < sd) { second = k; sd = d }
      }
      const species = palette[r() < 0.5 * bd / Math.max(1e-6, sd) ? second : best]!
      const spec = SPECIES[species]!
      const shade = 0.9 + 0.2 * r()
      const tint = mixColor(spec.color, c, match)
      const clamp = (v: number) => Math.min(1, Math.max(0.012, v * shade))
      const pale = Math.min(c[0], c[1], c[2]) > 0.72
      return {
        species,
        tint: [clamp(tint[0]), clamp(tint[1]), clamp(tint[2])],
        cuts: spec.milk > 0.4 ? domes : cuts,
        height: 1,
        whiteFoil: pale
      }
    }
  }
}
