// The pot, what is in it, and the display stand it sits on. Pots come in
// several shapes; the soil is a bed of separate granules; moss, stones,
// weeds and fertiliser cakes sit on top.

import {
  Group, Mesh, BoxGeometry, IcosahedronGeometry, PlaneGeometry, BufferGeometry, Float32BufferAttribute,
  MeshPhysicalMaterial, MeshStandardMaterial, Color, InstancedMesh, Matrix4, Quaternion, Vector3, Euler, DoubleSide
} from 'three'
import { makeRng, rand, pick, noise3, clamp, type Rng } from './rng'
import { soilSurface, woodSurface, mossSurface, stoneSurface, type Surface } from './textures'
import type { Style } from './species'

export type PotShape = 'round' | 'oval' | 'rect' | 'square' | 'hex' | 'drum'

/** A stone set on the soil, in the pot's own coordinates. */
export interface Stone { x: number, z: number, s: number, r: number, k: number }
export interface Weed { x: number, z: number, s: number }

export interface PotSet {
  group: Group
  /** The pot and everything in it: turn this to turn the tree. */
  turn: Group
  shape: PotShape
  /** Half-extents of the rim, and how square the outline is (2 is an ellipse). */
  hx: number
  hz: number
  power: number
  /** Largest half-extent, for rough tests. */
  radius: number
  rimY: number
  soilY: number
  standTop: number
  stand: { hx: number, hz: number }
  /** Where the trunk starts: above the soil when the tree sits on a rock. */
  baseY: number
  /** Paths the roots take down the rock, if there is one. */
  rootPaths: Vector3[][]
  /** Height of the soil under a point, or null outside the pot. */
  soilAt (x: number, z: number): number | null
  /** Whether a point is on the soil and at least `margin` (as a share of the pot) in from the wall. */
  inside (x: number, z: number, margin: number): boolean
  setMoisture (m: number): void
  /** Fertiliser cakes left on the soil, in feedings. */
  setCakes (amount: number): void
  setStones (stones: Stone[]): void
  setWeeds (weeds: Weed[]): void
  /** See through the pot to the roots. */
  setGlass (on: boolean): void
  /** Stones a new tree starts with. */
  firstStones (): Stone[]
  dispose (): void
}

const GLAZES = [
  // Unglazed clays, for conifers.
  { color: '#4a2f24', roughness: 0.86, clearcoat: 0, dark: true },
  { color: '#3b2a22', roughness: 0.74, clearcoat: 0.08, dark: true },
  { color: '#5a4038', roughness: 0.9, clearcoat: 0, dark: true },
  { color: '#2e2a2a', roughness: 0.7, clearcoat: 0.1, dark: true },
  { color: '#6a3a26', roughness: 0.82, clearcoat: 0, dark: true },
  // Glazes, for trees that flower or colour.
  { color: '#86a898', roughness: 0.25, clearcoat: 0.9, dark: false },
  { color: '#1f3352', roughness: 0.2, clearcoat: 1, dark: false },
  { color: '#d8cdb4', roughness: 0.35, clearcoat: 0.6, dark: false },
  { color: '#5a1f1c', roughness: 0.22, clearcoat: 1, dark: false },
  { color: '#2f4a3a', roughness: 0.3, clearcoat: 0.8, dark: false },
  { color: '#c9b27a', roughness: 0.4, clearcoat: 0.5, dark: false },
  { color: '#3a5a78', roughness: 0.22, clearcoat: 0.9, dark: false },
  { color: '#e6e2d6', roughness: 0.3, clearcoat: 0.7, dark: false }
]

// Painting a surface takes a noticeable fraction of a second, so pots share
// a few of each instead of painting their own.
const painted = new Map<string, Surface>()
function shared (kind: string, seed: number, make: (variant: number) => Surface): Surface {
  const variant = Math.abs(seed) % 3
  const key = `${kind}/${variant}`
  let s = painted.get(key)
  if (!s) { s = make(variant); painted.set(key, s) }
  return s
}

/** Free the surfaces the pots share. Call when the room is torn down. */
export function disposePotSurfaces () {
  for (const s of painted.values()) { s.map.dispose(); s.normalMap.dispose() }
  painted.clear()
}

/** One lumpy pebble shape, shared by every stone and granule. */
export function lump (detail: number, rough: number, seed: number) {
  const geo = new IcosahedronGeometry(1, detail)
  const p = geo.getAttribute('position')
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    v.multiplyScalar(1 + rough * noise3(v.x * 1.4, v.y * 1.4, v.z * 1.4, seed) + rough * 0.35 * noise3(v.x * 3.7, v.y * 3.7, v.z * 3.7, seed + 9))
    p.setXYZ(i, v.x, v.y, v.z)
  }
  smoothNormals(geo)
  return geo
}

/** Icosahedron vertices are not shared, so average the normals by position for a smooth stone. */
export function smoothNormals (geo: BufferGeometry) {
  geo.computeVertexNormals()
  const p = geo.getAttribute('position'); const n = geo.getAttribute('normal')
  const sum = new Map<string, Vector3>()
  const key = (i: number) => `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    const s = sum.get(k) ?? new Vector3()
    s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i)
    sum.set(k, s)
  }
  for (let i = 0; i < p.count; i++) {
    const s = (sum.get(key(i)) as Vector3).clone().normalize()
    n.setXYZ(i, s.x, s.y, s.z)
  }
}

export function buildPot (style: Style, conifer: boolean, seed: number): PotSet {
  const r = makeRng(seed)
  const g = new Group()
  const turn = new Group()
  g.add(turn)
  const disposables: Array<{ dispose(): void }> = []
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x }

  // ------------------------------------------------------------ shape
  const tall = style.tallPot
  const shape: PotShape = style.forest
    ? pick(r, ['oval', 'rect'] as const)
    : tall
      ? pick(r, ['round', 'square', 'hex'] as const)
      : pick(r, ['round', 'round', 'oval', 'oval', 'rect', 'rect', 'square', 'hex', 'drum'] as const)
  let hx: number; let hz: number; let power = 2
  let potH = tall ? (style.id === 'kengai' ? rand(r, 0.34, 0.4) : rand(r, 0.24, 0.28)) : rand(r, 0.12, 0.17)
  if (tall) {
    hx = hz = shape === 'square' ? rand(r, 0.22, 0.25) : rand(r, 0.25, 0.29)
  } else if (style.forest) {
    hx = rand(r, 0.6, 0.68); hz = hx * rand(r, 0.56, 0.64); potH = rand(r, 0.075, 0.1)
  } else if (shape === 'oval') {
    hx = rand(r, 0.46, 0.54); hz = hx * rand(r, 0.64, 0.74)
  } else if (shape === 'rect') {
    hx = rand(r, 0.44, 0.52); hz = hx * rand(r, 0.62, 0.72)
  } else if (shape === 'square') {
    hx = hz = rand(r, 0.34, 0.39); potH = rand(r, 0.15, 0.2)
  } else if (shape === 'hex') {
    hx = hz = rand(r, 0.36, 0.42); potH = rand(r, 0.15, 0.2)
  } else if (shape === 'drum') {
    hx = hz = rand(r, 0.36, 0.42); potH = rand(r, 0.17, 0.22)
  } else {
    hx = hz = rand(r, 0.4, 0.47)
  }
  if (shape === 'rect' || shape === 'square') { power = rand(r, 5, 9) }
  if (style.rock) { hx *= 1.08; hz *= 1.08 }

  /** A point on the outline at angle `a`, for half-extents of one. */
  const outline = (a: number): [number, number] => {
    const c = Math.cos(a); const s = Math.sin(a)
    if (shape === 'hex') {
      const w = Math.PI / 3
      const k = Math.cos(Math.PI / 6) / Math.cos((((a % w) + w) % w) - Math.PI / 6)
      return [c * k, s * k]
    }
    const e = 2 / power
    return [Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(s) * Math.pow(Math.abs(s), e)]
  }
  /** 0 at the centre, 1 on the outline with half-extents (ax, az). */
  const rho = (x: number, z: number, ax: number, az: number) => {
    if (shape === 'hex') {
      const [ox, oz] = outline(Math.atan2(z / az, x / ax))
      return Math.hypot(x / ax, z / az) / Math.hypot(ox, oz)
    }
    return Math.pow(Math.pow(Math.abs(x / ax), power) + Math.pow(Math.abs(z / az), power), 1 / power)
  }

  // ------------------------------------------------------------ stand
  const standH = 0.07 + style.stand
  const shx = hx + 0.12; const shz = hz + 0.08
  const sw = shared('stand', seed, v => woodSurface('#241008', '#5a2a16', 3 + v, 26))
  const standMat = keep(new MeshPhysicalMaterial({ map: sw.map, normalMap: sw.normalMap, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 }))
  standMat.normalScale.set(0.5, 0.5)
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new Mesh(keep(new BoxGeometry(w, h, d)), standMat)
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
    m.userData.info = 'stand'
    g.add(m)
  }
  box(shx * 2, 0.03, shz * 2, 0, standH - 0.015, 0)
  box(shx * 2 - 0.08, 0.02, shz * 2 - 0.08, 0, standH - 0.04, 0)
  for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    box(0.035, standH - 0.03, 0.035, fx * (shx - 0.05), (standH - 0.03) / 2, fz * (shz - 0.05))
  }
  if (style.stand > 0.2) { box(shx * 2 - 0.1, 0.018, shz * 2 - 0.1, 0, standH * 0.35, 0) }

  // ------------------------------------------------------------ pot walls
  // The outline swept up a profile: foot, wall, lip, and back down inside.
  const glaze = conifer ? pick(r, GLAZES.filter(x => x.dark)) : pick(r, GLAZES.filter(x => !x.dark))
  const wall = 0.022
  const footIn = tall ? hx * 0.26 : shape === 'drum' ? hx * 0.14 : hx * rand(r, 0.14, 0.24)
  const belly = shape === 'drum' ? -0.035 : tall ? rand(r, -0.015, 0.02) : rand(r, -0.012, 0.02)
  const lip = rand(r, 0.004, 0.016)
  // [inset from the rim outline, height]
  const profile: Array<[number, number]> = [
    [footIn + 0.03, 0], [footIn, 0], [footIn - 0.004, 0.018],
    [footIn * 0.45 + belly, potH * 0.5], [0.012, potH - 0.03], [0, potH - 0.02], [-lip, potH],
    [wall, potH], [wall + 0.004, potH - 0.04]
  ]
  const segs = 72
  const pos: number[] = []; const idx: number[] = []
  for (const [inset, y] of profile) {
    for (let j = 0; j < segs; j++) {
      const [ox, oz] = outline(j / segs * Math.PI * 2)
      pos.push(ox * (hx - inset), y, oz * (hz - inset))
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * segs + j; const b = i * segs + (j + 1) % segs
      idx.push(a, a + segs, b, b, a + segs, b + segs)
    }
  }
  const potGeo = keep(new BufferGeometry())
  potGeo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  potGeo.setIndex(idx)
  potGeo.computeVertexNormals()
  const potMat = keep(new MeshPhysicalMaterial({ color: glaze.color, roughness: glaze.roughness, clearcoat: glaze.clearcoat, clearcoatRoughness: 0.15, side: DoubleSide }))
  const pot = new Mesh(potGeo, potMat)
  pot.position.y = standH
  pot.castShadow = true; pot.receiveShadow = true
  pot.userData.info = 'pot'
  turn.add(pot)
  // Feet: three under a round pot, four under the rest.
  const feet = shape === 'round' || shape === 'drum' || shape === 'hex' ? 3 : 4
  const footGeo = keep(new BoxGeometry(0.07, 0.016, 0.05))
  for (let i = 0; i < feet; i++) {
    const a = (i + 0.5) / feet * Math.PI * 2
    const [ox, oz] = outline(a)
    const f = new Mesh(footGeo, potMat)
    f.position.set(ox * (hx - footIn - 0.05), standH + 0.002, oz * (hz - footIn - 0.05))
    f.rotation.y = -a
    turn.add(f)
  }
  // A drum pot has a row of studs under the lip.
  if (shape === 'drum') {
    const stud = new InstancedMesh(keep(new IcosahedronGeometry(0.012, 1)), potMat, 28)
    const m = new Matrix4()
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2
      stud.setMatrixAt(i, m.makeTranslation(Math.cos(a) * (hx - 0.004), standH + potH - 0.05, Math.sin(a) * (hz - 0.004)))
    }
    turn.add(stud)
  }

  // ------------------------------------------------------------ soil
  const sx = hx - wall - 0.003; const sz = hz - wall - 0.003
  const rimY = standH + potH
  const base = rimY - 0.034
  const mound = (x: number, z: number) => {
    const d = Math.min(1, rho(x, z, sx, sz))
    return 0.03 * (1 - d * d) + 0.005 * noise3(x * 9, z * 9, 1, seed)
  }
  const soilAt = (x: number, z: number) => rho(x, z, sx, sz) < 1 ? base + mound(x, z) : null
  const rings = 10
  const sp: number[] = []; const suv: number[] = []; const si: number[] = []
  sp.push(0, base + mound(0, 0), 0); suv.push(0.5, 0.5)
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < segs; j++) {
      const [ox, oz] = outline(j / segs * Math.PI * 2)
      const x = ox * sx * i / rings; const z = oz * sz * i / rings
      sp.push(x, base + (i === rings ? -0.004 : mound(x, z)), z)
      suv.push(0.5 + x * 1.6, 0.5 + z * 1.6)
    }
  }
  for (let j = 0; j < segs; j++) { si.push(0, 1 + (j + 1) % segs, 1 + j) }
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = 1 + (i - 1) * segs + j; const b = 1 + (i - 1) * segs + (j + 1) % segs
      si.push(a, b, a + segs, b, b + segs, a + segs)
    }
  }
  const soilGeo = keep(new BufferGeometry())
  soilGeo.setAttribute('position', new Float32BufferAttribute(sp, 3))
  soilGeo.setAttribute('uv', new Float32BufferAttribute(suv, 2))
  soilGeo.setIndex(si)
  soilGeo.computeVertexNormals()
  const ss = shared('soil', seed, v => soilSurface(7 + v))
  const soilMat = keep(new MeshStandardMaterial({ map: ss.map, normalMap: ss.normalMap, roughness: 1, color: '#8a7a6a' }))
  const soil = new Mesh(soilGeo, soilMat)
  soil.receiveShadow = true
  soil.userData.info = 'akadama'
  turn.add(soil)

  const m4 = new Matrix4(); const q = new Quaternion(); const s = new Vector3(); const p = new Vector3(); const col = new Color()
  /** A random point on the soil, between two fractions of the way to the wall. */
  const spot = (rr: Rng, lo: number, hi: number): [number, number] => {
    for (let k = 0; k < 40; k++) {
      const x = rand(rr, -sx, sx); const z = rand(rr, -sz, sz)
      const d = rho(x, z, sx, sz)
      if (d >= lo && d <= hi) { return [x, z] }
    }
    return [0, 0]
  }

  // The soil itself: akadama, a hard granular clay, in separate granules, with a
  // little pale pumice and dark lava among it. Each is its own small stone.
  // Eighty faces a grain, with smoothed normals: round enough to read as a pebble, cheap enough for thousands.
  const grainGeo = keep(lump(1, 0.2, seed))
  const grainMat = keep(new MeshStandardMaterial({ roughness: 0.96 }))
  const nGrain = Math.round(clamp(sx * sz * 7200, 520, 1900))
  const grains = new InstancedMesh(grainGeo, grainMat, nGrain)
  const palette = ['#9a7350', '#86603f', '#a8845c', '#7a5638', '#b08e66', '#8f6a48', '#96704c', '#c9c2b0', '#b8b0a0', '#4a3a34', '#5c3a30']
  for (let i = 0; i < nGrain; i++) {
    const [x, z] = spot(r, 0.07, 0.985)
    const size = rand(r, 0.0085, 0.0155)
    p.set(x, base + mound(x, z) + size * 0.35, z)
    s.set(size * rand(r, 0.85, 1.25), size * rand(r, 0.6, 0.9), size * rand(r, 0.85, 1.25))
    q.setFromEuler(new Euler(rand(r, -0.5, 0.5), rand(r, 0, 6.28), rand(r, -0.5, 0.5)))
    grains.setMatrixAt(i, m4.compose(p, q, s))
    grains.setColorAt(i, col.set(palette[Math.floor(Math.pow(r(), 1.5) * palette.length)] as string).multiplyScalar(rand(r, 0.8, 1.1)))
  }
  grains.receiveShadow = true
  grains.userData.info = 'akadama'
  turn.add(grains)

  // ------------------------------------------------------------ moss
  // Cushions of moss: overlapping mounds with a velvet sheen, in patches
  // that favour one side of the trunk.
  const ms = shared('moss', seed, (v) => { const m = mossSurface(11 + v); m.map.repeat.set(3, 2); m.normalMap.repeat.set(3, 2); return m })
  const mossMat = keep(new MeshPhysicalMaterial({ map: ms.map, normalMap: ms.normalMap, roughness: 1, sheen: 1, sheenRoughness: 0.6, sheenColor: new Color('#b6d878') }))
  mossMat.normalScale.set(1.6, 1.6)
  const mossGeo = keep(lump(2, 0.2, seed + 2))
  const patches = Math.floor(rand(r, 2, 5))
  const mossAt: Array<[number, number, number]> = []
  for (let k = 0; k < patches; k++) {
    const [cx, cz] = spot(r, 0.12, 0.8)
    const n = Math.floor(rand(r, 4, 11))
    const reach = rand(r, 0.04, 0.1)
    for (let i = 0; i < n; i++) {
      const a = rand(r, 0, 6.28); const d = reach * Math.sqrt(r())
      const x = cx + Math.cos(a) * d; const z = cz + Math.sin(a) * d
      if (rho(x, z, sx, sz) < 0.93) { mossAt.push([x, z, rand(r, 0.022, 0.05) * (1 - 0.4 * d / reach)]) }
    }
  }
  const moss = new InstancedMesh(mossGeo, mossMat, Math.max(1, mossAt.length))
  mossAt.forEach(([x, z, size], i) => {
    p.set(x, base + mound(x, z) + size * 0.08, z)
    s.set(size * rand(r, 0.9, 1.3), size * rand(r, 0.34, 0.5), size * rand(r, 0.9, 1.3))
    q.setFromEuler(new Euler(0, rand(r, 0, 6.28), 0))
    moss.setMatrixAt(i, m4.compose(p, q, s))
    moss.setColorAt(i, col.set(pick(r, ['#8fb85a', '#7aa648', '#9cc264', '#6c9440', '#86b050'])).multiplyScalar(rand(r, 0.85, 1.1)))
  })
  moss.count = mossAt.length
  moss.receiveShadow = true; moss.castShadow = true
  moss.userData.info = 'potmoss'
  turn.add(moss)

  // ------------------------------------------------------------ stones
  const st = shared('stone', seed, v => stoneSurface(13 + v))
  const stoneMat = keep(new MeshStandardMaterial({ map: st.map, normalMap: st.normalMap, roughness: 0.85 }))
  const stoneGeo = keep(lump(3, 0.26, seed + 4))
  const MAX_STONES = 24
  const stones = new InstancedMesh(stoneGeo, stoneMat, MAX_STONES)
  stones.count = 0
  // Few and small, and placed after the mesh is made: never worth culling.
  stones.frustumCulled = false
  stones.castShadow = true; stones.receiveShadow = true
  stones.userData.info = 'stone'
  turn.add(stones)

  // ------------------------------------------------------------ the rock
  // Root over rock: a standing stone, with the tree on its shoulder.
  let baseY = base + mound(0, 0)
  const rootPaths: Vector3[][] = []
  if (style.rock) {
    const R = rand(r, 0.15, 0.19); const RH = rand(r, 0.24, 0.3)
    const centre = new Vector3(0, base + RH * 0.42, 0)
    const k = seed % 97
    /** Surface of the rock along a direction from its centre. */
    const face = (d: Vector3, lift = 0) => {
      const f = 1 + 0.26 * noise3(d.x * 1.5 + k, d.y * 1.5, d.z * 1.5, seed) + 0.1 * noise3(d.x * 4 + k, d.y * 4, d.z * 4, seed + 3)
      return new Vector3(centre.x + d.x * (R * f + lift), centre.y + d.y * (RH * f + lift), centre.z + d.z * (R * f + lift))
    }
    // The tree stands a little off the summit; slide the rock so that point is over the middle of the pot.
    const seat = new Vector3(0.18, 0.96, 0.2).normalize()
    const top = face(seat, 0.004)
    centre.x -= top.x; centre.z -= top.z
    baseY = top.y
    const geo = keep(new IcosahedronGeometry(1, 4))
    const gp = geo.getAttribute('position')
    const d = new Vector3()
    for (let i = 0; i < gp.count; i++) {
      d.fromBufferAttribute(gp, i).normalize()
      const v = face(d)
      gp.setXYZ(i, v.x, v.y, v.z)
    }
    smoothNormals(geo)
    const rockTex = keep(st.map.clone()); rockTex.repeat.set(2, 2)
    const rockMat = keep(new MeshStandardMaterial({ map: rockTex, normalMap: st.normalMap, roughness: 0.9, color: '#b8b4aa' }))
    const rock = new Mesh(geo, rockMat)
    rock.castShadow = true; rock.receiveShadow = true
    rock.userData.info = 'ishizuki'
    turn.add(rock)
    const nRoot = Math.floor(rand(r, 5, 8))
    for (let i = 0; i < nRoot; i++) {
      const az = i / nRoot * Math.PI * 2 + rand(r, -0.3, 0.3)
      const path: Vector3[] = [new Vector3(0, baseY + 0.02, 0)]
      for (let j = 1; j <= 9; j++) {
        const t = j / 9
        const polar = 0.25 + t * 1.7
        const a = az + Math.sin(t * 5 + i) * 0.22
        d.set(Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a))
        // Roots start at the trunk and spread out onto the face of the stone.
        const pt = face(d, 0.006)
        const w = Math.min(1, t * 2.5)
        path.push(new Vector3(pt.x * w, Math.max(base - 0.01, pt.y * w + (baseY + 0.01) * (1 - w)), pt.z * w))
      }
      rootPaths.push(path)
    }
  }

  // ------------------------------------------------------------ weeds
  const weedGeo = keep(new PlaneGeometry(1, 1))
  weedGeo.translate(0, 0.5, 0)
  const weedMat = keep(new MeshStandardMaterial({ color: '#8fd04a', roughness: 0.8, side: DoubleSide }))
  const MAX_WEEDS = 10
  const weeds = new InstancedMesh(weedGeo, weedMat, MAX_WEEDS * 3)
  weeds.count = 0
  weeds.frustumCulled = false
  weeds.userData.info = 'weed'
  turn.add(weeds)

  // ------------------------------------------------------------ fertiliser
  // Cakes of pressed rapeseed meal set on the soil, which crumble away over a month.
  const cakeMat = keep(new MeshStandardMaterial({ color: '#6b5a3a', roughness: 1 }))
  const cakeGeo = keep(lump(1, 0.12, seed + 6))
  const nCake = 5
  const cakes = new InstancedMesh(cakeGeo, cakeMat, nCake)
  const cakeAt: Array<{ p: Vector3, yaw: number, size: number }> = []
  for (let i = 0; i < nCake; i++) {
    const [x, z] = spot(r, 0.5, 0.82)
    cakeAt.push({ p: new Vector3(x, base + mound(x, z) + 0.012, z), yaw: rand(r, 0, 6.28), size: rand(r, 0.019, 0.024) })
  }
  cakes.castShadow = true; cakes.receiveShadow = true
  cakes.count = 0
  cakes.frustumCulled = false
  cakes.userData.info = 'cakes'
  turn.add(cakes)

  const dry = new Color(1.1, 1.06, 1.0); const wet = new Color(0.5, 0.42, 0.36)
  return {
    group: g,
    turn,
    shape,
    hx,
    hz,
    power: shape === 'hex' ? 2 : power,
    radius: Math.max(hx, hz) + 0.004,
    rimY,
    soilY: base + mound(0, 0),
    standTop: standH,
    stand: { hx: shx, hz: shz },
    baseY,
    rootPaths,
    soilAt,
    inside: (x: number, z: number, margin: number) => rho(x, z, sx, sz) < 1 - margin,
    setMoisture (m: number) {
      const w = Math.min(1, Math.max(0, m))
      grainMat.color.copy(dry).lerp(wet, w)
      soilMat.color.set('#8a7a6a').multiplyScalar(1 - 0.5 * w)
      // Wet akadama has a dull sheen.
      grainMat.roughness = 0.96 - 0.4 * Math.max(0, w - 0.55) / 0.45
    },
    setCakes (amount: number) {
      // Each feeding is two or three cakes; they shrink as they are used up.
      const n = Math.min(nCake, Math.ceil(amount * 2.5))
      for (let i = 0; i < n; i++) {
        const c = cakeAt[i] as { p: Vector3, yaw: number, size: number }
        const left = Math.min(1, Math.max(0.25, amount * 2.5 - i + 0.25))
        s.set(c.size * left, c.size * 0.62 * left, c.size * left)
        q.setFromEuler(new Euler(0, c.yaw, 0))
        cakes.setMatrixAt(i, m4.compose(c.p, q, s))
      }
      cakes.count = n
      cakes.instanceMatrix.needsUpdate = true
    },
    setStones (list: Stone[]) {
      const n = Math.min(MAX_STONES, list.length)
      // A stone must sit wholly on the soil: pull in any that would overhang the rim.
      for (const o of list) {
        for (let k = 0; k < 12 && rho(o.x, o.z, sx, sz) > 0.84 - o.s; k++) { o.x *= 0.94; o.z *= 0.94 }
      }
      for (let i = 0; i < n; i++) {
        const o = list[i] as Stone
        const rr = makeRng(o.k)
        const y = soilAt(o.x, o.z) ?? base
        p.set(o.x, y + o.s * 0.28, o.z)
        s.set(o.s * rand(rr, 0.9, 1.3), o.s * rand(rr, 0.55, 0.85), o.s * rand(rr, 0.8, 1.1))
        q.setFromEuler(new Euler(rand(rr, -0.25, 0.25), o.r, rand(rr, -0.25, 0.25)))
        stones.setMatrixAt(i, m4.compose(p, q, s))
        stones.setColorAt(i, col.set(pick(rr, ['#b4b2a8', '#8f8e88', '#c8c2b4', '#77787a', '#a39a8a'])))
      }
      stones.count = n
      stones.instanceMatrix.needsUpdate = true
      if (stones.instanceColor) { stones.instanceColor.needsUpdate = true }
    },
    setWeeds (list: Weed[]) {
      let k = 0
      for (const w of list.slice(0, MAX_WEEDS)) {
        const y = soilAt(w.x, w.z) ?? base
        for (let b = 0; b < 3; b++) {
          const a = b * 2.1 + w.x * 40
          p.set(w.x, y, w.z)
          q.setFromEuler(new Euler(0.35 * Math.cos(a), a, 0.35 * Math.sin(a)))
          s.set(0.006 + 0.004 * w.s, 0.02 + 0.045 * w.s, 1)
          weeds.setMatrixAt(k++, m4.compose(p, q, s))
        }
      }
      weeds.count = k
      weeds.instanceMatrix.needsUpdate = true
    },
    setGlass (on: boolean) {
      potMat.transparent = on; potMat.opacity = on ? 0.22 : 1; potMat.depthWrite = !on
      potMat.needsUpdate = true
      soil.visible = !on; grains.visible = !on; moss.visible = !on; cakes.visible = !on
    },
    firstStones () {
      const out: Stone[] = []
      const n = Math.floor(rand(r, 1, 4))
      for (let i = 0; i < n; i++) {
        const [x, z] = spot(r, 0.4, 0.85)
        out.push({ x, z, s: rand(r, 0.022, 0.05), r: rand(r, 0, 6.28), k: Math.floor(r() * 1e6) })
      }
      return out
    },
    dispose () { for (const d of disposables) { d.dispose() } }
  }
}
