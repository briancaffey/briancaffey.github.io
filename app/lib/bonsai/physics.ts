// A small rigid-body solver for clippings. Each piece is one body with a
// handful of contact spheres (its nodes and its foliage); the world is the
// floor, the table, the stand, the pot and the thick limbs of the tree.

import { Vector3, Quaternion } from 'three'

export interface ContactPoint { local: Vector3, r: number, soft: boolean }

export interface World {
  floor: number
  /** Flat-topped boxes: the table and the stand under each pot. */
  boxes: Array<{ x: number, z: number, hx: number, hz: number, top: number }>
  /** Pots: an outline with half-extents, a squareness (2 is an ellipse) and a turn about the vertical. */
  pots: Array<{ x: number, z: number, hx: number, hz: number, power: number, yaw: number, top: number }>
  /** Thick limbs of the tree, in world space. */
  limbs: Array<{ a: Vector3, b: Vector3, r: number }>
}

const G = 11
const tmp = new Vector3(); const rel = new Vector3(); const vp = new Vector3(); const n = new Vector3()
const rxn = new Vector3(); const vt = new Vector3(); const p = new Vector3(); const dq = new Quaternion()

export class Body {
  pos = new Vector3()
  quat = new Quaternion()
  vel = new Vector3()
  ang = new Vector3()
  invMass = 1
  invInertia = 1
  points: ContactPoint[] = []
  /** 0 for bare wood, 1 for all foliage: sets drag and softness of landing. */
  leafiness = 0
  radius = 0.1
  sleeping = false
  held = false
  target = new Vector3()
  private still = 0
  /** Strongest impact of the last step, for sound. */
  impact = 0
  impactSoft = false

  step (dt: number, world: World, time: number) {
    this.impact = 0
    if (this.sleeping && !this.held) { return }
    if (this.held) {
      // Follow the hand on a stiff, critically damped spring.
      tmp.copy(this.target).sub(this.pos).multiplyScalar(16)
      if (tmp.length() > 9) { tmp.setLength(9) }
      this.vel.lerp(tmp, 0.5)
      this.ang.multiplyScalar(Math.exp(-4 * dt))
    } else {
      this.vel.y -= G * dt
      // Leaves catch the air: more drag, and a little flutter.
      const drag = 0.25 + 2.4 * this.leafiness
      this.vel.multiplyScalar(Math.exp(-drag * dt))
      this.ang.multiplyScalar(Math.exp(-(0.4 + 1.6 * this.leafiness) * dt))
      if (this.leafiness > 0.2 && this.vel.y < -0.4) {
        this.ang.x += Math.sin(time * 7.3 + this.radius * 90) * 2.5 * dt * this.leafiness
        this.ang.z += Math.cos(time * 5.9 + this.radius * 50) * 2.5 * dt * this.leafiness
      }
    }
    this.pos.addScaledVector(this.vel, dt)
    const w = this.ang.length()
    if (w > 1e-5) {
      dq.setFromAxisAngle(tmp.copy(this.ang).multiplyScalar(1 / w), w * dt)
      this.quat.premultiply(dq).normalize()
    }

    let touching = 0
    for (const cp of this.points) {
      rel.copy(cp.local).applyQuaternion(this.quat)
      p.copy(this.pos).add(rel)
      const depth = contact(p, cp.r, world, n)
      if (depth <= 0) { continue }
      touching++
      vp.copy(this.ang).cross(rel).add(this.vel)
      const vn = vp.dot(n)
      if (vn < 0) {
        const e = cp.soft || vn > -0.6 ? 0 : 0.22
        rxn.copy(rel).cross(n)
        const k = this.invMass + this.invInertia * rxn.lengthSq()
        const j = -(1 + e) * vn / k
        this.vel.addScaledVector(n, j * this.invMass)
        this.ang.addScaledVector(rxn, j * this.invInertia)
        // Coulomb friction along the surface.
        vt.copy(vp).addScaledVector(n, -vn)
        const vtl = vt.length()
        if (vtl > 1e-4) {
          vt.multiplyScalar(1 / vtl)
          rxn.copy(rel).cross(vt)
          const kt = this.invMass + this.invInertia * rxn.lengthSq()
          const jt = Math.min((cp.soft ? 0.9 : 0.6) * j, vtl / kt)
          this.vel.addScaledVector(vt, -jt * this.invMass)
          this.ang.addScaledVector(rxn, -jt * this.invInertia)
        }
        if (-vn > this.impact) { this.impact = -vn; this.impactSoft = cp.soft }
      }
      // Ease out of the surface. A little overlap is left alone, or the piece
      // would be pushed out and fall back in for ever.
      if (depth > 0.0015) { this.pos.addScaledVector(n, Math.min(depth - 0.0015, 0.05) * 0.4) }
    }
    // Something lying on a surface loses its energy to it quickly: without
    // this a twig rocks on its contact points and never settles.
    if (touching && !this.held) {
      const k = Math.exp(-(touching > 1 ? 9 : 4) * dt)
      this.vel.x *= k; this.vel.z *= k
      this.ang.multiplyScalar(Math.exp(-(touching > 1 ? 12 : 5) * dt))
      if (this.vel.y > 0) { this.vel.y *= k }
    }

    if (!this.held) {
      // Slow and resting on something: count it as still, and let it sleep.
      if (touching && this.vel.lengthSq() < 0.03 && this.ang.lengthSq() < 0.9) {
        this.still += dt
        if (this.still > 0.3) { this.sleeping = true; this.vel.set(0, 0, 0); this.ang.set(0, 0, 0) }
      } else { this.still = 0 }
    }
    if (this.pos.y < world.floor - 2) { this.pos.y = world.floor + this.radius; this.vel.set(0, 0, 0) }
  }

  wake () { this.sleeping = false; this.still = 0 }
}

/** Penetration depth of a sphere into the world, and the normal to leave by. */
function contact (c: Vector3, r: number, w: World, out: Vector3): number {
  let best = 0
  // Tree limbs: closest point on each segment.
  for (const l of w.limbs) {
    const abx = l.b.x - l.a.x; const aby = l.b.y - l.a.y; const abz = l.b.z - l.a.z
    const len2 = abx * abx + aby * aby + abz * abz
    let t = len2 > 0 ? ((c.x - l.a.x) * abx + (c.y - l.a.y) * aby + (c.z - l.a.z) * abz) / len2 : 0
    t = t < 0 ? 0 : t > 1 ? 1 : t
    const dx = c.x - (l.a.x + abx * t); const dy = c.y - (l.a.y + aby * t); const dz = c.z - (l.a.z + abz * t)
    const d = Math.hypot(dx, dy, dz)
    const pen = l.r + r - d
    if (pen > best && d > 1e-6) { best = pen; out.set(dx / d, dy / d, dz / d) }
  }

  // Stepped ground: pots, stands, table, floor. Pick the highest surface the
  // point is over; if it is deep inside near an edge, leave sideways.
  let h = w.floor; let edge = Infinity; let nx = 0; let nz = 0
  for (const b of w.boxes) {
    const ax = Math.abs(c.x - b.x); const az = Math.abs(c.z - b.z)
    if (b.top > h && ax < b.hx && az < b.hz) {
      h = b.top
      if (b.hx - ax < b.hz - az) { edge = b.hx - ax; nx = Math.sign(c.x - b.x); nz = 0 } else { edge = b.hz - az; nx = 0; nz = Math.sign(c.z - b.z) }
    }
  }
  for (const q of w.pots) {
    // Into the pot's own frame, where its outline is axis-aligned.
    const wx = c.x - q.x; const wz = c.z - q.z
    const cs = Math.cos(q.yaw); const sn = Math.sin(q.yaw)
    const dx = wx * cs - wz * sn; const dz = wx * sn + wz * cs
    const d = Math.pow(Math.pow(Math.abs(dx / q.hx), q.power) + Math.pow(Math.abs(dz / q.hz), q.power), 1 / q.power)
    if (q.top > h && d < 1) {
      const rad = Math.hypot(wx, wz)
      h = q.top; edge = (1 - d) * Math.min(q.hx, q.hz)
      nx = rad > 1e-5 ? wx / rad : 1; nz = rad > 1e-5 ? wz / rad : 0
    }
  }
  const down = h - (c.y - r)
  if (down > best) {
    if (down > 0.04 && edge + r < down) { best = edge + r; out.set(nx, 0, nz) } else { best = down; out.set(0, 1, 0) }
  }
  return best
}
