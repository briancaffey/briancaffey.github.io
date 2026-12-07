// The tree as a skeleton of nodes. Three models work together:
//
// 1. Design. A styled trunk line (formal, slanting, cascade...) with primary
//    branches placed by bonsai convention: the first about a third of the way
//    up, then spiralling by the golden angle and pulled to the outside of
//    each bend, shortening toward the apex so the outline is a triangle.
// 2. Growth. Every day each bud measures its light in a voxel shadow grid
//    (Palubicki et al. 2009); light flows down to the root and comes back up
//    as vigour, split at each fork with a bias to the leading shoot
//    (Borchert-Honda). The total is capped by what the pot can support, so
//    the tree fills out and then plateaus until it is pruned.
// 3. Girth. Radii follow the pipe model (da Vinci's rule): the cross-section
//    of a limb is the sum of what it carries. Wood never gets thinner, so a
//    trunk remembers every branch it once fed.

import { Vector3, Quaternion } from 'three'
import { makeRng, rand, randInt, clamp, lerp, smooth, noise3, type Rng } from './rng'
import { SPECIES, STYLES, type Species, type Style, type SpeciesId, type StyleId } from './species'

let NEXT_ID = 1
const UP = new Vector3(0, 1, 0)
const rad = (d: number) => d * Math.PI / 180

export class TNode {
  id = NEXT_ID++
  parent: TNode | null
  /** children[0] continues this limb; the rest are side branches. */
  children: TNode[] = []
  pos: Vector3
  /** Direction of the segment that arrives at this node. */
  dir: Vector3
  radius = 0.003
  rt = 0.003
  order: number
  /** Position along the original trunk, 0 at the soil and 1 at the apex. */
  trunkT = 1
  age = 0
  leafy = false
  cut = false
  dead = false
  deadAge = 0
  budTimer = 0
  /** Internodes added in the current flush, and the day growth may resume. */
  flush = 0
  rest = 0
  energy = 0
  light = 1
  q = 0
  vigor = 0
  depthToTip = 0
  leafyBelow = 0
  index = 0
  /** How many young internodes in a row end at this node: 0 for old wood. */
  ext = 0
  /** Wrapped in training wire. */
  wired = false
  /** Girth of this trunk against the tree's main trunk. */
  gs = 1

  constructor (parent: TNode | null, pos: Vector3, dir: Vector3, order: number) {
    this.parent = parent
    this.pos = pos
    this.dir = dir
    this.order = order
    if (parent) { parent.children.push(this) }
  }
}

const dirFrom = (heading: number, pitch: number) =>
  new Vector3(Math.cos(pitch) * Math.cos(heading), Math.sin(pitch), Math.cos(pitch) * Math.sin(heading))

/** Preorder list of a subtree: parents always come before their children. */
export function subtree (root: TNode): TNode[] {
  const out: TNode[] = []
  const stack = [root]
  while (stack.length) {
    const n = stack.pop() as TNode
    out.push(n)
    for (let i = n.children.length - 1; i >= 0; i--) { stack.push(n.children[i] as TNode) }
  }
  return out
}

export class Tree {
  species: Species
  style: Style
  seed: number
  rng: Rng
  root: TNode
  nodes: TNode[] = []
  /** Number of leafy nodes the pot can support. */
  capacity = 1
  leafyCount = 0
  height = 1
  girth = 0.06
  day = 0

  constructor (speciesId: SpeciesId, styleId: StyleId, seed: number, saved?: TreeData) {
    this.style = STYLES[styleId]
    this.seed = seed
    this.rng = makeRng(seed)
    // No two trees of a species are alike: each has its own habit, some
    // stiff and some wandering, some open and some tight.
    const g = makeRng(seed ^ 0x51ed27)
    const base = SPECIES[speciesId]
    this.species = {
      ...base,
      wander: base.wander * rand(g, 0.55, 1.9),
      spread: base.spread * rand(g, 0.8, 1.25),
      subRatio: Math.min(0.78, base.subRatio * rand(g, 0.9, 1.1)),
      tipUp: base.tipUp + rand(g, -10, 10),
      pitchLow: base.pitchLow + rand(g, -9, 9),
      pitchHigh: base.pitchHigh + rand(g, -9, 9)
    }
    this.root = new TNode(null, new Vector3(0, 0, 0), UP.clone(), 0)
    this.root.trunkT = 0
    if (saved && this.restore(saved)) { return }
    this.generate()
  }

  // ------------------------------------------------------------ saving

  /** The whole skeleton as numbers, parents before children. */
  toData (): TreeData {
    this.reindex()
    const f = new Float32Array(this.nodes.length * STRIDE)
    this.nodes.forEach((n, i) => {
      const o = i * STRIDE
      f[o] = n.parent ? n.parent.index : -1
      f[o + 1] = n.pos.x; f[o + 2] = n.pos.y; f[o + 3] = n.pos.z
      f[o + 4] = n.radius; f[o + 5] = n.trunkT
      f[o + 6] = n.age; f[o + 7] = n.rest - this.day
      f[o + 8] = n.order + (n.leafy ? 16 : 0) + (n.cut ? 32 : 0) + (n.dead ? 64 : 0) + Math.min(7, n.flush) * 128 + (n.wired ? 1024 : 0)
      f[o + 9] = n.dead ? n.deadAge : n.budTimer
      f[o + 10] = n.gs
    })
    return { n: this.nodes.length, capacity: this.capacity, height: this.height, girth: this.girth, day: this.day, nodes: encode(f) }
  }

  private restore (d: TreeData): boolean {
    try {
      const f = decode(d.nodes)
      // Trees saved before trunks had their own girth have one number fewer per node.
      const stride = f.length === d.n * 10 ? 10 : STRIDE
      if (f.length !== d.n * stride || d.n < 2) { return false }
      const made: TNode[] = []
      for (let i = 0; i < d.n; i++) {
        const o = i * stride
        const pi = f[o] as number
        const parent = pi >= 0 ? made[pi] as TNode : null
        if (pi >= i) { return false }
        const pos = new Vector3(f[o + 1], f[o + 2], f[o + 3])
        const flags = Math.round(f[o + 8] as number)
        const dir = parent ? pos.clone().sub(parent.pos) : UP.clone()
        if (dir.lengthSq() < 1e-12) { dir.copy(parent ? parent.dir : UP) }
        const n = i === 0 ? this.root : new TNode(parent, pos, dir.normalize(), flags & 15)
        n.radius = n.rt = f[o + 4] as number
        n.trunkT = f[o + 5] as number
        n.age = f[o + 6] as number
        n.rest = d.day + (f[o + 7] as number)
        n.leafy = !!(flags & 16); n.cut = !!(flags & 32); n.dead = !!(flags & 64)
        n.flush = (flags >> 7) & 7
        n.wired = !!(flags & 1024)
        if (n.dead) { n.deadAge = f[o + 9] as number } else { n.budTimer = f[o + 9] as number }
        if (stride > 10) { n.gs = f[o + 10] as number }
        made.push(n)
      }
      const first = this.root.children[0]
      if (first) { this.root.dir.copy(first.dir) }
      this.capacity = d.capacity; this.height = d.height; this.girth = d.girth; this.day = d.day
      this.rng = makeRng(this.seed + d.day * 7919)
      this.reindex()
      return true
    } catch {
      this.root = new TNode(null, new Vector3(0, 0, 0), UP.clone(), 0)
      this.root.trunkT = 0
      return false
    }
  }

  // ------------------------------------------------------------ design

  private generate () {
    const r = this.rng
    const sp = this.species
    const st = this.style
    const H = rand(r, st.length[0], st.length[1])
    this.height = H
    this.girth = rand(r, st.girth[0], st.girth[1])
    const count = st.trunks ? randInt(r, st.trunks[0], st.trunks[1]) : 1
    const TAU = Math.PI * 2

    if (count === 1) {
      this.growTrunk(this.root, H, 1, null)
    } else if (st.forest) {
      // A grove: separate trunks joined under the soil, the tallest a little
      // off-centre and the rest shorter toward the edges.
      const spots: Array<[number, number]> = []
      for (let i = 0; i < count; i++) {
        let x = 0; let z = 0
        for (let tries = 0; tries < 30; tries++) {
          x = i === 0 ? rand(r, -0.12, -0.04) : rand(r, -0.4, 0.4)
          z = rand(r, -0.14, 0.14)
          if (spots.every(([px, pz]) => Math.hypot(px - x, pz - z) > 0.11)) { break }
        }
        spots.push([x, z])
        const far = Math.min(1, Math.abs(x + 0.08) / 0.4)
        const h = i === 0 ? H : H * lerp(0.86, 0.46, far) * rand(r, 0.9, 1.08)
        const foot = new TNode(this.root, new Vector3(x, -0.03, z), new Vector3(x, 0.2, z).normalize(), 0)
        foot.trunkT = 0; foot.gs = 0.6
        const lean = new Vector3(x + 0.08, 0, z).multiplyScalar(0.35)
        this.growTrunk(foot, h, i === 0 ? 1 : lerp(0.9, 0.6, far), lean)
      }
    } else {
      // Several trunks from one base. The first is the elder; the others
      // leave low down and lean away from it.
      const main = this.growTrunk(this.root, H, 1, null)
      const az0 = rand(r, 0, TAU)
      for (let i = 1; i < count; i++) {
        const az = az0 + (i / (count - 1 || 1)) * TAU * (count === 2 ? 0 : 1) + rand(r, -0.3, 0.3)
        const lean = new Vector3(Math.cos(az), 0, Math.sin(az)).multiplyScalar(count === 2 ? 0.42 : rand(r, 0.4, 0.62))
        const share = count === 2 ? rand(r, 0.58, 0.7) : rand(r, 0.5, 0.86)
        this.growTrunk(main[1] as TNode, H * share, share * 0.92, lean)
      }
    }

    this.reindex()
    for (const n of this.nodes) {
      n.leafy = n.depthToTip <= sp.foliageDepth && (n.order > 0 || n.children.length === 0)
      n.age = 400
      // Stagger the buds so the tree does not push everywhere at once.
      n.rest = Math.floor(rand(r, 0, 40))
    }
    this.reindex()
    this.capacity = Math.round(this.leafyCount * 1.3) + 10
    this.updateRadii(true)
  }

  /**
   * One trunk and its branches, rising from `start`. `gs` scales its girth
   * against the tree's main trunk; `lean` pushes it sideways.
   */
  private growTrunk (start: TNode, H: number, gs: number, lean: Vector3 | null): TNode[] {
    const r = this.rng
    const sp = this.species
    const st = this.style
    const line = st.trunks ? (st.forest ? 'chokkan' : 'moyogi') : st.weeping || st.rock ? 'moyogi' : st.id
    const soft = st.trunks ? 0.5 : 1

    const h0 = rand(r, 0, Math.PI * 2)
    const u = new Vector3(Math.cos(h0), 0, Math.sin(h0))
    const v = new Vector3(-Math.sin(h0), 0, Math.cos(h0))
    const amp = rand(r, 0.55, 0.95) * soft
    const bends = rand(r, 1.1, 1.9)
    const ph1 = rand(r, 0, Math.PI * 2)
    const ph2 = rand(r, 0, Math.PI * 2)
    const leanBy = rand(r, 0.55, 0.85)
    const TAU = Math.PI * 2
    const ns = r() * 50

    const trunkDir = (t: number): Vector3 => {
      const d = new Vector3()
      switch (line) {
        case 'chokkan':
          d.copy(UP).addScaledVector(u, 0.03 * Math.sin(TAU * t + ph1))
          break
        case 'moyogi': {
          const a = amp * (1 - 0.45 * t)
          d.copy(UP).addScaledVector(u, a * Math.cos(TAU * bends * t + ph1)).addScaledVector(v, a * 0.6 * Math.cos(TAU * bends * 0.83 * t + ph2))
          break
        }
        case 'shakan':
          d.copy(UP).addScaledVector(u, leanBy).addScaledVector(v, 0.16 * Math.sin(TAU * 1.3 * t + ph1))
          break
        case 'fukinagashi':
          d.copy(UP).multiplyScalar(1 - 0.3 * t).addScaledVector(u, 0.35 + 0.75 * t).addScaledVector(v, 0.2 * Math.sin(TAU * 1.2 * t + ph1))
          break
        case 'hankengai': {
          const th = rad(lerp(78, -14, smooth(0.08, 0.72, t)))
          d.addScaledVector(u, Math.cos(th)).addScaledVector(UP, Math.sin(th)).addScaledVector(v, 0.22 * Math.sin(TAU * 1.2 * t + ph1))
          break
        }
        case 'kengai': {
          const th = rad(lerp(72, -78, smooth(0.05, 0.55, t)))
          d.addScaledVector(u, Math.cos(th) + 0.25 * Math.sin(TAU * 2 * t + ph2) * smooth(0.5, 0.7, t)).addScaledVector(UP, Math.sin(th)).addScaledVector(v, 0.3 * Math.sin(TAU * 1.5 * t + ph1))
          break
        }
        case 'bunjingi': {
          const a = amp * 0.55 * (0.6 + 0.4 * t)
          d.copy(UP).addScaledVector(u, 0.14 + a * Math.cos(TAU * bends * t + ph1)).addScaledVector(v, a * 0.5 * Math.cos(TAU * bends * 0.7 * t + ph2))
          break
        }
        default:
          d.copy(UP).addScaledVector(u, 0.02 * Math.sin(TAU * t + ph1))
      }
      // A second trunk leans away from the first and then straightens.
      if (lean) { d.addScaledVector(lean, 1 - 0.75 * t) }
      // A little irregularity so no trunk is a pure sine.
      d.x += 0.07 * noise3(t * 6, 0.5 + ns, 0, this.seed)
      d.z += 0.07 * noise3(t * 6, 9.5 + ns, 0, this.seed)
      return d.normalize()
    }

    const segLen = 0.035
    const nSeg = Math.max(6, Math.round(H / segLen))
    const trunk: TNode[] = [start]
    let prev = start
    for (let i = 1; i <= nSeg; i++) {
      const t = i / nSeg
      const d = trunkDir(t)
      const n = new TNode(prev, prev.pos.clone().addScaledVector(d, segLen), d, 0)
      n.trunkT = t; n.gs = gs
      trunk.push(n)
      prev = n
    }
    if (start === this.root) { this.root.dir.copy((trunk[1] as TNode).dir) }

    const small = Math.pow(H / this.height, 0.8)
    const nB = Math.max(2, Math.round(randInt(r, st.branches[0], st.branches[1]) * (gs < 1 ? small : 1)))
    const az0 = rand(r, 0, TAU)
    if (st.id === 'hokidachi') {
      // Broom: everything divides from the top of a short trunk.
      const top = trunk[nSeg] as TNode
      const reach = H * st.reach
      for (let i = 0; i < nB; i++) {
        const a = az0 + (i / nB) * TAU + rand(r, -0.25, 0.25)
        this.growBranch(top, dirFrom(a, rad(rand(r, 46, 66))), reach * rand(r, 0.8, 1), 1, true)
      }
      this.growBranch(top, dirFrom(az0, rad(84)), reach * 0.95, 1, true)
    } else {
      for (let i = 0; i < nB; i++) {
        const f = nB > 1 ? i / (nB - 1) : 0
        const t = st.first + (0.95 - st.first) * Math.pow(f, 0.9)
        const idx = clamp(Math.round(t * nSeg), 2, nSeg - 1)
        const node = trunk[idx] as TNode
        const az = az0 + i * 2.39996 + rand(r, -0.35, 0.35)
        const a = new Vector3(Math.cos(az), 0, Math.sin(az))
        // Branches belong on the outside of a bend.
        const c = (trunk[Math.min(nSeg, idx + 3)] as TNode).dir.clone().sub((trunk[Math.max(1, idx - 3)] as TNode).dir)
        c.y = 0
        if (c.length() > 0.06) { a.addScaledVector(c.normalize(), -1.1).normalize() }
        // In a group, branches grow away from the other trunks.
        if (lean && lean.lengthSq() > 1e-4) { a.addScaledVector(lean.clone().normalize(), 0.9).normalize() }
        if (st.id === 'fukinagashi') { a.multiplyScalar(0.35).add(u).normalize() }
        if (st.id === 'shakan' && i === 0) { a.copy(u).multiplyScalar(-1).addScaledVector(v, rand(r, -0.3, 0.3)).normalize() }
        let pitch = lerp(sp.pitchLow, sp.pitchHigh, Math.pow(f, 1.5)) + rand(r, -6, 6)
        if (st.id === 'kengai' || st.id === 'hankengai') { pitch += 16 }
        if (st.weeping) { pitch = rand(r, 24, 44) }
        const d = a.multiplyScalar(Math.cos(rad(pitch))).addScaledVector(UP, Math.sin(rad(pitch)))
        const along = d.dot(node.dir)
        if (along > 0.6) { d.addScaledVector(node.dir, -(along - 0.6)) }
        d.normalize()
        const L = H * st.reach * (0.16 + 0.84 * Math.pow(1 - f, 0.8)) * rand(r, 0.85, 1.1)
        this.growBranch(node, d, L, 1, false)
      }
      // The apex: a few short twigs so the crown closes in a dome.
      const top = trunk[nSeg] as TNode
      for (let i = 0; i < 3; i++) {
        const a = az0 + i * 2.1
        this.growBranch(trunk[nSeg - 1 - i] as TNode, dirFrom(a, rad(rand(r, 30, 60))), H * st.reach * 0.2, 2, false)
      }
      top.leafy = true
    }
    return trunk
  }

  private growBranch (start: TNode, dir0: Vector3, length: number, order: number, round: boolean) {
    const r = this.rng
    const sp = this.species
    const seg = sp.seg[Math.min(order, 3) - 1] as number
    const n = Math.max(2, Math.round(length / seg))
    let heading = Math.atan2(dir0.z, dir0.x)
    const pitch0 = Math.asin(clamp(dir0.y, -1, 1))
    const weeping = !!this.style.weeping
    const pitchEnd = weeping ? rad(order === 1 ? -58 : -82) : pitch0 + rad(sp.tipUp) * (order === 1 ? 1 : 0.5)
    const ns = r() * 1000
    const firstK = order === 1 ? Math.max(2, Math.round(n * 0.22)) : 1
    let side = r() < 0.5 ? 1 : -1
    let prev = start
    const pending: Array<[TNode, number, number, number]> = []
    for (let k = 1; k <= n; k++) {
      const s = k / n
      heading += noise3(s * 3.1, ns, 0) * sp.wander * 0.34
      const pitch = lerp(pitch0, pitchEnd, weeping ? smooth(0.1, 0.85, s) : s * s) + noise3(s * 4.3, ns, 7) * 0.14 * sp.wander
      const d = dirFrom(heading, pitch)
      const node = new TNode(prev, prev.pos.clone().addScaledVector(d, seg * (k === n ? rand(r, 0.5, 1) : 1)), d, order)
      if (order < (round ? Math.min(sp.maxOrder, 3) : sp.maxOrder) && k >= firstK && (k - firstK) % (round && order > 1 ? 2 : sp.every) === 0 && k < n) {
        const subLen = length * (1 - s) * sp.subRatio * rand(r, 0.8, 1.15) + seg
        const h2 = heading + side * rad(sp.spread) * rand(r, 0.8, 1.2)
        // Pads are flat: side branches rise a little, never hang. A broom
        // divides in every direction instead.
        const p2 = weeping ? pitch - rad(rand(r, 10, 34)) : pitch + rad(round ? rand(r, -18, 22) : rand(r, 2, 14))
        pending.push([node, h2, p2, subLen])
        side = -side
      }
      prev = node
    }
    for (const [node, h2, p2, len] of pending) { this.growBranch(node, dirFrom(h2, p2), len, order + 1, round) }
  }

  // ------------------------------------------------------------ bookkeeping

  reindex () {
    this.nodes = subtree(this.root)
    let leafy = 0
    for (let i = 0; i < this.nodes.length; i++) { (this.nodes[i] as TNode).index = i }
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i] as TNode
      if (n.dead) { n.leafy = false }
      let d = n.children.length ? 99 : 0
      let lb = n.leafy ? 1 : 0
      for (const c of n.children) {
        if (!c.dead) { d = Math.min(d, c.depthToTip + 1) }
        lb += c.leafyBelow
      }
      n.depthToTip = d === 99 ? 0 : d
      n.leafyBelow = lb
      if (n.leafy) { leafy++ }
    }
    this.leafyCount = leafy
    // Young wood, counted outward from where it left the old.
    for (const n of this.nodes) {
      n.ext = n.parent && n.age < YOUNG && !n.dead ? (n.parent.age < YOUNG ? n.parent.ext + 1 : 1) : 0
    }
  }

  /** Pipe-model radii, bottom up; then limits applied top down. */
  updateRadii (init: boolean) {
    const sp = this.species
    const e = sp.pipe
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i] as TNode
      if (!n.children.length) { n.rt = n.cut ? n.radius : sp.twig; continue }
      let sum = 0
      for (const c of n.children) { sum += Math.pow(c.rt, e) }
      n.rt = Math.pow(sum, 1 / e) + 0.00012
    }
    for (const n of this.nodes) {
      if (n.order === 0) {
        // The trunk is older than anything on it: give it a designed taper
        // as a floor under whatever the pipe model asks for.
        // and a ceiling over it, so a heavy crown cannot swell it into a post.
        const girth = this.girth * n.gs
        const taper = girth * (0.1 + 0.9 * Math.pow(1 - n.trunkT, 1.45))
        n.rt = Math.max(Math.min(n.rt, girth * 1.1, taper * 1.9 + 0.006), taper, sp.twig)
      }
      const p = n.parent
      if (p) { n.rt = Math.min(n.rt, p.children[0] === n ? p.rt : p.rt * 0.6) }
      if (n.dead) { continue }
      n.radius = init ? n.rt : Math.max(n.radius, lerp(n.radius, n.rt, 0.12))
    }
  }

  // ------------------------------------------------------------ growth

  /** Voxel shadow propagation: every leafy node shades a pyramid below it. */
  private computeLight () {
    const cell = 0.07
    const min = new Vector3(Infinity, Infinity, Infinity)
    const max = new Vector3(-Infinity, -Infinity, -Infinity)
    for (const n of this.nodes) { min.min(n.pos); max.max(n.pos) }
    const depth = 5
    min.addScalar(-cell * (depth + 1)); max.addScalar(cell * (depth + 1))
    const nx = Math.ceil((max.x - min.x) / cell) + 1
    const ny = Math.ceil((max.y - min.y) / cell) + 1
    const nz = Math.ceil((max.z - min.z) / cell) + 1
    const grid = new Float32Array(nx * ny * nz)
    const at = (p: Vector3) => [Math.floor((p.x - min.x) / cell), Math.floor((p.y - min.y) / cell), Math.floor((p.z - min.z) / cell)] as const
    for (const n of this.nodes) {
      if (!n.leafy) { continue }
      const [ci, cj, ck] = at(n.pos)
      for (let q = 0; q < depth; q++) {
        const j = cj - q
        if (j < 0) { break }
        const s = q === 0 ? 0.045 : 0.15 * Math.pow(0.72, q)
        for (let dz = -q; dz <= q; dz++) {
          for (let dx = -q; dx <= q; dx++) {
            const i = ci + dx; const k = ck + dz
            if (i < 0 || k < 0 || i >= nx || k >= nz) { continue }
            grid[(k * ny + j) * nx + i]! += s
          }
        }
      }
    }
    for (const n of this.nodes) {
      const [i, j, k] = at(n.pos)
      n.light = clamp(1.05 - (grid[(k * ny + j) * nx + i] as number))
    }
  }

  private liveChildren (n: TNode) {
    let c = 0
    for (const ch of n.children) { if (!ch.dead) { c++ } }
    return c
  }

  /** A place new growth can come from. */
  private growthPoint (n: TNode): boolean {
    if (n.dead || this.liveChildren(n) > 0) { return false }
    if (n.cut) { return n.leafy || (!this.species.conifer && n.budTimer <= 0) }
    return n.children.length === 0 || n.leafy
  }

  /**
   * Advance one day. `g` is the vigour the care conditions allow (0..1.2).
   * Returns true when the skeleton changed and the mesh needs rebuilding.
   */
  growDay (g: number): boolean {
    const sp = this.species
    const r = this.rng
    this.day++
    this.reindex()
    this.computeLight()
    let changed = false

    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i] as TNode
      n.age++
      if (n.dead) { n.deadAge++ }
      if (n.cut && n.budTimer > 0) { n.budTimer -= g }
      let q = this.growthPoint(n) ? n.light : 0
      for (const c of n.children) { q += c.q }
      n.q = q
    }

    const fill = this.leafyCount / this.capacity
    const alpha = g * clamp(1 - fill) * 1.6
    this.root.vigor = alpha * this.root.q
    for (const n of this.nodes) {
      if (!n.children.length) { continue }
      let total = 0
      for (let c = 0; c < n.children.length; c++) {
        total += (c === 0 ? sp.apical : 1 - sp.apical) * (n.children[c] as TNode).q
      }
      for (let c = 0; c < n.children.length; c++) {
        const ch = n.children[c] as TNode
        ch.vigor = total > 0 ? n.vigor * (c === 0 ? sp.apical : 1 - sp.apical) * ch.q / total : 0
      }
    }

    const droop = (sp.droop ?? 0) * 0.55 + (this.style.weeping ? 0.22 : 0)
    const shoot = (from: TNode, v: number, order: number, fan: number) => {
      // New shoots head for the light: up and out, a little unruly.
      const d = from.dir.clone()
      if (droop > 0) { d.y -= droop } else if (d.y < 0.7) { d.y += 0.13 }
      d.x += rand(r, -1, 1) * (0.14 + fan)
      d.z += rand(r, -1, 1) * (0.14 + fan)
      d.y += rand(r, -0.3, 1) * fan * 0.6
      d.normalize()
      const c = new TNode(from, from.pos.clone().addScaledVector(d, 0.004 + sp.growth * v), d, order)
      c.leafy = true
      c.radius = sp.twig * 0.8
      return c
    }

    for (const n of this.nodes.slice()) {
      if (!this.growthPoint(n) || n === this.root || n.rest > this.day) { continue }
      const v = Math.min(n.vigor, 2.2)
      if (v < 0.12) { continue }
      const ext = sp.growth * v
      const tip = n.children.length === 0 && !n.cut
      if (tip) {
        const internode = sp.seg[Math.min(Math.max(n.order, 1), 3) - 1] as number
        const len = n.pos.distanceTo((n.parent as TNode).pos)
        if (len < internode) {
          n.pos.addScaledVector(n.dir, Math.min(ext, internode - len + 1e-4))
        } else {
          // Growth comes in flushes: a few internodes, then the shoot
          // hardens off and waits.
          const c = shoot(n, v, n.order, 0)
          c.flush = n.flush + 1
          if (c.flush >= sp.flush) { c.flush = 0; c.rest = this.day + Math.floor(rand(r, 45, 80)) }
          if (r() < sp.fork * clamp(v)) { shoot(n, v * 0.6, n.order + 1, 0.55).rest = this.day + Math.floor(rand(r, 5, 30)) }
        }
        changed = true
      } else {
        // A cut end or a leafy spur: gather strength, then break bud.
        n.energy += ext
        if (n.energy > 0.018) {
          n.energy = 0
          shoot(n, v, n.order + (n.cut ? 0 : 1), 0.45)
          if (n.cut && !sp.conifer && r() < 0.7) { shoot(n, v * 0.8, n.order + 1, 0.6) }
          changed = true
        }
      }
    }

    this.reindex()
    for (const n of this.nodes) {
      if (n.leafy && n.depthToTip > sp.foliageDepth && !n.cut) { n.leafy = false; changed = true }
    }
    this.reindex()
    this.updateRadii(false)
    return changed
  }

  // ------------------------------------------------------------ pruning

  /**
   * Cut the segment that arrives at `node`, a fraction `t` of the way along
   * it from the parent. Returns the root of the piece that comes away.
   */
  /**
   * Strip the bark from a branch to make deadwood (jin): everything from
   * `node` outward dies, drops its foliage and will bleach to silver.
   * Returns how many leafy nodes were lost.
   */
  strip (node: TNode): number {
    let lost = 0
    for (const n of subtree(node)) {
      if (n.leafy) { lost++ }
      n.dead = true; n.leafy = false; n.deadAge = 30; n.wired = false
    }
    this.reindex()
    return lost
  }

  /**
   * Bend a limb: turn everything from `node` outward about the point where
   * it joins its parent. `q` is the turn, in the tree's own space. The limb
   * is marked as wired, since wire is what holds a bend.
   */
  bend (node: TNode, q: Quaternion) {
    // A wired limb curves; it does not hinge. The turn is shared out over
    // the first few joints of the run, each taking an equal part of it.
    const chain: TNode[] = []
    for (let n: TNode | undefined = node; n && chain.length < 5; n = n.children[0]) { chain.push(n) }
    const part = new Quaternion().slerp(q, 1 / chain.length)
    for (const c of chain) {
      const pivot = (c.parent as TNode).pos
      for (const n of subtree(c)) {
        n.pos.sub(pivot).applyQuaternion(part).add(pivot)
        n.dir.applyQuaternion(part).normalize()
      }
    }
    this.wire(node, true)
  }
  wire (node: TNode, on: boolean) {
    let n: TNode | undefined = node
    for (let k = 0; n && k < 40; k++) { n.wired = on; n = n.children[0] }
  }

  cutAt (node: TNode, t: number): { piece: TNode, undo: () => boolean } | null {
    const p = node.parent
    if (!p) { return null }
    const idx = p.children.indexOf(node)
    if (idx < 0) { return null }
    const isMain = idx === 0 && !p.cut
    const before = { children: p.children.slice(), cut: p.cut, budTimer: p.budTimer }
    const piece = new TNode(null, new Vector3(), node.dir.clone(), node.order)
    piece.cut = true
    let stub: TNode | null = null
    if (t < 0.2 && p.parent) {
      // Flush with the fork: nothing is left of this limb.
      p.children.splice(idx, 1)
      piece.pos.copy(p.pos)
      piece.radius = Math.min(node.radius * 1.05, p.radius)
      if (!p.children.length) { p.cut = true; p.budTimer = rand(this.rng, 4, 9) }
    } else {
      stub = new TNode(null, p.pos.clone().lerp(node.pos, t), node.dir.clone(), node.order)
      stub.parent = p
      stub.cut = true
      stub.trunkT = node.trunkT
      stub.age = node.age
      stub.budTimer = rand(this.rng, 4, 9)
      stub.radius = isMain ? lerp(p.radius, node.radius, t) : node.radius
      p.children[idx] = stub
      piece.pos.copy(stub.pos)
      piece.radius = stub.radius
    }
    node.parent = piece
    piece.children.push(node)
    this.reindex()
    const killed: TNode[] = []
    if (this.species.conifer) {
      // Conifers do not bud from bare wood. Whatever is left without
      // foliage beyond it dies back and silvers into deadwood (jin).
      for (const n of this.nodes) {
        if (n.cut && !n.dead && n.leafyBelow === 0) {
          let m: TNode | null = n
          while (m && m.parent && m.leafyBelow === 0) {
            if (!m.dead) { m.dead = true; killed.push(m) }
            m = m.parent
          }
        }
      }
      this.reindex()
    }
    const leafy = killed.map(n => n.leafy)
    const undo = () => {
      // Only while nothing has grown from the wound.
      if (stub ? stub.children.length > 0 || p.children[idx] !== stub : p.children.length !== before.children.length - 1) { return false }
      p.children = before.children
      p.cut = before.cut; p.budTimer = before.budTimer
      node.parent = p
      killed.forEach((n, i) => { n.dead = false; n.deadAge = 0; n.leafy = leafy[i] as boolean })
      this.reindex()
      return true
    }
    return { piece, undo }
  }
}

/** Wood younger than this (in days) still counts as this year's growth. */
export const YOUNG = 240
const STRIDE = 11

export interface TreeData { n: number, capacity: number, height: number, girth: number, day: number, nodes: string }

function encode (f: Float32Array): string {
  const b = new Uint8Array(f.buffer)
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) { s += String.fromCharCode(...b.subarray(i, i + 0x8000)) }
  return btoa(s)
}

function decode (s: string): Float32Array {
  const bin = atob(s)
  const b = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) { b[i] = bin.charCodeAt(i) }
  return new Float32Array(b.buffer)
}
