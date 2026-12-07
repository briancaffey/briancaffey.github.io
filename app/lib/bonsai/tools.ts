// Hand tools. Five are modelled on a Japanese beginner's set (trimming
// shears, concave branch cutter, wire cutter, tweezers with a spatula) with
// a small pull saw for wood too thick for a blade, and a jin knife for
// stripping bark. The tool in use follows the pointer; the rest lie in the
// roll on the table. The models themselves are built in toolParts.ts.

import {
  Group, Mesh, TorusGeometry, MeshBasicMaterial, Vector3, Matrix4, Quaternion, Box3, Points, PointsMaterial, BufferGeometry, BufferAttribute,
  type PerspectiveCamera, type Texture
} from 'three'
import type { ToolId } from './store'
import { toolMaterials, buildTools, buildRoll, buildCan, ROSE, type Built, type Roll } from './toolParts'

const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const M = new Matrix4(); const t = new Vector3()
const Q = new Quaternion()
const box = new Box3()
const AXIS_Y = new Vector3(0, 1, 0); const AXIS_Z = new Vector3(0, 0, 1)

export const TOOL_ORDER: ToolId[] = ['shears', 'cutter', 'saw', 'tweezers', 'wire', 'knife']

/** The thickest wood each tool will go through, as a radius. */
export const TOOL_REACH: Record<ToolId, number> = { shears: 0.0085, cutter: 0.024, saw: 1, tweezers: 0.0034, wire: 0, knife: 0.03 }

/** How much of the roll each tool takes up, side to side; the shears' loops need the most. */
const PLACE: Record<ToolId, number> = { shears: 0.27, cutter: 0.15, saw: 0.1, tweezers: 0.1, wire: 0.13, knife: 0.1 }
const MARGIN = 0.045
const ROLL_W = TOOL_ORDER.reduce((s, id) => s + PLACE[id], 0) + MARGIN * 2
const ROLL_D = 0.62
/** Each tool's place in the roll, across it, from the middle. */
const PLACE_X = (() => {
  const out = {} as Record<ToolId, number>
  let x = -ROLL_W / 2 + MARGIN
  for (const id of TOOL_ORDER) { out[id] = x + PLACE[id] / 2; x += PLACE[id] }
  return out
})()

export class ToolKit {
  /** The tool in the hand. */
  readonly hand = new Group()
  /** The leather roll with the other tools in it. */
  readonly roll = new Group()
  active: ToolId = 'shears'
  /** How far the saw has gone through the wood under it: 0 resting on the near side, 1 through. */
  bite = 0
  private tools = new Map<ToolId, Built>()
  private fits = new Map<ToolId, { y: number, z: number, loop: Mesh }>()
  private parts: Roll
  private held = false
  private snap = 0
  private stroke = 0
  /** How far the jaws stand open round the wood they are on. */
  private gape = 0.2
  /** Where an edge tool sits in the hand, and the point of its edge that meets the wood. */
  private grip = new Vector3()
  private contact = new Vector3()
  private dust: Points
  private dustPos: Float32Array
  private dustVel: Float32Array
  private dustLife: Float32Array
  private dustNext = 0
  private disposables: Array<{ dispose(): void }> = []

  constructor (at: Vector3) {
    const keep = <T extends { dispose(): void }>(x: T): T => { this.disposables.push(x); return x }
    const mats = toolMaterials(keep)
    for (const tool of buildTools(keep, mats)) { this.tools.set(tool.id, tool) }
    this.parts = buildRoll(this.roll, keep, mats, ROLL_W, ROLL_D)
    this.roll.userData.info = 'toolroll'
    this.roll.position.copy(at)
    this.rest()

    // Sawdust.
    const n = 80
    this.dustPos = new Float32Array(n * 3).fill(-99)
    this.dustVel = new Float32Array(n * 3)
    this.dustLife = new Float32Array(n)
    const geo = keep(new BufferGeometry())
    geo.setAttribute('position', new BufferAttribute(this.dustPos, 3))
    const mat = keep(new PointsMaterial({ color: '#e8cf9a', size: 0.012, transparent: true, opacity: 0.9, depthWrite: false }))
    this.dust = new Points(geo, mat)
    this.dust.frustumCulled = false
    this.hand.visible = false
  }

  get sawdust () { return this.dust }

  /** World position of each tool's place in the roll, for picking one up. */
  slot (id: ToolId, out: Vector3) {
    return out.set(PLACE_X[id], 0.03, 0).add(this.roll.position)
  }

  /** Lay every tool in the roll, under its strap, the one in use drawn out and lifted a little clear. */
  private rest () {
    for (const id of TOOL_ORDER) {
      const tool = this.tools.get(id) as Built
      const g = tool.group
      const x = PLACE_X[id]
      this.roll.add(g)
      g.position.set(x, 0, 0)
      g.rotation.set(-Math.PI / 2, 0, 0)
      this.pose(tool, tool.restOpen)
      // Tools are different lengths and are built around their working end,
      // so measure each where it lies: slide it to the middle of the lining,
      // set it down on the cloth, and cut its strap loop to fit.
      let fit = this.fits.get(id)
      if (!fit) {
        this.roll.updateMatrixWorld(true)
        box.setFromObject(g, true)
        const z = this.roll.position.z - (box.min.z + box.max.z) / 2
        const y = this.roll.position.y + this.parts.top - box.min.y
        g.position.set(x, y, z)
        this.roll.updateMatrixWorld(true)
        const zs = this.roll.position.z + this.parts.strapZ
        let lo = Infinity; let hi = -Infinity; let top = -Infinity
        g.traverse((o) => {
          const geo = (o as Mesh).geometry as BufferGeometry | undefined
          if (!geo || (o as Mesh).material === undefined) { return }
          const p = geo.getAttribute('position')
          for (let i = 0; i < p.count; i++) {
            t.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)
            if (Math.abs(t.z - zs) > 0.016) { continue }
            lo = Math.min(lo, t.x); hi = Math.max(hi, t.x); top = Math.max(top, t.y)
          }
        })
        if (lo > hi) { lo = this.roll.position.x + x - 0.01; hi = lo + 0.02; top = this.roll.position.y + 0.02 }
        const loop = this.parts.loop((lo + hi) / 2 - this.roll.position.x, hi - lo, top - this.roll.position.y - 0.01275)
        fit = { y, z, loop }
        this.fits.set(id, fit)
      }
      const out = id === this.active
      g.position.set(x, fit.y + (out ? 0.022 : 0), fit.z + (out ? 0.03 : 0))
      g.rotation.set(-Math.PI / 2, 0, out ? 0.1 : 0)
      fit.loop.scale.y = out ? 0.12 : 1
    }
  }

  select (id: ToolId) {
    if (!this.tools.has(id)) { return }
    this.active = id
    this.held = false
    this.hand.visible = false
    this.rest()
  }

  /** Take the tool in use out of the roll, or put it back. */
  hold (on: boolean) {
    if (on === this.held) { return }
    this.held = on
    const tool = this.tools.get(this.active) as Built
    const g = tool.group
    if (on) {
      this.hand.add(g)
      g.rotation.set(0, 0, 0)
      if (tool.kind === 'edge') {
        // Turn it so the edge lies along the hand's y axis facing -x, then lean the blade about its own edge.
        this.contact.copy(tool.work).applyAxisAngle(AXIS_Z, tool.tilt)
        g.quaternion.setFromAxisAngle(AXIS_Y, tool.lean).multiply(Q.setFromAxisAngle(AXIS_Z, tool.tilt))
        g.position.copy(this.contact).sub(t.copy(this.contact).applyAxisAngle(AXIS_Y, tool.lean))
      } else {
        g.position.set(0, 0, 0)
      }
      this.grip.copy(g.position)
      this.hand.visible = true
    } else {
      this.hand.visible = false
      this.rest()
    }
  }

  /**
   * Put the working part of the tool on a branch whose axis passes through
   * `p`, the handle coming from the viewer's lower right. Jaws stand open
   * round the wood with `p` in their bite; the tips of the tweezers pinch
   * it; the saw's teeth and the knife's edge rest on the bark.
   */
  place (p: Vector3, branchDir: Vector3, camera: PerspectiveCamera, radius: number) {
    const tool = this.tools.get(this.active) as Built
    Z.copy(branchDir).normalize()
    t.copy(camera.position).sub(p).normalize()
    X.setFromMatrixColumn(camera.matrixWorld, 0)
    Y.copy(t).multiplyScalar(-0.7).addScaledVector(X, -0.75)
    // Which side of the branch an edge is laid on: the side that faces up and toward the viewer.
    const near = t
    X.setFromMatrixColumn(camera.matrixWorld, 1)
    near.addScaledVector(X, 0.6)
    Y.addScaledVector(X, 0.6)
    Y.addScaledVector(Z, -Y.dot(Z))
    if (Y.lengthSq() < 1e-6) { Y.set(0, 1, 0).addScaledVector(Z, -Z.y) }
    Y.normalize()
    X.copy(Y).cross(Z)
    if (tool.kind === 'edge' && X.dot(near) < 0) { X.negate(); Z.negate() }
    M.makeBasis(X, Y, Z)
    this.hand.quaternion.setFromRotationMatrix(M)
    if (tool.kind === 'edge') {
      const saw = tool.id === 'saw'
      const depth = radius * (1 - 2 * (saw ? Math.min(1, Math.max(0, this.bite)) : 0))
      this.hand.position.copy(p).addScaledVector(X, depth).sub(t.copy(this.contact).applyQuaternion(this.hand.quaternion))
      if (saw) { this.hand.position.addScaledVector(Y, Math.sin(this.stroke) * 0.05) }
    } else if (tool.kind === 'jaws') {
      // Open far enough that both edges touch the bark with the wood at the preferred place in the bite.
      const s = Math.min(1, (radius + tool.e) / tool.biteAt)
      this.gape = Math.min(tool.maxOpen, Math.max(tool.minOpen, Math.asin(s) - tool.beta))
      const at = Math.min(tool.len * 0.9, (radius + tool.e) / Math.sin(this.gape + tool.beta))
      this.hand.position.copy(p).addScaledVector(Y, -at)
    } else {
      this.gape = Math.min(tool.maxOpen, Math.max(tool.minOpen, Math.asin(Math.min(1, (radius + 0.0012) / tool.len))))
      this.hand.position.copy(p).addScaledVector(Y, -tool.len * Math.cos(this.gape))
    }
  }

  /** Stand the tool on a point of the soil, tip down: its tips land on `p`. */
  point (p: Vector3, camera: PerspectiveCamera) {
    const tool = this.tools.get(this.active) as Built
    X.setFromMatrixColumn(camera.matrixWorld, 0)
    // Leaning to the right and a little toward the viewer, as a hand would hold it.
    t.copy(camera.position).sub(p).setY(0).normalize()
    Y.set(0, -1, 0).addScaledVector(X, -0.45).addScaledVector(t, -0.22).normalize()
    Z.copy(X).cross(Y).normalize()
    X.copy(Y).cross(Z)
    M.makeBasis(X, Y, Z)
    this.hand.quaternion.setFromRotationMatrix(M)
    this.gape = tool.kind === 'pinch' ? 0.011 : tool.minOpen
    t.copy(tool.tip)
    if (tool.kind === 'pinch') { t.y *= Math.cos(this.gape) }
    t.applyQuaternion(tool.group.quaternion).add(this.grip).applyQuaternion(this.hand.quaternion)
    this.hand.position.copy(p).sub(t)
  }

  cut () { this.snap = 1 }

  /** One stroke of the saw, with dust. `amount` is how far the hand moved. */
  saw (amount: number, at: Vector3) {
    this.stroke += amount
    for (let k = 0; k < 2; k++) {
      const i = this.dustNext; this.dustNext = (this.dustNext + 1) % this.dustLife.length
      this.dustPos[i * 3] = at.x; this.dustPos[i * 3 + 1] = at.y; this.dustPos[i * 3 + 2] = at.z
      this.dustVel[i * 3] = (Math.random() - 0.5) * 0.3; this.dustVel[i * 3 + 1] = Math.random() * 0.2; this.dustVel[i * 3 + 2] = (Math.random() - 0.5) * 0.3
      this.dustLife[i] = 1
    }
  }

  /** Swing the two halves `angle` radians apart from closed, each way. */
  private pose (tool: Built, angle: number) {
    if (!tool.a || !tool.b) { return }
    tool.a.rotation.z = -angle; tool.b.rotation.z = angle
  }

  update (dt: number) {
    if (this.snap > 0) { this.snap = Math.max(0, this.snap - dt * 5) }
    // Close fast, reopen slowly.
    const closed = this.snap > 0.6 ? (1 - this.snap) / 0.4 : this.snap / 0.6
    if (this.held) {
      const tool = this.tools.get(this.active) as Built
      this.pose(tool, this.gape * (1 - closed))
      // The knife is drawn along the branch as it pares.
      if (tool.id === 'knife') { tool.group.position.copy(this.grip).addScaledVector(AXIS_Z, -closed * 0.035) }
    }
    let live = false
    for (let i = 0; i < this.dustLife.length; i++) {
      if ((this.dustLife[i] as number) <= 0) { continue }
      live = true
      this.dustVel[i * 3 + 1]! -= 3 * dt
      for (let c = 0; c < 3; c++) { this.dustPos[i * 3 + c]! += (this.dustVel[i * 3 + c] as number) * dt }
      this.dustLife[i]! -= dt * 1.3
      if ((this.dustLife[i] as number) <= 0) { this.dustPos[i * 3 + 1] = -99 }
    }
    this.dust.visible = live
    if (live) { this.dust.geometry.getAttribute('position').needsUpdate = true }
  }

  dispose () { for (const d of this.disposables) { d.dispose() } }
}

export function cutMarker () {
  const m = new Mesh(new TorusGeometry(1, 0.1, 8, 28), new MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: 0.95, depthTest: false }))
  m.renderOrder = 10
  m.visible = false
  return m
}

export interface PotTarget { id: number, x: number, z: number, r: number, rim: number, soil: number }

const GRAV = 7

/**
 * A copper can with a rose. It stands on the table until it is picked up
 * (by hand, or by the Water button), tips when its rose is over a pot, and
 * lets go a spray of droplets that fall as droplets do.
 */
export class WateringCan {
  group = new Group()
  private drops: Points
  private n = 320
  private pos: Float32Array
  private vel: Float32Array
  private life: Float32Array
  private next = 0
  private emit = 0
  private disposables: Array<{ dispose(): void }> = []
  private rest = new Vector3()
  private goal = new Vector3()
  private yaw = 0.6
  private tilt = 0
  /** 0 dry to 1 pouring freely. */
  flow = 0
  held = false
  private job: { ids: number[], i: number, t: number, side: Vector3 } | null = null
  /** Whether the can is drawn while it stands idle. */
  shown = true
  private floorY = 0

  constructor (rest: Vector3, sprite: Texture) {
    buildCan(this.group, x => { this.disposables.push(x); return x })
    this.rest.copy(rest).setY(rest.y + 0.086)
    this.group.position.copy(this.rest)
    this.goal.copy(this.rest)
    this.group.rotation.set(0, this.yaw, 0)

    this.pos = new Float32Array(this.n * 3).fill(-99)
    this.vel = new Float32Array(this.n * 3)
    this.life = new Float32Array(this.n)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.pos, 3))
    const mat = new PointsMaterial({ map: sprite, color: '#eef7ff', size: 0.05, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true })
    this.drops = new Points(geo, mat)
    this.drops.frustumCulled = false
    this.disposables.push(geo, mat)
  }

  get spray () { return this.drops }
  get busy () { return this.held || !!this.job }
  get idle () { return !this.busy && this.group.position.distanceToSquared(this.rest) < 1e-4 }
  get centre () { return this.group.position }

  /** Pick the can up; it follows `to` until it is let go. */
  hold (on: boolean) { this.held = on; if (on) { this.job = null } }
  moveTo (x: number, z: number) { this.goal.set(x, this.goal.y, z) }

  /** Water these pots one after another, then put the can back. */
  pour (ids: number[], camera: PerspectiveCamera) {
    if (this.held || !ids.length) { return }
    const side = X.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize().clone()
    this.job = { ids, i: 0, t: 0, side }
  }

  /**
   * Advance the can. `pots` are the pots it can reach. Returns the pot that
   * is being watered and how hard, so the soil can take it up.
   */
  update (dt: number, pots: PotTarget[]): { id: number, flow: number } | null {
    const g = this.group
    let over: PotTarget | null = null
    let want = 0

    const job = this.job
    if (job) {
      const pot = pots.find(p => p.id === job.ids[job.i])
      if (!pot) {
        job.i++; job.t = 0
      } else {
        this.goal.set(pot.x + job.side.x * (pot.r + 0.06), pot.rim + 0.4, pot.z + job.side.z * (pot.r + 0.06))
        if (g.position.distanceTo(this.goal) < 0.05) {
          job.t += dt
          over = pot
          want = job.t < 2.3 ? 1 : 0
          if (job.t > 2.7) { job.i++; job.t = 0 }
        }
      }
      if (job.i >= job.ids.length) { this.job = null }
    } else if (this.held) {
      let best = Infinity
      for (const p of pots) {
        const d = Math.hypot(this.goal.x - p.x, this.goal.z - p.z) - p.r
        if (d < best) { best = d; over = p }
      }
      if (over && best < 0.5) {
        this.goal.y = over.rim + 0.36
      } else {
        over = null
        this.goal.y = 0.5
      }
    } else {
      this.goal.copy(this.rest)
    }

    // Glide toward the goal; turn the spout to the pot.
    const k = 1 - Math.exp(-dt * (this.held ? 14 : 5.5))
    g.position.lerp(this.goal, k)
    if (!this.busy && g.position.distanceToSquared(this.rest) < 4e-4) { g.position.copy(this.rest) }
    let yawTo = 0.6
    if (over) { yawTo = Math.atan2(over.z - g.position.z, -(over.x - g.position.x)) }
    let dy = yawTo - this.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    this.yaw += dy * (1 - Math.exp(-dt * 8))

    if (this.held && over) {
      // By hand: it pours when the rose is over the soil.
      g.updateMatrixWorld()
      t.copy(ROSE).applyMatrix4(g.matrixWorld)
      want = Math.hypot(t.x - over.x, t.z - over.z) < over.r * 0.98 ? 1 : 0
    }
    this.flow += (want - this.flow) * (1 - Math.exp(-dt * (want ? 5 : 9)))
    if (this.flow < 0.01) { this.flow = 0 }
    const tiltTo = want ? 0.56 : (this.busy ? 0.1 : 0)
    this.tilt += (tiltTo - this.tilt) * (1 - Math.exp(-dt * 6))
    g.rotation.set(0, this.yaw, this.tilt)
    g.visible = this.shown || this.busy || g.position.distanceToSquared(this.rest) > 1e-3
    g.updateMatrixWorld()

    // Droplets: born at the rose, thrown a little forward, then gravity.
    this.floorY = over ? over.soil : this.floorY
    t.copy(ROSE).applyMatrix4(g.matrixWorld)
    X.set(-1, -0.35, 0).transformDirection(g.matrixWorld)
    this.emit += this.flow * 300 * dt
    while (this.emit >= 1) {
      this.emit -= 1
      const i = this.next; this.next = (this.next + 1) % this.n
      const sp = 0.5 + Math.random() * 0.55
      this.pos[i * 3] = t.x + (Math.random() - 0.5) * 0.03
      this.pos[i * 3 + 1] = t.y + (Math.random() - 0.5) * 0.03
      this.pos[i * 3 + 2] = t.z + (Math.random() - 0.5) * 0.03
      this.vel[i * 3] = X.x * sp + (Math.random() - 0.5) * 0.5
      this.vel[i * 3 + 1] = X.y * sp + (Math.random() - 0.5) * 0.1
      this.vel[i * 3 + 2] = X.z * sp + (Math.random() - 0.5) * 0.5
      this.life[i] = 1
    }
    let live = false
    for (let i = 0; i < this.n; i++) {
      if ((this.life[i] as number) <= 0) { continue }
      live = true
      this.vel[i * 3 + 1]! -= GRAV * dt
      this.pos[i * 3]! += (this.vel[i * 3] as number) * dt
      this.pos[i * 3 + 1]! += (this.vel[i * 3 + 1] as number) * dt
      this.pos[i * 3 + 2]! += (this.vel[i * 3 + 2] as number) * dt
      this.life[i]! -= dt * 0.8
      if ((this.pos[i * 3 + 1] as number) < this.floorY + 0.004 || (this.life[i] as number) <= 0) {
        this.life[i] = 0
        this.pos[i * 3 + 1] = -99
      }
    }
    this.drops.visible = live
    if (live) { this.drops.geometry.getAttribute('position').needsUpdate = true }
    return over && this.flow > 0.02 ? { id: over.id, flow: this.flow } : null
  }

  dispose () { for (const d of this.disposables) { d.dispose() } }
}
