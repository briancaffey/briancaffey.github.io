// Hand tools: the shears that follow the pointer, the ring that marks where
// they will cut, and the watering can.

import {
  Group, Mesh, Shape, ExtrudeGeometry, TorusGeometry, CylinderGeometry, ConeGeometry, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, Vector3, Matrix4, Points, PointsMaterial, BufferGeometry, BufferAttribute,
  type PerspectiveCamera, type Texture
} from 'three'

const X = new Vector3(); const Y = new Vector3(); const Z = new Vector3(); const M = new Matrix4(); const t = new Vector3()

export class Shears {
  group = new Group()
  private a = new Group()
  private b = new Group()
  /** 1 open, 0 closed. */
  open = 1
  private snap = 0
  private disposables: Array<{ dispose(): void }> = []

  constructor () {
    const steel = new MeshStandardMaterial({ color: '#26262a', roughness: 0.38, metalness: 0.9 })
    const edge = new MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.2, metalness: 1 })
    this.disposables.push(steel, edge)
    const blade = new Shape()
    blade.moveTo(-0.007, -0.012); blade.lineTo(0.015, -0.004); blade.lineTo(0.012, 0.03); blade.lineTo(0.003, 0.135)
    blade.lineTo(-0.003, 0.13); blade.lineTo(-0.007, 0.03); blade.closePath()
    const bladeGeo = new ExtrudeGeometry(blade, { depth: 0.004, bevelEnabled: false })
    const edgeGeo = new BoxGeometry(0.0025, 0.118, 0.0045)
    const loopGeo = new TorusGeometry(0.036, 0.0065, 8, 22)
    const shankGeo = new CylinderGeometry(0.006, 0.008, 0.13, 8)
    this.disposables.push(bladeGeo, edgeGeo, loopGeo, shankGeo)
    for (const [half, s] of [[this.a, 1], [this.b, -1]] as const) {
      const bl = new Mesh(bladeGeo, steel)
      bl.scale.x = s
      bl.position.z = s > 0 ? 0 : -0.004
      const ed = new Mesh(edgeGeo, edge)
      ed.position.set(-0.0045 * s, 0.075, s > 0 ? 0.002 : -0.002)
      ed.rotation.z = 0.033 * s
      const shank = new Mesh(shankGeo, steel)
      shank.position.set(-0.02 * s, -0.07, 0)
      shank.rotation.z = -0.3 * s
      const loop = new Mesh(loopGeo, steel)
      loop.position.set(-0.052 * s, -0.16, 0)
      loop.scale.set(0.8, 1.25, 1)
      half.add(bl, ed, shank, loop)
      for (const m of [bl, ed, shank, loop]) { m.castShadow = true }
      this.group.add(half)
    }
    const pin = new Mesh(new CylinderGeometry(0.007, 0.007, 0.012, 10), edge)
    pin.rotation.x = Math.PI / 2
    this.disposables.push(pin.geometry)
    this.group.add(pin)
    this.group.visible = false
  }

  /** Put the blades around a branch at `p`, approaching from the viewer's lower right. */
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
    this.group.quaternion.setFromRotationMatrix(M)
    this.group.position.copy(p).addScaledVector(Y, -0.04 - radius)
  }

  cut () { this.snap = 1 }

  update (dt: number) {
    if (this.snap > 0) { this.snap = Math.max(0, this.snap - dt * 5) }
    // Close fast, reopen slowly.
    const closed = this.snap > 0.6 ? (1 - this.snap) / 0.4 : this.snap / 0.6
    const o = this.open * (1 - closed)
    this.a.rotation.z = -0.03 - 0.26 * o
    this.b.rotation.z = 0.03 + 0.26 * o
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
