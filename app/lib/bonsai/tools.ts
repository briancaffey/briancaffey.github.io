// Hand tools. The four in the roll are modelled on a Japanese beginner's
// set (wire cutter, trimming shears, concave branch cutter, tweezers with a
// spatula) and a small pull saw is added for wood too thick for a blade.
// The tool in use follows the pointer; the rest lie in the roll on the table.

import {
  Group, Mesh, Shape, ExtrudeGeometry, TorusGeometry, CylinderGeometry, ConeGeometry, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, Vector3, Matrix4, Box3, Points, PointsMaterial, BufferGeometry, BufferAttribute,
  type PerspectiveCamera, type Texture, type Object3D
} from 'three'
import type { ToolId } from './store'

const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const M = new Matrix4(); const t = new Vector3()
const box = new Box3()

export const TOOL_ORDER: ToolId[] = ['shears', 'cutter', 'saw', 'tweezers', 'wire']

/** The thickest wood each tool will go through, as a radius. */
export const TOOL_REACH: Record<ToolId, number> = { shears: 0.0085, cutter: 0.024, saw: 1, tweezers: 0.0034, wire: 0 }

interface Tool { id: ToolId, group: Group, a: Object3D | null, b: Object3D | null, swing: number }

/** Where the tool roll lies on the table, and how far apart the tools sit in it. */
const SLOT = 0.17

export class ToolKit {
  /** The tool in the hand. */
  readonly hand = new Group()
  /** The leather roll with the other tools in it. */
  readonly roll = new Group()
  active: ToolId = 'shears'
  private tools = new Map<ToolId, Tool>()
  private offsets = new Map<ToolId, number>()
  private held = false
  private snap = 0
  private stroke = 0
  private dust: Points
  private dustPos: Float32Array
  private dustVel: Float32Array
  private dustLife: Float32Array
  private dustNext = 0
  private disposables: Array<{ dispose(): void }> = []

  constructor (at: Vector3) {
    const keep = <T extends { dispose(): void }>(x: T): T => { this.disposables.push(x); return x }
    const steel = keep(new MeshStandardMaterial({ color: '#4a4a52', roughness: 0.38, metalness: 0.85 }))
    const edge = keep(new MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.2, metalness: 1 }))
    const brass = keep(new MeshStandardMaterial({ color: '#b8923a', roughness: 0.3, metalness: 1 }))
    const wood = keep(new MeshStandardMaterial({ color: '#8a5a32', roughness: 0.6 }))
    const mesh = (geo: BufferGeometry, mat: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
      const m = new Mesh(keep(geo), mat)
      m.position.set(x, y, z); m.castShadow = true
      return m
    }
    const flat = (pts: Array<[number, number]>, depth: number) => {
      const sh = new Shape()
      pts.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y))
      sh.closePath()
      const g = new ExtrudeGeometry(sh, { depth, bevelEnabled: false })
      g.translate(0, 0, -depth / 2)
      return g
    }
    const add = (id: ToolId, group: Group, a: Object3D | null, b: Object3D | null, swing: number) => {
      // Drawn a little over life size, so they read from across the table.
      group.scale.setScalar(1.3)
      this.tools.set(id, { id, group, a, b, swing })
    }

    // Trimming shears: slim blades on a long shank, with wide butterfly loops.
    {
      const g = new Group(); const a = new Group(); const b = new Group()
      const blade = flat([[-0.005, -0.01], [0.011, -0.004], [0.009, 0.03], [0.002, 0.098], [-0.002, 0.094], [-0.005, 0.03]], 0.0035)
      const shank = new CylinderGeometry(0.0045, 0.006, 0.12, 8)
      const loop = new TorusGeometry(0.04, 0.0055, 8, 24)
      for (const [half, s] of [[a, 1], [b, -1]] as const) {
        const bl = mesh(blade, steel, 0, 0, s > 0 ? 0.002 : -0.002); bl.scale.x = s
        const ed = mesh(new BoxGeometry(0.002, 0.086, 0.004), edge, -0.0035 * s, 0.052, s > 0 ? 0.003 : -0.003); ed.rotation.z = 0.03 * s
        const sh = mesh(shank, steel, -0.016 * s, -0.064, 0); sh.rotation.z = -0.24 * s
        const lp = mesh(loop, steel, -0.05 * s, -0.158, 0); lp.scale.set(0.8, 1.35, 1)
        half.add(bl, ed, sh, lp); g.add(half)
      }
      const pin = mesh(new CylinderGeometry(0.0065, 0.0065, 0.012, 10), brass); pin.rotation.x = Math.PI / 2
      g.add(pin)
      add('shears', g, a, b, 0.24)
    }
    // Concave branch cutter: a short hooked beak on long plain handles. The
    // jaws meet in a curve, so the cut is a hollow that heals flush.
    {
      const g = new Group(); const a = new Group(); const b = new Group()
      const jaw = flat([[-0.004, -0.012], [0.016, -0.01], [0.026, 0.012], [0.022, 0.04], [0.008, 0.058], [-0.001, 0.056], [0.006, 0.036], [0.004, 0.014]], 0.012)
      const handle = new CylinderGeometry(0.0065, 0.0075, 0.2, 8)
      for (const [half, s] of [[a, 1], [b, -1]] as const) {
        const j = mesh(jaw, steel); j.scale.x = s
        const ed = mesh(new BoxGeometry(0.003, 0.034, 0.013), edge, 0.0025 * s, 0.04, 0); ed.rotation.z = -0.2 * s
        const h = mesh(handle, steel, -0.02 * s, -0.11, 0); h.rotation.z = -0.1 * s
        const tip = mesh(new CylinderGeometry(0.0075, 0.005, 0.03, 8), steel, -0.034 * s, -0.222, 0); tip.rotation.z = -0.42 * s
        half.add(j, ed, h, tip); g.add(half)
      }
      const pin = mesh(new CylinderGeometry(0.009, 0.009, 0.016, 12), steel); pin.rotation.x = Math.PI / 2
      g.add(pin)
      add('cutter', g, a, b, 0.2)
    }
    // Pull saw: a thin toothed blade in a wooden handle bound with rattan.
    {
      const g = new Group()
      const pts: Array<[number, number]> = [[-0.014, -0.02], [-0.014, 0.19], [-0.004, 0.2]]
      for (let i = 20; i >= 0; i--) { pts.push([0.012 + (i % 2 ? 0.004 : 0), -0.02 + i * 0.0108]) }
      const blade = mesh(flat(pts, 0.0016), edge)
      const handle = mesh(new CylinderGeometry(0.011, 0.013, 0.15, 10), wood, 0, -0.092, 0)
      g.add(blade, handle)
      for (let i = 0; i < 5; i++) { g.add(mesh(new TorusGeometry(0.0125, 0.0018, 5, 12), brass, 0, -0.03 - i * 0.006, 0)).rotation.x = Math.PI / 2 }
      // The teeth meet the wood a hand's width up the blade.
      blade.position.x = -0.012
      add('saw', g, null, null, 0)
    }
    // Tweezers with a spatula on the heel, for moss, weeds and tamping soil.
    {
      const g = new Group(); const a = new Group(); const b = new Group()
      const prong = new BoxGeometry(0.0045, 0.15, 0.0022)
      for (const [half, s] of [[a, 1], [b, -1]] as const) {
        const p = mesh(prong, steel, 0, 0, 0)
        p.position.set(0.0035 * s, 0.02, 0)
        half.add(p); g.add(half)
        half.position.y = -0.055
      }
      const spatula = mesh(flat([[-0.004, 0], [0.004, 0], [0.013, -0.03], [0.012, -0.075], [0, -0.09], [-0.012, -0.075], [-0.013, -0.03]], 0.002), steel, 0, -0.105, 0)
      const neck = mesh(new BoxGeometry(0.008, 0.06, 0.004), steel, 0, -0.08, 0)
      g.add(spatula, neck)
      g.position.y = 0
      add('tweezers', g, a, b, 0.045)
    }
    // Wire cutter: a blunt round nose, so it can cut a wire without marking the bark.
    {
      const g = new Group(); const a = new Group(); const b = new Group()
      const jaw = flat([[-0.003, -0.012], [0.016, -0.012], [0.02, 0.008], [0.014, 0.028], [0.002, 0.034], [-0.003, 0.03]], 0.014)
      const handle = new CylinderGeometry(0.006, 0.007, 0.19, 8)
      for (const [half, s] of [[a, 1], [b, -1]] as const) {
        const j = mesh(jaw, steel); j.scale.x = s
        const h = mesh(handle, steel, -0.022 * s, -0.106, 0); h.rotation.z = -0.13 * s
        half.add(j, h); g.add(half)
      }
      const pin = mesh(new CylinderGeometry(0.008, 0.008, 0.017, 12), brass); pin.rotation.x = Math.PI / 2
      g.add(pin)
      add('wire', g, a, b, 0.16)
    }

    // The roll: dark leather outside, wine cloth inside, a band to hold each tool.
    const leather = keep(new MeshStandardMaterial({ color: '#2e1c16', roughness: 0.7 }))
    const cloth = keep(new MeshStandardMaterial({ color: '#5a1722', roughness: 0.95 }))
    const thread = keep(new MeshStandardMaterial({ color: '#c8a85a', roughness: 0.8 }))
    const w = SLOT * TOOL_ORDER.length + 0.1; const d = 0.56
    const base = mesh(new BoxGeometry(w, 0.008, d), leather, 0, 0.004, 0); base.castShadow = false; base.receiveShadow = true
    const lining = mesh(new BoxGeometry(w - 0.03, 0.002, d - 0.03), cloth, 0, 0.009, 0); lining.castShadow = false; lining.receiveShadow = true
    const flap = mesh(new BoxGeometry(w, 0.006, d * 0.42), leather, 0, 0.004, -d * 0.71); flap.castShadow = false; flap.receiveShadow = true
    this.roll.add(base, lining, flap)
    for (const [x, z, sx, sz] of [[0, d / 2 - 0.008, w - 0.02, 0.003], [0, -d / 2 + 0.008, w - 0.02, 0.003], [w / 2 - 0.008, 0, 0.003, d - 0.02], [-w / 2 + 0.008, 0, 0.003, d - 0.02]] as const) {
      const st = mesh(new BoxGeometry(sx, 0.001, sz), thread, x, 0.0086, z); st.castShadow = false
      this.roll.add(st)
    }
    const band = mesh(new BoxGeometry(w - 0.05, 0.004, 0.022), leather, 0, 0.013, 0.05); band.castShadow = false
    this.roll.add(band)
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
    const i = TOOL_ORDER.indexOf(id)
    return out.set((i - (TOOL_ORDER.length - 1) / 2) * SLOT, 0.03, 0).add(this.roll.position)
  }

  /** Lay every tool in the roll, centred on the cloth, the one in use lifted a little clear of it. */
  private rest () {
    for (const id of TOOL_ORDER) {
      const t = this.tools.get(id) as Tool
      const i = TOOL_ORDER.indexOf(id)
      this.roll.add(t.group)
      t.group.position.set((i - (TOOL_ORDER.length - 1) / 2) * SLOT, id === this.active ? 0.03 : 0.016, 0)
      t.group.rotation.set(-Math.PI / 2, 0, id === this.active ? 0.12 : 0)
      this.pose(t, 0.12)
      // Tools are different lengths and are built around their working end,
      // so measure each where it lies and slide it to the middle of the lining.
      let off = this.offsets.get(id)
      if (off === undefined) {
        this.roll.updateMatrixWorld(true)
        box.setFromObject(t.group)
        off = this.roll.position.z - (box.min.z + box.max.z) / 2
        this.offsets.set(id, off)
      }
      t.group.position.z = off
    }
  }

  select (id: ToolId) {
    this.active = id
    this.held = false
    this.hand.visible = false
    this.rest()
  }

  /** Take the tool in use out of the roll, or put it back. */
  hold (on: boolean) {
    if (on === this.held) { return }
    this.held = on
    const t = this.tools.get(this.active) as Tool
    if (on) {
      this.hand.add(t.group)
      t.group.position.set(0, 0, 0); t.group.rotation.set(0, 0, 0)
      this.hand.visible = true
    } else {
      this.hand.visible = false
      this.rest()
    }
  }

  /** Put the working end of the tool on a branch at `p`, coming from the viewer's lower right. */
  place (p: Vector3, branchDir: Vector3, camera: PerspectiveCamera, radius: number) {
    Z.copy(branchDir).normalize()
    t.copy(camera.position).sub(p).normalize()
    X.setFromMatrixColumn(camera.matrixWorld, 0)
    Y.copy(t).multiplyScalar(-0.7).addScaledVector(X, -0.75)
    t.setFromMatrixColumn(camera.matrixWorld, 1)
    Y.addScaledVector(t, 0.6)
    Y.addScaledVector(Z, -Y.dot(Z))
    if (Y.lengthSq() < 1e-6) { Y.set(0, 1, 0).addScaledVector(Z, -Z.y) }
    Y.normalize()
    X.copy(Y).cross(Z)
    M.makeBasis(X, Y, Z)
    this.hand.quaternion.setFromRotationMatrix(M)
    const reach = (this.active === 'saw' ? 0.09 + Math.sin(this.stroke) * 0.05 : this.active === 'tweezers' ? 0.1 : 0.036) * 1.3
    this.hand.position.copy(p).addScaledVector(Y, -reach - radius)
    if (this.active === 'saw') { this.hand.position.addScaledVector(X, radius + 0.004) }
  }

  /** Stand the tool on a point of the soil, tip down. */
  point (p: Vector3, camera: PerspectiveCamera) {
    X.setFromMatrixColumn(camera.matrixWorld, 0)
    Y.set(0, -1, 0).addScaledVector(X, -0.45).normalize()
    Z.copy(X).cross(Y).normalize()
    X.copy(Y).cross(Z)
    M.makeBasis(X, Y, Z)
    this.hand.quaternion.setFromRotationMatrix(M)
    this.hand.position.copy(p).addScaledVector(Y, -0.13)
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

  private pose (tool: Tool, open: number) {
    if (!tool.a || !tool.b) { return }
    if (tool.id === 'tweezers') {
      tool.a.rotation.z = -tool.swing * open; tool.b.rotation.z = tool.swing * open
    } else {
      tool.a.rotation.z = -0.03 - tool.swing * open; tool.b.rotation.z = 0.03 + tool.swing * open
    }
  }

  update (dt: number) {
    if (this.snap > 0) { this.snap = Math.max(0, this.snap - dt * 5) }
    // Close fast, reopen slowly.
    const closed = this.snap > 0.6 ? (1 - this.snap) / 0.4 : this.snap / 0.6
    if (this.held) { this.pose(this.tools.get(this.active) as Tool, 1 - closed) }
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

const ROSE = new Vector3(-0.36, 0.135, 0)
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
    const copper = new MeshStandardMaterial({ color: '#b8703a', roughness: 0.28, metalness: 0.92 })
    const body = new Mesh(new CylinderGeometry(0.085, 0.1, 0.17, 24), copper)
    const lip = new Mesh(new TorusGeometry(0.085, 0.006, 6, 24), copper)
    lip.rotation.x = Math.PI / 2; lip.position.y = 0.085
    const spout = new Mesh(new CylinderGeometry(0.011, 0.02, 0.3, 10), copper)
    spout.position.set(-0.2, 0.05, 0); spout.rotation.z = 1.05
    const rose = new Mesh(new ConeGeometry(0.035, 0.05, 14), copper)
    rose.position.set(-0.345, 0.125, 0); rose.rotation.z = 1.05 + Math.PI
    const handle = new Mesh(new TorusGeometry(0.075, 0.009, 8, 20, Math.PI * 1.1), copper)
    handle.position.set(0.085, 0.03, 0); handle.rotation.z = -Math.PI / 2 - 0.15
    this.group.add(body, lip, spout, rose, handle)
    for (const m of [body, lip, spout, rose, handle]) { m.castShadow = true; this.disposables.push(m.geometry) }
    this.disposables.push(copper)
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
