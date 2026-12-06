// One tree in the collection: its skeleton, its pot, its meshes and its
// state of care. A specimen stands either on the table, where it can be
// worked on, or on the shelf.

import { Group, Mesh, BufferGeometry, Vector3, Sphere, PlaneGeometry, Matrix4, type Material, type InstancedMesh } from 'three'
import { SPECIES, STYLES, type SpeciesId, type StyleId, type Season, type FoliageLook } from './species'
import { Tree, subtree, type TNode, type TreeData } from './tree'
import { buildWood, foliageCount, layoutFoliage, type Wood } from './treeMesh'
import { buildPot, type PotSet } from './pot'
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
}

const ZERO = new Vector3()
const HILITE = [1.0, 0.45, 0.22] as const
const GUIDE = [0.4, 0.8, 1.0] as const
const inv = new Matrix4()
const blobGeo = new PlaneGeometry(1, 1)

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
  private move: { from: Vector3, to: Vector3, t: number } | null = null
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

    this.woodMesh = new Mesh(new BufferGeometry(), assets.bark(d.species))
    this.capMesh = new Mesh(new BufferGeometry(), assets.capMat)
    for (const m of [this.woodMesh, this.capMesh]) { m.castShadow = true; m.receiveShadow = true }
    this.treeGroup.add(this.woodMesh, this.capMesh)
    this.treeGroup.position.set(0, this.pot.soilY - 0.004, 0)
    this.pot.turn.add(this.treeGroup)
    this.pot.turn.rotation.y = this.yaw
    this.group.add(this.pot.group)

    // A soft patch of shade under the stand, so it sits on the table.
    const shade = new Mesh(blobGeo, blob)
    shade.rotation.x = -Math.PI / 2
    shade.scale.set(this.pot.stand.hx * 2 + 0.5, this.pot.stand.hz * 2 + 0.5, 1)
    shade.position.y = 0.003
    shade.renderOrder = 1
    this.group.add(shade)

    this.pot.setMoisture(this.care.moisture)
    this.pot.setCakes(this.care.cakes)
    this.rebuild(false)
  }

  get species () { return SPECIES[this.speciesId] }
  get style () { return STYLES[this.styleId] }
  get fill () { return this.tree.leafyCount / this.tree.capacity }
  get moving () { return !!this.move }

  // ------------------------------------------------------------ placing

  place (pos: Vector3, animate: boolean) {
    if (animate) {
      this.move = { from: this.group.position.clone(), to: pos.clone(), t: 0 }
    } else {
      this.move = null
      this.group.position.copy(pos)
      this.group.updateMatrixWorld(true)
    }
  }

  setYaw (yaw: number) {
    this.yaw = yaw
    this.pot.turn.rotation.y = yaw
    this.group.updateMatrixWorld(true)
  }

  /** Advance a move between shelf and table. Returns true while it is under way. */
  update (dt: number): boolean {
    const m = this.move
    if (!m) { return false }
    m.t = Math.min(1, m.t + dt / 0.9)
    const e = m.t * m.t * (3 - 2 * m.t)
    this.group.position.lerpVectors(m.from, m.to, e)
    this.group.position.y += Math.sin(e * Math.PI) * 0.5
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

  /** Limbs thick enough for clippings to land on, in world space. */
  limbs (out: Array<{ a: Vector3, b: Vector3, r: number }>) {
    let k = 0
    for (const n of this.wood.nodes) {
      if (n.parent && n.radius > 0.011 && k < 110) {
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
    const wood = this.wood = buildWood(this.tree.root, { origin: ZERO, seed: this.tree.seed, flare: true })
    this.woodMesh.geometry = wood.geometry
    this.capMesh.geometry = wood.caps
    wood.caps.computeBoundingSphere()

    // Bounds, for culling and for the camera.
    let lo = Infinity; let hi = -Infinity
    for (const n of wood.nodes) { lo = Math.min(lo, n.pos.y); hi = Math.max(hi, n.pos.y) }
    this.centre.set(0, (Math.max(lo, -0.5) + hi) / 2, 0)
    let r2 = 0
    for (const n of wood.nodes) { r2 = Math.max(r2, n.pos.distanceToSquared(this.centre)) }
    this.radius = Math.sqrt(r2) + this.look.size + 0.02

    const need = foliageCount(wood.nodes, this.look)
    let f = this.foliage
    if (f && f.userData.kind === this.look.kind && f.userData.tex === this.look.texture && need <= f.instanceMatrix.count) {
      this.foliageNode = layoutFoliage(f, wood.nodes, this.look, ZERO, this.care.health)
    } else {
      if (f) { this.treeGroup.remove(f); f.dispose() }
      const made = this.assets.makeFoliage(wood.nodes, this.look, ZERO, this.care.health, 1.5)
      f = this.foliage = made.mesh
      this.foliageNode = made.map
      if (f) { this.treeGroup.add(f) }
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

  // ------------------------------------------------------------ saving

  data (): SpecimenData {
    return {
      id: this.id, species: this.speciesId, style: this.styleId, seed: this.seed, yaw: this.yaw,
      where: this.where, slot: this.slot, care: { ...this.care }, cuts: this.cuts, born: this.born, tree: this.tree.toData()
    }
  }

  dispose () {
    this.group.removeFromParent()
    this.woodMesh.geometry.dispose(); this.capMesh.geometry.dispose()
    this.foliage?.dispose()
    this.pot.dispose()
  }
}
