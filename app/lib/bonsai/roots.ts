// What is under the soil. A bonsai's roots are kept shallow and fine, and
// when they have filled the pot they turn at the wall and run round it:
// that is a pot-bound tree, and it is why growth stops.

import { Vector3 } from 'three'
import { makeRng, rand, clamp } from './rng'
import { TNode } from './tree'

export interface RootBed {
  hx: number
  hz: number
  power: number
  /** Depth of soil under the trunk. */
  depth: number
  /** How full the pot is, 0 to 1 and a little over. */
  fill: number
}

const rho = (x: number, z: number, b: RootBed) => Math.pow(Math.pow(Math.abs(x / b.hx), b.power) + Math.pow(Math.abs(z / b.hz), b.power), 1 / b.power)

/** Grow a root system for a pot. The result is a skeleton like a tree's, hanging down from the origin. */
export function growRoots (seed: number, bed: RootBed, girth: number): TNode {
  const r = makeRng(seed ^ 0x7007)
  const root = new TNode(null, new Vector3(0, 0, 0), new Vector3(0, -1, 0), 0)
  root.radius = girth * 0.9
  const fill = clamp(bed.fill, 0.2, 1.15)
  const floor = -bed.depth + 0.012
  const mains = Math.floor(rand(r, 6, 10))

  const run = (from: TNode, heading: number, length: number, radius: number, order: number) => {
    let prev = from
    let h = heading
    const step = 0.03
    const n = Math.round(length / step)
    let y = from.pos.y
    for (let i = 1; i <= n; i++) {
      const t = i / n
      h += rand(r, -0.35, 0.35)
      y = Math.max(floor, y - step * rand(r, 0.05, order === 1 ? 0.45 : 0.25))
      let x = prev.pos.x + Math.cos(h) * step; let z = prev.pos.z + Math.sin(h) * step
      // At the wall a root cannot go on, so it turns and follows it round.
      const d = rho(x, z, bed)
      if (d > 0.9) {
        const k = 0.9 / d
        x *= k; z *= k
        const tangent = Math.atan2(z / bed.hz, x / bed.hx) + Math.PI / 2
        h = tangent + rand(r, -0.2, 0.2)
      }
      const node = new TNode(prev, new Vector3(x, y, z), new Vector3(x - prev.pos.x, y - prev.pos.y, z - prev.pos.z).normalize(), order)
      node.radius = Math.max(0.0012, radius * (1 - 0.8 * t))
      prev.radius = Math.max(prev.radius, node.radius)
      // Feeder roots: fine hairs off every main root.
      if (order < 3 && r() < (order === 1 ? 0.6 : 0.3) * fill) {
        run(node, h + (r() < 0.5 ? 1 : -1) * rand(r, 0.6, 1.4), length * rand(r, 0.25, 0.5) * (1 - t * 0.5), node.radius * 0.5, order + 1)
      }
      prev = node
    }
  }
  for (let i = 0; i < mains; i++) {
    const a = i / mains * Math.PI * 2 + rand(r, -0.25, 0.25)
    // A fuller pot has longer roots: enough, in the end, to lap the wall.
    run(root, a, Math.max(bed.hx, bed.hz) * rand(r, 0.9, 1.4) * (0.5 + 1.6 * fill), girth * rand(r, 0.26, 0.4), 1)
  }
  return root
}
