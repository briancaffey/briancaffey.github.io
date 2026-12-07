// One tree in the collection: its skeleton, its pot, its meshes and its
// state of care. A specimen stands either on the table, where it can be
// worked on, or on the shelf.

import {
  Group, Mesh, BufferGeometry, Vector3, Sphere, PlaneGeometry, Matrix4, TubeGeometry, CatmullRomCurve3, CylinderGeometry,
  MeshStandardMaterial, Quaternion, type Material, type InstancedMesh
} from 'three'
import { SPECIES, STYLES, type SpeciesId, type StyleId, type Season, type FoliageLook } from './species'
import { Tree, subtree, type TNode, type TreeData } from './tree'
import { buildWood, foliageCount, layoutFoliage, type Wood } from './treeMesh'
import { buildPot, type PotSet, type Stone, type Weed } from './pot'
import { growRoots } from './roots'
import { newCare, type Care } from './care'
import { clamp, lerp } from './rng'
import type { TreeAssets } from './assets'

export interface SpecimenData {
  id: number
  species: SpeciesId
  style: StyleId
  seed: number
  yaw: number
  where: 'table' | 'shelf'
  slot: number
  care: Care
  cuts: number
  /** Simulated day the tree joined the collection. */
  born: number
  tree?: TreeData
  stones?: Stone[]
  weeds?: Weed[]
  /** Wired into its pot, so it cannot lean. */
  tied?: boolean
}

const ZERO = new Vector3()
const HILITE = [1.0, 0.45, 0.22] as const
const GUIDE = [0.4, 0.8, 1.0] as const
const UP = new Vector3(0, 1, 0)
const inv = new Matrix4()
const blobGeo = new PlaneGeometry(1, 1)
const rootMat = new MeshStandardMaterial({ color: '#c2a070', roughness: 0.9 })
const wireMat = new MeshStandardMaterial({ color: '#b9825a', roughness: 0.35, metalness: 0.9 })
const q = new Quaternion()

export class Specimen {
  readonly id: number
  readonly speciesId: SpeciesId
  readonly styleId: StyleId
  readonly seed: number
  readonly born: number
  yaw = 0
  where: 'table' | 'shelf'
  slot: number
  care: Care
  cuts = 0
  stones: Stone[]
  weeds: Weed[]
  tied: boolean
  readonly tree: Tree
  readonly pot: PotSet
  /** Stands still; the pot inside it turns. */
  readonly group = new Group()
  private treeGroup = new Group()
  wood!: Wood
  private woodMesh: Mesh
  private capMesh: Mesh
  foliage: InstancedMesh | null = null
  private foliageNode: Int32Array = new Int32Array(0)
  private foliageBase: Float32Array = new Float32Array(0)
  look: FoliageLook
  private hiNode: TNode | null = null
  /** Days of growth owed, and whether the mesh is behind the skeleton. */
  pending = 0
  /** Growth the care conditions allow at the moment. */
  vigour = 0
  stale = false
  drawnHealth = 1
  /** Bounds of the skeleton in tree space. */
  centre = new Vector3()
  radius = 1
  /** How far the weight of the tree sits from the middle of its pot, in pot widths, and which way. */
  lean = 0
  private leanDir = new Vector3(1, 0, 0)
  private tilt = 0
  private move: { from: Vector3, to: Vector3, ctrl: Vector3, t: number, wait: number } | null = null
  private wires: Mesh[] = []
  private rootMesh: Mesh | null = null
  private clasp: Mesh[] = []
  private coils: Mesh[] = []
  glass = false
  private assets: TreeAssets

  constructor (assets: TreeAssets, d: SpecimenData, season: Season, blob: Material) {
    this.assets = assets
    this.id = d.id; this.speciesId = d.species; this.styleId = d.style; this.seed = d.seed
    this.born = d.born; this.yaw = d.yaw; this.where = d.where; this.slot = d.slot
    this.care = { ...newCare(), ...d.care }
    this.cuts = d.cuts
    this.tree = new Tree(d.species, d.style, d.seed, d.tree)
    this.pot = buildPot(STYLES[d.style], SPECIES[d.species].conifer, d.seed)
    this.look = SPECIES[d.species].foliage[season]
    this.stones = d.stones ?? this.pot.firstStones()
    this.weeds = d.weeds ?? []
    // Trees that hang out over the rim are wired in from the day they are potted.
    this.tied = d.tied ?? ['kengai', 'hankengai', 'fukinagashi', 'shakan'].includes(d.style)

    const bark = assets.bark(d.species)
    this.woodMesh = new Mesh(new BufferGeometry(), bark)
    this.capMesh = new Mesh(new BufferGeometry(), assets.capMat)
    for (const m of [this.woodMesh, this.capMesh]) { m.castShadow = true; m.receiveShadow = true; m.userData.info = 'species:' + d.species }
    this.treeGroup.add(this.woodMesh, this.capMesh)
    this.treeGroup.position.set(0, this.pot.baseY - 0.004, 0)
    this.pot.turn.add(this.treeGroup)
    this.pot.turn.rotation.y = this.yaw
    this.group.add(this.pot.group)

    // Roots running down the rock to the soil.
    for (const path of this.pot.rootPaths) {
      const girth = this.tree.girth * (0.2 + 0.12 * ((path[3] as Vector3).x * 7 % 1 + 1) % 1)
      const m = new Mesh(new TubeGeometry(new CatmullRomCurve3(path), 22, Math.max(0.006, girth), 6), bark)
      m.castShadow = true; m.receiveShadow = true
      this.pot.turn.add(m)
      this.clasp.push(m)
    }

    // A soft patch of shade under the stand, so it sits on the table.
    const shade = new Mesh(blobGeo, blob)
    shade.rotation.x = -Math.PI / 2
    shade.scale.set(this.pot.stand.hx * 2 + 0.5, this.pot.stand.hz * 2 + 0.5, 1)
    shade.position.y = 0.003
    shade.renderOrder = 1
    this.group.add(shade)

    this.pot.setMoisture(this.care.moisture)
    this.pot.setCakes(this.care.cakes)
    this.pot.setStones(this.stones)
    this.pot.setWeeds(this.weeds)
    this.rebuild(false)
    this.setTied(this.tied)
  }

  get species () { return SPECIES[this.speciesId] }
  get style () { return STYLES[this.styleId] }
  get fill () { return this.tree.leafyCount / this.tree.capacity }
  get moving () { return !!this.move }
  /** The tree leans in its pot and wants wiring in. */
  get loose () { return !this.tied && this.lean > 0.55 }

  // ------------------------------------------------------------ placing

  /**
   * Stand the tree at `pos`. When animated it is carried along a shallow
   * curve; `side` bows the curve left or right of the straight line, so two
   * trees changing places pass each other instead of through each other.
   */
  place (pos: Vector3, animate: boolean, side = 0, lift = 0, wait = 0) {
    if (!animate || this.group.position.distanceToSquared(pos) < 1e-6) {
      this.move = null
      this.group.position.copy(pos)
      this.group.updateMatrixWorld(true)
      return
    }
    const from = this.group.position.clone()
    const ctrl = from.clone().add(pos).multiplyScalar(0.5)
    const along = pos.clone().sub(from).setY(0)
    const len = along.length()
    if (len > 1e-4) { ctrl.addScaledVector(new Vector3(-along.z, 0, along.x).normalize(), side * Math.min(1.5, 0.5 + len * 0.3)) }
    ctrl.y = Math.max(from.y, pos.y) + lift
    this.move = { from, to: pos.clone(), ctrl, t: 0, wait }
  }

  setYaw (yaw: number) {
    this.yaw = yaw
    this.pot.turn.rotation.y = yaw
    this.group.updateMatrixWorld(true)
  }

  /** Advance a move and any settling of the trunk. Returns true while the tree is being carried. */
  update (dt: number): boolean {
    // An unwired tree with its weight far out slowly leans that way.
    const want = this.loose ? Math.min(0.17, (this.lean - 0.55) * 0.5) : 0
    if (Math.abs(want - this.tilt) > 1e-4) {
      this.tilt += (want - this.tilt) * (1 - Math.exp(-dt * 1.2))
      q.setFromAxisAngle(new Vector3(this.leanDir.z, 0, -this.leanDir.x).normalize(), this.tilt)
      this.treeGroup.quaternion.copy(q)
      this.group.updateMatrixWorld(true)
    }
    const m = this.move
    if (!m) { return false }
    if (m.wait > 0) { m.wait -= dt; return true }
    m.t = Math.min(1, m.t + dt / 1.1)
    const e = m.t * m.t * (3 - 2 * m.t)
    // Quadratic curve through the control point.
    const a = (1 - e) * (1 - e); const b = 2 * (1 - e) * e; const c = e * e
    this.group.position.set(
      a * m.from.x + b * m.ctrl.x + c * m.to.x,
      a * m.from.y + b * m.ctrl.y + c * m.to.y,
      a * m.from.z + b * m.ctrl.z + c * m.to.z
    )
    if (m.t >= 1) { this.move = null }
    this.group.updateMatrixWorld(true)
    return true
  }

  // ------------------------------------------------------------ spaces

  /** A world-space ray in the space the skeleton is written in. */
  toLocalRay (o: Vector3, d: Vector3, outO: Vector3, outD: Vector3) {
    inv.copy(this.treeGroup.matrixWorld).invert()
    outO.copy(o).applyMatrix4(inv)
    outD.copy(d).transformDirection(inv)
  }

  toWorld (v: Vector3) { return v.applyMatrix4(this.treeGroup.matrixWorld) }
  dirToWorld (v: Vector3) { return v.transformDirection(this.treeGroup.matrixWorld) }
  /** Middle of the tree in world space, for the camera. */
  mid (out: Vector3) { return out.copy(this.centre).applyMatrix4(this.treeGroup.matrixWorld) }
  /** A point in the pot's own frame, in world space. */
  potToWorld (v: Vector3) { return v.applyMatrix4(this.pot.turn.matrixWorld) }
  worldToPot (v: Vector3) { return v.applyMatrix4(inv.copy(this.pot.turn.matrixWorld).invert()) }

  /** Limbs thick enough for clippings to land on, in world space. */
  limbs (out: Array<{ a: Vector3, b: Vector3, r: number }>) {
    let k = 0
    for (const n of this.wood.nodes) {
      if (n.parent && n.radius > 0.011 && n.pos.y > 0 && k < 110) {
        out.push({ a: this.toWorld(n.parent.pos.clone()), b: this.toWorld(n.pos.clone()), r: (n.radius + n.parent.radius) / 2 })
        k++
      }
    }
  }

  // ------------------------------------------------------------ meshes

  setSeason (season: Season) {
    const look = this.species.foliage[season]
    if (look !== this.look) { this.look = look; this.stale = true }
  }

  rebuild (guide: boolean) {
    this.stale = false
    this.drawnHealth = this.care.health
    this.woodMesh.geometry.dispose(); this.capMesh.geometry.dispose()
    const wood = this.wood = buildWood(this.tree.root, { origin: ZERO, seed: this.tree.seed, flare: !this.style.forest })
    this.woodMesh.geometry = wood.geometry
    this.capMesh.geometry = wood.caps
    wood.caps.computeBoundingSphere()

    // Bounds, for culling and for the camera; and where the weight sits.
    let lo = Infinity; let hi = -Infinity
    let mass = 0; let mx = 0; let mz = 0
    for (const n of wood.nodes) {
      lo = Math.min(lo, n.pos.y); hi = Math.max(hi, n.pos.y)
      if (n.parent && n.pos.y > 0) {
        const m = n.radius * n.radius * n.pos.distanceTo(n.parent.pos) * 3.14 + (n.leafy ? 2.5e-6 : 0)
        mass += m; mx += m * n.pos.x; mz += m * n.pos.z
      }
    }
    this.centre.set(0, (Math.max(lo, -0.5) + hi) / 2, 0)
    let r2 = 0
    for (const n of wood.nodes) { r2 = Math.max(r2, n.pos.distanceToSquared(this.centre)) }
    this.radius = Math.sqrt(r2) + this.look.size + 0.02
    if (mass > 0) {
      mx /= mass; mz /= mass
      this.lean = Math.hypot(mx, mz) / Math.min(this.pot.hx, this.pot.hz)
      if (this.lean > 1e-3) { this.leanDir.set(mx, 0, mz).normalize() }
    }

    const need = foliageCount(wood.nodes, this.look)
    let f = this.foliage
    if (f && f.userData.kind === this.look.kind && f.userData.tex === this.look.texture && need <= f.instanceMatrix.count) {
      this.foliageNode = layoutFoliage(f, wood.nodes, this.look, ZERO, this.care.health)
    } else {
      if (f) { this.treeGroup.remove(f); f.dispose() }
      const made = this.assets.makeFoliage(wood.nodes, this.look, ZERO, this.care.health, 1.5)
      f = this.foliage = made.mesh
      this.foliageNode = made.map
      if (f) { f.userData.info = 'species:' + this.speciesId; this.treeGroup.add(f) }
    }
    if (f) {
      f.boundingSphere = new Sphere(this.centre.clone(), this.radius)
      f.castShadow = this.where === 'table'
    }
    this.woodMesh.castShadow = this.capMesh.castShadow = this.where === 'table'

    // The pruning guide: growth more than two internodes past the old wood.
    if (guide) {
      const tint = wood.geometry.getAttribute('aTint')
      for (let v = 0; v < wood.vertNode.length; v++) {
        if ((wood.nodes[wood.vertNode[v] as number] as TNode).ext > 2) { tint.setZ(v, 1) }
      }
      if (f && f.instanceColor) {
        const arr = f.instanceColor.array as Float32Array
        for (let i = 0; i < f.count; i++) {
          if ((wood.nodes[this.foliageNode[i] as number] as TNode).ext > 2) {
            for (let c = 0; c < 3; c++) { arr[i * 3 + c] = lerp(arr[i * 3 + c] as number, GUIDE[c] as number, 0.45) }
          }
        }
      }
    }
    this.foliageBase = f && f.instanceColor ? Float32Array.from((f.instanceColor.array as Float32Array).subarray(0, f.count * 3)) : new Float32Array(0)
    this.hiNode = null
    this.drawWire()
    if (this.glass) { this.growRoots() }
  }

  /** Copper wire coiled along every limb that has been wired. */
  private drawWire () {
    for (const c of this.coils) { c.removeFromParent(); c.geometry.dispose() }
    this.coils = []
    const N = new Vector3(); const B = new Vector3(); const T = new Vector3()
    for (const n of this.wood.nodes) {
      // Start a coil only where a wired run begins.
      if (!n.wired || !n.parent || (n.parent.wired && n.parent.children[0] === n)) { continue }
      const pts: Vector3[] = []
      let prev: TNode = n.parent; let m: TNode | undefined = n; let turn = 0
      // The gauge follows the limb: about a third of its thickness, as a grower would choose.
      const gauge = Math.min(0.0048, Math.max(0.0021, n.radius * 0.3))
      const pitch = Math.max(0.013, n.radius * 2.4)
      while (m && m.wired && pts.length < 700) {
        const len = prev.pos.distanceTo(m.pos)
        T.copy(m.pos).sub(prev.pos).normalize()
        N.set(0, 1, 0); if (Math.abs(T.y) > 0.9) { N.set(1, 0, 0) }
        N.cross(T).normalize(); B.copy(T).cross(N)
        const steps = Math.max(2, Math.round(len / (pitch / 5)))
        for (let i = 0; i < steps; i++) {
          const f = i / steps
          const r = lerp(prev.radius, m.radius, f) + gauge * 0.9
          turn += len / steps / pitch * Math.PI * 2
          pts.push(prev.pos.clone().lerp(m.pos, f).addScaledVector(N, Math.cos(turn) * r).addScaledVector(B, Math.sin(turn) * r))
        }
        prev = m; m = m.children[0]
      }
      if (pts.length < 4) { continue }
      const coil = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), pts.length * 2, gauge, 6), wireMat)
      coil.castShadow = this.where === 'table'
      coil.userData.info = 'wire'
      this.treeGroup.add(coil)
      this.coils.push(coil)
    }
  }

  /** Bend a limb about its joint by a turn given in the room's space. */
  bend (node: TNode, turn: Quaternion) {
    const r = this.treeGroup.getWorldQuaternion(new Quaternion())
    this.tree.bend(node, r.clone().invert().multiply(turn).multiply(r))
  }

  /** Light up everything that would come away if `node` were cut. */
  highlight (node: TNode | null) {
    if (node === this.hiNode) { return }
    this.hiNode = node
    const wood = this.wood
    const mark = new Uint8Array(wood.nodes.length)
    if (node) { for (const n of subtree(node)) { mark[n.index] = 1 } }
    const tint = wood.geometry.getAttribute('aTint')
    for (let v = 0; v < wood.vertNode.length; v++) { tint.setX(v, mark[wood.vertNode[v] as number] as number) }
    tint.needsUpdate = true
    const f = this.foliage
    if (f && f.instanceColor) {
      const arr = f.instanceColor.array as Float32Array
      for (let i = 0; i < f.count; i++) {
        const on = mark[this.foliageNode[i] as number]
        for (let c = 0; c < 3; c++) {
          const b = this.foliageBase[i * 3 + c] as number
          arr[i * 3 + c] = on ? lerp(b, HILITE[c] as number, 0.55) : b
        }
      }
      f.instanceColor.needsUpdate = true
    }
  }

  /** Share of the tree's foliage that sits beyond `node`. */
  leafShare (node: TNode) { return clamp(node.leafyBelow / Math.max(1, this.tree.leafyCount)) }

  // ------------------------------------------------------------ the pot

  setStones (list: Stone[]) { this.stones = list; this.pot.setStones(list) }
  setWeeds (list: Weed[]) { this.weeds = list; this.pot.setWeeds(list) }

  /** Wire the trunk down to the pot, or cut the wires. */
  setTied (on: boolean) {
    this.tied = on
    for (const w of this.wires) { w.removeFromParent(); w.geometry.dispose() }
    this.wires = []
    if (!on) { return }
    // Two wires over the root base, down to the rim on either side.
    const base = new Vector3(0, this.pot.baseY + 0.05, 0)
    for (const s of [-1, 1]) {
      const perp = new Vector3(this.leanDir.z, 0, -this.leanDir.x).multiplyScalar(s).addScaledVector(this.leanDir, -0.5).normalize()
      const end = new Vector3(perp.x * this.pot.hx * 0.86, this.pot.rimY - 0.006, perp.z * this.pot.hz * 0.86)
      const len = base.distanceTo(end)
      const m = new Mesh(new CylinderGeometry(0.0028, 0.0028, len, 5), wireMat)
      m.position.copy(base).add(end).multiplyScalar(0.5)
      m.quaternion.setFromUnitVectors(UP, end.clone().sub(base).normalize())
      m.castShadow = true
      this.pot.turn.add(m)
      this.wires.push(m)
    }
  }

  /** Make the pot glass and show the roots, or put it back. */
  setGlass (on: boolean) {
    this.glass = on
    this.pot.setGlass(on)
    if (on) { this.growRoots() } else if (this.rootMesh) { this.rootMesh.visible = false }
  }

  private growRoots () {
    const depth = this.pot.soilY - this.pot.standTop - 0.02
    const root = growRoots(this.seed, { hx: this.pot.hx - 0.03, hz: this.pot.hz - 0.03, power: this.pot.power, depth, fill: this.fill }, this.tree.girth)
    const wood = buildWood(root, { origin: ZERO, seed: this.seed, flare: false })
    if (!this.rootMesh) {
      this.rootMesh = new Mesh(wood.geometry, rootMat)
      this.rootMesh.position.y = this.pot.soilY - 0.004
      this.pot.turn.add(this.rootMesh)
    } else {
      this.rootMesh.geometry.dispose()
      this.rootMesh.geometry = wood.geometry
    }
    wood.caps.dispose()
    this.rootMesh.visible = true
  }

  /** Numbers about the tree, for the information panel. */
  measure () {
    let hi = 0; let lo = 0; let wide = 0
    for (const n of this.wood.nodes) { hi = Math.max(hi, n.pos.y); lo = Math.min(lo, n.pos.y); wide = Math.max(wide, Math.hypot(n.pos.x, n.pos.z)) }
    const first = this.tree.root.children[0]
    return {
      // One scene unit is about 40 cm.
      height: (hi - Math.min(0, lo)) * 40,
      spread: wide * 2 * 40,
      girth: (first ? first.radius : this.tree.girth) * 2 * 40,
      nodes: this.wood.nodes.length,
      leaves: this.foliage ? this.foliage.count : 0,
      shoots: this.wood.nodes.filter(n => n.children.length === 0 && !n.cut && !n.dead).length,
      deadwood: this.wood.nodes.filter(n => n.dead).length,
      young: this.wood.nodes.filter(n => n.ext > 2).length
    }
  }

  // ------------------------------------------------------------ saving

  data (): SpecimenData {
    return {
      id: this.id, species: this.speciesId, style: this.styleId, seed: this.seed, yaw: this.yaw,
      where: this.where, slot: this.slot, care: { ...this.care }, cuts: this.cuts, born: this.born, tree: this.tree.toData(),
      stones: this.stones, weeds: this.weeds, tied: this.tied
    }
  }

  dispose () {
    this.group.removeFromParent()
    this.woodMesh.geometry.dispose(); this.capMesh.geometry.dispose()
    this.foliage?.dispose()
    for (const w of this.wires) { w.geometry.dispose() }
    for (const c of this.clasp) { c.geometry.dispose() }
    for (const c of this.coils) { c.geometry.dispose() }
    this.rootMesh?.geometry.dispose()
    this.pot.dispose()
  }
}
