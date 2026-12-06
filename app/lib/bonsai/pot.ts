// The pot, its soil and the display stand it sits on.

import {
  Group, Mesh, LatheGeometry, BoxGeometry, SphereGeometry, BufferGeometry, Float32BufferAttribute,
  MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Color, InstancedMesh, Matrix4, Quaternion, Vector3, Euler
} from 'three'
import { makeRng, rand, pick, noise3 } from './rng'
import { soilSurface, woodSurface } from './textures'
import type { Style } from './species'

export interface PotSet {
  group: Group
  /** The pot and everything in it: turn this to turn the tree. */
  turn: Group
  /** Outer radius at the rim, top of the rim, soil level at the trunk, top of the stand. */
  radius: number
  rimY: number
  soilY: number
  standTop: number
  stand: { hx: number, hz: number }
  setMoisture (m: number): void
  /** Fertiliser cakes left on the soil, in feedings. */
  setCakes (amount: number): void
  dispose (): void
}

const GLAZES = [
  { color: '#4a2f24', roughness: 0.82, clearcoat: 0 },
  { color: '#3b2a22', roughness: 0.7, clearcoat: 0.1 },
  { color: '#86a898', roughness: 0.25, clearcoat: 0.9 },
  { color: '#1f3352', roughness: 0.2, clearcoat: 1 },
  { color: '#d8cdb4', roughness: 0.35, clearcoat: 0.6 },
  { color: '#5a1f1c', roughness: 0.22, clearcoat: 1 },
  { color: '#2f4a3a', roughness: 0.3, clearcoat: 0.8 }
]

export function buildPot (style: Style, conifer: boolean, seed: number): PotSet {
  const r = makeRng(seed)
  const g = new Group()
  const turn = new Group()
  g.add(turn)
  const disposables: Array<{ dispose(): void }> = []
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x }

  // Stand: a slab on legs. Cascades get a tall one.
  const tall = style.tallPot
  const R = tall ? rand(r, 0.25, 0.29) : rand(r, 0.4, 0.47)
  const potH = tall ? (style.id === 'kengai' ? rand(r, 0.34, 0.4) : rand(r, 0.24, 0.28)) : rand(r, 0.13, 0.17)
  const standH = 0.07 + style.stand
  const hx = R + 0.12; const hz = R + 0.08
  const sw = woodSurface('#241008', '#5a2a16', seed + 3, 26)
  keep(sw.map); keep(sw.normalMap)
  const standMat = keep(new MeshPhysicalMaterial({ map: sw.map, normalMap: sw.normalMap, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 }))
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new Mesh(keep(new BoxGeometry(w, h, d)), standMat)
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true
    g.add(m)
  }
  box(hx * 2, 0.03, hz * 2, 0, standH - 0.015, 0)
  box(hx * 2 - 0.08, 0.02, hz * 2 - 0.08, 0, standH - 0.04, 0)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    box(0.035, standH - 0.03, 0.035, sx * (hx - 0.05), (standH - 0.03) / 2, sz * (hz - 0.05))
  }
  if (style.stand > 0.2) { box(hx * 2 - 0.1, 0.018, hz * 2 - 0.1, 0, standH * 0.35, 0) }

  // Pot: a lathed profile with feet, a flared wall and a lip.
  const glaze = conifer ? pick(r, GLAZES.slice(0, 2)) : pick(r, GLAZES.slice(2))
  const wall = 0.022
  const foot = R * (tall ? 0.72 : 0.8)
  const belly = tall ? rand(r, -0.02, 0.02) : rand(r, 0, 0.03)
  const pts = [
    [foot - 0.03, 0.0], [foot, 0.0], [foot + 0.004, 0.018],
    [foot + (R - foot) * 0.55 + belly, potH * 0.5], [R - 0.012, potH - 0.03], [R, potH - 0.02], [R + 0.004, potH],
    [R - wall, potH], [R - wall - 0.004, potH - 0.035]
  ].map(([x, y]) => new Vector2(x, y))
  const potMat = keep(new MeshPhysicalMaterial({ color: glaze.color, roughness: glaze.roughness, clearcoat: glaze.clearcoat, clearcoatRoughness: 0.15 }))
  const pot = new Mesh(keep(new LatheGeometry(pts, 64)), potMat)
  pot.position.y = standH
  pot.castShadow = true; pot.receiveShadow = true
  turn.add(pot)

  // Soil: a slightly mounded disc.
  const soilR = R - wall - 0.002
  const rimY = standH + potH
  const base = rimY - 0.03
  const mound = (x: number, z: number) => {
    const d = Math.hypot(x, z) / soilR
    return 0.035 * (1 - d * d) + 0.006 * noise3(x * 9, z * 9, 1, seed)
  }
  const rings = 14; const segs = 48
  const pos: number[] = []; const uv: number[] = []; const idx: number[] = []
  pos.push(0, base + mound(0, 0), 0); uv.push(0.5, 0.5)
  for (let i = 1; i <= rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = j / segs * Math.PI * 2; const rr = soilR * i / rings
      const x = Math.cos(a) * rr; const z = Math.sin(a) * rr
      pos.push(x, base + (i === rings ? 0 : mound(x, z)), z)
      uv.push(0.5 + x * 1.6, 0.5 + z * 1.6)
    }
  }
  for (let j = 0; j < segs; j++) { idx.push(0, 1 + (j + 1) % segs, 1 + j) }
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = 1 + (i - 1) * segs + j; const b = 1 + (i - 1) * segs + (j + 1) % segs
      const c = a + segs; const d = b + segs
      idx.push(a, b, c, b, d, c)
    }
  }
  const soilGeo = keep(new BufferGeometry())
  soilGeo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  soilGeo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  soilGeo.setIndex(idx)
  soilGeo.computeVertexNormals()
  const ss = soilSurface(seed + 7)
  keep(ss.map); keep(ss.normalMap)
  const soilMat = keep(new MeshStandardMaterial({ map: ss.map, normalMap: ss.normalMap, roughness: 1 }))
  const soil = new Mesh(soilGeo, soilMat)
  soil.receiveShadow = true
  turn.add(soil)

  // Moss around the roots and a few stones.
  const mossMat = keep(new MeshStandardMaterial({ color: '#5f8a3a', roughness: 1 }))
  const mossGeo = keep(new SphereGeometry(1, 9, 6))
  const nMoss = Math.floor(rand(r, 14, 30))
  const moss = new InstancedMesh(mossGeo, mossMat, nMoss)
  const m4 = new Matrix4(); const q = new Quaternion(); const s = new Vector3(); const p = new Vector3(); const col = new Color()
  const side = rand(r, 0, Math.PI * 2)
  for (let i = 0; i < nMoss; i++) {
    const a = side + rand(r, -1.6, 1.6); const d = rand(r, 0.06, soilR * 0.9)
    p.set(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = base + mound(p.x, p.z) + 0.002
    const size = rand(r, 0.02, 0.05)
    s.set(size, size * rand(r, 0.25, 0.45), size * rand(r, 0.7, 1.2))
    q.setFromEuler(new Euler(0, rand(r, 0, 6.28), 0))
    moss.setMatrixAt(i, m4.compose(p, q, s))
    moss.setColorAt(i, col.set(pick(r, ['#6d9a42', '#567f34', '#7fa84c', '#4f7030'])))
  }
  moss.receiveShadow = true; moss.castShadow = true
  turn.add(moss)
  const stoneMat = keep(new MeshStandardMaterial({ color: '#8d8c86', roughness: 0.8, flatShading: true }))
  const stoneGeo = keep(new SphereGeometry(1, 6, 5))
  const nStone = Math.floor(rand(r, 2, 6))
  const stones = new InstancedMesh(stoneGeo, stoneMat, nStone)
  for (let i = 0; i < nStone; i++) {
    const a = side + Math.PI + rand(r, -1.2, 1.2); const d = rand(r, soilR * 0.35, soilR * 0.85)
    p.set(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = base + mound(p.x, p.z) + 0.004
    const size = rand(r, 0.014, 0.04)
    s.set(size, size * 0.6, size * rand(r, 0.7, 1.3))
    q.setFromEuler(new Euler(rand(r, -0.3, 0.3), rand(r, 0, 6.28), rand(r, -0.3, 0.3)))
    stones.setMatrixAt(i, m4.compose(p, q, s))
    stones.setColorAt(i, col.set(pick(r, ['#8d8c86', '#6f6e6a', '#a5a096', '#55585a'])))
  }
  stones.castShadow = true; stones.receiveShadow = true
  turn.add(stones)

  // Fertiliser: cakes of pressed rapeseed meal set on the soil, which
  // crumble away over a month.
  const cakeMat = keep(new MeshStandardMaterial({ color: '#6b5a3a', roughness: 1 }))
  const cakeGeo = keep(new SphereGeometry(1, 8, 6))
  const nCake = 5
  const cakes = new InstancedMesh(cakeGeo, cakeMat, nCake)
  const cakeAt: Array<{ p: Vector3, yaw: number, size: number }> = []
  for (let i = 0; i < nCake; i++) {
    const a = rand(r, 0, Math.PI * 2); const d = soilR * rand(r, 0.5, 0.8)
    const x = Math.cos(a + i * 1.26) * d; const z = Math.sin(a + i * 1.26) * d
    cakeAt.push({ p: new Vector3(x, base + mound(x, z) + 0.006, z), yaw: rand(r, 0, 6.28), size: rand(r, 0.017, 0.022) })
  }
  cakes.castShadow = true; cakes.receiveShadow = true
  cakes.count = 0
  turn.add(cakes)

  const dry = new Color(1.12, 1.08, 1.0); const wet = new Color(0.42, 0.36, 0.32)
  return {
    group: g,
    turn,
    radius: R + 0.004,
    rimY,
    soilY: base + mound(0, 0),
    standTop: standH,
    stand: { hx, hz },
    setMoisture (m: number) {
      const w = Math.min(1, Math.max(0, m))
      soilMat.color.copy(dry).lerp(wet, w)
      // Wet akadama has a dull sheen.
      soilMat.roughness = 1 - 0.4 * Math.max(0, w - 0.55) / 0.45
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
    dispose () { for (const d of disposables) { d.dispose() } }
  }
}
