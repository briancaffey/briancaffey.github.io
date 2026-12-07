// Shapes for the things in the room. Everything here returns plain
// geometry, built from lathes, lofted rings and small grids; room.ts places
// it and gives it a material.

import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Path, Shape,
  SplineCurve, Vector2, Vector3
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { rand, smooth, fbm3, type Rng } from './rng'

export type Axis = 'x' | 'y' | 'z'
type RGB = [number, number, number]

// ---------------------------------------------------------------- helpers

/** Rewrite a geometry's texture coordinates from its positions and normals. */
export function uvMap (geo: BufferGeometry, fn: (p: Vector3, n: Vector3, u: number, v: number) => [number, number]): BufferGeometry {
  const pos = geo.getAttribute('position'); const nor = geo.getAttribute('normal'); const uv = geo.getAttribute('uv')
  const p = new Vector3(); const n = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i)
    const [u, v] = fn(p, n, uv.getX(i), uv.getY(i))
    uv.setXY(i, u, v)
  }
  uv.needsUpdate = true
  return geo
}

/** Give every vertex a colour. */
export function tint (geo: BufferGeometry, fn: (p: Vector3) => RGB): BufferGeometry {
  const pos = geo.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const p = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    const c = fn(p.fromBufferAttribute(pos, i))
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]
  }
  geo.setAttribute('color', new Float32BufferAttribute(col, 3))
  return geo
}

export interface Part { geo: BufferGeometry, m?: Matrix4 }

/**
 * Join pieces into one geometry (one draw call). Each piece is moved by its
 * matrix first; the pieces themselves are thrown away.
 */
export function merge (parts: Part[]): BufferGeometry {
  const flat = parts.map(({ geo, m }) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) { geo.dispose() }
    if (m) { g.applyMatrix4(m) }
    return g
  })
  const coloured = flat.some(g => g.hasAttribute('color'))
  let count = 0
  for (const g of flat) { count += g.getAttribute('position').count }
  const pos = new Float32Array(count * 3); const nor = new Float32Array(count * 3); const uv = new Float32Array(count * 2)
  const col = coloured ? new Float32Array(count * 3).fill(1) : null
  let o = 0
  for (const g of flat) {
    const n = g.getAttribute('position').count
    pos.set(g.getAttribute('position').array as Float32Array, o * 3)
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3)
    if (g.hasAttribute('uv')) { uv.set(g.getAttribute('uv').array as Float32Array, o * 2) }
    if (col && g.hasAttribute('color')) { col.set(g.getAttribute('color').array as Float32Array, o * 3) }
    o += n
    g.dispose()
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  out.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  if (col) { out.setAttribute('color', new Float32BufferAttribute(col, 3)) }
  return out
}

export const at = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): Matrix4 => {
  const m = new Matrix4()
  if (rz) { m.premultiply(new Matrix4().makeRotationZ(rz)) }
  if (rx) { m.premultiply(new Matrix4().makeRotationX(rx)) }
  if (ry) { m.premultiply(new Matrix4().makeRotationY(ry)) }
  return m.setPosition(x, y, z)
}

export interface WoodOpts {
  /** Edge radius. Zero gives a plain box. */
  r?: number
  seg?: number
  /** Which way the grain runs. Defaults to the longest side. */
  grain?: Axis
  /** Scene units covered by one tile of the texture, across and along the grain. */
  u?: number
  v?: number
  /** Slide the texture, so two boards do not show the same figure. */
  off?: number
}

/**
 * A piece of timber: a box with eased edges whose texture coordinates follow
 * the piece, so the grain runs along it at the same scale whatever its size.
 */
export function woodBox (w: number, h: number, d: number, o: WoodOpts = {}): BufferGeometry {
  const geo = (o.r ?? 0) > 0 ? new RoundedBoxGeometry(w, h, d, o.seg ?? 1, o.r) : new BoxGeometry(w, h, d).toNonIndexed()
  const grain: Axis = o.grain ?? (w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z')
  const us = o.u ?? 0.9; const vs = o.v ?? 2.2; const off = o.off ?? 0
  const pos = geo.getAttribute('position'); const uv = geo.getAttribute('uv')
  const per = pos.count / 6
  const axes: Axis[] = ['x', 'x', 'y', 'y', 'z', 'z']
  const p = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const n = axes[Math.floor(i / per)] as Axis
    if (n !== grain) {
      const t = (['x', 'y', 'z'] as Axis[]).find(a => a !== n && a !== grain) as Axis
      uv.setXY(i, p[t] / us + off, p[grain] / vs + off * 1.7)
    } else {
      const [a, b] = (['x', 'y', 'z'] as Axis[]).filter(k => k !== n) as [Axis, Axis]
      uv.setXY(i, p[a] / us + off, p[b] / (us * 3) + off)
    }
  }
  return geo
}

export interface SurfaceOpts {
  closed?: boolean
  flip?: boolean
  uv?: (i: number, j: number, p: Vector3) => [number, number]
}

/**
 * Skin a grid of points. Rows run along the piece, columns go round it (or
 * across it). With `closed`, each row is a ring. Normals are smooth. A ring
 * that winds from +x toward +z, with rows rising, faces outward.
 */
export function surface (P: Vector3[][], o: SurfaceOpts = {}): BufferGeometry {
  const rows = P.length; const n = (P[0] as Vector3[]).length
  const cols = o.closed ? n + 1 : n
  const pos = new Float32Array(rows * cols * 3); const nor = new Float32Array(rows * cols * 3); const uv = new Float32Array(rows * cols * 2)
  const pt = (i: number, j: number) => {
    const row = P[Math.min(rows - 1, Math.max(0, i))] as Vector3[]
    return row[o.closed ? ((j % n) + n) % n : Math.min(n - 1, Math.max(0, j))] as Vector3
  }
  const du = new Vector3(); const dv = new Vector3(); const nn = new Vector3()
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const p = pt(i, j); const k = i * cols + j
      pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z
      du.subVectors(pt(i, j + 1), pt(i, j - 1)); dv.subVectors(pt(i + 1, j), pt(i - 1, j))
      nn.crossVectors(dv, du)
      if (nn.lengthSq() < 1e-16) {
        // A ring that has closed to a point: take the direction from the next ring in.
        const q = i === 0 ? 1 : i === rows - 1 ? rows - 2 : i
        du.subVectors(pt(q, j + 1), pt(q, j - 1)); nn.crossVectors(dv, du)
        if (nn.lengthSq() < 1e-16) { nn.copy(dv) }
      }
      nn.normalize()
      if (o.flip) { nn.negate() }
      nor[k * 3] = nn.x; nor[k * 3 + 1] = nn.y; nor[k * 3 + 2] = nn.z
      const t = o.uv ? o.uv(i, j, p) : [j / (cols - 1), i / (rows - 1)] as [number, number]
      uv[k * 2] = t[0]; uv[k * 2 + 1] = t[1]
    }
  }
  const idx: number[] = []
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j; const b = (i + 1) * cols + j; const c = (i + 1) * cols + j + 1; const d = i * cols + j + 1
      if (o.flip) { idx.push(a, d, b, b, d, c) } else { idx.push(a, b, d, b, c, d) }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

export interface TubeOpts {
  /** Texture tiles per unit of length, and the number of tiles round. */
  vScale?: number
  uTiles?: number
  /** Turn the far end in on itself by this depth, so it reads as hollow. */
  lip?: number
}

/** A round tube along a path whose radius changes along it (t from 0 to 1). */
export function tube (pts: Vector3[], radius: (t: number) => number, radial = 8, o: TubeOpts = {}): BufferGeometry {
  const n = pts.length
  const rings: Vector3[][] = []
  const lens: number[] = []
  const T = new Vector3(); const N = new Vector3(); const B = new Vector3()
  T.subVectors(pts[1] as Vector3, pts[0] as Vector3).normalize()
  N.set(0, 1, 0)
  if (Math.abs(T.y) > 0.9) { N.set(1, 0, 0) }
  N.cross(T).normalize()
  let len = 0
  const ring = (c: Vector3, r: number) => {
    const out: Vector3[] = []
    for (let j = 0; j < radial; j++) {
      const a = j / radial * Math.PI * 2
      out.push(c.clone().addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r))
    }
    return out
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i] as Vector3
    T.subVectors(pts[Math.min(n - 1, i + 1)] as Vector3, pts[Math.max(0, i - 1)] as Vector3).normalize()
    N.addScaledVector(T, -N.dot(T)).normalize()
    B.crossVectors(N, T)
    if (i > 0) { len += p.distanceTo(pts[i - 1] as Vector3) }
    rings.push(ring(p, radius(i / (n - 1)))); lens.push(len)
  }
  if (o.lip) {
    const end = pts[n - 1] as Vector3; const r = radius(1)
    rings.push(ring(end, r * 0.72)); lens.push(len + r * 0.3)
    rings.push(ring(end.clone().addScaledVector(T, -o.lip), r * 0.6)); lens.push(len + r * 0.3 + o.lip)
  }
  const vs = o.vScale ?? 1; const ut = o.uTiles ?? 1
  return surface(rings, { closed: true, uv: (i, j) => [j / radial * ut, (lens[i] as number) * vs] })
}

/** Turn a profile round the y axis. With `smooth`, the profile is first drawn as a curve through its points. */
export function lathe (pts: Array<[number, number]>, seg = 48, smoothTo = 0): BufferGeometry {
  let v = pts.map(([x, y]) => new Vector2(x, y))
  if (smoothTo > 0) { v = new SplineCurve(v).getPoints(smoothTo).map(p => new Vector2(Math.max(0, p.x), p.y)) }
  return new LatheGeometry(v, seg)
}

/** A rounded rectangle, as a path for extruding. */
function roundRect<T extends Path> (s: T, w: number, h: number, r: number): T {
  const x = -w / 2; const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}

// ---------------------------------------------------------------- table

/**
 * One leg of the low table, standing on y = 0 and `h` tall: square with eased
 * corners, drawn in at the ankle and turned out at the foot toward its corner
 * of the table (sx, sz).
 */
export function tableLeg (h: number, sx: number, sz: number, off = 0): BufferGeometry {
  const rows = 18; const k = 4
  const rings: Vector3[][] = []
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    // The sole is eased so the foot does not meet the mat with a knife edge.
    const sole = 1 - 0.16 * Math.pow(1 - smooth(0, 0.035, t), 2)
    const half = (0.068 + 0.03 * Math.pow(1 - smooth(0, 0.3, t), 1.6) + 0.034 * smooth(0.22, 1, t)) * sole
    const kick = 0.05 * Math.pow(1 - smooth(0, 0.42, t), 1.8)
    const cr = half * 0.34
    const ring: Vector3[] = []
    for (let c = 0; c < 4; c++) {
      const cx = (c === 0 || c === 3 ? 1 : -1) * (half - cr); const cz = (c < 2 ? 1 : -1) * (half - cr)
      for (let s = 0; s <= k; s++) {
        const a = c * Math.PI / 2 + s / k * Math.PI / 2
        ring.push(new Vector3(cx + Math.cos(a) * cr + sx * kick, t * h, cz + Math.sin(a) * cr + sz * kick))
      }
    }
    rings.push(ring)
  }
  const n = (rings[0] as Vector3[]).length
  return surface(rings, { closed: true, uv: (i, j) => [j / n * 0.5 + off, i / rows * h / 2.2 + off] })
}

/**
 * The board under the table top, between two legs: its lower edge rises in a
 * shallow arch. Lies along x, hanging down from y = 0, `t` thick.
 */
export function apron (len: number, deep: number, rise: number, t: number, off = 0): BufferGeometry {
  const s = new Shape()
  const hl = len / 2; const run = Math.min(0.5, len * 0.28)
  s.moveTo(-hl, 0); s.lineTo(hl, 0); s.lineTo(hl, -deep)
  s.bezierCurveTo(hl - run * 0.5, -deep, hl - run * 0.6, -deep + rise, hl - run, -deep + rise)
  s.lineTo(-hl + run, -deep + rise)
  s.bezierCurveTo(-hl + run * 0.6, -deep + rise, -hl + run * 0.5, -deep, -hl, -deep)
  s.closePath()
  const geo = new ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 })
  geo.translate(0, 0, -t / 2)
  return uvMap(geo, (p, n) => Math.abs(n.y) > 0.7 ? [p.z / 0.9 + off, p.x / 2.2] : [p.y / 0.9 + off, p.x / 2.2 + off])
}

// ---------------------------------------------------------------- cushion

/**
 * A floor cushion: square, its sides drawn in a little between the corners,
 * plump in the middle and dimpled where the tuft is tied through. Rests on
 * y = 0. `piping` is the corded seam and `tufts` the thread at the centre and
 * the corners.
 */
export function cushion (size: number, thick: number): { body: BufferGeometry, trim: BufferGeometry } {
  const n = 26; const S = size / 2
  const top: Vector3[][] = []; const bottom: Vector3[][] = []
  const shape = (u: number, v: number) => {
    const x = S * u * (1 - 0.05 * (1 - v * v)); const z = S * v * (1 - 0.05 * (1 - u * u))
    const plump = Math.pow(Math.max(0, (1 - u * u) * (1 - v * v)), 0.36)
    const tuft = 1 - 0.34 * Math.exp(-(u * u + v * v) / 0.012)
    // Loose filling: the surface is never quite even.
    const lumps = 1 + 0.07 * fbm3(u * 2.2 + 7, v * 2.2, 3.1, 3, 9)
    return { x, z, h: thick * plump * tuft * lumps }
  }
  for (let i = 0; i <= n; i++) {
    const rt: Vector3[] = []; const rb: Vector3[] = []
    const v = Math.sin((i / n * 2 - 1) * Math.PI / 2)
    for (let j = 0; j <= n; j++) {
      const u = Math.sin((j / n * 2 - 1) * Math.PI / 2)
      const s = shape(u, v)
      rt.push(new Vector3(s.x, thick * 0.36 + s.h * 0.64, s.z))
      rb.push(new Vector3(s.x, thick * 0.36 - Math.min(thick * 0.36, s.h * 0.5), s.z))
    }
    top.push(rt); bottom.push(rb)
  }
  const uv = (_i: number, _j: number, p: Vector3): [number, number] => [p.x / size * 3, p.z / size * 3]
  // The seam, corded, following the edge.
  const edge: Vector3[] = []
  const m = 14
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < m; k++) {
      const t = k / m * 2 - 1
      const [u, v] = side === 0 ? [t, -1] : side === 1 ? [1, t] : side === 2 ? [-t, 1] : [-1, -t]
      const s = shape(u as number, v as number)
      edge.push(new Vector3(s.x, thick * 0.36, s.z))
    }
  }
  edge.push((edge[0] as Vector3).clone())
  const body = merge([{ geo: surface(top, { uv }) }, { geo: surface(bottom, { flip: true, uv }) }, { geo: tube(edge, () => 0.012, 6, { vScale: 3, uTiles: 0.1 }) }])
  const parts: Part[] = []
  // The tuft: a cross of heavy thread through the middle, and a tassel at each corner.
  const y = thick * 0.36 + shape(0, 0).h * 0.64
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    parts.push({ geo: tube([new Vector3(-0.06, 0.004, 0), new Vector3(-0.03, 0.012, 0), new Vector3(0, 0.002, 0), new Vector3(0.03, 0.012, 0), new Vector3(0.06, 0.004, 0)], () => 0.006, 5), m: at(0, y, 0, a) })
  }
  for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const a = Math.atan2(cx, cz)
    const tassel = lathe([[0.003, 0], [0.008, 0.008], [0.009, 0.022], [0.015, 0.05], [0, 0.052]], 7)
    parts.push({ geo: tassel, m: at(cx * S * 0.985, thick * 0.36, cz * S * 0.985, a, Math.PI / 2 + 0.25) })
  }
  return { body, trim: merge(parts) }
}

// ---------------------------------------------------------------- tea

/** A side-handled teapot (kyusu), standing on y = 0 with its spout toward +z and its handle toward -x. */
export function kyusu (): BufferGeometry {
  const body = lathe([
    [0, 0.005], [0.05, 0.005], [0.056, 0.0015], [0.06, 0], [0.066, 0], [0.071, 0.004], [0.079, 0.012],
    [0.106, 0.034], [0.126, 0.06], [0.133, 0.085], [0.127, 0.108], [0.109, 0.128], [0.086, 0.141], [0.068, 0.147], [0.062, 0.151], [0.058, 0.152], [0.055, 0.149]
  ], 48, 36)
  const lid = lathe([
    [0.0555, 0.1495], [0.052, 0.1545], [0.04, 0.161], [0.024, 0.1655], [0.012, 0.1672], [0.0085, 0.1705], [0.01, 0.1765], [0.0145, 0.183],
    [0.0165, 0.189], [0.0145, 0.1945], [0.008, 0.198], [0, 0.199]
  ], 36, 24)
  const spoutPath = new CatmullRomCurve3([new Vector3(0, 0.074, 0.108), new Vector3(0, 0.086, 0.15), new Vector3(0, 0.108, 0.186), new Vector3(0, 0.134, 0.21), new Vector3(0, 0.146, 0.222)]).getPoints(16)
  const spout = tube(spoutPath, t => 0.03 - 0.0185 * Math.pow(t, 0.7), 16, { lip: 0.012, vScale: 2 })
  const handlePath = new CatmullRomCurve3([new Vector3(-0.112, 0.094, 0), new Vector3(-0.17, 0.112, 0), new Vector3(-0.235, 0.134, 0), new Vector3(-0.285, 0.153, 0)]).getPoints(14)
  const handle = tube(handlePath, t => 0.0185 - 0.004 * Math.sin(Math.min(1, t * 1.6) * Math.PI) + 0.008 * smooth(0.72, 1, t), 16, { lip: 0.018, vScale: 2 })
  return merge([{ geo: body }, { geo: lid }, { geo: spout }, { geo: handle }])
}

/** A handleless cup with a turned foot and a rounded lip, on y = 0. */
export function teacup (): BufferGeometry {
  return lathe([
    [0, 0.006], [0.02, 0.006], [0.0225, 0.0015], [0.025, 0], [0.03, 0], [0.032, 0.004], [0.0345, 0.011], [0.042, 0.024], [0.048, 0.045], [0.0515, 0.07],
    [0.0525, 0.086], [0.052, 0.09], [0.0505, 0.0915], [0.049, 0.09], [0.0482, 0.085], [0.047, 0.068], [0.043, 0.042], [0.035, 0.022], [0.02, 0.0125], [0, 0.011]
  ], 32, 26)
}

/** A turned wooden saucer for a cup. */
export function saucer (): BufferGeometry {
  return lathe([[0, 0], [0.04, 0], [0.066, 0.006], [0.078, 0.013], [0.081, 0.0165], [0.079, 0.018], [0.064, 0.0125], [0.042, 0.0075], [0, 0.0065]], 32, 12)
}

/** A tray with rounded corners and a raised rim; lies on y = 0. */
export function tray (w: number, d: number, r: number, rim: number): BufferGeometry {
  const base = new ExtrudeGeometry(roundRect(new Shape(), w, d, r), { depth: 0.014, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 8 })
  const ring = roundRect(new Shape(), w, d, r)
  // The hole must wind the other way.
  const hole = new Path()
  const iw = w - 0.07; const id = d - 0.07; const ir = Math.max(0.01, r - 0.035)
  const x = -iw / 2; const y = -id / 2
  hole.moveTo(x + ir, y)
  hole.absarc(x + ir, y + ir, ir, Math.PI * 1.5, Math.PI, true); hole.lineTo(x, y + id - ir)
  hole.absarc(x + ir, y + id - ir, ir, Math.PI, Math.PI / 2, true); hole.lineTo(x + iw - ir, y + id)
  hole.absarc(x + iw - ir, y + id - ir, ir, Math.PI / 2, 0, true); hole.lineTo(x + iw, y + ir)
  hole.absarc(x + iw - ir, y + ir, ir, 0, -Math.PI / 2, true); hole.lineTo(x + ir, y)
  ring.holes.push(hole)
  const wall = new ExtrudeGeometry(ring, { depth: rim, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 3, curveSegments: 8 })
  const up = new Matrix4().makeRotationX(-Math.PI / 2)
  return merge([{ geo: base, m: up.clone().setPosition(0, 0.006, 0) }, { geo: wall, m: up.clone().setPosition(0, 0.02, 0) }])
}

// ---------------------------------------------------------------- alcove

/** The flower vase: a full shoulder, a narrow neck and a rolled lip, 0.62 tall, on y = 0. */
export function vase (): BufferGeometry {
  return lathe([
    [0, 0.008], [0.062, 0.008], [0.068, 0.003], [0.072, 0], [0.084, 0], [0.09, 0.006], [0.097, 0.018],
    [0.128, 0.075], [0.158, 0.16], [0.172, 0.245], [0.164, 0.325], [0.136, 0.395], [0.098, 0.448], [0.068, 0.49], [0.054, 0.53], [0.051, 0.565],
    [0.057, 0.596], [0.066, 0.612], [0.0685, 0.618], [0.066, 0.622], [0.06, 0.62], [0.052, 0.607], [0.045, 0.585], [0.043, 0.54], [0.043, 0.47], [0, 0.47]
  ], 48, 46)
}

/** A peeled log for the alcove post: never quite round or straight. Stands on y = 0. */
export function logPost (h: number, r: number, seed: number): BufferGeometry {
  const rows = 34; const n = 28
  const rings: Vector3[][] = []
  for (let i = 0; i <= rows; i++) {
    const y = i / rows * h
    const ring: Vector3[] = []
    const bx = 0.018 * Math.sin(y * 0.9 + 0.4) + 0.008 * Math.sin(y * 2.3 + seed); const bz = 0.012 * Math.sin(y * 1.3 + 2)
    for (let j = 0; j < n; j++) {
      const a = j / n * Math.PI * 2
      const cx = Math.cos(a); const cz = Math.sin(a)
      // Slow swellings, shallow flutes down the length, and a butt that widens at the floor.
      const rr = r * (1 - 0.05 * y / h + 0.12 * Math.pow(1 - smooth(0, 0.5, y), 2)) * (1 + 0.07 * fbm3(cx * 0.9, y * 0.7, cz * 0.9, 3, seed) + 0.018 * Math.sin(a * 9 + 3 * fbm3(cx, y * 0.4, cz, 2, seed + 4)))
      ring.push(new Vector3(bx + cx * rr, y, bz + cz * rr))
    }
    rings.push(ring)
  }
  return surface(rings, { closed: true, uv: (i, j) => [j / n, i / rows * h / 2.4] })
}

export interface Bud { p: Vector3, d: Vector3, side: Vector3, k: number }

/**
 * The branch in the vase: three lines of different heights, as flowers are
 * arranged, each forking into twigs. Returns the wood and the points along
 * the twigs where a bud, a blossom, a leaf or a berry may sit.
 */
export function branch (r: Rng): { wood: BufferGeometry, buds: Bud[] } {
  const parts: Part[] = []
  const buds: Bud[] = []
  const grow = (from: Vector3, dir: Vector3, len: number, rad: number, depth: number) => {
    const steps = depth === 0 ? 9 : depth === 1 ? 6 : 4
    const ctrl: Vector3[] = [from.clone()]
    const d = dir.clone().normalize(); const p = from.clone()
    // Each line bends toward the light as it goes, with a kink at every node.
    const lift = depth === 0 ? 0.1 : 0.22
    for (let i = 0; i < steps; i++) {
      d.x += rand(r, -0.2, 0.2) * (depth ? 1.2 : 0.75); d.z += rand(r, -0.16, 0.16); d.y += lift
      d.normalize()
      p.addScaledVector(d, len / steps)
      ctrl.push(p.clone())
    }
    const curve = new CatmullRomCurve3(ctrl)
    const pts = curve.getPoints(steps * (depth === 0 ? 4 : 2))
    const end = depth === 2 ? 0.0035 : rad * 0.42
    parts.push({ geo: tube(pts, t => rad + (end - rad) * Math.pow(t, 0.8), depth === 0 ? 8 : 5, { vScale: 3, uTiles: 0.25 }) })
    const side = new Vector3()
    if (depth > 0) {
      const count = Math.max(2, Math.round(len / 0.08))
      for (let i = 1; i <= count; i++) {
        const t = i / count
        const q = curve.getPoint(t); const tan = curve.getTangent(t)
        side.set(rand(r, -1, 1), rand(r, 0, 1), rand(r, -1, 1)).cross(tan).normalize()
        buds.push({ p: q.addScaledVector(side, (rad + (end - rad) * t) * 0.9), d: tan.clone().multiplyScalar(i === count ? 1 : 0.45).addScaledVector(side, i === count ? 0.15 : 1).normalize(), side: side.clone(), k: r() })
      }
    }
    if (depth < 2) {
      const forks = depth === 0 ? Math.round(len / 0.26) + 1 : 2
      for (let i = 0; i < forks; i++) {
        const t = depth === 0 ? 0.3 + 0.62 * (i + rand(r, 0.1, 0.9)) / forks : rand(r, 0.25, 0.8)
        const q = curve.getPoint(t); const tan = curve.getTangent(t)
        side.set(rand(r, -1, 1), rand(r, -0.2, 0.6), rand(r, -0.7, 0.7)).cross(tan).normalize()
        const out = tan.clone().multiplyScalar(rand(r, 0.5, 0.9)).addScaledVector(side, (i % 2 ? 1 : -1) * rand(r, 0.6, 1))
        grow(q, out, len * (depth === 0 ? rand(r, 0.24, 0.4) : rand(r, 0.35, 0.55)) * (1.15 - t * 0.5), (rad + (end - rad) * t) * 0.62, depth + 1)
      }
    }
  }
  const mouth = new Vector3(0, 0.5, 0)
  grow(mouth, new Vector3(-0.2, 1, 0.06), 1.5, 0.017, 0)
  grow(mouth.clone().add(new Vector3(0.01, 0, 0.008)), new Vector3(0.48, 0.8, 0.18), 0.95, 0.013, 0)
  grow(mouth.clone().add(new Vector3(-0.008, 0, 0.012)), new Vector3(-0.62, 0.55, 0.42), 0.58, 0.011, 0)
  return { wood: merge(parts), buds }
}

/** A five-petalled blossom, open upward (+y), `R` across the half. Vertex colours carry the blush. */
export function blossom (R: number): BufferGeometry {
  const parts: Part[] = []
  for (let k = 0; k < 5; k++) {
    const rows: Vector3[][] = []
    for (let i = 0; i <= 3; i++) {
      const t = i / 3
      const w = R * 0.56 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.6) * (1 - 0.25 * t)
      // A notch at the tip, as a cherry petal has.
      const notch = t === 1 ? 0.12 * R : 0
      const row: Vector3[] = []
      for (const s of [-1, 0, 1]) {
        row.push(new Vector3(s * w, R * (0.42 * t * t + 0.12 * Math.abs(s) * t) + 0.004 * R, R * (0.1 + 0.9 * t) - (s === 0 ? notch : 0)))
      }
      rows.push(row)
    }
    const g = tint(surface(rows), p => {
      const t = Math.min(1, Math.hypot(p.x, p.z) / R)
      return [1, 0.52 + 0.44 * t, 0.62 + 0.36 * t]
    })
    parts.push({ geo: g, m: new Matrix4().makeRotationY(k / 5 * Math.PI * 2) })
  }
  // Stamens: a small gold boss.
  parts.push({ geo: tint(lathe([[0, 0.02 * R], [0.14 * R, 0.05 * R], [0.2 * R, 0.16 * R], [0.1 * R, 0.24 * R], [0, 0.25 * R]], 6), () => [1, 0.8, 0.32]) })
  return merge(parts)
}

/** A leaf lying along +z from its stalk at the origin, folded on its midrib. */
export function leaf (L: number): BufferGeometry {
  const rows: Vector3[][] = []
  for (let i = 0; i <= 7; i++) {
    const t = i / 7
    const w = i === 0 ? 0.012 * L : 0.3 * L * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) * (1 - 0.3 * t) + 0.004 * L
    const row: Vector3[] = []
    for (const s of [-1, -0.5, 0, 0.5, 1]) {
      row.push(new Vector3(s * w, 0.32 * w * Math.abs(s) - 0.22 * L * t * t, L * t))
    }
    rows.push(row)
  }
  return tint(surface(rows, { uv: (i, j) => [j / 4, i / 7] }), p => {
    const rib = Math.abs(p.x) < 1e-5 ? 0.72 : 1
    return [rib, rib, rib]
  })
}

// ---------------------------------------------------------------- book

/**
 * A stab-bound book lying flat with its spine along +x and its head toward
 * -z. Returns the block of pages, the cover sheet (to take the cover
 * texture) and the stitching.
 */
export function book (w: number, len: number, thick: number): { pages: BufferGeometry, cover: BufferGeometry, thread: BufferGeometry } {
  const pages = new RoundedBoxGeometry(w - 0.006, thick - 0.004, len - 0.006, 1, 0.004)
  pages.translate(-0.001, thick / 2, 0)
  // A soft cover: it lifts a little at the fore-edge and sags between.
  const rows: Vector3[][] = []
  const n = 10
  for (let i = 0; i <= n; i++) {
    const row: Vector3[] = []
    const v = i / n
    for (let j = 0; j <= n; j++) {
      const u = j / n
      const fore = 1 - u
      const lift = 0.0045 * Math.pow(fore, 3) * (0.4 + 0.6 * Math.pow(Math.abs(v - 0.5) * 2, 2)) + 0.0012 * Math.sin(u * 9 + v * 4)
      row.push(new Vector3((u - 0.5) * w, thick + 0.0012 + lift, (v - 0.5) * len))
    }
    rows.push(row)
  }
  const cover = surface(rows, { uv: (i, j) => [j / n, 1 - i / n] })
  // Four holes; the thread runs the length of the spine and wraps it at each.
  const parts: Part[] = []
  const inset = w * 0.1; const sx = w / 2 - inset; const th = 0.0032
  const y = thick + 0.003
  const run = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const a = new Vector3(x0, y0, z0); const b = new Vector3(x1, y1, z1)
    parts.push({ geo: tube([a, a.clone().lerp(b, 0.5), b], () => th / 2, 5) })
  }
  run(sx, y, -len / 2, sx, y, len / 2); run(sx, -0.001, -len / 2, sx, -0.001, len / 2)
  for (const z of [-len / 2 - 0.001, len / 2 + 0.001]) { run(sx, y, z, sx, -0.001, z) }
  for (const f of [-0.375, -0.125, 0.125, 0.375]) {
    const z = f * len
    run(sx, y, z, w / 2 + 0.001, y, z); run(w / 2 + 0.001, y, z, w / 2 + 0.001, -0.001, z)
    parts.push({ geo: lathe([[0, 0], [0.0042, 0.0006], [0, 0.0012]], 8), m: at(sx, y - 0.0005, z) })
  }
  return { pages, cover, thread: merge(parts) }
}
