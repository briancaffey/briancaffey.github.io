// Lapidary: setting a surface with stones.
//
// Given any surface that can answer a few questions (give me a random point, how small
// should stones be there, what colour is it), this file decides where every stone sits
// and cuts each one as a convex solid. It has no dependencies and touches no DOM, so the
// same code runs in a web worker, in Node, and feeds Blender.
//
// Every stone is described two ways at once: as a list of planes (the shader follows
// light between those) and as the polygons the planes leave behind (the mesh). Both come
// out of the same clipping step, so they cannot disagree.

import { CUTS, SPECIES, mulberry32, outlinePoints } from './stones'
import type { Cut, Vec3 } from './stones'

export type { Vec3 }
export interface Face { plane: number, pts: number[] }

// ---------------------------------------------------------------- vectors

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export function tangentFrame (n: Vec3, spin: number): [Vec3, Vec3] {
  const up: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const a = norm(cross(up, n))
  const b = cross(n, a)
  const cs = Math.cos(spin); const sn = Math.sin(spin)
  return [
    [a[0] * cs + b[0] * sn, a[1] * cs + b[1] * sn, a[2] * cs + b[2] * sn],
    [b[0] * cs - a[0] * sn, b[1] * cs - a[1] * sn, b[2] * cs - a[2] * sn]
  ]
}

// ---------------------------------------------------------------- finding neighbours

// Points in buckets, for finding everything within a distance of a point. The same points
// are kept at three bucket sizes, and a search uses the one that suits its radius.
export class Grid {
  private maps: Map<number, number[]>[] = [new Map(), new Map(), new Map()]
  private sizes: number[]
  private pts: Vec3[]
  private all: number[] = []
  constructor (pts: Vec3[], h: number) { this.sizes = [h, h * 5, h * 25]; this.pts = pts }
  private key (i: number, j: number, k: number) { return ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048) }
  add (index: number) {
    const p = this.pts[index]!
    this.all.push(index)
    for (let m = 0; m < 3; m++) {
      const h = this.sizes[m]!
      const key = this.key(Math.floor(p[0] / h), Math.floor(p[1] / h), Math.floor(p[2] / h))
      const cell = this.maps[m]!.get(key)
      if (cell) { cell.push(index) } else { this.maps[m]!.set(key, [index]) }
    }
  }

  // Appends every stored point within straight-line distance `radius` of p.
  query (p: Vec3, radius: number, out: number[]) {
    const r2 = radius * radius
    const pts = this.pts
    let m = 0
    while (m < 2 && radius > this.sizes[m]! * 2) { m++ }
    const h = this.sizes[m]!
    if (radius > h * 4) {
      // Wider than any bucket size suits: look at everything.
      for (const n of this.all) {
        const q = pts[n]!
        const dx = q[0] - p[0]; const dy = q[1] - p[1]; const dz = q[2] - p[2]
        if (dx * dx + dy * dy + dz * dz <= r2) { out.push(n) }
      }
      return
    }
    const map = this.maps[m]!
    const i0 = Math.floor((p[0] - radius) / h); const i1 = Math.floor((p[0] + radius) / h)
    const j0 = Math.floor((p[1] - radius) / h); const j1 = Math.floor((p[1] + radius) / h)
    const k0 = Math.floor((p[2] - radius) / h); const k1 = Math.floor((p[2] + radius) / h)
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        for (let k = k0; k <= k1; k++) {
          const cell = map.get(this.key(i, j, k))
          if (!cell) { continue }
          for (const n of cell) {
            const q = pts[n]!
            const dx = q[0] - p[0]; const dy = q[1] - p[1]; const dz = q[2] - p[2]
            if (dx * dx + dy * dy + dz * dz <= r2) { out.push(n) }
          }
        }
      }
    }
  }
}

// Stones vary a lot in size: a few large ones on open water, thousands of small ones along
// a coast. Each size class gets its own grid, so a search for small neighbours stays small.
export class SizedGrid {
  private levels: Grid[] = []
  private bounds: number[] = []
  // The largest radius actually stored in each class.
  private largest: number[] = []
  private radii: number[]
  constructor (pts: Vec3[], radii: number[], unit: number) {
    this.radii = radii
    for (const b of [0.5, 1, 2, 4, 64]) {
      this.bounds.push(b * unit)
      this.largest.push(0)
      this.levels.push(new Grid(pts, Math.min(b, 6) * unit * 2))
    }
  }

  add (index: number) {
    const r = this.radii[index]!
    let level = 0
    while (level < this.bounds.length - 1 && r > this.bounds[level]!) { level++ }
    this.levels[level]!.add(index)
    if (r > this.largest[level]!) { this.largest[level] = r }
  }

  // Every stored point within reach(R) of p, where R is the largest radius a point in
  // that size class can have.
  query (p: Vec3, reach: (largest: number) => number, out: number[]) {
    out.length = 0
    for (let level = 0; level < this.levels.length; level++) {
      if (this.largest[level]! > 0) { this.levels[level]!.query(p, reach(this.largest[level]!), out) }
    }
  }
}

// ---------------------------------------------------------------- convex clipping

// Keep the part of a convex solid where n.p <= d. The cut leaves a new face on the plane.
export function clipSolid (faces: Face[], nx: number, ny: number, nz: number, d: number, plane: number, eps: number): Face[] {
  const result: Face[] = []
  const cut: number[] = []
  let touched = false
  for (const face of faces) {
    const p = face.pts
    const n = p.length / 3
    let out = 0
    let first = 0
    for (let k = 0; k < n; k++) {
      const sd = nx * p[3 * k]! + ny * p[3 * k + 1]! + nz * p[3 * k + 2]! - d
      if (sd > eps) { out++ }
      if (k === 0) { first = sd }
    }
    if (out === 0) { result.push(face); continue }
    touched = true
    if (out === n) { continue }
    const q: number[] = []
    let sk = first
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n
      const sm = m === 0 ? first : nx * p[3 * m]! + ny * p[3 * m + 1]! + nz * p[3 * m + 2]! - d
      const kin = sk <= eps; const min = sm <= eps
      if (kin) {
        q.push(p[3 * k]!, p[3 * k + 1]!, p[3 * k + 2]!)
        // A corner lying exactly on the plane is a corner of the new face too.
        if (sk >= -eps) { cut.push(p[3 * k]!, p[3 * k + 1]!, p[3 * k + 2]!) }
      }
      // An edge that leaves the plane from a corner lying on it adds nothing new.
      if (kin !== min && !(kin && sk >= -eps) && !(min && sm >= -eps)) {
        const t = sk / (sk - sm)
        const x = p[3 * k]! + t * (p[3 * m]! - p[3 * k]!)
        const y = p[3 * k + 1]! + t * (p[3 * m + 1]! - p[3 * k + 1]!)
        const z = p[3 * k + 2]! + t * (p[3 * m + 2]! - p[3 * k + 2]!)
        q.push(x, y, z)
        cut.push(x, y, z)
      }
      sk = sm
    }
    if (q.length >= 9) { result.push({ plane: face.plane, pts: q }) }
  }
  if (!touched) { return faces }
  // Order the cut points into the new face, counter-clockwise seen from outside.
  const pts: Vec3[] = []
  for (let k = 0; k < cut.length; k += 3) {
    const cx = cut[k]!; const cy = cut[k + 1]!; const cz = cut[k + 2]!
    let dup = false
    for (const o of pts) {
      if (Math.abs(o[0] - cx) + Math.abs(o[1] - cy) + Math.abs(o[2] - cz) < eps * 4) { dup = true; break }
    }
    if (!dup) { pts.push([cx, cy, cz]) }
  }
  if (pts.length >= 3) {
    const centre: Vec3 = [0, 0, 0]
    for (const o of pts) { centre[0] += o[0] / pts.length; centre[1] += o[1] / pts.length; centre[2] += o[2] / pts.length }
    const nrm: Vec3 = [nx, ny, nz]
    const ax = norm(cross(Math.abs(nx) < 0.8 ? [1, 0, 0] : [0, 1, 0], nrm))
    const ay = cross(nrm, ax)
    const angle = (o: Vec3) => {
      const r: Vec3 = [o[0] - centre[0], o[1] - centre[1], o[2] - centre[2]]
      return Math.atan2(dot(r, ay), dot(r, ax))
    }
    const keyed = pts.map(o => [angle(o), o] as [number, Vec3]).sort((a, b) => a[0] - b[0])
    const flat: number[] = []
    for (const [, o] of keyed) { flat.push(o[0], o[1], o[2]) }
    result.push({ plane, pts: flat })
  }
  return result
}

// ---------------------------------------------------------------- cutting one stone

export interface CutRequest {
  cut: Cut
  // Usual height as a share of the stone's half-width, before the cut's own multiplier.
  height: number
  // Width of the table, 0.25 to 0.75. Negative means pick one.
  table: number
  irregularity: number
  // How far a named outline grows past the largest size that fits its cell. 0 keeps the
  // whole shape; 1 lets the cell walls trim it until it fills the cell.
  fill: number
  // Planes the stone may spend.
  facets: number
  // Preferred length to width; 0 means follow the cell.
  aspect: number
  // Never taller than this many half-widths.
  maxTall: number
}

export interface CutResult {
  solid: Face[]
  planes: number[][]
  inradius: number
  height: number
  // Base centre in local coordinates.
  cu: number
  cv: number
  // Polished domes are shaded as the ellipsoid they approximate: [a, b, angle, h].
  dome: [number, number, number, number] | null
}

interface Edge { mx: number, my: number, dist: number, px: number, py: number, len: number }

export function baseOutline (solid: Face[], eps: number) {
  const base = solid.find(f => f.plane === 0)
  if (!base || base.pts.length < 9) { return null }
  const bp = base.pts
  const bn = bp.length / 3
  let area = 0; let cu = 0; let cv = 0
  for (let k = 0; k < bn; k++) {
    const m = (k + 1) % bn
    const w = bp[3 * k]! * bp[3 * m + 1]! - bp[3 * m]! * bp[3 * k + 1]!
    area += w; cu += (bp[3 * k]! + bp[3 * m]!) * w; cv += (bp[3 * k + 1]! + bp[3 * m + 1]!) * w
  }
  if (Math.abs(area) < eps * eps) { return null }
  cu /= 3 * area; cv /= 3 * area
  const orient = area < 0 ? 1 : -1 // the base faces down, so its winding is reversed
  const edges: Edge[] = []
  let inradius = Infinity
  let sxx = 0; let syy = 0; let sxy = 0
  for (let k = 0; k < bn; k++) {
    const m = (k + 1) % bn
    const x = bp[3 * k]! - cu; const y = bp[3 * k + 1]! - cv
    sxx += x * x; syy += y * y; sxy += x * y
    const ex = bp[3 * m]! - bp[3 * k]!; const ey = bp[3 * m + 1]! - bp[3 * k + 1]!
    const len = Math.hypot(ex, ey)
    if (len < eps * 10) { continue }
    const mx = orient * -ey / len; const my = orient * ex / len
    const px = (bp[3 * k]! + bp[3 * m]!) / 2; const py = (bp[3 * k + 1]! + bp[3 * m + 1]!) / 2
    const dist = (px - cu) * mx + (py - cv) * my
    inradius = Math.min(inradius, dist)
    edges.push({ mx, my, dist, px, py, len })
  }
  // Long axis of the outline, from the spread of its corners.
  const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const l1 = (sxx + syy) / 2 + Math.hypot((sxx - syy) / 2, sxy)
  const l2 = Math.max(1e-18, (sxx + syy) / 2 - Math.hypot((sxx - syy) / 2, sxy))
  return { bp, bn, cu, cv, area: Math.abs(area) / 2, edges, inradius, phi, ratio: Math.sqrt(l1 / l2) }
}

// Cut a stone out of `solid`, which arrives as the cell it must stay inside: a convex solid
// in local coordinates with its base on z = 0 (plane 0) and a lid (plane 1). Only ever
// removes material, so the result is convex and never leaves the cell.
export function cutStone (solid: Face[], planes: number[][], req: CutRequest, rng: () => number, eps: number): CutResult | null {
  const cut = req.cut
  const irr = Math.max(0, Math.min(1, req.irregularity))
  const budget = Math.max(14, req.facets)
  const cutPlane = (pl: number[]) => {
    planes.push(pl)
    solid = clipSolid(solid, pl[0]!, pl[1]!, pl[2]!, pl[3]!, planes.length - 1, eps)
  }
  // Planes still in use: one per face. Walls that have been cut away no longer count.
  const spent = () => solid.length
  let o = baseOutline(solid, eps)
  if (!o || !(o.inradius > eps * 50)) { return null }

  // ---- the outline: a named shape, as large as the cell allows
  if (cut.outline !== 'cell') {
    const want = req.aspect > 0 ? req.aspect : o.ratio * (0.9 + 0.2 * rng())
    const aspect = Math.min(cut.aspect[1], Math.max(cut.aspect[0], want))
    const sides = budget >= 70 ? 20 : budget >= 40 ? 14 : budget >= 30 ? 10 : 8
    const pts = outlinePoints(cut.outline, aspect, sides, rng)
    // Shapes with no long axis may sit at any angle; long ones follow the cell.
    const turn = aspect < 1.12 && cut.outline !== 'kite' ? rng() * Math.PI * 2 : o.phi + (rng() < 0.5 ? Math.PI : 0)
    const cs = Math.cos(turn); const sn = Math.sin(turn)
    const n = pts.length / 2
    let scale = Infinity
    for (let k = 0; k < n; k++) {
      const x = pts[2 * k]! * cs - pts[2 * k + 1]! * sn
      const y = pts[2 * k]! * sn + pts[2 * k + 1]! * cs
      pts[2 * k] = x; pts[2 * k + 1] = y
      for (const e of o.edges) {
        const reach = x * e.mx + y * e.my
        if (reach > 1e-9) { scale = Math.min(scale, e.dist / reach) }
      }
    }
    if (!(scale < Infinity)) { return null }
    scale *= 1 + 0.5 * Math.max(0, Math.min(1, req.fill))
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n
      const ex = pts[2 * m]! - pts[2 * k]!; const ey = pts[2 * m + 1]! - pts[2 * k + 1]!
      const len = Math.hypot(ex, ey)
      if (len < 1e-9) { continue }
      const nx = ey / len; const ny = -ex / len
      cutPlane([nx, ny, 0, scale * (nx * pts[2 * k]! + ny * pts[2 * k + 1]!) + nx * o.cu + ny * o.cv])
    }
    o = baseOutline(solid, eps)
    if (!o || !(o.inradius > eps * 50)) { return null }
  }

  const { cu, cv, inradius } = o
  // Tiny edges left by trimming do not get facets of their own.
  const edges = o.edges.filter(e => e.len > inradius * 0.16)
  if (edges.length < 3) { return null }
  // Never taller than the cell's own lid.
  const H = Math.min(planes[1]![3]! * 0.995, inradius * req.maxTall, inradius * req.height * cut.tall * (0.88 + 0.3 * rng()))
  planes[1] = [0, 0, 1, H]
  solid = clipSolid(solid, 0, 0, 1, H, 1, eps)

  const jitter = () => (rng() - 0.5) * 0.5 * irr
  // A facet through the point (px, py, pz), leaning inward: rising `rise` over a run of `run`.
  const facet = (mx: number, my: number, rise: number, run: number, px: number, py: number, pz: number) => {
    const nrm = norm([mx * rise + jitter() * rise, my * rise + jitter() * rise, run])
    cutPlane([nrm[0], nrm[1], nrm[2], nrm[0] * px + nrm[1] * py + nrm[2] * pz])
  }
  // A crown is a profile repeated above every edge: a list of [distance in from the edge,
  // height] that starts at the girdle and ends at the table or the tip.
  const crown = (e: Edge, profile: [number, number][]) => {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [x0, z0] = profile[k]!; const [x1, z1] = profile[k + 1]!
      facet(e.mx, e.my, z1 - z0, Math.max(1e-9, x1 - x0), e.px - e.mx * x0, e.py - e.my * x0, z0)
    }
  }
  const stars = (slopeOf: (k: number) => number, low: number, high: number) => {
    const { bp, bn } = o!
    if (spent() + bn > budget) { return }
    for (let k = 0; k < bn; k++) {
      const x = bp[3 * k]! - cu; const y = bp[3 * k + 1]! - cv
      const r = Math.hypot(x, y)
      if (r < eps) { continue }
      facet(x / r, y / r, slopeOf(k) * (inradius / r), 1, bp[3 * k]!, bp[3 * k + 1]!, low + (high - low) * rng())
    }
  }

  let dome: CutResult['dome'] = null
  const table = req.table > 0 ? req.table : 0.36 + 0.3 * rng()
  const girdle = H * (0.12 + 0.14 * rng())

  if (cut.crown === 'brilliant') {
    const slopes: number[] = []
    for (const e of edges) {
      const inset = (1 - table) * inradius * (0.85 + 0.3 * rng())
      const g = girdle * (1 + jitter())
      slopes.push((H - g) / inset)
      crown(e, [[0, g], [inset, H]])
    }
    // Star facets: one across each corner, shallower than the ridge it removes.
    stars(k => slopes[k % slopes.length]! * (0.5 + 0.3 * rng()), girdle * 0.5, girdle)
  } else if (cut.crown === 'step' || cut.crown === 'table') {
    const tiers = cut.crown === 'table' ? 1 : Math.max(1, Math.min(cut.tiers, Math.floor((budget - spent()) / edges.length)))
    const wide = cut.crown === 'table' ? 0.22 : 1 - table
    for (const e of edges) {
      const inset = wide * inradius * (0.9 + 0.2 * rng())
      const g = girdle * (1 + jitter())
      const profile: [number, number][] = []
      // Steep near the girdle, shallow near the table.
      for (let k = 0; k <= tiers; k++) { profile.push([inset * Math.pow(k / tiers, 1.7), g + (H - g) * Math.pow(k / tiers, 0.85)]) }
      crown(e, profile)
    }
  } else if (cut.crown === 'rose') {
    for (const e of edges) {
      crown(e, [[0, girdle * 0.6], [e.dist * 0.42, H * 0.66], [e.dist, H * 1.04]])
    }
    stars(() => (H * 0.9) / inradius, girdle * 0.3, girdle * 0.6)
  } else if (cut.crown === 'pyramid') {
    for (const e of edges) {
      crown(e, [[0, girdle * 0.8], [e.dist, H * 1.05]])
    }
  } else if (cut.crown === 'cabochon') {
    const tiers = Math.max(2, Math.min(cut.tiers + (budget >= 40 ? 1 : 0) + (budget >= 70 ? 2 : 0), Math.floor((budget - spent()) / edges.length)))
    // Sugarloaf domes are pointed: their profile is closer to a parabola than a circle.
    const pointed = cut.key === 'sugarloaf'
    for (const e of edges) {
      const profile: [number, number][] = []
      for (let k = 0; k <= tiers; k++) {
        const a = (k / tiers) * Math.PI / 2
        profile.push(pointed
          ? [e.dist * (k / tiers), H * 1.03 * (1 - Math.pow(1 - k / tiers, 1.8))]
          : [e.dist * (1 - Math.cos(a)), H * 1.02 * Math.sin(a)])
      }
      crown(e, profile)
    }
    // Semi-axes of the outline along and across its long axis.
    let a = 0; let b = 0
    const cs = Math.cos(o.phi); const sn = Math.sin(o.phi)
    for (let k = 0; k < o.bn; k++) {
      const x = o.bp[3 * k]! - cu; const y = o.bp[3 * k + 1]! - cv
      a = Math.max(a, Math.abs(x * cs + y * sn)); b = Math.max(b, Math.abs(-x * sn + y * cs))
    }
    dome = [a, b, o.phi, H]
  } else {
    // Rough: a handful of flat faces touching a squashed egg, none of them square to anything.
    const count = 6 + Math.floor(rng() * 5)
    for (let k = 0; k < count && spent() < budget; k++) {
      const a = rng() * Math.PI * 2
      const tilt = 0.35 + 1.1 * rng()
      const nrm = norm([Math.cos(a) * tilt, Math.sin(a) * tilt, 1])
      const reach = Math.hypot(nrm[0] * inradius * 1.15, nrm[1] * inradius * 1.15, nrm[2] * H) * (0.78 + 0.22 * rng())
      cutPlane([nrm[0], nrm[1], nrm[2], nrm[0] * cu + nrm[1] * cv + reach])
    }
  }

  // Hand-cut stones get a few extra cuts at odd angles.
  if (cut.crown !== 'cabochon' && cut.crown !== 'rough') {
    const extra = Math.floor(irr * 4 * rng())
    for (let k = 0; k < extra && spent() < budget; k++) {
      const a = rng() * Math.PI * 2
      const tilt = 0.25 + 0.6 * rng()
      const nrm = norm([Math.cos(a) * tilt, Math.sin(a) * tilt, 1])
      const reach = inradius * (0.35 + 0.4 * rng())
      cutPlane([nrm[0], nrm[1], nrm[2], nrm[0] * (cu + Math.cos(a) * reach) + nrm[1] * (cv + Math.sin(a) * reach) + nrm[2] * H * (0.75 + 0.2 * rng())])
    }
  }
  if (solid.length < 4 || !solid.some(f => f.plane === 0)) { return null }
  return { solid, planes, inradius, height: H, cu, cv, dome }
}

// A cell to cut a single loose stone from: a wide polygon the outline will fit inside.
export function looseCell (sides: number, aspect: number, rng: () => number, irregular: boolean): { solid: Face[], planes: number[][] } {
  const B = 3
  let solid: Face[] = [
    { plane: 0, pts: [-B, -B, 0, -B, B, 0, B, B, 0, B, -B, 0] },
    { plane: 1, pts: [-B, -B, B, B, -B, B, B, B, B, -B, B, B] },
    { plane: -1, pts: [-B, -B, 0, B, -B, 0, B, -B, B, -B, -B, B] },
    { plane: -1, pts: [B, -B, 0, B, B, 0, B, B, B, B, -B, B] },
    { plane: -1, pts: [B, B, 0, -B, B, 0, -B, B, B, B, B, B] },
    { plane: -1, pts: [-B, B, 0, -B, -B, 0, -B, -B, B, -B, B, B] }
  ]
  const planes: number[][] = [[0, 0, -1, 0], [0, 0, 1, B]]
  const turn = rng() * Math.PI * 2
  for (let k = 0; k < sides; k++) {
    const a = turn + (k + (irregular ? (rng() - 0.5) * 0.7 : 0)) * Math.PI * 2 / sides
    const d = irregular ? 0.8 + 0.4 * rng() : 1
    // Squash across the long axis so the cell is `aspect` times longer than wide.
    const nx = Math.cos(a); const ny = Math.sin(a) * aspect
    const l = Math.hypot(nx, ny)
    planes.push([nx / l, ny / l, 0, d / l])
    solid = clipSolid(solid, nx / l, ny / l, 0, d / l, planes.length - 1, 1e-9)
  }
  return { solid, planes }
}

// ---------------------------------------------------------------- surfaces and stones

// What a stone should be, decided by the surface it covers.
export interface StoneStyle {
  species: number
  // The stone's own colour, sRGB.
  tint: Vec3
  // Cuts to choose from, as [index into CUTS, weight]. The cell's shape then has its say.
  cuts: [number, number][]
  // Height multiplier, for relief.
  height: number
  // Colourless stones sit on white metal, coloured ones on the orb's own.
  whiteFoil: boolean
  // A named place, kept for labels.
  tag?: string
}

export interface Candidate { p: Vec3, n: Vec3, f: number }
export interface Pin { p: Vec3, n: Vec3, r: number, guard: number, style: StoneStyle }

export interface Surface {
  area: number
  // Area-weighted mean of 1 / f², where f is the relative stone size at each point.
  meanInvF2: number
  // A random point, chosen more often where stones are small.
  candidate (rng: () => number): Candidate
  // Stones for named places, set before anything else. `rho` is a typical stone radius.
  pins (rho: number, count: number): Pin[]
  // The surface point nearest p.
  project (p: Vec3): { p: Vec3, n: Vec3 }
  // How far the surface drops below its tangent plane within r of p.
  sag (p: Vec3, n: Vec3, r: number): number
  style (p: Vec3, n: Vec3, r: number, rng: () => number): StoneStyle
  // How far a point lies inside the surface, for the report. Optional.
  depth? (p: Vec3): number
}

export interface SetOptions {
  // Roughly how many stones.
  count: number
  seed: number
  // 0 = all about the same size, 1 = a wide mix of large and small.
  variety: number
  // Space between neighbouring stones, as a fraction of a typical stone's width.
  gap: number
  // How tall the stones stand, as a fraction of their half-width.
  height: number
  // 0 = crisp symmetric cuts, 1 = rough, uneven, hand-cut stones.
  irregularity: number
  // 0 = named cuts keep their whole outline, 1 = every stone is trimmed to fill its place.
  fill: number
  // Planes each stone may spend.
  facets: number
}

export const DEFAULT_SET: SetOptions = {
  count: 12000, seed: 7, variety: 0.6, gap: 0.035, height: 0.8, irregularity: 0.25, fill: 0.8, facets: 30
}

export interface Stone {
  species: number
  cut: number
  tint: Vec3
  // Middle of the base and the direction the stone faces.
  center: Vec3
  normal: Vec3
  inradius: number
  height: number
  // Planes as [nx, ny, nz, d] with the stone on the side n.p <= d. Plane 0 is the flat base.
  planes: number[]
  faces: Face[]
  // Polished domes: centre and the six numbers of the ellipsoid they are shaded as.
  dome: number[] | null
  whiteFoil: boolean
  // A loose stone has a pavilion underneath instead of a flat base on metal.
  loose?: boolean
  pinned: boolean
  tag?: string
  // Indices of the stones this one shares a wall with.
  neighbours: number[]
}

export interface Setting {
  options: SetOptions
  stones: Stone[]
  // Typical stone half-width; the shader scales colour absorption by it.
  scale: number
  maxPlanes: number
}

// How well a cut suits a cell that is `ratio` times longer than wide.
function suits (cut: Cut, ratio: number): number {
  if (cut.outline === 'cell') { return 1 }
  if (ratio < cut.aspect[0]) { return Math.max(0.03, 1 - (cut.aspect[0] - ratio) * 2.2) }
  if (ratio > cut.aspect[1]) { return Math.max(0.03, 1 - (ratio - cut.aspect[1]) * 1.6) }
  return 1.6
}

export function setStones (surface: Surface, options: SetOptions, progress?: (done: number, label: string) => void): Setting {
  const rng = mulberry32(options.seed * 7919 + 13)
  const count = Math.max(40, Math.min(120000, Math.round(options.count)))
  const variety = Math.max(0, Math.min(1, options.variety))
  // Radius of an average stone, tuned so the dart throwing below lands near `count`.
  const rho0 = Math.sqrt(surface.area * surface.meanInvF2 / (7.85 * count))

  // ---- 1. Throw darts. Each site claims a ball; balls may touch but not overlap.
  const sites: Vec3[] = []
  const normals: Vec3[] = []
  const radii: number[] = []
  const pinStyle: (StoneStyle | null)[] = []
  const grid = new SizedGrid(sites, radii, rho0)
  const near: number[] = []
  const fits = (p: Vec3, r: number) => {
    grid.query(p, largest => r + largest, near)
    for (const j of near) {
      const q = sites[j]!
      const reach = r + radii[j]!
      const dx = q[0] - p[0]; const dy = q[1] - p[1]; const dz = q[2] - p[2]
      if (dx * dx + dy * dy + dz * dz < reach * reach) { return false }
    }
    return true
  }
  const place = (p: Vec3, n: Vec3, r: number, style: StoneStyle | null) => {
    // A stone larger than the largest size class would be missed by searches.
    sites.push(p); normals.push(n); radii.push(Math.min(r, rho0 * 60)); pinStyle.push(style)
    grid.add(sites.length - 1)
  }
  for (const pin of surface.pins(rho0, count)) {
    // Checked at a wider guard radius so two pinned stones never crowd each other.
    if (fits(pin.p, pin.guard)) { place(pin.p, pin.n, pin.r, pin.style) }
  }
  // Largest stones first, then smaller ones into the spaces left over. Each size gets about
  // the same share of the surface, so there are many more small stones than large ones.
  const levels = 14
  const limit = count * 1.04
  const sizeOf = (level: number) => (1 + 0.85 * variety) * Math.pow((1 - 0.5 * variety) / (1 + 0.85 * variety), level / (levels - 1))
  let shares = 0
  for (let level = 0; level < levels; level++) { shares += 1 / (sizeOf(level) ** 2) }
  const patience = 60 + 8 * Math.sqrt(count)
  for (let level = 0; level < levels && sites.length < limit; level++) {
    const m = sizeOf(level)
    const quota = level === levels - 1 ? Infinity : count / (m * m * shares)
    let misses = 0
    let placed = 0
    while (misses < patience && placed < quota && sites.length < limit) {
      const cand = surface.candidate(rng)
      const r = rho0 * m * cand.f * (1 + (rng() - 0.5) * 0.3 * variety)
      if (fits(cand.p, r)) { place(cand.p, cand.n, r, null); misses = 0; placed++ } else { misses++ }
    }
    progress?.(0.05 + 0.3 * (level + 1) / levels, 'Placing stones')
  }

  const n = sites.length
  const frames: [Vec3, Vec3][] = normals.map(nm => tangentFrame(nm, rng() * Math.PI * 2))
  const sags: number[] = new Array(n).fill(0)
  // The space between two stones grows with the stones, so small ones are not lost in metal.
  const gapShare = Math.max(0, options.gap)
  const eps = rho0 * 1e-6

  // ---- 2. Cells. Between two stones there is one flat plane, placed by their sizes (a
  // power diagram). Each stone keeps its own side, so no two can ever overlap. Where two
  // stones sit back to back on a thin part, the plane is the other stone's own base.
  const cellSolid: (Face[] | null)[] = new Array(n).fill(null)
  const cellPlanes: number[][][] = new Array(n)
  const cellOwner: number[][] = new Array(n)
  const found: number[] = []
  const computeCells = () => {
    const g = new SizedGrid(sites, radii, rho0)
    for (let i = 0; i < n; i++) { g.add(i); sags[i] = surface.sag(sites[i]!, normals[i]!, radii[i]!) }
    for (let i = 0; i < n; i++) {
      const p = sites[i]!; const nm = normals[i]!; const [e1, e2] = frames[i]!
      const ri = radii[i]!
      // Local coordinates: (u, v) across the surface, w straight out of it, origin on the base.
      const ox = p[0] - nm[0] * sags[i]!; const oy = p[1] - nm[1] * sags[i]!; const oz = p[2] - nm[2] * sags[i]!
      let B = ri * 3.4
      // The lid is kept low: on a curved surface a cell flares as it rises, and a tall
      // one would need far more neighbours to close it. Only summits need the height.
      const top = ri * (pinStyle[i] ? 3.6 : 2.1)
      for (let attempt = 0; attempt < 4; attempt++) {
        let solid: Face[] = [
          { plane: 0, pts: [-B, -B, 0, -B, B, 0, B, B, 0, B, -B, 0] },
          { plane: 1, pts: [-B, -B, top, B, -B, top, B, B, top, -B, B, top] },
          { plane: -1, pts: [-B, -B, 0, B, -B, 0, B, -B, top, -B, -B, top] },
          { plane: -1, pts: [B, -B, 0, B, B, 0, B, B, top, B, -B, top] },
          { plane: -1, pts: [B, B, 0, -B, B, 0, -B, B, top, B, B, top] },
          { plane: -1, pts: [-B, B, 0, -B, -B, 0, -B, -B, top, -B, B, top] }
        ]
        const planes: number[][] = [[0, 0, -1, 0], [0, 0, 1, top]]
        const owner: number[] = [-1, -1]
        let far = Math.hypot(B * 1.4143, top)
        const far0 = far
        g.query(p, largest => far0 + Math.hypot(far0, largest), found)
        const order = found.filter(j => j !== i).map((j) => {
          const q = sites[j]!
          return [Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), j] as [number, number]
        }).sort((a, b) => a[0] - b[0])
        let twin = false
        for (const [L, j] of order) {
          // Two sites on the same spot cannot both have a stone. The later one gives way.
          if (L < rho0 * 0.02) {
            if (j < i) { twin = true; break }
            continue
          }
          const rj = radii[j]!
          // Too far away for its plane to reach anything that is left of this cell.
          if (L >= far + Math.hypot(far, rj)) { continue }
          const q = sites[j]!; const nj = normals[j]!
          const gap = gapShare * (ri + rj)
          const dx = (q[0] - p[0]) / L; const dy = (q[1] - p[1]) / L; const dz = (q[2] - p[2]) / L
          let px: number, py: number, pz: number, pd: number
          const facing = nm[0] * nj[0] + nm[1] * nj[1] + nm[2] * nj[2]
          const jBehind = (nm[0] * dx + nm[1] * dy + nm[2] * dz) * L < -sags[i]!
          const iBehind = -(nj[0] * dx + nj[1] * dy + nj[2] * dz) * L < -sags[j]!
          if (facing < -0.2 && jBehind && iBehind) {
            // Back to back: stay behind the other stone's base.
            px = nj[0]; py = nj[1]; pz = nj[2]
            pd = nj[0] * q[0] + nj[1] * q[1] + nj[2] * q[2] - sags[j]! - gap / 2
          } else {
            const share = Math.min(0.8 * L, Math.max(0.2 * L, (L * L + ri * ri - rj * rj) / (2 * L)))
            px = dx; py = dy; pz = dz
            pd = dx * p[0] + dy * p[1] + dz * p[2] + share - gap / 2
          }
          const lx = px * e1[0] + py * e1[1] + pz * e1[2]
          const ly = px * e2[0] + py * e2[1] + pz * e2[2]
          const lz = px * nm[0] + py * nm[1] + pz * nm[2]
          const ld = pd - (px * ox + py * oy + pz * oz)
          const before = solid
          solid = clipSolid(solid, lx, ly, lz, ld, planes.length, eps)
          if (solid !== before) {
            planes.push([lx, ly, lz, ld]); owner.push(j)
            far = 0
            for (const f of solid) {
              for (let k = 0; k < f.pts.length; k += 3) {
                const d2 = f.pts[k]! * f.pts[k]! + f.pts[k + 1]! * f.pts[k + 1]! + f.pts[k + 2]! * f.pts[k + 2]!
                if (d2 > far) { far = d2 }
              }
            }
            far = Math.sqrt(far) + sags[i]!
            if (solid.length < 4) { break }
          }
        }
        const open = solid.some(f => f.plane === -1)
        if (twin) { cellSolid[i] = null; cellPlanes[i] = planes; cellOwner[i] = owner; break }
        if (open && attempt < 3 && solid.length >= 4) {
          // The box was too small to see every neighbour. Try a bigger one.
          B *= 2
          continue
        }
        cellSolid[i] = !open && solid.length >= 4 && solid.some(f => f.plane === 0) ? solid : null
        cellPlanes[i] = planes; cellOwner[i] = owner
        break
      }
    }
  }

  // Two rounds of Lloyd relaxation: nudge each site towards the middle of its cell. This
  // removes slivers while leaving the sizes and shapes uneven.
  for (let round = 0; round < 2; round++) {
    computeCells()
    progress?.(0.4 + 0.15 * round, 'Fitting stones together')
    for (let i = 0; i < n; i++) {
      if (pinStyle[i] || !cellSolid[i]) { continue }
      const o = baseOutline(cellSolid[i]!, eps)
      if (!o) { continue }
      const p = sites[i]!; const [e1, e2] = frames[i]!
      const k = 0.7
      const moved = surface.project([
        p[0] + k * (o.cu * e1[0] + o.cv * e2[0]), p[1] + k * (o.cu * e1[1] + o.cv * e2[1]), p[2] + k * (o.cu * e1[2] + o.cv * e2[2])
      ])
      sites[i] = moved.p; normals[i] = moved.n
      frames[i] = tangentFrame(moved.n, rng() * Math.PI * 2)
    }
  }
  computeCells()
  progress?.(0.7, 'Cutting stones')

  // ---- 3. Cut one stone inside each cell.
  const stones: Stone[] = []
  const indexOf: number[] = new Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    if (i % 2000 === 0) { progress?.(0.7 + 0.25 * i / n, 'Cutting stones') }
    const cell = cellSolid[i]
    if (!cell) { continue }
    const p = sites[i]!; const nm = normals[i]!; const [e1, e2] = frames[i]!
    const o = baseOutline(cell, eps)
    if (!o || o.area < rho0 * rho0 * 0.004 || !(o.inradius > rho0 * 0.02)) { continue }
    const pinned = pinStyle[i]
    const style = pinned || surface.style(p, nm, radii[i]!, rng)
    // Choose a cut: what the surface asks for, weighted by what the cell's shape suits.
    let total = 0
    for (const [k, w] of style.cuts) { total += w * suits(CUTS[k]!, o.ratio) }
    let x = rng() * total
    let cutIndex = style.cuts[0]![0]
    for (const [k, w] of style.cuts) {
      x -= w * suits(CUTS[k]!, o.ratio)
      if (x <= 0) { cutIndex = k; break }
    }
    const cut = CUTS[cutIndex]!
    const planes = cellPlanes[i]!.map(pl => pl.slice())
    const result = cutStone(cell, planes, {
      cut,
      height: options.height * style.height,
      table: -1,
      irregularity: options.irregularity,
      fill: pinned ? 0.1 : options.fill,
      facets: options.facets,
      aspect: 0,
      maxTall: cut.crown === 'pyramid' && cut.tall > 2 ? 3.4 : 1.75
    }, rng, eps)
    if (!result) { continue }
    const sag = sags[i]!
    const origin: Vec3 = [p[0] - nm[0] * sag, p[1] - nm[1] * sag, p[2] - nm[2] * sag]
    const toWorld = (u: number, v: number, w: number): Vec3 => [
      origin[0] + u * e1[0] + v * e2[0] + w * nm[0],
      origin[1] + u * e1[1] + v * e2[1] + w * nm[1],
      origin[2] + u * e1[2] + v * e2[2] + w * nm[2]
    ]
    // Drop planes that no longer bound the stone, renumber the rest, move to world coordinates.
    const used = new Map<number, number>()
    const outPlanes: number[] = []
    const outFaces: Face[] = []
    const solid = result.solid.sort((a, b) => a.plane - b.plane)
    if (solid[0]!.plane !== 0) { continue }
    const walls: number[] = []
    const owner = cellOwner[i]!
    for (const f of solid) {
      if (f.pts.length < 9) { continue }
      let id = used.get(f.plane)
      if (id === undefined) {
        id = used.size
        used.set(f.plane, id)
        const pl = result.planes[f.plane]!
        const wn: Vec3 = [
          pl[0]! * e1[0] + pl[1]! * e2[0] + pl[2]! * nm[0],
          pl[0]! * e1[1] + pl[1]! * e2[1] + pl[2]! * nm[1],
          pl[0]! * e1[2] + pl[1]! * e2[2] + pl[2]! * nm[2]
        ]
        outPlanes.push(wn[0], wn[1], wn[2], pl[3]! + dot(wn, origin))
        if (f.plane < owner.length && owner[f.plane]! >= 0) { walls.push(owner[f.plane]!) }
      }
      const pts: number[] = []
      for (let k = 0; k < f.pts.length; k += 3) {
        const w = toWorld(f.pts[k]!, f.pts[k + 1]!, f.pts[k + 2]!)
        pts.push(w[0], w[1], w[2])
      }
      // Make every face wind counter-clockwise seen from outside.
      const pn: Vec3 = [outPlanes[id * 4]!, outPlanes[id * 4 + 1]!, outPlanes[id * 4 + 2]!]
      const a: Vec3 = [pts[3]! - pts[0]!, pts[4]! - pts[1]!, pts[5]! - pts[2]!]
      const b: Vec3 = [pts[6]! - pts[0]!, pts[7]! - pts[1]!, pts[8]! - pts[2]!]
      if (dot(cross(a, b), pn) < 0) {
        const rev: number[] = []
        for (let k = pts.length - 3; k >= 0; k -= 3) { rev.push(pts[k]!, pts[k + 1]!, pts[k + 2]!) }
        outFaces.push({ plane: id, pts: rev })
      } else {
        outFaces.push({ plane: id, pts })
      }
    }
    if (used.size < 4) { continue }
    stones.push({
      species: style.species,
      cut: cutIndex,
      tint: style.tint,
      center: toWorld(result.cu, result.cv, 0),
      normal: nm,
      inradius: result.inradius,
      height: result.height,
      planes: outPlanes,
      faces: outFaces,
      dome: result.dome ? domeToWorld(result.dome, toWorld(result.cu, result.cv, 0), e1, e2, nm) : null,
      whiteFoil: style.whiteFoil,
      pinned: !!pinned,
      tag: style.tag,
      neighbours: walls
    })
    indexOf[i] = stones.length - 1
  }

  // Neighbour lists were written with site numbers; switch them to stone numbers.
  for (const g of stones) {
    g.neighbours = g.neighbours.map(j => indexOf[j]!).filter(j => j >= 0)
  }
  let maxPlanes = 0
  for (const g of stones) { maxPlanes = Math.max(maxPlanes, g.planes.length / 4) }
  progress?.(0.96, 'Checking the fit')
  return { options, stones, scale: rho0, maxPlanes }
}

// The ellipsoid a dome is shaded as: its centre, then Q with normal = Q (p - centre).
export function domeToWorld (dome: [number, number, number, number], centre: Vec3, e1: Vec3, e2: Vec3, n: Vec3): number[] {
  const [a, b, phi, h] = dome
  const cs = Math.cos(phi); const sn = Math.sin(phi)
  const ax: Vec3 = [e1[0] * cs + e2[0] * sn, e1[1] * cs + e2[1] * sn, e1[2] * cs + e2[2] * sn]
  const ay: Vec3 = [-e1[0] * sn + e2[0] * cs, -e1[1] * sn + e2[1] * cs, -e1[2] * sn + e2[2] * cs]
  const ia = 1 / (a * a); const ib = 1 / (b * b); const ih = 1 / (h * h)
  const q = (i: number, j: number) => ia * ax[i]! * ax[j]! + ib * ay[i]! * ay[j]! + ih * n[i]! * n[j]!
  return [centre[0], centre[1], centre[2], q(0, 0), q(1, 1), q(2, 2), q(0, 1), q(0, 2), q(1, 2)]
}

// Turn the result of cutStone for a loose stone into a Stone at the origin, base on y = 0.
export function looseStone (result: CutResult, species: number, cut: number, tint: Vec3): Stone {
  const e1: Vec3 = [1, 0, 0]; const e2: Vec3 = [0, 0, -1]; const n: Vec3 = [0, 1, 0]
  const toWorld = (u: number, v: number, w: number): Vec3 => [u - result.cu, w, -(v - result.cv)]
  const used = new Map<number, number>()
  const planes: number[] = []
  const faces: Face[] = []
  for (const f of result.solid.sort((a, b) => a.plane - b.plane)) {
    if (f.pts.length < 9) { continue }
    let id = used.get(f.plane)
    if (id === undefined) {
      id = used.size
      used.set(f.plane, id)
      const pl = result.planes[f.plane]!
      const wn: Vec3 = [pl[0]!, pl[2]!, -pl[1]!]
      planes.push(wn[0], wn[1], wn[2], pl[3]! - pl[0]! * result.cu - pl[1]! * result.cv)
    }
    const pts: number[] = []
    for (let k = 0; k < f.pts.length; k += 3) {
      const w = toWorld(f.pts[k]!, f.pts[k + 1]!, f.pts[k + 2]!)
      pts.push(w[0], w[1], w[2])
    }
    const pn: Vec3 = [planes[id * 4]!, planes[id * 4 + 1]!, planes[id * 4 + 2]!]
    const a: Vec3 = [pts[3]! - pts[0]!, pts[4]! - pts[1]!, pts[5]! - pts[2]!]
    const b: Vec3 = [pts[6]! - pts[0]!, pts[7]! - pts[1]!, pts[8]! - pts[2]!]
    if (dot(cross(a, b), pn) < 0) {
      const rev: number[] = []
      for (let k = pts.length - 3; k >= 0; k -= 3) { rev.push(pts[k]!, pts[k + 1]!, pts[k + 2]!) }
      faces.push({ plane: id, pts: rev })
    } else {
      faces.push({ plane: id, pts })
    }
  }
  return {
    species,
    cut,
    tint,
    center: [0, 0, 0],
    normal: n,
    inradius: result.inradius,
    height: result.height,
    planes,
    faces,
    dome: result.dome ? domeToWorld(result.dome, [0, 0, 0], e1, e2, n) : null,
    whiteFoil: false,
    pinned: false,
    neighbours: []
  }
}

// ---------------------------------------------------------------- checking the result

export interface SettingReport {
  stones: number
  bySpecies: Record<string, number>
  byCut: Record<string, number>
  // Pairs of stones close enough to touch, and how many of them were found to intersect.
  pairsChecked: number
  overlapping: number
  // Deepest any stone reaches into another (should be 0) and into the surface (should be 0).
  worstOverlap: number
  worstSink: number
  // Narrowest space between two stones that share a wall.
  minClearance: number
  // Tallest ordinary stone relative to its own width; below 1 means it lies on its widest face.
  tallest: number
  meanFacets: number
  triangles: number
}

// Measure, rather than assume, that no two stones intersect. For every pair close enough
// to touch, look for a face of either stone with the other one entirely beyond it. If
// there is none, cut one stone by every plane of the other: anything left over is overlap.
export function verifySetting (setting: Setting, depth?: (p: Vec3) => number): SettingReport {
  const { stones } = setting
  const report: SettingReport = {
    stones: stones.length, bySpecies: {}, byCut: {}, pairsChecked: 0, overlapping: 0, worstOverlap: 0, worstSink: 0, minClearance: Infinity, tallest: 0, meanFacets: 0, triangles: 0
  }
  const centres: Vec3[] = []
  const reach: number[] = []
  const verts: number[][] = []
  let rmax = 0
  for (const g of stones) {
    const v: number[] = []
    let cx = 0; let cy = 0; let cz = 0
    for (const f of g.faces) {
      report.triangles += f.pts.length / 3 - 2
      for (const x of f.pts) { v.push(x) }
    }
    for (let m = 0; m < v.length; m += 3) { cx += v[m]!; cy += v[m + 1]!; cz += v[m + 2]! }
    const count = v.length / 3
    const centre: Vec3 = [cx / count, cy / count, cz / count]
    let r = 0
    for (let m = 0; m < v.length; m += 3) { r = Math.max(r, Math.hypot(v[m]! - centre[0], v[m + 1]! - centre[1], v[m + 2]! - centre[2])) }
    centres.push(centre); reach.push(r); verts.push(v)
    rmax = Math.max(rmax, r)
  }
  const grid = new Grid(centres, Math.max(1e-6, rmax * 2))
  for (let i = 0; i < stones.length; i++) { grid.add(i) }
  const separation = (a: number, b: number): number => {
    // Largest distance by which all of b's corners sit outside one of a's planes.
    const p = stones[a]!.planes
    const v = verts[b]!
    let best = -Infinity
    for (let k = 0; k < p.length; k += 4) {
      let least = Infinity
      for (let m = 0; m < v.length; m += 3) {
        const d = p[k]! * v[m]! + p[k + 1]! * v[m + 1]! + p[k + 2]! * v[m + 2]! - p[k + 3]!
        if (d < least) { least = d; if (least < best) { break } }
      }
      if (least > best) { best = least }
    }
    return best
  }
  const near: number[] = []
  let facets = 0
  stones.forEach((g, i) => {
    const species = SPECIES[g.species]!.key
    const cut = CUTS[g.cut]!.key
    report.bySpecies[species] = (report.bySpecies[species] || 0) + 1
    report.byCut[cut] = (report.byCut[cut] || 0) + 1
    if (!g.pinned) { report.tallest = Math.max(report.tallest, g.height / (2 * g.inradius)) }
    facets += g.planes.length / 4
    if (depth) {
      const v = verts[i]!
      for (let m = 0; m < v.length; m += 3) { report.worstSink = Math.max(report.worstSink, depth([v[m]!, v[m + 1]!, v[m + 2]!])) }
    }
    const shares = new Set(g.neighbours)
    near.length = 0
    grid.query(centres[i]!, reach[i]! + rmax, near)
    for (const j of near) {
      if (j <= i) { continue }
      const c = centres[j]!
      if (Math.hypot(c[0] - centres[i]![0], c[1] - centres[i]![1], c[2] - centres[i]![2]) > reach[i]! + reach[j]!) { continue }
      report.pairsChecked++
      const sep = Math.max(separation(i, j), separation(j, i))
      if (sep >= 0) {
        if (shares.has(j) || stones[j]!.neighbours.includes(i)) { report.minClearance = Math.min(report.minClearance, sep) }
        continue
      }
      // No face separates them. Cut one by the other and see whether anything is left.
      let rest: Face[] = g.faces
      const p = stones[j]!.planes
      for (let k = 0; k < p.length && rest.length >= 4; k += 4) {
        rest = clipSolid(rest, p[k]!, p[k + 1]!, p[k + 2]!, p[k + 3]! - setting.scale * 1e-7, -2, setting.scale * 1e-9)
      }
      if (rest.length >= 4) {
        report.overlapping++
        report.worstOverlap = Math.max(report.worstOverlap, -sep)
      }
    }
  })
  report.meanFacets = stones.length ? facets / stones.length : 0
  if (report.minClearance === Infinity) { report.minClearance = 0 }
  return report
}

// ---------------------------------------------------------------- packing for the graphics card

// Columns of the stone table that come before the planes.
export const META = 5

export interface Packed {
  // One vertex per corner of each face; `ref` is [stone, plane] for that face.
  position: Float32Array
  ref: Float32Array
  index: Uint32Array
  // The stone table: one stone per row of `width` texels, wrapped into blocks of `rows`.
  table: Float32Array
  width: number
  rows: number
  blocks: number
  // Per stone, for export and labels.
  species: Uint8Array
  stones: number
  triangles: number
  scale: number
}

export function packStones (setting: Setting, maxRows = 4096): Packed {
  const { stones } = setting
  let corners = 0; let triangles = 0
  for (const g of stones) {
    for (const f of g.faces) { corners += f.pts.length / 3; triangles += f.pts.length / 3 - 2 }
  }
  const width = META + Math.max(4, setting.maxPlanes)
  const rows = Math.max(1, Math.min(maxRows, stones.length))
  const blocks = Math.max(1, Math.ceil(stones.length / rows))
  const table = new Float32Array(width * blocks * rows * 4)
  const position = new Float32Array(corners * 3)
  const ref = new Float32Array(corners * 2)
  const index = new Uint32Array(triangles * 3)
  const species = new Uint8Array(stones.length)
  let v = 0; let t = 0
  stones.forEach((g, i) => {
    const spec = SPECIES[g.species]!
    species[i] = g.species
    const o = ((i % rows) * width * blocks + Math.floor(i / rows) * width) * 4
    const count = g.planes.length / 4
    // Column 0: colour (linear) and refractive index.
    const lin = (c: number) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    table.set([lin(g.tint[0]), lin(g.tint[1]), lin(g.tint[2]), spec.ior], o)
    // Column 1: dispersion, number of planes, milkiness, play of colour.
    table.set([spec.dispersion, count, spec.milk, spec.play], o + 4)
    // Column 2: centre, and flags: 1 = shaded as a dome, 2 = white metal under it, 4 = loose.
    table.set([g.center[0], g.center[1], g.center[2], (g.dome ? 1 : 0) + (g.whiteFoil ? 2 : 0) + (g.loose ? 4 : 0)], o + 8)
    // Columns 3 and 4: the dome's ellipsoid, and a random number per stone.
    if (g.dome) {
      table.set([g.dome[3]!, g.dome[4]!, g.dome[5]!, g.dome[6]!], o + 12)
      table.set([g.dome[7]!, g.dome[8]!, 0, 0], o + 16)
    }
    table[o + 19] = ((i * 2654435761) >>> 0) / 4294967296
    table.set(g.planes, o + META * 4)
    for (const f of g.faces) {
      const p = f.pts
      const m = p.length / 3
      for (let k = 0; k < m; k++) {
        position[v * 3 + k * 3] = p[k * 3]!; position[v * 3 + k * 3 + 1] = p[k * 3 + 1]!; position[v * 3 + k * 3 + 2] = p[k * 3 + 2]!
        ref[v * 2 + k * 2] = i; ref[v * 2 + k * 2 + 1] = f.plane
      }
      for (let k = 1; k < m - 1; k++) {
        index[t++] = v; index[t++] = v + k; index[t++] = v + k + 1
      }
      v += m
    }
  })
  return { position, ref, index, table, width, rows, blocks, species, stones: stones.length, triangles, scale: setting.scale }
}

export { CUTS, SPECIES }
