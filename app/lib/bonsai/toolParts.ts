// Parts for the hand tools, the roll they lie in and the watering can: a
// small triangle modeller (lofts, tubes, creased normals), the painted
// steel, copper, leather and cloth, and the objects built from them.
// Dimensions are written in millimetres of the real tool and scaled once.

import {
  BufferGeometry, Float32BufferAttribute, Vector3, Vector2, Matrix4, CatmullRomCurve3, Group, Mesh, MeshStandardMaterial, DoubleSide,
  CylinderGeometry, SphereGeometry, LatheGeometry, Shape, ExtrudeGeometry, PlaneGeometry, type Texture, type Object3D
} from 'three'
import { canvas, tex, normalFromHeight, hex, mix, type RGB } from './textures'
import { clamp, lerp, smooth, pfbm2, pworley2 } from './rng'
import type { ToolId } from './store'

/** One millimetre, in scene units. */
export const MM = 1 / 400
/** Texture tiles per millimetre: a tile covers 25 mm. */
const UVK = 1 / 25

type Keep = <T extends { dispose(): void }>(x: T) => T

const V = (x: number, y: number, z = 0) => new Vector3(x, y, z)
const A = new Vector3(); const B = new Vector3(); const C = new Vector3()

// ---------------------------------------------------------------- modeller

/**
 * A bag of triangles being built up, in millimetres. Each corner carries a
 * texture coordinate and a shade (a multiplier on the colour, used for the
 * bright wear along chamfers). `build` works out normals that are smooth
 * across gentle folds and sharp across hard ones.
 */
export class Soup {
  private pos: number[] = []
  private uv: number[] = []
  private col: number[] = []

  private corner (p: Vector3, u: number, v: number, s: number) {
    this.pos.push(p.x, p.y, p.z); this.uv.push(u, v); this.col.push(s, s, s)
  }

  private tri (a: Vector3, b: Vector3, c: Vector3, ua: number, va: number, ub: number, vb: number, uc: number, vc: number, s: number) {
    if (A.subVectors(b, a).cross(B.subVectors(c, a)).lengthSq() < 1e-10) { return }
    this.corner(a, ua, va, s); this.corner(b, ub, vb, s); this.corner(c, uc, vc, s)
  }

  /** Skin a row of rings, each with the same number of points. */
  loft (rings: Vector3[][], o: { closed?: boolean, capStart?: boolean, capEnd?: boolean, shade?: (j: number, k: number) => number } = {}) {
    const closed = o.closed !== false
    const n = (rings[0] as Vector3[]).length
    const seg = closed ? n : n - 1
    const around = rings.map((r) => {
      const u = [0]
      for (let k = 0; k < seg; k++) { u.push((u[k] as number) + (r[k] as Vector3).distanceTo(r[(k + 1) % n] as Vector3) * UVK) }
      return u
    })
    const mid = rings.map(r => r.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / n))
    const along = [0]
    for (let j = 1; j < rings.length; j++) { along.push((along[j - 1] as number) + (mid[j] as Vector3).distanceTo(mid[j - 1] as Vector3) * UVK) }
    for (let j = 0; j < rings.length - 1; j++) {
      const r0 = rings[j] as Vector3[]; const r1 = rings[j + 1] as Vector3[]
      const u0 = around[j] as number[]; const u1 = around[j + 1] as number[]
      const v0 = along[j] as number; const v1 = along[j + 1] as number
      for (let k = 0; k < seg; k++) {
        const k1 = (k + 1) % n
        const s = o.shade ? o.shade(j, k) : 1
        const a = r0[k] as Vector3; const b = r0[k1] as Vector3; const c = r1[k1] as Vector3; const d = r1[k] as Vector3
        this.tri(a, c, b, u0[k] as number, v0, u1[k + 1] as number, v1, u0[k + 1] as number, v0, s)
        this.tri(a, d, c, u0[k] as number, v0, u1[k] as number, v1, u1[k + 1] as number, v1, s)
      }
    }
    const cap = (j: number, flip: boolean) => {
      const r = rings[j] as Vector3[]; const c = mid[j] as Vector3
      for (let k = 0; k < n; k++) {
        const a = r[k] as Vector3; const b = r[(k + 1) % n] as Vector3
        const uvs = [a, b, c].map(p => [p.x * UVK + p.z * UVK, p.y * UVK] as const)
        const [ua, ub, uc] = uvs as [readonly [number, number], readonly [number, number], readonly [number, number]]
        if (flip) { this.tri(a, c, b, ua[0], ua[1], uc[0], uc[1], ub[0], ub[1], 1) } else { this.tri(a, b, c, ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], 1) }
      }
    }
    if (o.capStart) { cap(0, false) }
    if (o.capEnd) { cap(rings.length - 1, true) }
    return this
  }

  /**
   * A rod along a smooth curve through `pts`. `r(t)` gives its half width in
   * the plane of the tool and its half thickness across it; `power` above 2
   * squares the section off. The ends can be rounded over.
   */
  tube (pts: Vector3[], o: { r: (t: number) => [number, number], n?: number, m?: number, power?: number, round?: 'both' | 'start' | 'end' | 'none', shade?: (t: number, k: number) => number, up?: Vector3 }) {
    const curve = new CatmullRomCurve3(pts, false, 'centripetal')
    const n = o.n ?? pts.length * 6
    const m = o.m ?? 10
    const e = 2 / (o.power ?? 2)
    const up = o.up ?? V(0, 0, 1)
    const rings: Vector3[][] = []
    const ts: number[] = []
    const ring = (c: Vector3, T: Vector3, a: number, b: number) => {
      const N = new Vector3().crossVectors(up, T)
      if (N.lengthSq() < 1e-8) { N.set(1, 0, 0) }
      N.normalize()
      const W = new Vector3().crossVectors(T, N)
      const out: Vector3[] = []
      for (let k = 0; k < m; k++) {
        const f = (k / m) * Math.PI * 2
        const cx = Math.sign(Math.cos(f)) * Math.pow(Math.abs(Math.cos(f)), e)
        const sx = Math.sign(Math.sin(f)) * Math.pow(Math.abs(Math.sin(f)), e)
        out.push(new Vector3().copy(c).addScaledVector(N, a * cx).addScaledVector(W, b * sx))
      }
      return out
    }
    const dome = (t: number, sign: number) => {
      const c = curve.getPointAt(t); const T = curve.getTangentAt(t)
      const [a, b] = o.r(t)
      const out: Vector3[][] = []
      for (const deg of [35, 62, 82]) {
        const f = deg * Math.PI / 180
        out.push(ring(new Vector3().copy(c).addScaledVector(T, sign * Math.min(a, b) * Math.sin(f)), T, a * Math.cos(f), b * Math.cos(f)))
      }
      return out
    }
    const round = o.round ?? 'both'
    if (round === 'both' || round === 'start') { for (const r of dome(0, -1).reverse()) { rings.push(r); ts.push(0) } }
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const [a, b] = o.r(t)
      rings.push(ring(curve.getPointAt(t), curve.getTangentAt(t), a, b)); ts.push(t)
    }
    if (round === 'both' || round === 'end') { for (const r of dome(1, 1)) { rings.push(r); ts.push(1) } }
    const shade = o.shade
    return this.loft(rings, { capStart: true, capEnd: true, shade: shade ? (j, k) => shade(ts[j] as number, k) : undefined })
  }

  /** Take in a Three.js geometry (and dispose of it), moved by `m`. */
  add (geo: BufferGeometry, m?: Matrix4, shade = 1, uvScale = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo
    const p = g.getAttribute('position'); const t = g.getAttribute('uv')
    for (let i = 0; i < p.count; i += 3) {
      const q = [0, 1, 2].map((k) => {
        const v = new Vector3().fromBufferAttribute(p, i + k)
        return m ? v.applyMatrix4(m) : v
      }) as [Vector3, Vector3, Vector3]
      const u = (k: number) => t ? t.getX(i + k) * uvScale : 0
      const w = (k: number) => t ? t.getY(i + k) * uvScale : 0
      this.tri(q[0], q[1], q[2], u(0), w(0), u(1), w(1), u(2), w(2), shade)
    }
    if (g !== geo) { g.dispose() }
    geo.dispose()
    return this
  }

  get empty () { return this.pos.length === 0 }

  /** The finished geometry, scaled into scene units. Folds sharper than `crease` radians stay sharp. */
  build (scale = MM, crease = 0.75): BufferGeometry {
    const P = this.pos
    const count = P.length / 9
    const fn = new Float32Array(count * 3); const area = new Float32Array(count)
    const at = new Map<string, number[]>()
    const key = (i: number) => `${Math.round((P[i] as number) * 500)},${Math.round((P[i + 1] as number) * 500)},${Math.round((P[i + 2] as number) * 500)}`
    for (let f = 0; f < count; f++) {
      const i = f * 9
      A.set((P[i + 3] as number) - (P[i] as number), (P[i + 4] as number) - (P[i + 1] as number), (P[i + 5] as number) - (P[i + 2] as number))
      B.set((P[i + 6] as number) - (P[i] as number), (P[i + 7] as number) - (P[i + 1] as number), (P[i + 8] as number) - (P[i + 2] as number))
      C.crossVectors(A, B)
      area[f] = C.length()
      C.normalize()
      fn[f * 3] = C.x; fn[f * 3 + 1] = C.y; fn[f * 3 + 2] = C.z
      for (let c = 0; c < 3; c++) {
        const k = key(i + c * 3)
        const list = at.get(k)
        if (list) { list.push(f) } else { at.set(k, [f]) }
      }
    }
    const cos = Math.cos(crease)
    const nor = new Float32Array(P.length)
    for (let f = 0; f < count; f++) {
      const nx = fn[f * 3] as number; const ny = fn[f * 3 + 1] as number; const nz = fn[f * 3 + 2] as number
      for (let c = 0; c < 3; c++) {
        const i = f * 9 + c * 3
        let x = 0; let y = 0; let z = 0
        for (const g of at.get(key(i)) as number[]) {
          const gx = fn[g * 3] as number; const gy = fn[g * 3 + 1] as number; const gz = fn[g * 3 + 2] as number
          if (gx * nx + gy * ny + gz * nz >= cos) { const w = area[g] as number; x += gx * w; y += gy * w; z += gz * w }
        }
        const l = Math.hypot(x, y, z) || 1
        nor[i] = x / l; nor[i + 1] = y / l; nor[i + 2] = z / l
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(P.map(v => v * scale), 3))
    geo.setAttribute('normal', new Float32BufferAttribute(nor, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('color', new Float32BufferAttribute(this.col, 3))
    return geo
  }
}

/** A ring in the plane across a blade: `pts` are (x, z) at height `y`. */
const section = (y: number, pts: Array<[number, number]>) => pts.map(([x, z]) => V(x, y, z))

/** A ring that is an ellipse (or, with `power` above 2, a rounded box) across the y axis. */
function oval (y: number, a: number, b: number, m: number, power = 2, cx = 0) {
  const e = 2 / power
  const out: Vector3[] = []
  for (let k = 0; k < m; k++) {
    const f = (k / m) * Math.PI * 2
    out.push(V(cx + a * Math.sign(Math.cos(f)) * Math.pow(Math.abs(Math.cos(f)), e), y, b * Math.sign(Math.sin(f)) * Math.pow(Math.abs(Math.sin(f)), e)))
  }
  return out
}

/** Cane or cord bound round a handle from `y0` down to `y1`: a sleeve with a groove between turns. */
function binding (soup: Soup, y0: number, y1: number, r: (y: number) => [number, number], pitch: number, power: number, m = 14) {
  const turns = Math.max(1, Math.round(Math.abs(y1 - y0) / pitch))
  const rings: Vector3[][] = []
  const steps = [0, 0.14, 0.5, 0.86]
  const lift = [0, 0.75, 1, 0.75]
  for (let i = 0; i <= turns; i++) {
    for (let s = 0; s < steps.length; s++) {
      if (i === turns && s > 0) { break }
      const y = lerp(y0, y1, (i + (steps[s] as number)) / turns)
      const [a, b] = r(y)
      const h = 0.15 + 0.6 * (lift[s] as number)
      rings.push(oval(y, a + h, b + h, m, power))
    }
  }
  return soup.loft(rings, { capStart: true, capEnd: true, shade: j => 0.82 + 0.3 * (((j * 7919) % 13) / 13) })
}

// ---------------------------------------------------------------- surfaces

interface Maps { map: Texture, normalMap: Texture, orm: Texture }

/** Paint colour, height, roughness and metalness together; the last two go to the green and blue of one map. */
function paintMaps (W: number, H: number, strength: number, fn: (u: number, v: number) => { c: RGB, h: number, r: number, m: number }): Maps {
  const col = canvas(W, H); const orm = canvas(W, H)
  const ci = col.ctx.createImageData(W, H); const oi = orm.ctx.createImageData(W, H)
  const height = new Float32Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = fn(x / W, y / H)
      const i = (y * W + x) * 4
      ci.data[i] = o.c[0]; ci.data[i + 1] = o.c[1]; ci.data[i + 2] = o.c[2]; ci.data[i + 3] = 255
      oi.data[i] = 255; oi.data[i + 1] = clamp(o.r) * 255; oi.data[i + 2] = clamp(o.m) * 255; oi.data[i + 3] = 255
      height[y * W + x] = o.h
    }
  }
  col.ctx.putImageData(ci, 0, 0); orm.ctx.putImageData(oi, 0, 0)
  return { map: tex(col.c), normalMap: tex(normalFromHeight(height, W, H, strength), { srgb: false }), orm: tex(orm.c, { srgb: false }) }
}

/** Forged steel under black oxide: hammer facets, mill scale, a few pits, the high spots rubbed grey. */
function forgedMaps (): Maps {
  const base = hex('#19191c'); const scaleC = hex('#2c2b2d'); const blue = hex('#252d3a'); const brown = hex('#34271e'); const bare = hex('#74777c')
  return paintMaps(256, 256, 3.2, (u, v) => {
    const blow = pworley2(u * 7, v * 7, 7, 7, 11)
    const facet = smooth(0.05, 0.8, blow.f1)
    const scale = pfbm2(u * 36, v * 36, 36, 36, 3, 5)
    const pit = pworley2(u * 40, v * 40, 40, 40, 7)
    const pits = pit.id > 0.72 ? 1 - smooth(0.05, 0.3, pit.f1) : 0
    const heat = pfbm2(u * 3, v * 3, 3, 3, 3, 9)
    const rubbed = smooth(0.55, 0.9, facet) * smooth(0.45, 0.75, scale)
    let c = mix(base, scaleC, scale)
    c = mix(c, blue, smooth(0.55, 0.85, heat) * 0.55)
    c = mix(c, brown, smooth(0.55, 0.85, 1 - heat) * 0.45)
    c = mix(c, bare, rubbed * 0.16)
    c = mix(c, hex('#0c0c0d'), pits * 0.7)
    return { c, h: facet * 0.6 + scale * 0.28 - pits * 0.5, r: 0.5 - rubbed * 0.14 + pits * 0.25 + scale * 0.14, m: 0.85 - pits * 0.4 }
  })
}

/** Planished copper: overlapping hammer marks, tarnish in the hollows and a little verdigris. */
function copperMaps (): Maps {
  const bright = hex('#c9834c'); const warm = hex('#a8643a'); const dark = hex('#6e3f28'); const green = hex('#5f9482')
  return paintMaps(256, 256, 2.6, (u, v) => {
    const a = pworley2(u * 9, v * 9, 9, 9, 3)
    const b = pworley2(u * 9 + 0.5, v * 9 + 0.5, 9, 9, 17)
    const dish = Math.min(smooth(0, 0.7, a.f1), 0.25 + smooth(0, 0.7, b.f1))
    const cloud = pfbm2(u * 4, v * 4, 4, 4, 4, 21)
    const fine = pfbm2(u * 60, v * 60, 60, 60, 2, 2)
    const patina = smooth(0.62, 0.8, cloud) * smooth(0.45, 0.9, dish) * (0.5 + 0.5 * fine)
    let c = mix(bright, warm, cloud)
    c = mix(c, dark, smooth(0.35, 1, dish) * 0.55 + fine * 0.12)
    c = mix(c, green, patina * 0.6)
    return { c, h: dish * 0.8 + fine * 0.06, r: 0.26 + dish * 0.2 + patina * 0.4 + fine * 0.08, m: 1 - patina * 0.7 }
  })
}

/** Vegetable-tanned leather: pebbled grain, creases, the colour worn uneven. */
function leatherMaps (): Maps {
  const a = hex('#6b4226'); const b = hex('#4a2a17'); const d = hex('#2a160c')
  return paintMaps(256, 256, 2.2, (u, v) => {
    const g = pworley2(u * 34, v * 34, 34, 34, 4)
    const grain = smooth(0.02, 0.32, g.f2 - g.f1)
    const crease = Math.abs(pfbm2(u * 5, v * 5, 5, 5, 3, 8) - 0.5) * 2
    const wear = pfbm2(u * 2, v * 2, 2, 2, 4, 12)
    let c = mix(b, a, wear)
    c = mix(d, c, 0.55 + 0.45 * grain)
    c = mix(d, c, smooth(0, 0.12, crease) * 0.35 + 0.65)
    return { c, h: grain * 0.6 + smooth(0, 0.1, crease) * 0.4, r: 0.62 + 0.25 * (1 - grain) + 0.1 * wear, m: 0 }
  })
}

/** Indigo-dyed cotton: a plain weave with slubs, faded a little in patches. */
function clothMaps (): Maps {
  const deep = hex('#172238'); const mid = hex('#25385a'); const pale = hex('#3d5478')
  return paintMaps(256, 256, 2.4, (u, v) => {
    const n = 64
    const x = u * n; const y = v * n
    const over = (Math.floor(x) + Math.floor(y)) % 2 === 0
    const fx = x % 1; const fy = y % 1
    const dome = Math.sin((over ? fy : fx) * Math.PI) * (0.7 + 0.3 * Math.sin((over ? fx : fy) * Math.PI))
    const slub = pfbm2(u * (over ? 8 : 64), v * (over ? 64 : 8), over ? 8 : 64, over ? 64 : 8, 2, 3)
    const fade = pfbm2(u * 3, v * 3, 3, 3, 3, 14)
    let c = mix(deep, mid, slub * 0.7 + fade * 0.4)
    c = mix(c, pale, smooth(0.6, 0.9, slub) * 0.35)
    c = mix(hex('#0d1528'), c, 0.45 + 0.55 * dome)
    return { c, h: dome, r: 0.95, m: 0 }
  })
}

/** Pale magnolia wood for handles, the grain running along the handle. */
function handleWood (): Maps {
  const a = hex('#c8a26a'); const b = hex('#b48c56'); const d = hex('#8a6336')
  return paintMaps(128, 256, 1.4, (u, v) => {
    const warp = pfbm2(u * 2, v * 2, 2, 2, 3, 31)
    const g = 0.5 + 0.5 * Math.sin((u * 9 + warp * 1.6) * Math.PI * 2)
    const pore = pfbm2(u * 64, v * 6, 64, 6, 2, 33)
    const hand = pfbm2(u * 2, v * 3, 2, 3, 3, 35)
    let c = mix(a, b, Math.pow(g, 1.8) * 0.45 + pore * 0.4)
    c = mix(c, d, smooth(0.55, 0.9, hand) * 0.4)
    return { c, h: g * 0.4 + pore * 0.6, r: 0.5 + pore * 0.2 - smooth(0.55, 0.9, hand) * 0.12, m: 0 }
  })
}

/** The maker's mark, struck into the steel: two characters in a cartouche. */
function stampTexture () {
  const { c, ctx } = canvas(96, 160)
  ctx.clearRect(0, 0, 96, 160)
  const draw = (dx: number, dy: number, style: string) => {
    ctx.strokeStyle = style; ctx.fillStyle = style; ctx.lineWidth = 4
    ctx.beginPath(); ctx.roundRect(8 + dx, 8 + dy, 80, 144, 16); ctx.stroke()
    ctx.font = '700 58px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Songti SC", serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('松', 48 + dx, 50 + dy); ctx.fillText('風', 48 + dx, 112 + dy)
  }
  // A light lip on the lower right of each stroke makes it read as cut in.
  draw(1.5, 1.5, 'rgba(150,152,158,0.55)')
  draw(0, 0, 'rgba(4,4,5,0.92)')
  return tex(c, { repeat: false })
}

/** The face of the rose: brass with rings of fine holes. */
function roseTexture () {
  const { c, ctx } = canvas(128, 128)
  ctx.fillStyle = '#b3893c'; ctx.fillRect(0, 0, 128, 128)
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,232,170,0.35)'); g.addColorStop(1, 'rgba(70,40,10,0.45)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = '#1c1206'
  ctx.beginPath(); ctx.arc(64, 64, 2.2, 0, 7); ctx.fill()
  for (let ring = 1; ring <= 5; ring++) {
    const n = ring * 7
    for (let i = 0; i < n; i++) {
      const f = (i / n) * Math.PI * 2 + ring * 0.4
      ctx.beginPath(); ctx.arc(64 + Math.cos(f) * ring * 10.5, 64 + Math.sin(f) * ring * 10.5, 2.2, 0, 7); ctx.fill()
    }
  }
  return tex(c, { repeat: false })
}

export interface ToolMats {
  forged: MeshStandardMaterial
  ground: MeshStandardMaterial
  brass: MeshStandardMaterial
  wood: MeshStandardMaterial
  rattan: MeshStandardMaterial
  leather: MeshStandardMaterial
  cloth: MeshStandardMaterial
  thread: MeshStandardMaterial
  stamp: MeshStandardMaterial
}

export function toolMaterials (keep: Keep): ToolMats {
  const own = (m: Maps) => { keep(m.map); keep(m.normalMap); keep(m.orm); return m }
  const pbr = (m: Maps, normal: number, extra: object = {}) => keep(new MeshStandardMaterial({
    map: m.map, normalMap: m.normalMap, normalScale: new Vector2(normal, normal), roughnessMap: m.orm, metalnessMap: m.orm, roughness: 1, metalness: 1, vertexColors: true, side: DoubleSide, ...extra
  }))
  const forged = own(forgedMaps()); const leather = own(leatherMaps()); const cloth = own(clothMaps()); const wood = own(handleWood())
  const stamp = keep(stampTexture())
  return {
    forged: pbr(forged, 0.4),
    // The ground bevels and bright parts: bare steel. It is laid over the forged body, so it is pulled forward a hair.
    ground: keep(new MeshStandardMaterial({ color: '#c4c8cf', roughness: 0.27, metalness: 1, vertexColors: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    brass: keep(new MeshStandardMaterial({ color: '#b48f45', roughness: 0.34, metalness: 1, vertexColors: true, side: DoubleSide })),
    wood: pbr(wood, 0.16, { metalness: 0 }),
    rattan: keep(new MeshStandardMaterial({ color: '#c79f5c', roughness: 0.55, vertexColors: true, side: DoubleSide })),
    leather: pbr(leather, 0.9, { metalness: 0 }),
    cloth: pbr(cloth, 0.8, { metalness: 0 }),
    thread: keep(new MeshStandardMaterial({ color: '#d9c48f', roughness: 0.85 })),
    stamp: keep(new MeshStandardMaterial({ map: stamp, transparent: true, roughness: 0.7, metalness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  }
}

// ---------------------------------------------------------------- the tools

export interface Built {
  id: ToolId
  group: Group
  /** The two halves that swing about the pivot (or spring apart), if the tool has them. */
  a: Object3D | null
  b: Object3D | null
  /** How it meets the wood: jaws close round it, tweezers pinch it, an edge is laid on it. */
  kind: 'jaws' | 'pinch' | 'edge'
  /** Pivot (or heel) to tip. */
  len: number
  /** Jaws: how far the line of the cutting edge passes from the pivot, and its angle to the centre line. */
  e: number
  beta: number
  /** Jaws: where along the centre line the wood is taken, when the jaws can open that far. */
  biteAt: number
  minOpen: number
  maxOpen: number
  /** How far open it lies in the roll. */
  restOpen: number
  /** Edge tools: a point on the edge, the turn about z that lays the edge along y facing -x, and the lean of the blade about its edge. */
  work: Vector3
  tilt: number
  lean: number
  /** The very tip, for pointing at the soil. */
  tip: Vector3
}

const mesh = (keep: Keep, soup: Soup, mat: MeshStandardMaterial, crease?: number) => {
  const m = new Mesh(keep(soup.build(MM, crease)), mat)
  m.castShadow = true
  return m
}

const stampOn = (keep: Keep, mats: ToolMats, w: number, x: number, y: number, z: number, turn = 0) => {
  const m = new Mesh(keep(new PlaneGeometry(w * MM, w * MM * 160 / 96)), mats.stamp)
  m.position.set(x * MM, y * MM, z * MM)
  m.rotation.z = turn
  if (z < 0) { m.rotation.y = Math.PI }
  return m
}

/** A domed rivet head on the z axis, at height `z`, facing the way `z` points. */
const rivet = (soup: Soup, r: number, z: number, h = 0.42, x = 0, y = 0) => {
  const g = new SphereGeometry(r, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2)
  const m = new Matrix4().makeRotationX(z >= 0 ? Math.PI / 2 : -Math.PI / 2)
  m.premultiply(new Matrix4().makeScale(1, 1, h)).setPosition(x, y, z)
  return soup.add(g, m, 1, 1)
}

const halves = (group: Group, a: Group) => {
  // The other half is the same piece turned over.
  const b = new Group()
  b.rotation.order = 'ZYX'
  b.rotation.y = Math.PI
  for (const c of a.children) { const m = (c as Mesh).clone(); b.add(m) }
  group.add(a, b)
  return b
}

const blank = (id: ToolId, group: Group): Built => {
  group.userData.info = id
  return { id, group, a: null, b: null, kind: 'jaws', len: 0, e: 0, beta: 0, biteAt: 0, minOpen: 0, maxOpen: 0, restOpen: 0, work: new Vector3(), tilt: 0, lean: 0, tip: new Vector3() }
}

/** Trimming shears: stout blades and wide butterfly loops, forged from one bar each. */
function shears (keep: Keep, mats: ToolMats): Built {
  const group = new Group(); const a = new Group()
  const body = new Soup(); const bright = new Soup()
  const L = 62
  const rings: Vector3[][] = []; const bevel: Vector3[][] = []
  for (const y of [-9, -4, 0, 4, 8, 10, 12, 15, 20, 27, 34, 41, 47, 52, 56, 59, 61, 61.8]) {
    const f = clamp((y - 8) / (L - 8))
    const xe = lerp(-6.2, 0.2, f)
    const wide = y < 8 ? 13.7 - 3.2 * smooth(2, -9, y) : Math.max(0.35, 13.7 * (1 - Math.pow(f, 1.7)))
    const xs = xe + wide
    const th = lerp(3.2, 1.7, f)
    const bw = Math.min(wide * 0.62, 3.4) * smooth(7, 12, y)
    rings.push(section(y, [[xe, 0], [xs, 0], [xs, th * 0.55], [xs - Math.min(1.3, wide * 0.3), th], [xe + bw, th]]))
    if (y >= 8) { bevel.push(section(y, [[xe + bw, th], [xe, 0]])) }
  }
  body.loft(rings, { capStart: true, capEnd: true, shade: (_j, k) => k === 2 ? 2.6 : 1 })
  bright.loft(bevel, { closed: false })
  // The shank runs down from the pivot and is drawn round into the loop, its tail forge-welded back on itself.
  const path = [V(0, -2, 1.5), V(-3.4, -14, 1.3), V(-6, -30, 0.4), V(-6.6, -48, 0), V(-5.2, -70, 0), V(-5.6, -92, 0), V(-12, -111, 0), V(-25, -119, 0), V(-38, -111, 0), V(-45, -91, 0), V(-42, -69, 0), V(-31, -55, 0), V(-18, -52.5, 0), V(-10.2, -57.5, 0)]
  body.tube(path, {
    n: 84,
    m: 10,
    round: 'end',
    r: (t) => {
      const k = smooth(0.02, 0.13, t); const tail = smooth(0.8, 1, t)
      return [lerp(4.6, 3.3, k) - tail * 0.9, lerp(1.6, 3.3, k) - tail * 0.9]
    },
    // Fingers have polished the inside of the loop.
    shade: (t, k) => t > 0.3 && t < 0.9 && (k < 2 || k > 8) ? 1.5 : 1
  })
  a.add(mesh(keep, body, mats.forged), mesh(keep, bright, mats.ground), stampOn(keep, mats, 5.2, 1.4, 15.5, 3.26))
  halves(group, a)
  const pin = new Soup(); const washer = new Soup()
  rivet(pin, 3.3, 3.75); rivet(pin, 3.3, -3.2)
  washer.add(new CylinderGeometry(5, 5, 0.6, 20), new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, 3.5))
  group.add(mesh(keep, pin, mats.ground), mesh(keep, washer, mats.brass))
  const t = blank('shears', group)
  const beta = Math.atan2(6.4, L - 8)
  return { ...t, a, b: group.children[1] as Object3D, kind: 'jaws', len: L * MM, beta, e: L * Math.sin(beta) * MM, biteAt: 30 * MM, minOpen: 0.13, maxOpen: 0.42, restOpen: 0, tip: V(0, L * MM, 0) }
}

/** One jaw of a cutter with its handle: the edge lies on the centre line, ground on both faces. */
function jawHalf (o: { ys: number[], wide: (y: number) => number, thick: (y: number) => number, edgeFrom: number, bevel: number, handle: Vector3[], grip: (t: number) => [number, number], power: number }) {
  const body = new Soup(); const bright = new Soup()
  const rings: Vector3[][] = []; const up: Vector3[][] = []; const down: Vector3[][] = []
  for (const y of o.ys) {
    const w = Math.max(0.3, o.wide(y)); const t = o.thick(y)
    const bw = Math.min(o.bevel, w * 0.45); const tb = Math.min(o.bevel * 0.62, t * 0.6)
    rings.push(section(y, [[0, 0], [bw, tb], [w * 0.72, t], [w, t * 0.5], [w, -t * 0.5], [w * 0.72, -t], [bw, -tb]]))
    if (y >= o.edgeFrom) { up.push(section(y, [[0, 0], [bw, tb]])); down.push(section(y, [[bw, -tb], [0, 0]])) }
  }
  body.loft(rings, { capStart: true, capEnd: true, shade: (_j, k) => k === 2 || k === 4 ? 1.9 : 1 })
  bright.loft(up, { closed: false }).loft(down, { closed: false })
  body.tube(o.handle, { n: 40, m: 12, power: o.power, r: o.grip, round: 'end', shade: (t, k) => t > 0.4 && (k === 5 || k === 6 || k === 7) ? 1.45 : 1 })
  return { body, bright }
}

/** Concave branch cutter: a heavy beak on long bowed handles, hinged on a box joint. */
function cutter (keep: Keep, mats: ToolMats): Built {
  const group = new Group(); const a = new Group()
  const L = 34
  const { body, bright } = jawHalf({
    ys: [-5, 0, 5, 10, 15, 20, 24, 28, 31, 33, 33.8],
    wide: y => 13.2 * Math.pow(1 - Math.pow(clamp((y - 8) / 26), 2.4), 0.62) - 2 * smooth(0, -5, y),
    thick: y => lerp(5.6, 3.4, clamp(y / L)),
    edgeFrom: 5,
    bevel: 3.8,
    handle: [V(-2, -6), V(-8, -22), V(-15, -48), V(-20, -85), V(-21.5, -120), V(-18.5, -146), V(-13, -158)],
    grip: (t) => { const k = smooth(0, 0.2, t); const bulb = smooth(0.9, 1, t); return [lerp(6.6, 4.7, k) + bulb * 0.6, lerp(5.5, 3.8, k) + bulb * 0.5] },
    power: 2.5
  })
  // The box joint: a boss the other half passes through, and the head of its rivet.
  body.add(new LatheGeometry([[0, 5.9], [10.6, 5.9], [12.4, 4.7], [12.4, -4.7], [10.6, -5.9], [0, -5.9]].map(([r, y]) => new Vector2(r, y)), 28), new Matrix4().makeRotationX(Math.PI / 2), 1, 3)
  a.add(mesh(keep, body, mats.forged), mesh(keep, bright, mats.ground), stampOn(keep, mats, 4.6, 9.2, 13, 5.75, -0.12))
  halves(group, a)
  const pin = new Soup()
  rivet(pin, 4.7, 5.9, 0.36); rivet(pin, 4.7, -5.9, 0.36)
  group.add(mesh(keep, pin, mats.forged))
  const t = blank('cutter', group)
  return { ...t, a, b: group.children[1] as Object3D, kind: 'jaws', len: L * MM, biteAt: 19 * MM, minOpen: 0.1, maxOpen: 0.56, restOpen: 0.02, tip: V(0, L * MM, 0) }
}

/** Wire cutter: a short blunt round nose that can reach a wire without marking the bark. */
function wireCutter (keep: Keep, mats: ToolMats): Built {
  const group = new Group(); const a = new Group()
  const L = 20
  const { body, bright } = jawHalf({
    ys: [-4, 0, 4, 7, 10, 13, 15.5, 17.5, 19, 19.8],
    wide: y => 9.6 * Math.sqrt(1 - Math.pow(clamp((y - 6) / 14), 2)) - 1.5 * smooth(0, -4, y),
    thick: y => lerp(4.7, 3.9, clamp(y / L)),
    edgeFrom: 7,
    bevel: 2.6,
    handle: [V(-2, -5), V(-7, -20), V(-13, -50), V(-16.5, -95), V(-17, -135), V(-14.5, -160)],
    grip: (t) => { const k = smooth(0, 0.16, t); return [lerp(5.6, 4.1, k), lerp(4.7, 3.4, k)] },
    power: 2.3
  })
  body.add(new LatheGeometry([[0, 4.9], [8.3, 4.9], [9.6, 4], [9.6, -4], [8.3, -4.9], [0, -4.9]].map(([r, y]) => new Vector2(r, y)), 24), new Matrix4().makeRotationX(Math.PI / 2), 1, 3)
  a.add(mesh(keep, body, mats.forged), mesh(keep, bright, mats.ground))
  halves(group, a)
  // A brass pivot screw, slotted, and its nut on the other side.
  const screw = new Soup(); const slot = new Soup()
  rivet(screw, 3.9, 4.9, 0.4); rivet(screw, 3.9, -4.9, 0.4)
  slot.add(new CylinderGeometry(0.45, 0.45, 6.4, 4), new Matrix4().makeRotationZ(0.6).setPosition(0, 0, 6.2), 0.25)
  group.add(mesh(keep, screw, mats.brass), mesh(keep, slot, mats.forged), stampOn(keep, mats, 3.6, -12.6, -44, 3.5, 0.2))
  const t = blank('wire', group)
  return { ...t, a, b: group.children[1] as Object3D, kind: 'jaws', len: L * MM, biteAt: 13 * MM, minOpen: 0.1, maxOpen: 0.45, restOpen: 0.02, tip: V(0, L * MM, 0) }
}

/** Tweezers: two sprung leaves ground to fine tips, with a spatula on the heel for tamping moss and soil. */
function tweezers (keep: Keep, mats: ToolMats): Built {
  const group = new Group(); const a = new Group()
  const L = 115
  const body = new Soup(); const bright = new Soup()
  const ys: number[] = [0, 5, 12, 22, 32]
  for (let y = 38; y <= 62; y += 1.5) { ys.push(y) }
  ys.push(70, 80, 88, 93)
  const leaf = (y: number, i: number) => {
    const xc = 0.66 + 3.5 * Math.pow(Math.sin(Math.PI * Math.pow(y / L, 0.8)), 0.9)
    const wz = lerp(3.3, 0.9, smooth(50, L, y))
    // Ridges under the fingers.
    const ridge = y >= 38 && y <= 62 && i % 2 === 1 ? 0.45 : 0
    return section(y, [[xc - 0.6, -wz], [xc + 0.6 + ridge, -wz], [xc + 0.6 + ridge, wz], [xc - 0.6, wz]])
  }
  body.loft(ys.map(leaf), { capStart: true, shade: (j, k) => k === 1 && (ys[j] as number) >= 36 && (ys[j] as number) < 62 ? 1.5 : 1 })
  bright.loft([93, 99, 105, 110, 113.5, L].map(y => leaf(y, 0)), { capEnd: true })
  a.add(mesh(keep, body, mats.forged), mesh(keep, bright, mats.ground))
  halves(group, a)
  // Heel, neck and spatula in one piece.
  const heel = new Soup()
  const st: Array<[number, number, number, number]> = [[1, 1.5, 3.4, 4], [-6, 2.1, 3.4, 4], [-14, 2.7, 2.8, 3.4], [-24, 2.4, 1.8, 2.6], [-32, 3, 1.2, 2.4], [-40, 5.6, 0.95, 2.2], [-50, 9.6, 0.85, 2.1], [-60, 11.6, 0.8, 2.1], [-70, 11.6, 0.72, 2.1], [-78, 9.6, 0.62, 2.1], [-84, 5.6, 0.5, 2.1], [-87, 1.6, 0.36, 2.1]]
  heel.loft(st.map(([y, ax, bz, p]) => oval(y, ax, bz, 16, p)), { capStart: true, capEnd: true, shade: j => j >= 8 ? 1.7 : 1 })
  group.add(mesh(keep, heel, mats.forged, 1.0), stampOn(keep, mats, 3.4, 0, -58, 0.95))
  const t = blank('tweezers', group)
  return { ...t, a, b: group.children[1] as Object3D, kind: 'pinch', len: L * MM, minOpen: 0.006, maxOpen: 0.07, restOpen: 0.032, tip: V(0, L * MM, 0) }
}

/** Pull saw: a thin bright blade with teeth raked toward the hand, in a magnolia handle bound with cane. */
function saw (keep: Keep, mats: ToolMats): Built {
  const group = new Group()
  const blade = new Soup(); const handle = new Soup(); const cane = new Soup(); const brass = new Soup()
  const sh = new Shape()
  sh.moveTo(-6, -14); sh.lineTo(-8.3, 2)
  for (let y = 2; y < 117; y += 2.4) { sh.lineTo(-10, y + 0.45); sh.lineTo(-8.3, y + 2.4) }
  sh.lineTo(-4.5, 119.6); sh.lineTo(1.5, 118.6)
  for (let i = 0; i <= 10; i++) { const y = 113 - i * 11.3; sh.lineTo(12 - 7 * Math.pow(Math.max(0, y) / 113, 1.5), y) }
  sh.lineTo(8, -14); sh.closePath()
  const g = new ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false })
  blade.add(g, new Matrix4().makeTranslation(0, 0, -0.45), 1, UVK)
  // A faint line where the teeth were ground.
  const set = new Soup()
  set.loft([section(2, [[-8.2, 0.5], [-6.6, 0.5]]), section(117, [[-8.2, 0.5], [-6.6, 0.5]])], { closed: false, shade: () => 1.35 })
  set.loft([section(2, [[-8.2, -0.5], [-6.6, -0.5]]), section(117, [[-8.2, -0.5], [-6.6, -0.5]])], { closed: false, shade: () => 1.35 })
  const grip = (y: number): [number, number] => { const k = smooth(8, -45, y); const end = smooth(-70, -100, y); return [lerp(8.4, 10.2, k) - end * 1.2, lerp(6.2, 7.4, k) - end * 0.8] }
  const path = [V(0.5, 7), V(0.6, -20), V(0.6, -50), V(-0.6, -76), V(-4.6, -99)]
  const curve = new CatmullRomCurve3(path, false, 'centripetal')
  handle.tube(path, { n: 30, m: 16, power: 2.35, r: t => grip(curve.getPointAt(t).y) })
  binding(cane, 3, -27, y => grip(y), 2.4, 2.35, 16)
  brass.loft([oval(9.4, 8.9, 6.6, 16, 2.35, 0.5), oval(3, 9.3, 7, 16, 2.35, 0.5)], { capStart: true })
  // The pin that holds the tang.
  brass.add(new CylinderGeometry(1.5, 1.5, 15.4, 10), new Matrix4().makeRotationX(Math.PI / 2).setPosition(0.6, -42, 0))
  group.add(mesh(keep, blade, mats.ground, 0.5), mesh(keep, set, mats.ground), mesh(keep, handle, mats.wood), mesh(keep, cane, mats.rattan), mesh(keep, brass, mats.brass), stampOn(keep, mats, 5, 2.5, 24, 0.5))
  const t = blank('saw', group)
  return { ...t, kind: 'edge', len: 120 * MM, work: V(-10 * MM, 60 * MM, 0), tip: V(-4.5 * MM, 119.6 * MM, 0) }
}

/** Jin knife: a kiridashi, a bar of black steel with one skewed bevel, its tang bound in cane. */
function knife (keep: Keep, mats: ToolMats): Built {
  const group = new Group()
  const body = new Soup(); const bright = new Soup(); const cane = new Soup()
  const tipP = V(9, 86, -1.5); const heelP = V(-9, 52, -1.5)
  const d = new Vector3().subVectors(heelP, tipP).normalize()
  const n = V(d.y, -d.x, 0)          // out of the edge, away from the steel
  const back = (p: Vector3, x: number) => { const q = new Vector3().copy(p).addScaledVector(n, -9.5); return q.addScaledVector(d, (x - q.x) / d.x) }
  const p1 = back(tipP, 9); const p2 = back(tipP, -9)
  const sh = new Shape()
  sh.moveTo(-9, p2.y); sh.lineTo(9, p1.y); sh.lineTo(9, -90); sh.lineTo(7.5, -94.5); sh.lineTo(3, -96.5); sh.lineTo(-3, -96.5); sh.lineTo(-7.5, -94.5); sh.lineTo(-9, -90); sh.closePath()
  const g = new ExtrudeGeometry(sh, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 1 })
  body.add(g, new Matrix4().makeTranslation(0, 0, -1.2), 1, UVK)
  const top = (p: Vector3) => V(p.x, p.y, 1.5); const bot = (p: Vector3) => V(p.x, p.y, -1.5)
  // The wedge: flat on the back, one wide ground bevel on the face.
  bright.loft([[top(p2), heelP], [top(p1), tipP]], { closed: false })
  body.loft([[bot(p2), heelP], [bot(p1), tipP]], { closed: false })
  body.loft([[top(p1), bot(p1)], [tipP, tipP.clone().add(V(0, 0, 0.02))]], { closed: false })
  body.loft([[top(p2), bot(p2)], [heelP, heelP.clone().add(V(0, 0, 0.02))]], { closed: false })
  binding(cane, -12, -88, () => [9.6, 2.1], 2.7, 5, 16)
  group.add(mesh(keep, body, mats.forged, 0.5), mesh(keep, bright, mats.ground), mesh(keep, cane, mats.rattan), stampOn(keep, mats, 5, 0, 14, 1.56))
  const t = blank('knife', group)
  const mid = new Vector3().addVectors(tipP, heelP).multiplyScalar(0.5 * MM)
  return { ...t, kind: 'edge', len: 86 * MM, work: mid, tilt: Math.atan2(n.y, -n.x), lean: 0.42, tip: tipP.clone().multiplyScalar(MM) }
}

export function buildTools (keep: Keep, mats: ToolMats): Built[] {
  return [shears(keep, mats), cutter(keep, mats), saw(keep, mats), tweezers(keep, mats), wireCutter(keep, mats), knife(keep, mats)]
}

// ---------------------------------------------------------------- the roll

const roundRect = (w: number, d: number, r: number) => {
  const s = new Shape()
  s.moveTo(-w / 2 + r, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r)
  s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2)
  s.lineTo(-w / 2 + r, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r)
  s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2)
  return s
}

/** A slab with rounded corners and a soft edge, lying on the table: `w` by `d` millimetres, its top at `top`. */
function slab (soup: Soup, w: number, d: number, r: number, thick: number, top: number, x = 0, z = 0, shade = 1) {
  const bev = Math.min(thick * 0.45, 1.2)
  const g = new ExtrudeGeometry(roundRect(w - bev * 2, d - bev * 2, r), { depth: thick - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 5 })
  // Extruded along +z from the outline in x, y: lay it down so the outline is on the table.
  const m = new Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, top - thick + bev, z)
  return soup.add(g, m, shade, UVK)
}

export interface Roll {
  /** Add the strap loop for a tool, `w` wide and `h` high at the strap, centred on `x` (scene units). Returns the loop. */
  loop (x: number, w: number, h: number): Mesh
  /** Where the top of the lining is, and where the strap crosses. */
  top: number
  strapZ: number
}

/**
 * A leather tool roll opened flat: lined with indigo cotton, stitched round
 * the edge, a strap sewn down between the tools, a flap folded back and the
 * tie thong lying beside it. `w` and `d` are in scene units.
 */
export function buildRoll (group: Group, keep: Keep, mats: ToolMats, w: number, d: number): Roll {
  const W = w / MM; const D = d / MM
  const leather = new Soup(); const cloth = new Soup(); const brass = new Soup()
  slab(leather, W, D, 9, 3, 3)
  slab(cloth, W - 14, D - 14, 6, 1.2, 3.9)
  // The flap that covers the blades when it is rolled up, folded back on the table.
  const fd = D * 0.28
  slab(leather, W - 4, fd, 9, 2.4, 2.4, 0, -D / 2 - fd / 2 + 3, 0.92)
  slab(cloth, W - 18, fd - 12, 6, 1, 3.1, 0, -D / 2 - fd / 2 + 3)
  leather.tube([V(-W / 2 + 6, 2.2, -D / 2 + 1.5), V(0, 2.4, -D / 2 + 1.2), V(W / 2 - 6, 2.2, -D / 2 + 1.5)], { r: () => [2.2, 2.4], n: 12, m: 8, up: V(0, 1, 0), shade: () => 0.85 })
  // The strap, sewn down flat; each tool gets a loop of its own over this.
  const strapZ = D * 0.13
  slab(leather, W - 26, 11, 2, 1.3, 5.1, 0, strapZ, 1.15)
  // The tie: a thong from the right edge, lying loose, with a brass tip.
  const tie = [V(W / 2 - 8, 4, 30), V(W / 2 + 6, 3.2, 31), V(W / 2 + 22, 1.4, 22), V(W / 2 + 44, 1.3, 30), V(W / 2 + 58, 1.3, 52), V(W / 2 + 50, 1.3, 78), V(W / 2 + 30, 1.3, 86)]
  leather.tube(tie, { r: () => [2.6, 1.1], n: 44, m: 8, up: V(0, 1, 0), power: 3, shade: () => 1.2 })
  brass.tube([V(W / 2 + 31.5, 1.4, 85.6), V(W / 2 + 24, 1.4, 88)], { r: () => [2.9, 1.4], n: 2, m: 8, up: V(0, 1, 0) })
  const rv = new Soup()
  rv.add(new SphereGeometry(2.3, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), new Matrix4().makeScale(1, 0.5, 1).setPosition(W / 2 - 9, 4.2, 30))
  for (const [soup, mat] of [[leather, mats.leather], [cloth, mats.cloth], [rv, mats.brass]] as const) {
    const m = new Mesh(keep(soup.build(MM, 0.9)), mat)
    m.receiveShadow = true; m.castShadow = soup !== cloth
    group.add(m)
  }
  const tip = new Mesh(keep(brass.build(MM)), mats.brass)
  tip.castShadow = true
  group.add(tip)

  // Saddle stitching: short stitches of waxed thread round the lining and along the strap.
  const st = new Soup()
  const stitch = (x: number, y: number, z: number, along: 'x' | 'z') => {
    const g = new CylinderGeometry(0.42, 0.42, 3.4, 4, 1, true)
    const m = along === 'x' ? new Matrix4().makeRotationZ(Math.PI / 2) : new Matrix4().makeRotationX(Math.PI / 2)
    st.add(g, m.setPosition(x, y, z))
  }
  const run = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0); const n = Math.round(len / 6.4)
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; stitch(lerp(x0, x1, f), y, lerp(z0, z1, f), Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 'x' : 'z') }
  }
  const sx = W / 2 - 4.2; const sz = D / 2 - 4.2
  run(-sx + 7, sz, sx - 7, sz, 3.05); run(-sx + 7, -sz, sx - 7, -sz, 3.05); run(sx, -sz + 7, sx, sz - 7, 3.05); run(-sx, -sz + 7, -sx, sz - 7, 3.05)
  const fz = -D / 2 - fd + 3 + 4.4
  run(-sx + 9, fz, sx - 9, fz, 2.45)
  const stitches = new Mesh(keep(st.build(MM)), mats.thread)
  group.add(stitches)

  return {
    top: 3.9 * MM,
    strapZ: strapZ * MM,
    loop (x: number, w: number, h: number) {
      const s = new Soup()
      const hw = w / MM / 2 + 1.6; const hh = Math.max(1.5, h / MM) + 0.6
      const rings: Vector3[][] = []
      // Up one side, over the tool, down the other, with a tab sewn down at each end.
      const prof: Array<[number, number]> = [[-hw - 7, 0], [-hw - 1.5, 0]]
      for (let i = 0; i <= 12; i++) { const f = i / 12 * Math.PI; prof.push([-Math.cos(f) * hw, Math.pow(Math.sin(f), 0.45) * hh]) }
      prof.push([hw + 1.5, 0], [hw + 7, 0])
      for (const [px, py] of prof) { rings.push([V(px, py + 1.3, -5.5), V(px, py + 1.3, 5.5), V(px, py, 5.5), V(px, py, -5.5)]) }
      s.loft(rings, { capStart: true, capEnd: true, shade: () => 1.15 })
      for (const sgn of [-1, 1]) {
        for (const dz of [-3.2, 0, 3.2]) { s.add(new CylinderGeometry(0.42, 0.42, 2.6, 5), new Matrix4().makeRotationZ(Math.PI / 2).setPosition(sgn * (hw + 4.2), 1.45, dz), 2.4) }
      }
      const m = new Mesh(keep(s.build(MM)), mats.leather)
      m.position.set(x, 5.1 * MM, strapZ * MM)
      m.castShadow = true
      group.add(m)
      return m
    }
  }
}

// ---------------------------------------------------------------- the can

/** Where the water leaves the rose, in the can's own frame. */
export const ROSE = new Vector3(-0.372, 0.141, 0)

/**
 * A small copper watering can: a planished body with a rolled rim and a
 * hood over the front half, a long spout braced to the body, a brass rose
 * with fine holes, and a strap handle from the hood over to the back.
 * Built around the middle of the body, the spout toward -x.
 */
export function buildCan (group: Group, keep: Keep) {
  const maps = copperMaps()
  keep(maps.map); keep(maps.normalMap); keep(maps.orm)
  const copper = keep(new MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, normalScale: new Vector2(0.55, 0.55), roughnessMap: maps.orm, metalnessMap: maps.orm, roughness: 1, metalness: 1, vertexColors: true, side: DoubleSide }))
  const brassMat = keep(new MeshStandardMaterial({ color: '#b8923f', roughness: 0.3, metalness: 1, vertexColors: true, side: DoubleSide }))
  const face = keep(roseTexture())
  const faceMat = keep(new MeshStandardMaterial({ map: face, roughness: 0.4, metalness: 0.9 }))
  const water = keep(new MeshStandardMaterial({ color: '#10161a', roughness: 0.05, metalness: 0.6 }))
  const c = new Soup(); const br = new Soup()
  // The body, turned: a foot bead, a slight belly, a rolled rim, and the inside wall down to the water.
  const prof: Array<[number, number]> = [[0, -34], [35.5, -34], [38.2, -33], [38.8, -31], [37.8, -29], [38.4, -14], [38, 8], [36.6, 24], [35.6, 30.5], [36.6, 32.4], [37, 33.6], [36.2, 34.8], [34.8, 34.6], [34.2, 32], [34.4, 10]]
  c.add(new LatheGeometry(prof.map(([r, y]) => new Vector2(r, y)), 44), undefined, 1, 4)
  // The hood over the front half keeps water in when it is carried.
  c.add(new LatheGeometry([[0, 37.4], [14, 37], [27, 35.8], [35.8, 34.2]].map(([r, y]) => new Vector2(r, y)), 22, Math.PI, Math.PI), undefined, 1, 4)
  c.loft([[V(0, 37.4, 0), V(0, 36.4, 0)], [V(0, 34.2, 35.8), V(0, 33.2, 35.8)]], { closed: false })
  c.loft([[V(0, 37.4, 0), V(0, 36.4, 0)], [V(0, 34.2, -35.8), V(0, 33.2, -35.8)]], { closed: false })
  // The spout: long, tapering, rising from low on the body, with a collar where it is soldered on.
  const sp = [V(-33, -20), V(-52, -13), V(-80, 2), V(-108, 20), V(-133, 36.5)]
  c.tube(sp, { n: 22, m: 14, round: 'none', r: t => [lerp(8.6, 3.9, Math.pow(t, 0.8)), lerp(8.6, 3.9, Math.pow(t, 0.8))] })
  c.tube([V(-34, -21.5), V(-40, -18.6)], { n: 2, m: 14, round: 'none', r: t => [lerp(11.5, 9.6, t), lerp(11.5, 9.6, t)] })
  // A brace from the hood to the spout.
  c.tube([V(-33, 29), V(-58, 22), V(-86, 10)], { n: 10, m: 8, r: () => [1.5, 1.5], round: 'none' })
  // The handle: a strap from the hood, up and over, down to the back of the body.
  c.tube([V(-13, 37), V(-9, 52), V(8, 66), V(30, 68), V(47, 54), V(51, 28), V(44, 2), V(38.6, -12)], { n: 34, m: 10, power: 3, r: (t) => { const k = Math.sin(t * Math.PI); return [1.5 + k * 0.5, lerp(5, 7.2, k)] }, round: 'none' })
  for (const [x, y, zr] of [[-13, 37.6, 0], [39, -11, 1]] as const) {
    for (const z of [-3, 3]) {
      const m = zr ? new Matrix4().makeRotationZ(-Math.PI / 2) : new Matrix4()
      c.add(new SphereGeometry(1.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), m.setPosition(x + (zr ? 1.2 : 0), y + (zr ? 0 : 0.6), z), 1.3)
    }
  }
  // The rose: a brass cone on a sleeve, its face domed and pierced.
  const dir = V(-133 + 108, 36.5 - 20).normalize()
  const tipP = V(-133, 36.5)
  const turn = new Matrix4().makeRotationZ(Math.atan2(dir.y, dir.x) - Math.PI / 2).setPosition(tipP.x, tipP.y, 0)
  br.add(new LatheGeometry([[4.6, -7], [4.9, -6], [4.9, 1], [5.6, 2], [5.6, 3.4], [12.6, 15.5], [13.4, 16.4], [13.4, 18]].map(([r, y]) => new Vector2(r, y)), 24), turn, 1, 3)
  const dome = new SphereGeometry(30, 20, 5, 0, Math.PI * 2, 0, Math.asin(13.4 / 30))
  const lift = 18 - 30 * Math.cos(Math.asin(13.4 / 30))
  const faceGeo = new Soup().add(dome, new Matrix4().makeTranslation(0, lift, 0).premultiply(turn))
  // Map the face straight on.
  const fg = faceGeo.build(MM, 1.2)
  {
    const p = fg.getAttribute('position'); const uv = fg.getAttribute('uv')
    const inv = new Matrix4().copy(turn).invert()
    for (let i = 0; i < p.count; i++) {
      A.fromBufferAttribute(p, i).multiplyScalar(1 / MM).applyMatrix4(inv)
      uv.setXY(i, 0.5 + A.x / 28, 0.5 + A.z / 28)
    }
  }
  const body = new Mesh(keep(c.build(MM, 0.9)), copper)
  const rose = new Mesh(keep(br.build(MM, 0.6)), brassMat)
  const holes = new Mesh(keep(fg), faceMat)
  const pool = new Mesh(keep(new CylinderGeometry(34.3 * MM, 34.3 * MM, 0.4 * MM, 32)), water)
  pool.position.y = 12 * MM
  for (const m of [body, rose, holes]) { m.castShadow = true }
  group.add(body, rose, holes, pool)
  group.userData.info = 'wateringcan'
  ROSE.set(tipP.x + dir.x * 18.5, tipP.y + dir.y * 18.5, 0).multiplyScalar(MM)
}
