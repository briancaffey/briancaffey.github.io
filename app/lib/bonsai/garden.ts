// The garden beyond the veranda: a dry garden of raked gravel with moss
// islands, stones, a lantern, a water basin and a deer scarer, closed by an
// earthen wall with a tiled coping, and a bamboo grove moving in the wind
// behind it. Nothing here casts or receives shadows; it is all instanced
// meshes and a few lathes.

import {
  Group, Mesh, InstancedMesh, PlaneGeometry, CylinderGeometry, BoxGeometry, LatheGeometry, TorusGeometry, CircleGeometry, RingGeometry,
  MeshStandardMaterial, MeshBasicMaterial, PointsMaterial, Points, BufferGeometry, BufferAttribute, Float32BufferAttribute, Matrix4, Quaternion, Vector3, Vector2, Vector4, Euler, Color, DoubleSide, BackSide,
  type Material, type IUniform
} from 'three'
import { makeRng, rand, lerp, smooth, noise3 } from './rng'
import { lump, smoothNormals } from './pot'
import type { Season } from './species'
import { skyTexture, mossSurface, gritSurface, stoneSurface, bambooSurface, bambooLeafTexture, earthWallSurface, hedgeSurface, dropTexture, type Surface } from './textures'

export interface Garden {
  group: Group
  setSun (v: number): void
  setSeason (season: Season): void
  /** Advance what moves. Returns true on the frame the deer scarer knocks. */
  update (time: number, dt: number): boolean
  dispose (): void
}

export type Wind = Record<'uTime' | 'uBreeze' | 'uSunDir' | 'uSun', IUniform>

// ---------------------------------------------------------------- layout
// Drawn for a veranda whose outer edge is at x = E; `buildGarden` slides the
// whole garden if it is given another edge.

const E = -6.9
/** Ground level outside: the room's floor is raised above it. */
const GY = -1.35
/** The plastered inner face of the back wall, and of the two side walls. */
const WALL_X = E - 6.6
const Z0 = -9.2
const Z1 = 8.2
/** The face of the house, where the side walls end. */
const HOUSE_X = E + 1.9
/** The bamboo stands on a bank the wall holds back. */
const BANK = GY + 0.9
/** Rake lines are this far apart. */
const RAKE = 0.13

const LANTERN = { x: E - 3.3, z: -1.9 }
const BASIN = { x: E - 2.5, z: 0.9 }
const SCARER = { x: E - 1.75, z: 2.0 }
/** Boulders: x, z, size, height as a share of size. */
const ROCKS: ReadonlyArray<readonly [number, number, number, number]> = [
  [E - 4.7, -4.4, 1.05, 0.8], [E - 5.5, -3.45, 0.6, 0.6], [E - 3.85, -5.1, 0.6, 0.38],
  [E - 4.0, 3.0, 0.8, 0.7], [E - 4.85, 3.75, 0.45, 0.5], [E - 5.3, 6.4, 0.7, 0.62]
]
/** Clipped azaleas: x, z, size. */
const SHRUBS: ReadonlyArray<readonly [number, number, number]> = [
  [E - 3.75, -3.3, 0.85], [E - 5.2, -5.4, 0.95], [E - 4.65, 1.95, 1.0], [E - 5.4, 2.9, 0.8], [E - 3.1, 3.95, 0.7], [E - 4.5, 5.9, 0.8], [E - 2.5, -7.3, 1.1]
]
/** Moss islands, as overlapping discs: x, z, radius. The gravel is raked in rings round them. */
const MOSS: ReadonlyArray<readonly [number, number, number]> = [
  [E - 4.7, -4.35, 1.5], [E - 3.8, -3.45, 1.05], [E - 5.2, -5.3, 1.2], [E - 5.5, -3.4, 0.85], [E - 3.85, -5.1, 0.85], [E - 3.3, -1.9, 0.72], [E - 3.7, -2.5, 0.6],
  [E - 4.3, 2.85, 1.4], [E - 5.35, 3.0, 0.95], [E - 3.2, 3.85, 0.9], [E - 4.65, 1.95, 1.05], [E - 4.85, 3.8, 0.7],
  [E - 2.5, 0.95, 0.85], [E - 1.8, 1.95, 0.75], [E - 3.1, 0.6, 0.5],
  [E - 5.3, 6.3, 1.1], [E - 4.5, 5.9, 0.9],
  [E - 2.5, -7.3, 1.2], [E - 3.4, -7.7, 0.8]
]
/** Stepping stones from the veranda toward the wall: x, z, size. */
const STEPS: ReadonlyArray<readonly [number, number, number]> = [0, 1, 2, 3, 4, 5].map(i =>
  [E - 1.35 - i * 0.87, -0.9 + Math.sin(i * 1.1) * 0.55 - i * 0.12, 0.4 + 0.04 * ((i * 7) % 3)] as const)
/** The stone one steps down onto from the veranda. */
const SHOE = { x: E - 0.52, z: -0.8 }

/**
 * Where a visitor on foot may go: from `wallX` (the foot of the retaining
 * wall) to `stepX` (the outer edge of the veranda boards, which stand 0.53
 * above the ground), between the two side walls at `z0` and `z1`, on gravel
 * at height `y`. `solids` are circles to walk round. All of it assumes the
 * veranda edge the room gives the garden, x = -6.9.
 */
export const GARDEN_BOUNDS: { wallX: number, stepX: number, z0: number, z1: number, y: number, solids: Array<{ x: number, z: number, r: number }> } = {
  wallX: WALL_X + 0.14,
  stepX: E,
  z0: Z0 + 0.14,
  z1: Z1 - 0.14,
  y: GY + 0.012,
  solids: [
    { x: LANTERN.x, z: LANTERN.z, r: 0.6 },
    { x: BASIN.x, z: BASIN.z, r: 0.62 },
    { x: BASIN.x - 0.66, z: BASIN.z + 0.1, r: 0.12 },
    { x: SCARER.x, z: SCARER.z, r: 0.5 },
    { x: SCARER.x + 0.78, z: SCARER.z, r: 0.12 },
    ...ROCKS.map(([x, z, s]) => ({ x, z, r: s * 0.92 })),
    ...SHRUBS.map(([x, z, s]) => ({ x, z, r: s * 0.85 }))
  ]
}

const TAU = Math.PI * 2

/**
 * A many-sided solid turned from a profile (radius, height), bottom to top
 * round the outside. Faces are flat, with the arrises eased by `soft`;
 * `lift` turns the corners up, as on a lantern's roof.
 */
function prism (pts: Array<[number, number]>, sides: number, soft = 0.25, sub = 1, lift = 0): BufferGeometry {
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const idx: number[] = []
  const rmax = Math.max(...pts.map(p => p[0]))
  const pn = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)] as [number, number]; const b = pts[Math.min(pts.length - 1, i + 1)] as [number, number]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  })
  for (let k = 0; k < sides; k++) {
    const a0 = k / sides * TAU; const a1 = (k + 1) / sides * TAU; const am = (a0 + a1) / 2
    const base = pos.length / 3
    let v = 0
    for (let i = 0; i < pts.length; i++) {
      const [r, y] = pts[i] as [number, number]; const [nr, ny] = pn[i] as [number, number]
      if (i > 0) { const q = pts[i - 1] as [number, number]; v += Math.hypot(r - q[0], y - q[1]) }
      for (let j = 0; j <= sub; j++) {
        const t = j / sub; const e = 2 * t - 1
        const x = r * lerp(Math.cos(a0), Math.cos(a1), t); const z = r * lerp(Math.sin(a0), Math.sin(a1), t)
        const rl = Math.hypot(x, z) || 1
        pos.push(x, y + lift * Math.pow(r / rmax, 3) * e * e, z)
        let hx = lerp(Math.cos(am), x / rl, soft); let hz = lerp(Math.sin(am), z / rl, soft)
        const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl
        const nl = Math.hypot(nr, ny) || 1
        nor.push(hx * nr / nl, ny / nl, hz * nr / nl)
        uv.push((k + t) / sides * 3, v * 1.5)
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      for (let j = 0; j < sub; j++) {
        const a = base + i * (sub + 1) + j; const b = a + 1; const c = a + sub + 1; const d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

/** Flat four-cornered panels, each turned to face its `n`. */
function panels (qs: Array<{ p: number[][], n: number[], u: number, v: number }>): BufferGeometry {
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const idx: number[] = []
  const a = new Vector3(); const b = new Vector3(); const c = new Vector3()
  for (const q of qs) {
    const base = pos.length / 3
    const [p0, p1, p2, p3] = q.p as [number[], number[], number[], number[]]
    a.fromArray(p1).sub(c.fromArray(p0)); b.fromArray(p3).sub(c)
    const nn = a.cross(b).normalize()
    const flip = nn.dot(c.fromArray(q.n)) < 0
    if (flip) { nn.negate() }
    for (const p of [p0, p1, p2, p3]) { pos.push(...p); nor.push(nn.x, nn.y, nn.z) }
    uv.push(0, 0, 0, q.v, q.u, q.v, q.u, 0)
    if (flip) { idx.push(base, base + 2, base + 1, base, base + 3, base + 2) } else { idx.push(base, base + 1, base + 2, base, base + 2, base + 3) }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

/** Map a low mound from straight above, so its texture has no pole on top. */
function planar (geo: BufferGeometry): BufferGeometry {
  const p = geo.getAttribute('position'); const u = geo.getAttribute('uv')
  for (let i = 0; i < p.count; i++) { u.setXY(i, p.getX(i) * 0.5 + 0.13 * p.getY(i), p.getZ(i) * 0.5 + 0.21 * p.getY(i)) }
  return geo
}

/** A boulder: a smooth lump, darker and greener toward the ground it sits in. */
function boulder (detail: number, rough: number, seed: number, flat = 0): BufferGeometry {
  const geo = lump(detail, rough, seed)
  const p = geo.getAttribute('position')
  if (flat > 0) {
    // A stepping stone: the top worn level, the shoulders left round.
    for (let i = 0; i < p.count; i++) { p.setY(i, flat * Math.tanh(p.getY(i) / flat * 1.6)) }
    smoothNormals(geo)
  }
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const t = smooth(-0.5, 0.12, p.getY(i) / (flat > 0 ? flat : 1) + 0.25 * noise3(p.getX(i) * 2, p.getY(i) * 2, p.getZ(i) * 2, seed))
    col[i * 3] = lerp(0.4, 1, t); col[i * 3 + 1] = lerp(0.47, 1, t); col[i * 3 + 2] = lerp(0.34, 1, t)
  }
  geo.setAttribute('color', new BufferAttribute(col, 3))
  return geo
}

/** A bamboo culm 13 units tall with a joint every 1 / 1.4, to match the cane texture. */
function culm (radial: number, joints: boolean): BufferGeometry {
  const H = 13; const step = 1 / 1.4
  const taper = (y: number) => lerp(1, 0.26, smooth(H * 0.5, H, y))
  const rings: Array<[number, number]> = [[0, 1]]
  for (let k = 0; ; k++) {
    const y = (k + 0.96) * step
    if (y > H - 0.3) { break }
    const t = taper(y)
    if (joints) { rings.push([y - 0.04, t], [y, t * 1.1], [y + 0.04, t * 0.985]) } else { rings.push([y, t]) }
  }
  rings.push([H, 0.1])
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = []; const idx: number[] = []
  rings.forEach(([y, rf], i) => {
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * TAU
      pos.push(Math.cos(a) * rf, y, Math.sin(a) * rf); nor.push(Math.cos(a), 0, Math.sin(a)); uv.push(j / radial, y)
    }
    if (i > 0) {
      for (let j = 0; j < radial; j++) {
        const a = (i - 1) * (radial + 1) + j; const b = a + 1; const c = a + radial + 1; const d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

export function buildGarden (seed: number, edge: number, wind: Wind): Garden {
  const g = new Group()
  const DX = edge - E
  g.position.x = DX
  const r = makeRng(seed)
  const disposables: Array<{ dispose(): void }> = []
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x }
  /** Materials that should pick up light from the open sky. */
  const lit: MeshStandardMaterial[] = []

  const std = (s: Surface, repeat: [number, number], sky: number, extra: Record<string, unknown> = {}) => {
    const map = keep(s.map.clone()); const nm = keep(s.normalMap.clone())
    map.repeat.set(repeat[0], repeat[1]); nm.repeat.set(repeat[0], repeat[1])
    const m = keep(new MeshStandardMaterial({ map, normalMap: nm, roughness: s.roughness, emissiveMap: map, emissive: new Color('#ffffff'), ...extra }))
    m.userData.sky = sky
    lit.push(m)
    return m
  }
  const add = (geo: BufferGeometry, mat: Material | Material[], x: number, y: number, z: number, to: Group = g) => {
    const m = new Mesh(keep(geo), mat)
    m.position.set(x, y, z)
    to.add(m)
    return m
  }
  const group = (info: string, x = 0, y = 0, z = 0) => {
    const q = new Group()
    q.userData.info = info
    q.position.set(x, y, z)
    g.add(q)
    return q
  }
  const m4 = new Matrix4(); const q = new Quaternion(); const q2 = new Quaternion(); const p = new Vector3(); const s = new Vector3(); const col = new Color()
  /** Collects placements and makes one instanced mesh of them. */
  const batch = (geo: BufferGeometry, mat: Material, info: string) => {
    const ms: Matrix4[] = []; const cs: Color[] = []
    return {
      put (m: Matrix4, c: Color) { ms.push(m.clone()); cs.push(c.clone()) },
      at (x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number, c: Color) {
        this.put(m4.compose(p.set(x, y, z), q.setFromEuler(new Euler(0, yaw, 0)), s.set(sx, sy, sz)), c)
      },
      build () {
        const im = keep(new InstancedMesh(geo, mat, ms.length))
        ms.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, cs[i] as Color) })
        im.frustumCulled = false
        im.userData.info = info
        g.add(im)
        return im
      }
    }
  }
  const grey = (lo: number, hi: number, warm = 0) => { const v = rand(r, lo, hi); return col.setRGB(v + warm, v + warm * 0.5, v) }

  const moss = mossSurface(seed + 1); const grit = gritSurface(seed + 2); const stone = stoneSurface(seed + 3); const cane = bambooSurface(seed + 4)
  const plaster = earthWallSurface(seed + 7); const hedge = hedgeSurface(seed + 8)
  for (const x of [moss, grit, stone, cane, plaster, hedge]) { keep(x.map); keep(x.normalMap) }

  // ------------------------------------------------------------ far distance
  const skyMat = keep(new MeshBasicMaterial({ map: keep(skyTexture(seed + 5)), side: BackSide }))
  add(new CylinderGeometry(30, 30, 26, 40, 1, true, Math.PI * 0.95, Math.PI * 1.1), skyMat, E + 4, 7, 0)

  // ------------------------------------------------------------ ground
  // Bare earth under the bamboo, outside the walls.
  const earth = std(moss, [16, 16], 0.05, { color: '#7d7a5c' })
  for (const [x0, x1, z0, z1] of [[WALL_X - 30, WALL_X - 0.45, -22, 22], [WALL_X - 0.45, HOUSE_X + 3, -22, Z0 - 0.45], [WALL_X - 0.45, HOUSE_X + 3, Z1 + 0.45, 22]] as const) {
    add(new PlaneGeometry(x1 - x0, z1 - z0), earth, (x0 + x1) / 2, BANK, (z0 + z1) / 2).rotation.x = -Math.PI / 2
  }

  // The dry garden. The grit is a texture; the rake lines are drawn in the
  // shader, in rings round every stone and island and straight elsewhere,
  // so they stay crisp from the veranda and from a hand's breadth away.
  const rocks: Vector4[] = []
  for (const [x, z, rad] of MOSS) { rocks.push(new Vector4(x + DX, z, rad, RAKE * 4)) }
  for (const [x, z, size] of STEPS) { rocks.push(new Vector4(x + DX, z, size * 0.98, RAKE * 1.25)) }
  rocks.push(new Vector4(SHOE.x + DX, SHOE.z, 0.62, RAKE * 1.25))
  const nRocks = rocks.length
  const gravelMat = std(grit, [8, 17], 0.12, { color: '#cfc9b8' })
  gravelMat.normalScale.set(0.8, 0.8)
  gravelMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRock = { value: rocks }
    shader.uniforms.uWall = { value: new Vector3(WALL_X + DX, Z0, Z1) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        `uniform vec4 uRock[${nRocks}];`,
        'uniform vec3 uWall;',
        'varying vec3 vWp;',
        // Height of the raked surface (0..1), its slope, and the distance to the nearest stone.
        'vec4 rake(vec2 pt) {',
        '  float best = 1.0; float ring = 0.0; float nd = 9.0; vec2 dir = vec2(1.0, 0.0);',
        `  for (int i = 0; i < ${nRocks}; i++) {`,
        '    vec4 o = uRock[i]; vec2 v = pt - o.xy; float l = length(v); float d = l - o.z;',
        '    nd = min(nd, d);',
        '    float m = d / o.w;',
        '    if (m < best) { best = m; ring = d; dir = v / max(l, 0.0001); }',
        '  }',
        `  float k = 6.2832 / ${RAKE.toFixed(3)};`,
        '  float ph = (pt.x + 0.035 * sin(pt.y * 1.9 + 1.3 * sin(pt.x * 0.7))) * k;',
        '  if (best < 1.0) { ph = ring * k; } else { dir = vec2(1.0, 0.0); }',
        '  return vec4(0.5 - 0.5 * cos(ph), sin(ph) * dir, nd);',
        '}'
      ].join('\n'))
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        'vec4 rk = rake(vWp.xz);',
        // Far off the lines are finer than a pixel: let them fade rather than shimmer.
        'float rfade = 1.0 - smoothstep(0.035, 0.12, fwidth(vWp.x) + fwidth(vWp.z));',
        'float rshade = mix(0.94, 0.7 + 0.44 * rk.x, rfade);',
        // Shade where the gravel meets a stone, and along the foot of the walls.
        'rshade *= mix(0.6, 1.0, smoothstep(-0.03, 0.13, rk.w));',
        'rshade *= mix(0.66, 1.0, smoothstep(0.1, 1.5, min(vWp.x - uWall.x, min(vWp.z - uWall.y, uWall.z - vWp.z) * 2.0)));',
        'diffuseColor.rgb *= rshade;'
      ].join('\n'))
      .replace('#include <normal_fragment_maps>', [
        '#include <normal_fragment_maps>',
        'normal = normalize(normal - rfade * 0.9 * (viewMatrix * vec4(rk.y, 0.0, rk.z, 0.0)).xyz);'
      ].join('\n'))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= rshade;')
  }
  const bed = add(new PlaneGeometry(HOUSE_X - WALL_X, Z1 - Z0), gravelMat, (HOUSE_X + WALL_X) / 2, GY + 0.012, (Z0 + Z1) / 2)
  bed.rotation.x = -Math.PI / 2
  bed.userData.info = 'karesansui'

  // Under the eave, where the rain comes off the roof: a strip of dark river
  // pebbles between the veranda and a line of kerb stones.
  const drainMat = std(grit, [0.2, 7], 0.1, { color: '#74777a', roughness: 0.75 })
  drainMat.normalScale.set(2.2, 2.2)
  const drain = add(new PlaneGeometry(0.46, 15), drainMat, E - 0.23, GY + 0.03, 0)
  drain.rotation.x = -Math.PI / 2
  drain.userData.info = 'amaochi'

  const stoneMat = std(stone, [1.5, 1.5], 0.1, { color: '#c9c9c0' })
  const rockMat = std(stone, [2.2, 2.2], 0.1, { color: '#cfcdc4', vertexColors: true })
  rockMat.normalScale.set(1.5, 1.5)
  const pebbleGeo = keep(lump(2, 0.16, seed + 24))
  const kerb = batch(pebbleGeo, stoneMat, 'amaochi')
  for (let z = -7.4; z < 7.4;) {
    const len = rand(r, 0.3, 0.52)
    if (Math.abs(z + len / 2 - SHOE.z) > 0.75) { kerb.at(E - 0.5, GY + 0.02, z + len / 2, 0.075, 0.075, len * 0.52, rand(r, -0.05, 0.05), grey(0.72, 1)) }
    z += len + 0.02
  }
  kerb.build()

  // ------------------------------------------------------------ moss
  const mossMat = std(moss, [4, 4], 0.1, { color: '#b4c898' })
  mossMat.normalScale.set(1.8, 1.8)
  const mounds = batch(keep(planar(lump(3, 0.07, seed + 23))), mossMat, 'moss')
  /** How high the moss stands at the middle of each disc. */
  const mossTop = (rad: number) => (0.2 + 0.12 * rad) * 0.5
  const mossAt = (x: number, z: number) => {
    let h = 0
    for (const [mx, mz, rad] of MOSS) { h = Math.max(h, mossTop(rad) * Math.sqrt(Math.max(0, 1 - ((x - mx) ** 2 + (z - mz) ** 2) / (rad * rad)))) }
    return h
  }
  for (const [x, z, rad] of MOSS) {
    const h = mossTop(rad) * 2
    mounds.at(x, GY + 0.012 - h * 0.5, z, rad / 0.866, h, rad / 0.866, rand(r, 0, TAU), col.setHSL(rand(r, 0.24, 0.3), rand(r, 0.25, 0.45), rand(r, 0.62, 0.8)))
  }
  mounds.build()

  // ------------------------------------------------------------ stones
  // Round river boulders, each sunk a third into the ground it stands on.
  const rockGeo = keep(boulder(3, 0.15, seed + 21))
  const stonesGroup = group('rock')
  ROCKS.forEach(([x, z, size, tall], i) => {
    const m = add(rockGeo, rockMat, x, GY + mossAt(x, z) * 0.6 + size * tall * 0.3, z, stonesGroup)
    m.scale.set(size, size * tall, size * rand(r, 0.82, 1.08))
    m.rotation.y = i * 2.1 + rand(r, 0, 1)
  })

  const steps = group('tobiishi')
  const stepGeos = [0, 1, 2].map(i => keep(boulder(3, 0.1, seed + 30 + i, 0.34)))
  STEPS.forEach(([x, z, size], i) => {
    const m = add(stepGeos[i % 3] as BufferGeometry, rockMat, x, GY + 0.085 - 0.31 * size * 0.55, z, steps)
    m.scale.set(size, size * 0.55, size * rand(r, 0.8, 1.02))
    m.rotation.y = rand(r, 0, TAU)
  })
  const shoe = add(stepGeos[1] as BufferGeometry, rockMat, SHOE.x, GY + 0.3 - 0.31 * 0.7, SHOE.z, steps)
  shoe.scale.set(0.5, 0.7, 0.86)

  // ------------------------------------------------------------ azaleas
  // Clipped into low mounds. In spring they flower.
  const shrubMat = std(hedge, [4.5, 4.5], 0.08, { color: '#aebd9c' })
  const shrubGeo = keep(planar(lump(3, 0.09, seed + 26)))
  const shrubs = group('azalea')
  const bloomPos: number[] = []; const bloomCol: number[] = []
  for (const [x, z, size] of SHRUBS) {
    const sx = size; const sy = size * 0.64; const sz = size * 0.9
    const y = GY + mossAt(x, z) * 0.5 + size * 0.22
    const m = add(shrubGeo, shrubMat, x, y, z, shrubs)
    m.scale.set(sx, sy, sz)
    m.rotation.y = rand(r, 0, TAU)
    for (let i = 0; i < 90 * size; i++) {
      const a = rand(r, 0, TAU); const up = Math.sqrt(rand(r, 0.05, 1)); const out = Math.sqrt(1 - up * up)
      bloomPos.push(x + Math.cos(a) * out * sx * 1.02, y + up * sy * 1.02, z + Math.sin(a) * out * sz * 1.02)
      col.setHSL(rand(r, 0.9, 0.96), rand(r, 0.6, 0.9), rand(r, 0.55, 0.78))
      bloomCol.push(col.r, col.g, col.b)
    }
  }
  const dot = keep(dropTexture())
  const bloomGeo = keep(new BufferGeometry())
  bloomGeo.setAttribute('position', new Float32BufferAttribute(bloomPos, 3))
  bloomGeo.setAttribute('color', new Float32BufferAttribute(bloomCol, 3))
  const bloomMat = keep(new PointsMaterial({ map: dot, size: 0.085, vertexColors: true, transparent: true, alphaTest: 0.3, depthWrite: false }))
  const blooms = new Points(bloomGeo, bloomMat)
  blooms.frustumCulled = false
  blooms.userData.info = 'azalea'
  g.add(blooms)

  // ------------------------------------------------------------ stone lantern
  // A Kasuga lantern: base, shaft with its belt, platform, fire box, roof and jewel.
  const toro = group('toro', LANTERN.x, GY + mossAt(LANTERN.x, LANTERN.z) * 0.7, LANTERN.z)
  toro.rotation.y = 0.3
  const lanternMat = std(stone, [1.2, 1.2], 0.1, { color: '#c6c5bb' })
  lanternMat.normalScale.set(1.4, 1.4)
  add(prism([[0, 0], [0.5, 0], [0.53, 0.04], [0.53, 0.15], [0.5, 0.19], [0.36, 0.25], [0.25, 0.28], [0, 0.28]], 6), lanternMat, 0, 0, 0, toro)
  add(new LatheGeometry([[0.17, 0.25], [0.19, 0.29], [0.16, 0.33], [0.15, 0.74], [0.185, 0.77], [0.19, 0.8], [0.185, 0.83], [0.15, 0.86], [0.145, 1.26], [0.165, 1.31], [0.19, 1.33]].map(([x, y]) => new Vector2(x, y)), 20), lanternMat, 0, 0, 0, toro)
  add(prism([[0, 1.31], [0.2, 1.31], [0.3, 1.35], [0.42, 1.45], [0.46, 1.5], [0.46, 1.56], [0.43, 1.585], [0, 1.585]], 6), lanternMat, 0, 0, 0, toro)
  add(prism([[0, 1.58], [0.285, 1.58], [0.3, 1.6], [0.3, 1.98], [0.285, 2.0], [0, 2.0]], 6, 0.2), lanternMat, 0, 0, 0, toro)
  add(prism([[0, 1.985], [0.3, 1.985], [0.64, 2.06], [0.675, 2.085], [0.66, 2.115], [0.5, 2.17], [0.33, 2.26], [0.19, 2.39], [0.11, 2.5], [0, 2.52]], 6, 0.25, 6, 0.09), lanternMat, 0, 0, 0, toro)
  add(new LatheGeometry([[0, 2.49], [0.1, 2.49], [0.115, 2.52], [0.075, 2.55], [0.095, 2.59], [0.135, 2.65], [0.125, 2.72], [0.06, 2.79], [0, 2.84]].map(([x, y]) => new Vector2(x, y)), 16), lanternMat, 0, 0, 0, toro)
  const lampMat = keep(new MeshBasicMaterial({ color: '#ffd68a' }))
  const darkMat = keep(new MeshBasicMaterial({ color: '#15130f' }))
  const paneGeo = keep(new PlaneGeometry(0.2, 0.25)); const barGeo = keep(new BoxGeometry(0.235, 0.022, 0.02)); const moonGeo = keep(new CircleGeometry(0.075, 20))
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * Math.PI / 3
    const face = new Group()
    face.position.set(Math.cos(a) * 0.26, 1.79, Math.sin(a) * 0.26)
    face.rotation.y = Math.PI / 2 - a
    toro.add(face)
    if (i % 2 === 0) {
      // A paper window in a stone frame, with a cross of lattice.
      const pane = new Mesh(paneGeo, lampMat); pane.position.z = 0.003; face.add(pane)
      for (const y of [-0.135, 0.135]) { const b = new Mesh(barGeo, lanternMat); b.position.set(0, y, 0.004); face.add(b) }
      for (const x of [-0.11, 0.11]) { const b = new Mesh(barGeo, lanternMat); b.rotation.z = Math.PI / 2; b.scale.x = 1.24; b.position.set(x, 0, 0.004); face.add(b) }
      const h = new Mesh(barGeo, darkMat); h.scale.set(0.86, 0.3, 0.3); h.position.z = 0.005; face.add(h)
      const v = new Mesh(barGeo, darkMat); v.rotation.z = Math.PI / 2; v.scale.set(1.08, 0.3, 0.3); v.position.z = 0.005; face.add(v)
    } else {
      // The other faces are carved through with a full moon.
      const moon = new Mesh(moonGeo, i === 3 ? lampMat : darkMat); moon.position.z = 0.003; face.add(moon)
    }
  }

  // ------------------------------------------------------------ bamboo fittings
  const caneMat = std(cane, [1, 1], 0.1, { color: '#e2dcae' })
  const caneEnd = keep(new MeshStandardMaterial({ color: '#cfc79a', roughness: 0.8 }))
  const hollow = keep(new MeshStandardMaterial({ color: '#23231a', roughness: 1 }))
  const cordMat = keep(new MeshStandardMaterial({ color: '#1d1a16', roughness: 1 }))
  /** A length of cane, jointed every 0.36; `cut` slants its top end, which is then left open. */
  const pipe = (len: number, rad: number, cut = 0) => {
    const geo = keep(new CylinderGeometry(rad, rad, len, 12, 2, false))
    const gp = geo.getAttribute('position'); const gu = geo.getAttribute('uv')
    const off = rand(r, 0, 1)
    for (let i = 0; i < gp.count; i++) {
      // The middle ring moves up under the cut, so only the last short length is slanted.
      if (i >= 13 && i < 26) { gp.setY(i, len / 2 - rad * 2.2 * Math.abs(cut) - 0.001) }
      if (gp.getY(i) > len / 2 - 0.0005) { gp.setY(i, gp.getY(i) + gp.getX(i) * cut) }
      if (i < 39) { gu.setY(i, (gp.getY(i) / len + 0.5) * len / 0.36 + off) }
    }
    geo.computeVertexNormals()
    return new Mesh(geo, [caneMat, cut ? hollow : caneEnd, caneEnd])
  }
  const cord = (rad: number) => new Mesh(keep(new TorusGeometry(rad * 1.12, rad * 0.22, 6, 14)), cordMat)

  // ------------------------------------------------------------ water basin
  // A boulder hollowed out for water, fed by a bamboo spout, with a ladle laid across it.
  const tsukubai = group('tsukubai', BASIN.x, GY + mossAt(BASIN.x, BASIN.z) * 0.5, BASIN.z)
  const basinGeo = new LatheGeometry([[0, 0], [0.4, 0], [0.52, 0.1], [0.57, 0.28], [0.54, 0.44], [0.48, 0.5], [0.42, 0.5], [0.385, 0.455], [0.35, 0.33], [0.2, 0.25], [0, 0.24]].map(([x, y]) => new Vector2(x, y)), 36)
  const bp = basinGeo.getAttribute('position')
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i); const y = bp.getY(i); const z = bp.getZ(i); const rad = Math.hypot(x, z)
    // Leave the bowl true and let the outside be a boulder.
    const outer = smooth(0.38, 0.5, rad) * (1 - smooth(0.42, 0.5, y))
    const k = 1 + outer * 0.16 * noise3(x * 2.4, y * 2.4, z * 2.4, seed + 40)
    bp.setXYZ(i, x * k, y, z * k)
  }
  smoothNormals(basinGeo)
  add(basinGeo, lanternMat, 0, 0, 0, tsukubai)
  const waterMat = keep(new MeshStandardMaterial({ color: '#27332f', roughness: 0.04, metalness: 0.7 }))
  add(new CircleGeometry(0.38, 28), waterMat, 0, 0.42, 0, tsukubai).rotation.x = -Math.PI / 2
  const rippleMat = keep(new MeshBasicMaterial({ color: '#dfeee8', transparent: true, opacity: 0.3, depthWrite: false }))
  const ripple = add(new RingGeometry(0.85, 1, 28), rippleMat, 0.04, 0.424, 0.02, tsukubai)
  ripple.rotation.x = -Math.PI / 2
  const streamMat = keep(new MeshBasicMaterial({ color: '#e6f2f2', transparent: true, opacity: 0.55, depthWrite: false }))
  const stream = add(new CylinderGeometry(0.007, 0.011, 0.3, 6), streamMat, 0.04, 0.57, 0.02, tsukubai)
  // The spout: a post behind the basin with a thinner cane through it.
  const post = pipe(1.02, 0.055); post.position.set(-0.66, 0.5, 0.1); tsukubai.add(post)
  const spout = pipe(0.78, 0.03, 0.9); spout.position.set(-0.32, 0.8, 0.065); spout.rotation.set(0, -0.1, -Math.PI / 2 - 0.2); tsukubai.add(spout)
  const tie = cord(0.055); tie.position.set(-0.66, 0.86, 0.1); tie.rotation.x = Math.PI / 2; tsukubai.add(tie)
  // The ladle, on two canes laid across the rim.
  for (const x of [0.1, 0.24]) { const rest = pipe(1.1, 0.013); rest.rotation.x = Math.PI / 2; rest.position.set(x, 0.512, 0); tsukubai.add(rest) }
  const handle = pipe(0.62, 0.011); handle.rotation.set(0, 0, Math.PI / 2); handle.position.set(0.02, 0.536, -0.22); tsukubai.add(handle)
  const cup = pipe(0.1, 0.055, 0); cup.position.set(0.33, 0.56, -0.22); tsukubai.add(cup)
  // Its companion stones: one to stand on in front, one at each hand.
  for (const [x, z, size, tall] of [[0.78, -0.1, 0.36, 0.3], [0.1, 0.72, 0.3, 0.6], [0.05, -0.7, 0.26, 0.75]] as const) {
    const m = add(tall < 0.4 ? stepGeos[2] as BufferGeometry : rockGeo, rockMat, x, tall < 0.4 ? 0.02 : size * tall * 0.3, z, tsukubai)
    m.scale.set(size, size * (tall < 0.4 ? 0.5 : tall), size * 0.85)
    m.rotation.y = rand(r, 0, TAU)
  }

  // ------------------------------------------------------------ deer scarer
  // Shishi-odoshi: a length of bamboo on a pivot fills from the spout, tips,
  // empties, and knocks on a stone as it swings back.
  const scarer = group('shishiodoshi', SCARER.x, GY + mossAt(SCARER.x, SCARER.z) * 0.5, SCARER.z)
  for (const dz of [-0.1, 0.1]) { const m = pipe(0.66, 0.032); m.position.set(0, 0.3, dz); scarer.add(m) }
  const axle = pipe(0.3, 0.012); axle.rotation.x = Math.PI / 2; axle.position.y = 0.5; scarer.add(axle)
  const arm = new Group()
  arm.position.y = 0.5
  const tube = pipe(0.98, 0.05, 1.1)
  tube.rotation.z = -Math.PI / 2
  tube.position.x = 0.14
  arm.add(tube)
  scarer.add(arm)
  const knock = add(rockGeo, rockMat, -0.34, 0.16, 0, scarer)
  knock.scale.set(0.2, 0.2, 0.24)
  const feedPost = pipe(1.08, 0.045); feedPost.position.set(0.78, 0.52, 0); scarer.add(feedPost)
  const feed = pipe(0.5, 0.024, 0.9); feed.rotation.z = Math.PI / 2 + 0.22; feed.position.set(0.72, 0.93, 0); scarer.add(feed)
  const tie2 = cord(0.045); tie2.position.set(0.78, 0.98, 0); tie2.rotation.x = Math.PI / 2; scarer.add(tie2)
  const drip = add(new CylinderGeometry(0.005, 0.008, 0.16, 6), streamMat, 0.5, 0.82, 0, scarer)
  let knocked = false

  // ------------------------------------------------------------ the wall
  // A tsuiji-bei: rammed earth plastered ochre, on a footing of fieldstones,
  // between timber posts, under a coping of grey tiles.
  const wall = group('gardenwall')
  const plasterMat = std(plaster, [1, 1], 0.1, { color: '#e2dccb' })
  const timber = std(stone, [1, 3], 0.05, { color: '#8a684a', roughness: 0.85 })
  const tileMat = std(stone, [3, 3], 0.1, { color: '#7c8286', roughness: 0.55, metalness: 0.15 })
  const footing = std(stone, [4, 1], 0.05, { color: '#6f6c62' })
  const fieldstones = batch(pebbleGeo, stoneMat, 'gardenwall')
  const ribs = batch(keep(new CylinderGeometry(0.058, 0.058, 1.03, 7, 1, true, -Math.PI / 2, Math.PI)), tileMat, 'gardenwall')
  const discs = batch(keep(new CylinderGeometry(0.07, 0.07, 0.05, 12)), tileMat, 'gardenwall')
  const rafters = batch(keep(new BoxGeometry(0.56, 0.075, 0.1)), timber, 'gardenwall')
  const posts = batch(keep(new BoxGeometry(0.1, 2.0, 0.22)), timber, 'gardenwall')
  const FOOT = 0.55; const PLATE = 2.52; const EAVE_X = 0.62; const EAVE_Y = 2.7; const RIDGE_X = -0.25; const RIDGE_Y = 3.24
  const slope = new Vector3(EAVE_X - RIDGE_X, EAVE_Y - RIDGE_Y, 0).normalize()
  const up = new Vector3(-slope.y, slope.x, 0)
  const ribBasis = new Matrix4().makeBasis(new Vector3(0, 0, 1), slope, up)
  const run = (x: number, z: number, yaw: number, L: number) => {
    // In the wall's own frame +z runs along it and +x faces the garden,
    // with the origin at the foot of the plastered face.
    const part = new Group()
    part.position.set(x, GY, z); part.rotation.y = yaw
    part.updateMatrix()
    wall.add(part)
    const local = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, basis?: Matrix4) => {
      const m = new Matrix4().compose(new Vector3(lx, ly, lz), new Quaternion(), new Vector3(sx, sy, sz))
      if (basis) { m.multiply(basis) }
      return m.premultiply(part.matrix)
    }
    add(new BoxGeometry(0.64, FOOT, L), footing, -0.25, FOOT / 2, L / 2, part)
    const face = add(new PlaneGeometry(L, PLATE - FOOT + 0.1), plasterMat, 0, (PLATE + FOOT) / 2, L / 2, part)
    face.rotation.y = Math.PI / 2
    const fu = face.geometry.getAttribute('uv')
    for (let i = 0; i < fu.count; i++) { fu.setX(i, fu.getX(i) * L / 5.5) }
    add(new BoxGeometry(0.72, 0.15, L), timber, -0.25, PLATE + 0.075, L / 2, part)
    add(new BoxGeometry(0.28, 0.17, L), tileMat, RIDGE_X, RIDGE_Y + 0.07, L / 2, part)
    add(new CylinderGeometry(0.125, 0.125, L, 10, 1, false), tileMat, RIDGE_X, RIDGE_Y + 0.17, L / 2, part).rotation.x = Math.PI / 2
    add(panels([
      { p: [[RIDGE_X, RIDGE_Y, 0], [EAVE_X, EAVE_Y, 0], [EAVE_X, EAVE_Y, L], [RIDGE_X, RIDGE_Y, L]], n: [0.4, 1, 0], u: L / 2, v: 1 },
      { p: [[RIDGE_X, RIDGE_Y, 0], [2 * RIDGE_X - EAVE_X, EAVE_Y, 0], [2 * RIDGE_X - EAVE_X, EAVE_Y, L], [RIDGE_X, RIDGE_Y, L]], n: [-0.4, 1, 0], u: L / 2, v: 1 },
      { p: [[EAVE_X, EAVE_Y - 0.06, 0], [EAVE_X, EAVE_Y, 0], [EAVE_X, EAVE_Y, L], [EAVE_X, EAVE_Y - 0.06, L]], n: [1, 0, 0], u: L / 2, v: 0.1 }
    ]), tileMat, 0, 0, 0, part)
    add(panels([{ p: [[0, EAVE_Y - 0.05, 0], [EAVE_X - 0.02, EAVE_Y - 0.05, 0], [EAVE_X - 0.02, EAVE_Y - 0.05, L], [0, EAVE_Y - 0.05, L]], n: [0, -1, 0], u: L / 3, v: 1 }]), timber, 0, 0, 0, part)
    const nRib = Math.floor(L / 0.34)
    for (let i = 0; i < nRib; i++) {
      const lz = (i + 0.5) * L / nRib
      const tone = grey(0.62, 1, rand(r, 0, 0.05))
      ribs.put(local((RIDGE_X + EAVE_X) / 2, (RIDGE_Y + EAVE_Y) / 2, lz, 1, 1, 1, ribBasis), tone)
      discs.put(local(EAVE_X + 0.012, EAVE_Y + 0.012, lz, 1, 1, 1, ribBasis), tone)
      rafters.put(local(0.29, PLATE + 0.11, lz, 1, 1, 1), grey(0.75, 1))
    }
    const nPost = Math.max(2, Math.round(L / 3.4))
    for (let i = 0; i <= nPost; i++) { posts.put(local(0.012, FOOT + 1.0, i * L / nPost, 1, 1, 1), grey(0.8, 1)) }
    // Fieldstones in two courses, the upper breaking joint with the lower.
    for (let lz = 0; lz < L;) {
      const w = rand(r, 0.26, 0.62)
      fieldstones.put(local(0.05, 0.17, lz + w / 2, 0.11, rand(r, 0.17, 0.21), w * 0.55), grey(0.7, 1.15, rand(r, 0, 0.1)))
      lz += w
    }
    for (let lz = -0.15; lz < L;) {
      const w = rand(r, 0.2, 0.5)
      fieldstones.put(local(0.04, 0.43, lz + w / 2, 0.1, rand(r, 0.11, 0.16), w * 0.55), grey(0.7, 1.15, rand(r, 0, 0.1)))
      lz += w
    }
  }
  run(WALL_X, Z0 - 0.9, 0, Z1 - Z0 + 1.8)
  run(HOUSE_X + 0.1, Z0, -Math.PI / 2, HOUSE_X - WALL_X + 0.4)
  run(WALL_X - 0.3, Z1, Math.PI / 2, HOUSE_X - WALL_X + 0.4)
  for (const b of [fieldstones, ribs, discs, rafters, posts]) { b.build() }

  // ------------------------------------------------------------ bamboo
  // Wind: the whole grove leans with height, each stem a little out of step.
  const sway = [
    'vec4 mvPosition = vec4( transformed, 1.0 );',
    '#ifdef USE_INSTANCING',
    'mvPosition = instanceMatrix * mvPosition;',
    '#endif',
    `float hgt = max(mvPosition.y - (${GY.toFixed(2)}), 0.0);`,
    'float ph = mvPosition.x * 0.31 + mvPosition.z * 0.23;',
    'float bend = hgt * hgt * 0.0011 * uBreeze;',
    'mvPosition.x += (sin(uTime * 0.45 + ph) + 0.4 * sin(uTime * 1.1 + ph * 2.3)) * bend * 0.45;',
    'mvPosition.z += cos(uTime * 0.38 + ph * 1.3) * bend * 0.7;',
    'FLUTTER',
    'mvPosition = modelViewMatrix * mvPosition;',
    'gl_Position = projectionMatrix * mvPosition;'
  ].join('\n')
  const windy = (mat: MeshStandardMaterial, flutter: string, extra?: (shader: { vertexShader: string, fragmentShader: string }) => void) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = wind.uTime; shader.uniforms.uBreeze = wind.uBreeze
      shader.uniforms.uSunDir = wind.uSunDir; shader.uniforms.uSun = wind.uSun
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uBreeze;')
        .replace('#include <project_vertex>', sway.replace('FLUTTER', flutter))
      extra?.(shader)
    }
  }

  const culmMat = std(cane, [1, 1], 0.1, { roughness: 0.4 })
  windy(culmMat, '', (shader) => {
    // One texture tile per internode.
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', [
      '#include <uv_vertex>',
      'vMapUv.y *= 1.4;',
      '#ifdef USE_NORMALMAP',
      'vNormalMapUv.y *= 1.4;',
      '#endif',
      '#ifdef USE_EMISSIVEMAP',
      'vEmissiveMapUv.y *= 1.4;',
      '#endif'
    ].join('\n'))
  })

  const leafTex = keep(bambooLeafTexture(seed + 6))
  const leafMat = keep(new MeshStandardMaterial({ map: leafTex, alphaTest: 0.4, side: DoubleSide, roughness: 0.6 }))
  windy(leafMat, 'mvPosition.x += sin(uTime * 1.3 + ph * 9.0 + position.y * 3.0) * 0.012 * uBreeze * uv.y;', (shader) => {
    // Thin leaves against the sky: the light comes through them.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform float uSun;')
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        'float through = pow(clamp(dot(normalize(vViewPosition), -uSunDir), 0.0, 1.0), 1.5);',
        'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.98, 0.7) * (0.05 + through * 0.5) * uSun;'
      ].join('\n'))
  })
  const leafGeo = keep(new PlaneGeometry(1, 1, 2, 3))
  leafGeo.translate(0, 0.5, 0)
  // Folded a little along the twig and drooping toward the tip.
  const lp = leafGeo.getAttribute('position')
  for (let i = 0; i < lp.count; i++) { lp.setZ(i, -0.24 * lp.getY(i) * lp.getY(i) - 0.12 * Math.abs(lp.getX(i))) }
  leafGeo.computeVertexNormals()

  // Every stem stands behind a wall, so none shows where it meets the ground.
  const stems: Array<{ x: number, z: number, h: number, rad: number }> = []
  const place = (n: number, x0: number, x1: number, z0: number, z1: number) => {
    for (let i = 0; i < n; i++) { stems.push({ x: rand(r, x0, x1), z: rand(r, z0, z1), h: rand(r, 8.5, 12.6), rad: rand(r, 0.075, 0.125) }) }
  }
  place(26, WALL_X - 3.2, WALL_X - 1.1, -12.5, 11.5)
  place(34, WALL_X - 8, WALL_X - 3.2, -13, 12)
  place(8, WALL_X - 1, E - 0.5, Z0 - 4, Z0 - 1.2)
  place(8, WALL_X - 1, E - 0.5, Z1 + 1.2, Z1 + 4)
  const nNear = 26
  const near = keep(new InstancedMesh(keep(culm(8, true)), culmMat, stems.length - 34))
  const far = keep(new InstancedMesh(keep(culm(5, false)), culmMat, 34))
  const perStem = 32
  const leaves = keep(new InstancedMesh(leafGeo, leafMat, stems.length * perStem))
  const tip = new Vector3(); const out = new Vector3(); const X = new Vector3(); const Z = new Vector3(); const UP = new Vector3(0, 1, 0)
  let k = 0; let iNear = 0; let iFar = 0
  stems.forEach((st, i) => {
    q.setFromEuler(new Euler(rand(r, -0.06, 0.06), rand(r, 0, TAU), rand(r, -0.06, 0.06)))
    const foot = BANK - (13 - st.h)
    const isFar = i >= nNear && i < nNear + 34
    const mesh = isFar ? far : near
    const at = isFar ? iFar++ : iNear++
    mesh.setMatrixAt(at, m4.compose(p.set(st.x, foot, st.z), q, s.set(st.rad, 1, st.rad)))
    // Young culms are blue-green; old ones yellow.
    if (r() < 0.14) { col.setHSL(rand(r, 0.13, 0.17), rand(r, 0.35, 0.5), rand(r, 0.36, 0.46)) } else { col.setHSL(rand(r, 0.2, 0.28), rand(r, 0.35, 0.6), rand(r, 0.28, 0.46)) }
    mesh.setColorAt(at, col)
    const hue = rand(r, 0.21, 0.29)
    for (let j = 0; j < perStem; j++) {
      // Sprays leave the joints in the upper part of the stem, most of them near the top.
      const f = Math.max(2.6 / st.h, 1 - 0.7 * Math.pow(r(), 1.3))
      tip.set(0, 13 - st.h + st.h * f, 0).applyQuaternion(q)
      const a = rand(r, 0, TAU)
      out.set(Math.cos(a), rand(r, -0.15, 0.6), Math.sin(a)).normalize()
      Z.copy(UP).addScaledVector(out, -UP.dot(out)).normalize()
      X.copy(out).cross(Z)
      q2.setFromRotationMatrix(m4.makeBasis(X, out, Z)).multiply(new Quaternion().setFromAxisAngle(UP, rand(r, -0.7, 0.7)))
      const size = rand(r, 1.3, 2.1) * lerp(1.15, 0.8, f)
      leaves.setMatrixAt(k, m4.compose(p.set(st.x + tip.x, foot + tip.y, st.z + tip.z), q2, s.set(size, size, size)))
      leaves.setColorAt(k, r() < 0.06 ? col.setHSL(0.14, 0.5, 0.42) : col.setHSL(hue + rand(r, -0.02, 0.03), rand(r, 0.45, 0.7), rand(r, 0.2, 0.38)))
      k++
    }
  })
  // Bamboo grass on the bank, so that even looking over the wall the stems rise out of leaves.
  const nSasa = 900
  const sasa = keep(new InstancedMesh(leafGeo, leafMat, nSasa))
  for (let i = 0; i < nSasa; i++) {
    const side = i % 6
    const x = side === 4 || side === 5 ? rand(r, WALL_X, E - 0.4) : WALL_X - 0.75 - 4.6 * Math.pow(r(), 1.6)
    const z = side === 4 ? Z0 - 0.75 - 2.5 * r() * r() : side === 5 ? Z1 + 0.75 + 2.5 * r() * r() : rand(r, -12, 11)
    const a = rand(r, 0, TAU)
    out.set(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize()
    q2.setFromUnitVectors(UP, out).multiply(new Quaternion().setFromAxisAngle(UP, rand(r, 0, TAU)))
    const size = rand(r, 1.0, 1.7)
    sasa.setMatrixAt(i, m4.compose(p.set(x, BANK - 0.05, z), q2, s.set(size, size, size)))
    sasa.setColorAt(i, col.setHSL(rand(r, 0.22, 0.3), rand(r, 0.4, 0.6), rand(r, 0.16, 0.3)))
  }
  for (const m of [near, far, leaves, sasa]) { m.frustumCulled = false; m.userData.info = 'bamboo'; g.add(m) }

  // The edge of the veranda, seen from outside: a dark board over the gap beneath it.
  const lip = add(new BoxGeometry(0.1, 0.5, 15), timber, E - 0.05, GY + 0.25, 0)
  lip.userData.info = 'engawa'

  // ------------------------------------------------------------ the air
  // Something is always falling or drifting out there: petals in spring,
  // fireflies on a summer evening, leaves in autumn, snow in winter.
  const nDrift = 240
  const dp = new Float32Array(nDrift * 3)
  const dseed = new Float32Array(nDrift)
  for (let i = 0; i < nDrift; i++) {
    dp[i * 3] = E - rand(r, 0.3, 6.4); dp[i * 3 + 1] = GY + rand(r, 0, 6); dp[i * 3 + 2] = rand(r, -8, 7)
    dseed[i] = r() * 100
  }
  const driftGeo = keep(new BufferGeometry())
  driftGeo.setAttribute('position', new BufferAttribute(dp, 3))
  const driftMat = keep(new PointsMaterial({ map: dot, color: '#ffd0dc', size: 0.07, transparent: true, opacity: 0.9, depthWrite: false }))
  const drift = new Points(driftGeo, driftMat)
  drift.frustumCulled = false
  g.add(drift)
  let season: Season = 'spring'
  let sunNow = 1

  g.traverse((o) => { o.castShadow = false; o.receiveShadow = false })
  g.updateMatrixWorld(true)

  return {
    group: g,
    setSun (v: number) {
      sunNow = v
      for (const m of lit) { m.emissiveIntensity = (m.userData.sky as number) * lerp(0.03, 1, v) }
      skyMat.color.setScalar(lerp(0.035, 0.95, v)).lerp(col.set('#ffb070').multiplyScalar(lerp(0.035, 0.95, v)), Math.max(0, 0.5 - v) * 1.2)
      lampMat.color.set('#ffd68a').multiplyScalar(lerp(2.4, 0.5, v))
      bloomMat.color.setScalar(lerp(0.12, 1, v))
    },
    setSeason (next: Season) {
      season = next
      blooms.visible = next === 'spring'
    },
    update (time: number, dt: number) {
      // The deer scarer: nine seconds filling, then over and back.
      const ph = (time % 11) / 11
      const rest = -0.42
      let a = rest
      if (ph > 0.8 && ph < 0.87) { a = lerp(rest, 0.5, (ph - 0.8) / 0.07) } else if (ph >= 0.87 && ph < 0.93) { a = 0.5 } else if (ph >= 0.93 && ph < 0.97) { a = lerp(0.5, rest, (ph - 0.93) / 0.04) }
      arm.rotation.z = -a
      const hit = ph >= 0.97 && !knocked
      knocked = ph >= 0.97
      // Water: a trickle into the basin and the rings it makes, and the drip that fills the scarer.
      const ring = (time * 0.55) % 1
      ripple.scale.setScalar(0.06 + ring * 0.3)
      rippleMat.opacity = 0.34 * (1 - ring)
      stream.scale.x = stream.scale.z = 1 + 0.25 * Math.sin(time * 23)
      drip.visible = ph < 0.8
      // The air.
      const firefly = season === 'summer' && sunNow < 0.35
      const falling = season !== 'summer'
      drift.visible = falling || firefly
      if (drift.visible) {
        driftMat.color.set(firefly ? '#d8ff7a' : season === 'spring' ? '#ffb4c8' : season === 'autumn' ? '#e8862a' : '#ffffff')
        driftMat.size = firefly ? 0.09 : season === 'winter' ? 0.05 : 0.06
        driftMat.opacity = firefly ? 0.5 + 0.5 * Math.sin(time * 2) : 0.9
        const fall = firefly ? 0 : season === 'winter' ? 0.35 : 0.55
        for (let i = 0; i < nDrift; i++) {
          const k = dseed[i] as number
          let y = (dp[i * 3 + 1] as number) - fall * dt * (0.6 + (k % 1) * 0.8) + (firefly ? Math.sin(time * 0.7 + k) * 0.004 : 0)
          if (y < GY) { y = GY + 6 }
          dp[i * 3 + 1] = firefly ? Math.min(y, GY + 2.2) : y
          dp[i * 3] = (dp[i * 3] as number) + Math.sin(time * 0.6 + k) * 0.004
          dp[i * 3 + 2] = (dp[i * 3 + 2] as number) + Math.cos(time * 0.5 + k * 1.7) * 0.004
        }
        driftGeo.getAttribute('position').needsUpdate = true
      }
      return hit
    },
    dispose () { for (const d of disposables) { d.dispose() } }
  }
}
