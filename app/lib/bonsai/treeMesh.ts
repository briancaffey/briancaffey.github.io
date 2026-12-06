// Turns a skeleton into geometry: swept tubes for the wood, flat caps where
// it has been cut, and instanced cards for the foliage.

import { BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Color, type InstancedMesh } from 'three'
import { makeRng, rand, clamp, smooth, fbm3 } from './rng'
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
  const idx: number[] = []; const vn: number[] = []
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
      pts.push({ p: from.pos, r: Math.min(first.radius * 1.12, from.radius), n: first })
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
          nor.push(T.x, T.y, T.z); uv.push(0.5, v + 0.05); tint.push(0, dead, 0); vn.push(pt.n.index)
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
  geometry.setIndex(idx)
  geometry.computeBoundingSphere()
  const caps = new BufferGeometry()
  caps.setAttribute('position', new Float32BufferAttribute(cpos, 3))
  caps.setAttribute('normal', new Float32BufferAttribute(cnor, 3))
  caps.setIndex(cidx)
  return { geometry, caps, vertNode: Int32Array.from(vn), nodes }
}

// ---------------------------------------------------------------- foliage

export function foliageGeometry (kind: FoliageKind): BufferGeometry {
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const idx: number[] = []
  if (kind === 'needle' || kind === 'scale') {
    // Three cards crossed about the shoot, shaded as if they were a dome.
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI / 3
      const cx = Math.cos(a); const cz = Math.sin(a)
      const base = pos.length / 3
      for (const [x, y] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]] as const) {
        const lean = y * 0.0
        pos.push(x * cx, y, x * cz + lean)
        const n = new Vector3(x * cx * 1.6, 0.55 + y * 0.5, x * cz * 1.6).normalize()
        nor.push(n.x, n.y, n.z)
        uv.push(x + 0.5, y)
      }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
  } else if (kind === 'hang') {
    // A card that hangs: its texture is drawn from the top edge downward.
    const xs = [-0.5, 0, 0.5]; const ys = [0, 0.5, 1]
    for (const y of ys) {
      for (const x of xs) {
        pos.push(x, y, Math.abs(x) * 0.2 + 0.1 * y * y)
        const n = new Vector3(-Math.sign(x) * 0.3, -0.1, 1).normalize()
        nor.push(n.x, n.y, n.z)
        uv.push(x + 0.5, 1 - y)
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = j * 3 + i
        idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
      }
    }
  } else if (kind === 'blossom') {
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      pos.push(x, y, 0); nor.push(x * 0.4, y * 0.4, 1); uv.push(x + 0.5, y + 0.5)
    }
    idx.push(0, 1, 2, 1, 3, 2)
  } else {
    // A leaf folded along its midrib and drooping toward the tip.
    const xs = [-0.5, 0, 0.5]; const ys = [0, 0.5, 1]
    for (const y of ys) {
      for (const x of xs) {
        pos.push(x, y, Math.abs(x) * 0.28 - 0.16 * y * y)
        const n = new Vector3(-Math.sign(x) * 0.3, 0.2 * y, 1).normalize()
        nor.push(n.x, n.y, n.z)
        uv.push(x + 0.5, y)
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = j * 3 + i
        idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

const SICK = new Color('#a08a48')
const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const P = new Vector3()
const M = new Matrix4(); const C = new Color(); const C0 = new Color(); const C1 = new Color()

/** How many cards a set of nodes needs. */
export function foliageCount (nodes: TNode[], look: FoliageLook): number {
  if (look.kind === 'none') { return 0 }
  let c = 0
  for (const n of nodes) { if (n.leafy) { c += look.perNode } }
  return c
}

/**
 * Write one card per leaf into an instanced mesh. Placement is seeded by the
 * node, so a leaf stays put when the tree is rebuilt and when its branch is
 * cut off and becomes a separate object. Returns the instance -> node map.
 */
export function layoutFoliage (mesh: InstancedMesh, nodes: TNode[], look: FoliageLook, origin: Vector3, health: number): Int32Array {
  const map: number[] = []
  if (look.kind === 'none') { mesh.count = 0; return Int32Array.from(map) }
  C0.set(look.colors[0]); C1.set(look.colors[1])
  let k = 0
  for (const n of nodes) {
    if (!n.leafy) { continue }
    const r = makeRng(n.id * 7919)
    const parent = n.parent ? n.parent.pos : n.pos
    const young = clamp(1 - n.age / 16)
    for (let j = 0; j < look.perNode; j++) {
      if (k >= mesh.instanceMatrix.count) { break }
      const along = look.perNode > 1 ? rand(r, 0, 0.7) : 0
      P.copy(n.pos).lerp(parent, along)
      P.x += rand(r, -1, 1) * 0.008; P.y += rand(r, -1, 1) * 0.008; P.z += rand(r, -1, 1) * 0.008
      let sx = look.size; let sy = look.size
      const grow = 0.55 + 0.45 * clamp(n.age / 10)
      if (look.kind === 'leaf') {
        const yaw = rand(r, 0, Math.PI * 2)
        Y.set(Math.cos(yaw), rand(r, -0.35, 0.25), Math.sin(yaw)).addScaledVector(n.dir, 0.45).normalize()
        Z.set(rand(r, -0.5, 0.5), 1, rand(r, -0.5, 0.5))
        Z.addScaledVector(Y, -Z.dot(Y)).normalize()
        X.copy(Y).cross(Z)
        const s = rand(r, 0.7, 1.15) * grow
        sx *= s; sy *= s
      } else if (look.kind === 'hang') {
        // Hangs from the shoot: the card's own up axis points at the floor.
        Y.set(rand(r, -0.16, 0.16), -1, rand(r, -0.16, 0.16)).normalize()
        const yaw = rand(r, 0, Math.PI * 2)
        X.set(Math.cos(yaw), 0, Math.sin(yaw))
        X.addScaledVector(Y, -X.dot(Y)).normalize()
        Z.copy(X).cross(Y)
        const s = rand(r, 0.7, 1.2) * grow
        sx *= s * 0.62; sy *= s
      } else if (look.kind === 'blossom') {
        Z.set(rand(r, -1, 1), rand(r, -0.3, 1), rand(r, -1, 1)).normalize()
        X.set(rand(r, -1, 1), rand(r, -1, 1), rand(r, -1, 1))
        X.addScaledVector(Z, -X.dot(Z)).normalize()
        Y.copy(Z).cross(X)
        P.x += rand(r, -1, 1) * 0.016; P.y += rand(r, -1, 1) * 0.016; P.z += rand(r, -1, 1) * 0.016
        const s = rand(r, 0.75, 1.1)
        sx *= s; sy *= s
      } else {
        const up = look.kind === 'needle' ? 0.85 : 0.95
        const jit = look.kind === 'needle' ? 0.3 : 0.5
        Y.set(rand(r, -1, 1) * jit, up, rand(r, -1, 1) * jit).addScaledVector(n.dir, 0.5).normalize()
        const yaw = rand(r, 0, Math.PI * 2)
        X.set(Math.cos(yaw), 0, Math.sin(yaw))
        X.addScaledVector(Y, -X.dot(Y)).normalize()
        Z.copy(X).cross(Y)
        const s = rand(r, 0.8, 1.15) * grow
        sy *= s; sx *= s * (look.kind === 'needle' ? 0.95 : 1.05)
      }
      M.set(
        X.x * sx, Y.x * sy, Z.x * sx, P.x - origin.x,
        X.y * sx, Y.y * sy, Z.y * sx, P.y - origin.y,
        X.z * sx, Y.z * sy, Z.z * sx, P.z - origin.z,
        0, 0, 0, 1
      )
      mesh.setMatrixAt(k, M)
      C.copy(C0).lerp(C1, clamp(r() * 0.8 + young * 0.6))
      C.multiplyScalar((0.6 + 0.4 * n.light) * rand(r, 0.9, 1.08))
      if (health < 1) { C.lerp(SICK, (1 - health) * 0.75) }
      mesh.setColorAt(k, C)
      map.push(n.index)
      k++
    }
  }
  mesh.count = k
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) { mesh.instanceColor.needsUpdate = true }
  return Int32Array.from(map)
}
