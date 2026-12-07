// Turns a skeleton into geometry: swept tubes for the wood, flat caps where
// it has been cut, and instanced cards for the foliage.

import { BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Color, type BufferAttribute, type InstancedMesh } from 'three'
import { makeRng, rand, clamp, lerp, smooth, fbm3 } from './rng'
import { subtree, type TNode } from './tree'
import type { FoliageKind, FoliageLook } from './species'

export interface Wood {
  geometry: BufferGeometry
  caps: BufferGeometry
  /** For each bark vertex, the index of the node it belongs to. */
  vertNode: Int32Array
  nodes: TNode[]
}

export interface WoodOptions {
  origin: Vector3
  seed: number
  /** Flare the base into surface roots. Only the planted tree has them. */
  flare: boolean
}

const UP = new Vector3(0, 1, 0)
const TILE = 0.11

export function buildWood (root: TNode, opts: WoodOptions): Wood {
  const nodes = subtree(root)
  nodes.forEach((n, i) => { n.index = i })

  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const tint: number[] = []
  const idx: number[] = []; const vn: number[] = []; const mossy: number[] = []
  const cpos: number[] = []; const cnor: number[] = []; const cidx: number[] = []

  const rs = makeRng(opts.seed)
  const lobes = 4 + Math.floor(rs() * 3)
  const ph1 = rs() * 6.28; const ph2 = rs() * 6.28
  const o = opts.origin

  const T = new Vector3(); const N = new Vector3(); const B = new Vector3(); const d = new Vector3(); const w = new Vector3()

  type Pt = { p: Vector3, r: number, n: TNode }
  const starts: Array<{ from: TNode | null, first: TNode }> = [{ from: null, first: root }]

  const cap = (c: Vector3, t: Vector3, n0: Vector3, b0: Vector3, r: number, m: number, flip: boolean) => {
    const base = cpos.length / 3
    const s = flip ? -1 : 1
    cpos.push(c.x - o.x, c.y - o.y, c.z - o.z); cnor.push(t.x * s, t.y * s, t.z * s)
    for (let j = 0; j < m; j++) {
      const a = j / m * Math.PI * 2
      const x = Math.cos(a) * r; const y = Math.sin(a) * r
      cpos.push(c.x + n0.x * x + b0.x * y - o.x + t.x * s * 0.0004, c.y + n0.y * x + b0.y * y - o.y + t.y * s * 0.0004, c.z + n0.z * x + b0.z * y - o.z + t.z * s * 0.0004)
      cnor.push(t.x * s, t.y * s, t.z * s)
    }
    for (let j = 0; j < m; j++) {
      const a = base + 1 + j; const b = base + 1 + (j + 1) % m
      if (flip) { cidx.push(base, b, a) } else { cidx.push(base, a, b) }
    }
  }

  while (starts.length) {
    const { from, first } = starts.pop() as { from: TNode | null, first: TNode }
    const pts: Pt[] = []
    if (from) {
      // A branch leaves its parent through a collar: wide where it is rooted
      // in the limb, drawing in to its own girth just clear of the bark.
      const len = first.pos.distanceTo(from.pos)
      const clear = from.radius * 1.25 + first.radius
      if (first.radius > 0.0032 && from.radius > first.radius * 1.15 && len > 1e-4) {
        pts.push({ p: from.pos, r: Math.min(first.radius * 2.1, from.radius * 0.82), n: first })
        if (clear < len * 0.8) {
          pts.push({ p: from.pos.clone().lerp(first.pos, clear * 0.55 / len), r: first.radius * 1.45, n: first })
          pts.push({ p: from.pos.clone().lerp(first.pos, clear / len), r: first.radius * 1.12, n: first })
        }
      } else {
        pts.push({ p: from.pos, r: Math.min(first.radius * 1.12, from.radius), n: first })
      }
    } else if (opts.flare) {
      pts.push({ p: root.pos.clone().addScaledVector(UP, -0.07), r: root.radius, n: root })
    }
    let n = first
    for (;;) {
      pts.push({ p: n.pos, r: n.radius, n })
      if (n.cut) {
        for (const c of n.children) { starts.push({ from: n, first: c }) }
        break
      }
      for (let i = 1; i < n.children.length; i++) { starts.push({ from: n, first: n.children[i] as TNode }) }
      const main = n.children[0]
      if (!main) { break }
      n = main
    }
    if (pts.length < 2) { continue }

    const last = pts[pts.length - 1] as Pt
    const r0 = (pts[0] as Pt).r
    const m = r0 > 0.03 ? 18 : r0 > 0.015 ? 11 : r0 > 0.007 ? 7 : 5
    const uRep = Math.max(1, Math.round(2 * Math.PI * r0 / TILE))
    const isRootChain = !from && opts.flare
    let v = rs() * 4
    const base = pos.length / 3

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i] as Pt
      const a = (pts[Math.max(0, i - 1)] as Pt).p; const b = (pts[Math.min(pts.length - 1, i + 1)] as Pt).p
      T.copy(b).sub(a)
      if (T.lengthSq() < 1e-12) { T.copy(pt.n.dir) }
      T.normalize()
      if (i === 0) {
        N.copy(Math.abs(T.y) > 0.92 ? w.set(1, 0, 0) : UP).cross(T).normalize()
      } else {
        // Parallel transport keeps the tube from twisting.
        N.addScaledVector(T, -N.dot(T)).normalize()
        v += pt.p.distanceTo((pts[i - 1] as Pt).p) / TILE
      }
      B.copy(T).cross(N)
      const tip = i === pts.length - 1 && !pt.n.cut && pt.n.children.length === 0
      const r = tip ? pt.r * 0.55 : pt.r
      const dead = pt.n.dead ? clamp(0.35 + pt.n.deadAge / 25) : 0
      const gnarl = smooth(0.008, 0.03, r) * 0.2
      for (let j = 0; j <= m; j++) {
        const ang = j / m * Math.PI * 2
        d.copy(N).multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang))
        let rr = r
        if (gnarl > 0) {
          w.copy(pt.p).addScaledVector(d, r)
          rr *= 1 + gnarl * fbm3(w.x * 13, w.y * 9, w.z * 13, 3, opts.seed)
        }
        if (isRootChain) {
          // Nebari: the base spreads into root buttresses.
          const az = Math.atan2(d.z, d.x)
          const lobe = Math.pow(0.5 + 0.5 * Math.cos(lobes * az + ph1), 1.5) + 0.4 * (0.5 + 0.5 * Math.cos((lobes + 3) * az + ph2))
          rr *= 1 + 0.5 * Math.exp(-Math.max(pt.p.y, -0.03) / 0.04) * (0.35 + 0.65 * lobe)
        }
        pos.push(pt.p.x + d.x * rr - o.x, pt.p.y + d.y * rr - o.y, pt.p.z + d.z * rr - o.z)
        nor.push(d.x, d.y, d.z)
        uv.push(j / m * uRep, v)
        tint.push(0, dead, 0)
        vn.push(pt.n.index)
        // Moss and lichen gather low on an old trunk, thickest in the folds between the roots.
        mossy.push(isRootChain ? smooth(0.13, 0.0, pt.p.y) * smooth(0.014, 0.04, r) * (1 - dead) : 0)
      }
      if (i > 0) {
        const r1 = base + (i - 1) * (m + 1); const r2 = base + i * (m + 1)
        for (let j = 0; j < m; j++) {
          idx.push(r1 + j, r1 + j + 1, r2 + j, r1 + j + 1, r2 + j + 1, r2 + j)
        }
      }
      if (i === 0 && from && !from.parent && from.cut) {
        // The near end of a piece that has been cut away.
        cap(pt.p, T, N, B, r, m, true)
      }
      if (i === pts.length - 1) {
        if (last.n.cut) {
          cap(pt.p, T, N, B, r * 1.01, m, false)
        } else {
          const apex = pos.length / 3
          pos.push(pt.p.x + T.x * r * 1.5 - o.x, pt.p.y + T.y * r * 1.5 - o.y, pt.p.z + T.z * r * 1.5 - o.z)
          nor.push(T.x, T.y, T.z); uv.push(0.5, v + 0.05); tint.push(0, dead, 0); vn.push(pt.n.index); mossy.push(0)
          const r2 = base + i * (m + 1)
          for (let j = 0; j < m; j++) { idx.push(r2 + j, r2 + j + 1, apex) }
        }
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setAttribute('aTint', new Float32BufferAttribute(tint, 3))
  geometry.setAttribute('aMoss', new Float32BufferAttribute(mossy, 1))
  geometry.setIndex(idx)
  geometry.computeBoundingSphere()
  const caps = new BufferGeometry()
  caps.setAttribute('position', new Float32BufferAttribute(cpos, 3))
  caps.setAttribute('normal', new Float32BufferAttribute(cnor, 3))
  caps.setIndex(cidx)
  return { geometry, caps, vertNode: Int32Array.from(vn), nodes }
}

// ---------------------------------------------------------------- foliage

/**
 * The shape one foliage instance draws. Each is a small cluster, not one
 * card: a tuft of crossed cards for needles and scales, a pair of leaves, a
 * pair of flowers, or a hanging shoot seen from two sides. Every vertex
 * has y = 0 where the cluster is attached and y = 1 at its far end.
 */
export function foliageGeometry (kind: FoliageKind): BufferGeometry {
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const idx: number[] = []
  const v = new Vector3(); const n = new Vector3()
  const m = new Matrix4()
  /** A grid of points pushed through `m`; `at` gives position, normal and uv for each (x, y). */
  const card = (xs: number[], ys: number[], at: (x: number, y: number) => [number, number, number, number, number, number, number, number]) => {
    const base = pos.length / 3
    for (const y of ys) {
      for (const x of xs) {
        const a = at(x, y)
        v.set(a[0], a[1], a[2]).applyMatrix4(m); n.set(a[3], a[4], a[5]).transformDirection(m)
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(a[6], a[7])
      }
    }
    const w = xs.length
    for (let j = 0; j < ys.length - 1; j++) {
      for (let i = 0; i < w - 1; i++) {
        const a = base + j * w + i
        idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
      }
    }
  }
  if (kind === 'needle' || kind === 'scale') {
    // An inner ring of upright cards and an outer ring leaning away from
    // them, all shaded as one dome, so the tuft has a middle and an edge.
    const lean = kind === 'needle' ? 0.6 : 0.95
    for (let k = 0; k < 6; k++) {
      const outer = k >= 3
      const a = k * Math.PI / 3 + (outer ? Math.PI / 6 : 0)
      m.makeRotationY(a)
      if (outer) { m.multiply(new Matrix4().makeRotationX(lean)).scale(new Vector3(0.82, 0.8, 0.82)) }
      card([-0.5, 0.5], [0, 1], (x, y) => [x * (1 + 0.15 * y), y, 0, x * 1.6, 0.55 + y * 0.5, outer ? 0.5 : 0, x + 0.5, y])
    }
  } else if (kind === 'hang') {
    // A hanging shoot: two long cards crossed about it, curving a little.
    for (let k = 0; k < 2; k++) {
      m.makeRotationY(k * Math.PI / 2 + 0.3)
      card([-0.5, 0.5], [0, 0.25, 0.5, 0.75, 1], (x, y) => [x, y, 0.07 * y * y, x * 0.9, -0.1, 1, x + 0.5, 1 - y])
    }
  } else if (kind === 'blossom') {
    // Two flowers of a cluster, facing a little apart.
    card([-0.5, 0.5], [-0.5, 0.5], (x, y) => [x, y, 0, x * 0.4, y * 0.4, 1, x + 0.5, y + 0.5])
    m.makeRotationY(1.15).multiply(new Matrix4().makeRotationX(-0.5)).scale(new Vector3(0.82, 0.82, 0.82)).setPosition(0.42, 0.22, -0.3)
    card([-0.5, 0.5], [-0.5, 0.5], (x, y) => [x, y, 0, x * 0.4, y * 0.4, 1, x + 0.5, y + 0.5])
  } else {
    // Two leaves from one bud, each folded along its midrib, set apart like a pair of wings.
    const leaf = (x: number, y: number): [number, number, number, number, number, number, number, number] =>
      [x, y, Math.abs(x) * 0.3 - 0.14 * y * y, -Math.sign(x) * 0.32, 0.2 * y, 1, x + 0.5, y]
    m.makeRotationZ(0.3)
    card([-0.5, 0, 0.5], [0, 1], leaf)
    m.makeRotationY(2.3).multiply(new Matrix4().makeRotationX(0.75)).multiply(new Matrix4().makeRotationZ(-0.35)).scale(new Vector3(0.86, 0.86, 0.86))
    card([-0.5, 0, 0.5], [0, 1], leaf)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

const SICK = new Color('#a08a48')
const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const P = new Vector3(); const D = new Vector3()
const M = new Matrix4(); const C = new Color(); const C0 = new Color(); const C1 = new Color()
/** How far apart leaves still belong to one mass of foliage. */
const PAD: Record<FoliageKind, number> = { needle: 0.075, scale: 0.08, leaf: 0.075, blossom: 0.07, hang: 0.09, none: 0.08 }

/** How many cards a set of nodes needs. */
export function foliageCount (nodes: TNode[], look: FoliageLook): number {
  if (look.kind === 'none') { return 0 }
  let c = 0
  for (const n of nodes) { if (n.leafy) { c += look.perNode } }
  return c
}

/**
 * Write one cluster per leaf into an instanced mesh. Placement is seeded by
 * the node, so a leaf stays put when the tree is rebuilt and when its branch
 * is cut off and becomes a separate object. Returns the instance -> node map.
 *
 * Each cluster also learns where it sits in the mass of foliage around it:
 * the direction out of that mass goes to the shader (the `aPad` attribute,
 * if the mesh has one) so a pad is lit as a rounded whole, and clusters
 * deep inside or underneath are darkened.
 */
export function layoutFoliage (mesh: InstancedMesh, nodes: TNode[], look: FoliageLook, origin: Vector3, health: number): Int32Array {
  const map: number[] = []
  if (look.kind === 'none') { mesh.count = 0; return Int32Array.from(map) }
  C0.set(look.colors[0]); C1.set(look.colors[1])
  const pad = mesh.geometry.getAttribute('aPad') as BufferAttribute | undefined
  // The leafy nodes, binned, so each can find the middle of its neighbourhood.
  const cell = PAD[look.kind]
  const bins = new Map<number, [number, number, number, number]>()
  const key = (x: number, y: number, z: number) => ((Math.floor(x / cell) + 512) * 1024 + Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512
  for (const n of nodes) {
    if (!n.leafy) { continue }
    const k = key(n.pos.x, n.pos.y, n.pos.z)
    const b = bins.get(k)
    if (b) { b[0] += n.pos.x; b[1] += n.pos.y; b[2] += n.pos.z; b[3]++ } else { bins.set(k, [n.pos.x, n.pos.y, n.pos.z, 1]) }
  }
  const willow = look.kind === 'hang' && look.texture === 'willow'
  let k = 0
  for (const n of nodes) {
    if (!n.leafy) { continue }
    const r = makeRng(n.id * 7919)
    const parent = n.parent ? n.parent.pos : n.pos
    const young = clamp(1 - n.age / 16)
    // The middle of the foliage round this node, and how much of it there is.
    let cx = 0; let cy = 0; let cz = 0; let cn = 0
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const b = bins.get(key(n.pos.x + dx * cell, n.pos.y + dy * cell, n.pos.z + dz * cell))
          if (b) { cx += b[0]; cy += b[1]; cz += b[2]; cn += b[3] }
        }
      }
    }
    cx /= cn; cy /= cn; cz /= cn
    const crowd = clamp((cn - 2) / 14)
    for (let j = 0; j < look.perNode; j++) {
      if (k >= mesh.instanceMatrix.count) { break }
      const along = look.perNode > 1 ? rand(r, 0, 0.7) : 0
      P.copy(n.pos).lerp(parent, along)
      P.x += rand(r, -1, 1) * 0.008; P.y += rand(r, -1, 1) * 0.008; P.z += rand(r, -1, 1) * 0.008
      // Out of the mass, with a lift so that the top of a pad faces the sky.
      D.set(P.x - cx, P.y - cy + cell * 0.45, P.z - cz)
      const off = D.length()
      if (off > 1e-5) { D.multiplyScalar(1 / off) } else { D.set(0, 1, 0) }
      let sx = look.size; let sy = look.size
      const grow = 0.55 + 0.45 * clamp(n.age / 10)
      if (look.kind === 'leaf') {
        // Leaves stand out from the shoot and turn their faces out of the crown.
        const yaw = rand(r, 0, Math.PI * 2)
        Y.set(Math.cos(yaw), rand(r, -0.35, 0.25), Math.sin(yaw)).addScaledVector(n.dir, 0.45).addScaledVector(D, 0.35 * crowd).normalize()
        Z.set(rand(r, -0.5, 0.5), 1, rand(r, -0.5, 0.5)).addScaledVector(D, 0.6)
        Z.addScaledVector(Y, -Z.dot(Y)).normalize()
        X.copy(Y).cross(Z)
        const s = rand(r, 0.62, 1.2) * grow
        sx *= s; sy *= s
      } else if (look.kind === 'hang') {
        // Hangs from the shoot: the card's own up axis points at the floor.
        const sway = willow ? 0.09 : 0.16
        Y.set(rand(r, -sway, sway), -1, rand(r, -sway, sway)).normalize()
        const yaw = rand(r, 0, Math.PI * 2)
        X.set(Math.cos(yaw), 0, Math.sin(yaw))
        X.addScaledVector(Y, -X.dot(Y)).normalize()
        Z.copy(X).cross(Y)
        const s = rand(r, 0.7, 1.2) * grow
        // A willow's shoots are whips: several times as long as they are wide.
        if (willow) { sx *= s * 0.42; sy *= s * rand(r, 1.7, 2.6) } else { sx *= s * 0.62; sy *= s }
      } else if (look.kind === 'blossom') {
        // Flowers face out of the cluster they belong to.
        Z.set(rand(r, -1, 1), rand(r, -0.3, 1), rand(r, -1, 1)).addScaledVector(D, 0.9 * crowd).normalize()
        X.set(rand(r, -1, 1), rand(r, -1, 1), rand(r, -1, 1))
        X.addScaledVector(Z, -X.dot(Z)).normalize()
        Y.copy(Z).cross(X)
        P.x += rand(r, -1, 1) * 0.016; P.y += rand(r, -1, 1) * 0.016; P.z += rand(r, -1, 1) * 0.016
        const s = rand(r, 0.7, 1.15)
        sx *= s; sy *= s
      } else {
        const up = look.kind === 'needle' ? 0.85 : 0.95
        const jit = look.kind === 'needle' ? 0.3 : 0.5
        Y.set(rand(r, -1, 1) * jit, up, rand(r, -1, 1) * jit).addScaledVector(n.dir, 0.5).addScaledVector(D, 0.3 * crowd).normalize()
        const yaw = rand(r, 0, Math.PI * 2)
        X.set(Math.cos(yaw), 0, Math.sin(yaw))
        X.addScaledVector(Y, -X.dot(Y)).normalize()
        Z.copy(X).cross(Y)
        const s = rand(r, 0.75, 1.2) * grow
        sy *= s; sx *= s * (look.kind === 'needle' ? 0.95 : 1.05)
      }
      M.set(
        X.x * sx, Y.x * sy, Z.x * sx, P.x - origin.x,
        X.y * sx, Y.y * sy, Z.y * sx, P.y - origin.y,
        X.z * sx, Y.z * sy, Z.z * sx, P.z - origin.z,
        0, 0, 0, 1
      )
      mesh.setMatrixAt(k, M)
      // Deep in a crowded mass, and on its underside, less light arrives.
      const depth = smooth(0, cell * 1.1, off)
      const shade = lerp(1, (0.5 + 0.5 * depth) * (0.78 + 0.22 * smooth(-0.7, 0.2, D.y)), crowd)
      if (pad) { pad.setXYZW(k, D.x, D.y, D.z, crowd) }
      C.copy(C0).lerp(C1, clamp(r() * 0.8 + young * 0.6))
      C.offsetHSL(rand(r, -0.018, 0.018), 0, 0)
      C.multiplyScalar((0.6 + 0.4 * n.light) * rand(r, 0.86, 1.1) * (0.72 + 0.4 * shade))
      if (health < 1) { C.lerp(SICK, (1 - health) * 0.75) }
      mesh.setColorAt(k, C)
      map.push(n.index)
      k++
    }
  }
  mesh.count = k
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) { mesh.instanceColor.needsUpdate = true }
  if (pad) { pad.needsUpdate = true }
  return Int32Array.from(map)
}
