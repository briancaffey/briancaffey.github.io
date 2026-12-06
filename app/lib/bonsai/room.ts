// The room: a washitsu with tatami, shoji on two sides (two panels slid
// back to open it to the garden), painted fusuma, an alcove with a scroll
// and a stepped shelf for the trees that are not on the table. Scene units
// are about 40 cm, so the low table stands 0.8 above the floor.

import {
  Group, Mesh, BoxGeometry, PlaneGeometry, CircleGeometry, CylinderGeometry, TorusGeometry, LatheGeometry, SphereGeometry,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, PointsMaterial, Points, BufferGeometry, Float32BufferAttribute,
  DirectionalLight, HemisphereLight, PointLight, Color, Vector2, Vector3, DoubleSide, AdditiveBlending,
  type Material, type Texture
} from 'three'
import { makeRng, rand, lerp } from './rng'
import {
  woodSurface, tatamiSurface, plasterSurface, shojiTexture, scrollTexture, fusumaTexture, heriTexture, weaveSurface,
  blobTexture, goboTexture, beamTexture, type Surface
} from './textures'
import { buildGarden, type Wind } from './garden'
import type { TableWood } from './store'
import type { Season } from './species'

export const FLOOR = -0.8
export const TABLE = { hx: 2.25, hz: 1.2 }
export const BASKET = { x: 1.86, z: 0.84, r: 0.24, h: 0.2 }
/** Where the watering can stands when nobody is holding it. */
export const CAN_REST = new Vector3(-1.84, 0, 0.86)
export const MAX_TABLE = 3
/** Where the tool roll lies: at the front edge of the table, nearest the kneeler. */
export const TOOL_ROLL = new Vector3(0, 0, 0.7)
const HALF = 5
const CEIL = 5.2
const BEAM = 3.6

/** Where trees stand on the table, for one, two or three of them. */
export function tableSpot (slot: number, count: number): Vector3 {
  const xs = count <= 1 ? [0] : count === 2 ? [-0.85, 0.85] : [-1.45, 0, 1.45]
  return new Vector3(xs[Math.min(slot, xs.length - 1)] as number, 0, -0.22)
}

/** The shelf: three places on the lower step, three on the upper. */
export const SHELF: Vector3[] = [1.25, 2.6, 3.95].map(x => new Vector3(x, FLOOR + 0.55, -3.2))
  .concat([1.25, 2.6, 3.95].map(x => new Vector3(x, FLOOR + 1.75, -4.32)))

export interface Room {
  group: Group
  sun: DirectionalLight
  /** Shared soft-shadow material for things that stand on a surface. */
  blob: Material
  setSun (v: number): void
  setTableWood (wood: TableWood): void
  /** Hang a picture in the frame on the back wall, or take it down. */
  setWallPhoto (picture: Texture | null): void
  setBasketGlow (on: boolean): void
  setSeason (season: Season): void
  /** Advance what moves. Returns true on the frame the deer scarer in the garden knocks. */
  update (time: number, dt: number): boolean
  dispose (): void
}

export function buildRoom (seed: number, wind: Wind): Room {
  const g = new Group()
  const r = makeRng(seed)
  const disposables: Array<{ dispose(): void }> = []
  const keep = <T extends { dispose(): void }>(x: T): T => { disposables.push(x); return x }

  const std = (s: Surface, repeat: [number, number], extra: Record<string, unknown> = {}) => {
    const map = s.map.clone(); const nm = s.normalMap.clone()
    map.repeat.set(repeat[0], repeat[1]); nm.repeat.set(repeat[0], repeat[1])
    keep(map); keep(nm)
    return keep(new MeshStandardMaterial({ map, normalMap: nm, roughness: s.roughness, ...extra }))
  }
  const add = (geo: BufferGeometry, mat: Material, x: number, y: number, z: number, opts: { cast?: boolean, receive?: boolean, ry?: number, rx?: number } = {}) => {
    const m = new Mesh(keep(geo), mat)
    m.position.set(x, y, z)
    if (opts.ry) { m.rotation.y = opts.ry }
    if (opts.rx) { m.rotation.x = opts.rx }
    m.castShadow = !!opts.cast
    m.receiveShadow = opts.receive !== false
    g.add(m)
    return m
  }
  const box = (w: number, h: number, d: number, mat: Material, x: number, y: number, z: number, cast = false) =>
    add(new BoxGeometry(w, h, d), mat, x, y, z, { cast })

  const darkWood = woodSurface('#1c110b', '#4a2c1a', seed + 1, 22)
  const postWood = woodSurface('#3a2416', '#6b4528', seed + 2, 40)
  const cedar = woodSurface('#8a6a44', '#b89466', seed + 3, 34)
  const tatami = tatamiSurface(seed + 4)
  const plaster = plasterSurface('#b9ad8c', '#cfc4a4', seed + 5)
  const weave = weaveSurface(seed + 6)
  for (const s of [darkWood, postWood, cedar, tatami, plaster, weave]) { keep(s.map); keep(s.normalMap) }

  // ------------------------------------------------------------ floor
  const matMat = std(tatami, [4, 4.6], { color: '#d9d4c4' })
  const heri = keep(heriTexture()); heri.repeat.set(1, 60)
  const heriMat = keep(new MeshStandardMaterial({ map: heri, roughness: 0.9 }))
  const mw = HALF * 2 / 4; const ml = HALF
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const x = -HALF + mw * (i + 0.5); const z = -HALF + ml * (j + 0.5)
      const m = add(new PlaneGeometry(ml, mw - 0.16), matMat, x, FLOOR, z, { rx: -Math.PI / 2 })
      m.rotation.z = Math.PI / 2
      for (const s of [-1, 1]) {
        const e = add(new PlaneGeometry(0.085, ml), heriMat, x + s * (mw / 2 - 0.04), FLOOR + 0.002, z, { rx: -Math.PI / 2 })
        e.receiveShadow = true
      }
    }
  }

  // ------------------------------------------------------------ structure
  const wallMat = std(plaster, [5, 3])
  const postMat = std(postWood, [1, 4], { roughness: 0.6 })
  const beamMat = std(postWood, [6, 1], { roughness: 0.6 })
  const H = CEIL - FLOOR
  // Frieze above the lintel on every wall, and full plaster on the back.
  add(new PlaneGeometry(HALF * 2, H), wallMat, 0, FLOOR + H / 2, -HALF, {})
  for (const [x, z, ry] of [[-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2], [0, HALF, Math.PI]] as const) {
    add(new PlaneGeometry(HALF * 2, CEIL - BEAM), wallMat, x, (CEIL + BEAM) / 2, z, { ry })
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    box(0.26, H, 0.26, postMat, x * (HALF - 0.1), FLOOR + H / 2, z * (HALF - 0.1))
  }
  for (const [x, z, ry] of [[0, -HALF + 0.08, 0], [0, HALF - 0.08, 0], [-HALF + 0.08, 0, Math.PI / 2], [HALF - 0.08, 0, Math.PI / 2]] as const) {
    add(new BoxGeometry(HALF * 2, 0.2, 0.14), beamMat, x, BEAM + 0.1, z, { ry })
    add(new BoxGeometry(HALF * 2, 0.1, 0.1), beamMat, x, FLOOR + 0.05, z, { ry })
  }
  // Ceiling: cedar boards on dark battens.
  const ceilMat = std(cedar, [3, 6], { roughness: 0.8 })
  add(new PlaneGeometry(HALF * 2 + 4, HALF * 2 + 1), ceilMat, -1.5, CEIL, 0, { rx: Math.PI / 2, cast: true })
  for (let i = -4; i <= 4; i++) { box(HALF * 2, 0.07, 0.09, beamMat, 0, CEIL - 0.035, i * 1.1) }

  // ------------------------------------------------------------ shoji
  const shojiH = BEAM - FLOOR
  const panelW = 2.2
  const paperMats: MeshStandardMaterial[] = []
  const shoji = (x: number, z: number, ry: number, s: number, cast = false) => {
    const t = keep(shojiTexture(4, 7, s))
    const m = keep(new MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new Color('#ffffff'), emissiveIntensity: 1, roughness: 0.9, side: DoubleSide }))
    paperMats.push(m)
    const p = add(new PlaneGeometry(panelW, shojiH), m, x, FLOOR + shojiH / 2, z, { ry, receive: false })
    // The screens on the sunny side stop the sun, so it enters only where they are open.
    p.castShadow = cast
  }
  // Left wall: the two middle panels are slid back over their neighbours,
  // opening the room to the veranda and the garden.
  shoji(-HALF + 0.05, -3.45, Math.PI / 2, seed + 10, true)
  shoji(-HALF + 0.11, -3.05, Math.PI / 2, seed + 11, true)
  shoji(-HALF + 0.11, 1.95, Math.PI / 2, seed + 12, true)
  shoji(-HALF + 0.05, 3.45, Math.PI / 2, seed + 13, true)
  // Front wall, closed.
  for (let i = 0; i < 4; i++) { shoji(-3.3 + i * panelW, HALF - 0.05, Math.PI, seed + 20 + i) }

  // The veranda: boards, an eave overhead and two posts.
  const engawa = std(cedar, [1, 6], { roughness: 0.6, color: '#6a5238' })
  add(new PlaneGeometry(1.9, 14), engawa, -HALF - 0.95, FLOOR - 0.02, 0, { rx: -Math.PI / 2 })
  const eave = std(darkWood, [1, 4], { side: DoubleSide })
  const roof = add(new PlaneGeometry(3.2, 14), eave, -HALF - 1.5, BEAM + 0.42, 0, { rx: Math.PI / 2, receive: false })
  roof.rotation.y = 0.16
  roof.castShadow = true
  for (const z of [-4.3, 3.1]) { box(0.2, BEAM - FLOOR + 0.5, 0.2, postMat, -HALF - 1.75, FLOOR + (BEAM - FLOOR + 0.5) / 2, z) }
  // The wall above the lintel also keeps the sun out.
  const frieze = add(new PlaneGeometry(HALF * 2, CEIL - BEAM + 0.4), wallMat, -HALF - 0.02, (CEIL + BEAM) / 2 + 0.2, 0, { ry: Math.PI / 2, receive: false })
  frieze.castShadow = true

  const garden = buildGarden(seed + 30, -HALF - 1.9, wind)
  g.add(garden.group)

  // A glass wind bell under the eave, with a paper tail to catch the breeze.
  const bell = new Group()
  bell.position.set(-HALF - 0.9, BEAM + 0.2, -0.5)
  const glass = keep(new MeshPhysicalMaterial({ color: '#cfe8ee', roughness: 0.05, transmission: 0.9, thickness: 0.02, transparent: true, opacity: 0.6 }))
  const cord = keep(new MeshBasicMaterial({ color: '#2a2018' }))
  const tailMat = keep(new MeshStandardMaterial({ color: '#f1e6c8', roughness: 0.9, side: DoubleSide, emissive: new Color('#f1e6c8'), emissiveIntensity: 0.25 }))
  const dome = new Mesh(keep(new SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)), glass); dome.position.y = -0.3
  const string = new Mesh(keep(new CylinderGeometry(0.003, 0.003, 0.62, 4)), cord); string.position.y = -0.3
  const tail = new Mesh(keep(new PlaneGeometry(0.07, 0.34)), tailMat); tail.position.y = -0.8
  bell.add(dome, string, tail)
  g.add(bell)

  // ------------------------------------------------------------ fusuma (right wall)
  const fus = keep(fusumaTexture(seed + 40))
  const lacquer = keep(new MeshStandardMaterial({ color: '#0d0b0a', roughness: 0.25 }))
  const pull = keep(new MeshStandardMaterial({ color: '#3a2c18', roughness: 0.3, metalness: 0.8 }))
  for (let i = 0; i < 4; i++) {
    const t = keep(fus.clone()); t.repeat.set(0.25, 1); t.offset.set(i * 0.25, 0)
    const m = keep(new MeshStandardMaterial({ map: t, roughness: 0.75 }))
    const z = 3.3 - i * panelW
    add(new PlaneGeometry(panelW - 0.06, shojiH - 0.1), m, HALF - 0.06, FLOOR + shojiH / 2, z, { ry: -Math.PI / 2 })
    for (const s of [-1, 1]) { box(0.05, shojiH, 0.05, lacquer, HALF - 0.07, FLOOR + shojiH / 2, z + s * (panelW / 2 - 0.02)) }
    add(new CircleGeometry(0.075, 20), pull, HALF - 0.075, FLOOR + 1.75, z + (i % 2 ? 0.85 : -0.85), { ry: -Math.PI / 2 })
  }

  // ------------------------------------------------------------ alcove (back wall)
  const niche = std(plaster, [2, 3], { color: '#8a8068' })
  add(new PlaneGeometry(3.2, BEAM - FLOOR - 0.2), niche, -2.2, FLOOR + (BEAM - FLOOR) / 2 + 0.1, -HALF + 0.02, {})
  box(3.3, 0.2, 0.9, std(darkWood, [2, 1], { roughness: 0.35 }), -2.2, FLOOR + 0.1, -HALF + 0.45)
  add(new CylinderGeometry(0.11, 0.12, BEAM - FLOOR, 12), std(postWood, [1, 3], { roughness: 0.5 }), -0.55, FLOOR + (BEAM - FLOOR) / 2, -HALF + 0.75, {})
  box(3.3, 0.16, 0.16, beamMat, -2.2, BEAM - 0.5, -HALF + 0.8)
  const scrollMat = keep(new MeshStandardMaterial({ map: keep(scrollTexture(seed + 50)), roughness: 0.9 }))
  add(new PlaneGeometry(1.0, 2.66), scrollMat, -2.5, FLOOR + 2.25, -HALF + 0.05, {})
  // A vase with a bare branch.
  const vasePts = [[0, 0], [0.11, 0], [0.16, 0.1], [0.15, 0.24], [0.07, 0.36], [0.06, 0.46], [0.08, 0.5]].map(([x, y]) => new Vector2(x, y))
  const vaseMat = keep(new MeshPhysicalMaterial({ color: '#27384a', roughness: 0.2, clearcoat: 0.8 }))
  add(new LatheGeometry(vasePts, 24), vaseMat, -1.35, FLOOR + 0.2, -HALF + 0.5, {})
  const twigMat = keep(new MeshStandardMaterial({ color: '#3a281c', roughness: 0.9 }))
  const budMat = keep(new MeshStandardMaterial({ color: '#f2c2d0', roughness: 0.7 }))
  for (let i = 0; i < 3; i++) {
    const len = rand(r, 0.9, 1.4)
    const t = add(new CylinderGeometry(0.008, 0.014, len, 5), twigMat, -1.35, FLOOR + 0.66 + len / 2, -HALF + 0.5, {})
    t.geometry.translate(0, 0, 0)
    t.rotation.set(rand(r, -0.2, 0.2), 0, rand(r, -0.45, 0.45))
    t.position.x += -Math.sin(t.rotation.z) * len / 2
    t.position.y -= (1 - Math.cos(t.rotation.z)) * len / 2
    for (let k = 0; k < 5; k++) {
      const f = rand(r, 0.2, 1)
      add(new SphereGeometry(0.028, 8, 6), budMat, -1.35 - Math.sin(t.rotation.z) * len * f + rand(r, -0.03, 0.03), FLOOR + 0.66 + Math.cos(t.rotation.z) * len * f, -HALF + 0.5 + rand(r, -0.03, 0.03), {})
    }
  }

  // Round window on the right of the back wall.
  const moonTex = keep(shojiTexture(6, 12, seed + 60))
  const moonMat = keep(new MeshStandardMaterial({ map: moonTex, emissiveMap: moonTex, emissive: new Color('#ffffff'), emissiveIntensity: 1, roughness: 0.9 }))
  paperMats.push(moonMat)
  add(new CircleGeometry(1.15, 48), moonMat, 2.6, FLOOR + 2.7, -HALF + 0.03, { receive: false })
  const ring = add(new TorusGeometry(1.17, 0.07, 10, 48), std(darkWood, [4, 1], { roughness: 0.4 }), 2.6, FLOOR + 2.7, -HALF + 0.04, {})
  ring.receiveShadow = false

  // Floor lantern (andon).
  const lanternPaper = keep(new MeshStandardMaterial({ color: '#f3e3bd', emissive: new Color('#ffb45e'), emissiveIntensity: 1.2, roughness: 0.9 }))
  const lx = -0.05; const lz = -4.15
  box(0.5, 0.86, 0.5, lanternPaper, lx, FLOOR + 0.6, lz).receiveShadow = false
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { box(0.045, 1.2, 0.045, lacquer, lx + sx * 0.26, FLOOR + 0.6, lz + sz * 0.26) }
  box(0.6, 0.04, 0.6, lacquer, lx, FLOOR + 1.05, lz); box(0.6, 0.04, 0.6, lacquer, lx, FLOOR + 0.15, lz)
  const lantern = new PointLight('#ffb866', 6, 12, 1.8)
  lantern.position.set(lx, FLOOR + 0.7, lz)
  g.add(lantern)

  // ------------------------------------------------------------ soft shade
  const blob = keep(new MeshBasicMaterial({ map: keep(blobTexture()), transparent: true, depthWrite: false, opacity: 0.85 }))
  const shade = (x: number, y: number, z: number, w: number, d: number, strength = 1) => {
    const m = add(new PlaneGeometry(w, d), strength === 1 ? blob : keep(new MeshBasicMaterial({ map: blob.map, transparent: true, depthWrite: false, opacity: 0.85 * strength })), x, y, z, { rx: -Math.PI / 2, receive: false })
    m.renderOrder = 1
    return m
  }

  // ------------------------------------------------------------ table
  const tableMat = keep(new MeshPhysicalMaterial({ map: keep(darkWood.map.clone()), normalMap: keep(darkWood.normalMap.clone()), roughness: 0.66, clearcoat: 0.1, clearcoatRoughness: 0.5, envMapIntensity: 0.6, normalScale: new Vector2(0.45, 0.45) }))
  ;(tableMat.map as Texture).repeat.set(1, 2.6); (tableMat.normalMap as Texture).repeat.set(1, 2.6)
  ;(tableMat.map as Texture).rotation = Math.PI / 2; (tableMat.normalMap as Texture).rotation = Math.PI / 2
  box(TABLE.hx * 2, 0.09, TABLE.hz * 2, tableMat, 0, -0.045, 0, true)
  box(TABLE.hx * 2 - 0.3, 0.1, TABLE.hz * 2 - 0.3, tableMat, 0, -0.14, 0, true)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    box(0.16, -FLOOR - 0.09, 0.16, tableMat, sx * (TABLE.hx - 0.2), (FLOOR - 0.09) / 2, sz * (TABLE.hz - 0.2), true)
  }
  shade(0, FLOOR + 0.004, 0, TABLE.hx * 2 + 1.6, TABLE.hz * 2 + 1.6)
  const woods: Record<TableWood, [string, string, number, number]> = {
    walnut: ['#1c110b', '#4a2c1a', 22, 0.66],
    keyaki: ['#5a2e14', '#b06e34', 13, 0.5],
    cedar: ['#8a6a44', '#c8a070', 34, 0.7],
    ebony: ['#090808', '#2a201a', 30, 0.38]
  }
  let tableWood: TableWood = 'walnut'

  // A plain frame on the back wall for a photograph of one of the trees.
  const frame = new Group()
  frame.position.set(-0.03, 2.25, -HALF + 0.035)
  const photoMat = keep(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }))
  const photo = new Mesh(keep(new PlaneGeometry(0.78, 0.52)), photoMat)
  photo.position.z = 0.012
  frame.add(photo)
  const mount = new Mesh(keep(new PlaneGeometry(0.92, 0.66)), keep(new MeshStandardMaterial({ color: '#e9e2cf', roughness: 0.95 })))
  mount.position.z = 0.008
  frame.add(mount)
  for (const [w, h, x, y] of [[1.0, 0.04, 0, 0.35], [1.0, 0.04, 0, -0.35], [0.04, 0.74, 0.48, 0], [0.04, 0.74, -0.48, 0]] as const) {
    const bar = new Mesh(keep(new BoxGeometry(w, h, 0.035)), lacquer)
    bar.position.set(x, y, 0.012)
    frame.add(bar)
  }
  frame.visible = false
  g.add(frame)

  // Cushions to kneel on: squares of indigo cotton, puffed in the middle.
  const cushion = (x: number, z: number, ry: number, color: string) => {
    const geo = new BoxGeometry(1.35, 0.16, 1.35, 10, 2, 10)
    const p = geo.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i) / 0.675; const pz = p.getZ(i) / 0.675
      const puff = (1 - px * px) * (1 - pz * pz)
      p.setY(i, p.getY(i) * (0.35 + 0.9 * Math.pow(Math.max(0, puff), 0.4)))
    }
    geo.computeVertexNormals()
    const m = add(geo, keep(new MeshStandardMaterial({ color, roughness: 0.95 })), x, FLOOR + 0.085, z, { cast: true, ry })
    shade(x, FLOOR + 0.004, z, 1.9, 1.9, 0.7)
    return m
  }
  cushion(0.2, 2.45, 0.08, '#2b3a5c')
  cushion(-1.75, 2.6, -0.3, '#6b2f2a')

  // Tea, on a lacquer tray beside the cushion.
  const tx = 1.75; const tz = 2.55
  box(0.95, 0.03, 0.62, lacquer, tx, FLOOR + 0.03, tz, true)
  box(0.95, 0.05, 0.03, lacquer, tx, FLOOR + 0.055, tz - 0.31); box(0.95, 0.05, 0.03, lacquer, tx, FLOOR + 0.055, tz + 0.31)
  const clay = keep(new MeshStandardMaterial({ color: '#5a2d20', roughness: 0.55 }))
  const potPts = [[0, 0], [0.09, 0], [0.13, 0.05], [0.14, 0.11], [0.1, 0.17], [0.05, 0.18]].map(([x, y]) => new Vector2(x, y))
  add(new LatheGeometry(potPts, 20), clay, tx - 0.22, FLOOR + 0.045, tz, { cast: true })
  add(new SphereGeometry(0.02, 8, 6), clay, tx - 0.22, FLOOR + 0.24, tz, {})
  const spout = add(new CylinderGeometry(0.012, 0.02, 0.12, 8), clay, tx - 0.22, FLOOR + 0.16, tz + 0.16, { cast: true })
  spout.rotation.x = 0.9
  const handle = add(new CylinderGeometry(0.016, 0.014, 0.16, 8), clay, tx - 0.4, FLOOR + 0.15, tz, { cast: true })
  handle.rotation.z = 1.2
  const cupPts = [[0, 0], [0.04, 0], [0.058, 0.08], [0.05, 0.08], [0.036, 0.012], [0, 0.012]].map(([x, y]) => new Vector2(x, y))
  const celadon = keep(new MeshPhysicalMaterial({ color: '#9db8a6', roughness: 0.25, clearcoat: 0.8, side: DoubleSide }))
  const tea = keep(new MeshStandardMaterial({ color: '#7a8a2c', roughness: 0.1 }))
  for (const [cx, cz] of [[0.12, -0.12], [0.3, 0.1]] as const) {
    add(new LatheGeometry(cupPts, 16), celadon, tx + cx, FLOOR + 0.045, tz + cz, { cast: true })
    add(new CircleGeometry(0.048, 16), tea, tx + cx, FLOOR + 0.045 + 0.062, tz + cz, { rx: -Math.PI / 2 })
  }
  shade(tx, FLOOR + 0.004, tz, 1.5, 1.1, 0.7)

  // ------------------------------------------------------------ shelf
  // A stepped stand, the way bonsai are kept between showings.
  const shelfMat = std(darkWood, [1.5, 0.5], { roughness: 0.55, normalScale: new Vector2(0.35, 0.35) })
  const shX = 2.6; const sw = 4.3
  const low = SHELF[0] as Vector3; const high = SHELF[3] as Vector3
  box(sw, 0.07, 1.25, shelfMat, shX, low.y - 0.035, low.z, true)
  box(sw, 0.07, 1.1, shelfMat, shX, high.y - 0.035, high.z, true)
  for (const e of [-1, 0, 1]) {
    box(0.09, low.y - FLOOR - 0.07, 1.1, shelfMat,  shX + e * (sw / 2 - 0.1), (low.y - 0.07 + FLOOR) / 2, low.z)
    box(0.09, high.y - FLOOR - 0.07, 0.95, shelfMat,  shX + e * (sw / 2 - 0.1), (high.y - 0.07 + FLOOR) / 2, high.z)
  }
  box(sw, 0.09, 0.05, shelfMat, shX, low.y - 0.11, low.z + 0.58)
  box(sw, 0.09, 0.05, shelfMat, shX, high.y - 0.11, high.z + 0.5)
  shade(shX, FLOOR + 0.004, -3.75, sw + 1, 3)

  // ------------------------------------------------------------ clippings basket
  const basketMat = std(weave, [5, 1], { side: DoubleSide })
  const bPts = [[BASKET.r * 0.78, 0], [BASKET.r * 0.92, BASKET.h * 0.5], [BASKET.r, BASKET.h]].map(([x, y]) => new Vector2(x, y))
  add(new LatheGeometry(bPts, 32), basketMat, BASKET.x, 0, BASKET.z, { cast: true })
  add(new CircleGeometry(BASKET.r * 0.78, 24), std(weave, [3, 3]), BASKET.x, 0.004, BASKET.z, { rx: -Math.PI / 2 })
  add(new TorusGeometry(BASKET.r, 0.014, 8, 32), std(weave, [12, 1], { color: '#8a6a3a' }), BASKET.x, BASKET.h, BASKET.z, { rx: Math.PI / 2, cast: true })
  const glow = keep(new MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }))
  add(new TorusGeometry(BASKET.r + 0.03, 0.02, 8, 40), glow, BASKET.x, BASKET.h + 0.005, BASKET.z, { rx: Math.PI / 2, receive: false })
  shade(BASKET.x, 0.003, BASKET.z, 0.9, 0.9, 0.8)

  // ------------------------------------------------------------ light
  // The sky lights the room softly through paper; the sun itself only
  // comes in through the open screens, and falls across the table.
  const hemi = new HemisphereLight('#fff1d8', '#7a6746', 0.8)
  g.add(hemi)
  const sun = new DirectionalLight('#fff0d8', 3)
  sun.position.set(-9.5, 4.5, -0.9)
  sun.target.position.set(0, 0.4, 0)
  sun.castShadow = true
  // The shadow map covers the whole room, not just the table: anything it
  // missed would be lit as if the walls were not there.
  sun.shadow.mapSize.set(4096, 4096)
  const sc = sun.shadow.camera
  sc.left = -7; sc.right = 7; sc.top = 6.5; sc.bottom = -5; sc.near = 0.5; sc.far = 24
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.014
  sun.shadow.radius = 3.5
  g.add(sun, sun.target)
  const fill = new DirectionalLight('#dfe8ff', 0.5)
  fill.position.set(3, 4, 6)
  g.add(fill)
  const sunDir = sun.target.position.clone().sub(sun.position).normalize()

  // Bamboo leaves between the sun and the room. They are never drawn, only
  // their shadow: dappled light that moves across the mats.
  const goboMat = keep(new MeshBasicMaterial({ map: keep(goboTexture(seed + 70)), alphaTest: 0.5, side: DoubleSide, colorWrite: false, depthWrite: false }))
  const gobo = new Mesh(keep(new PlaneGeometry(6.5, 6.5)), goboMat)
  gobo.position.set(-HALF - 2.4, 3.3, -0.75)
  gobo.lookAt(gobo.position.clone().sub(sunDir))
  gobo.castShadow = true
  gobo.renderOrder = -1
  g.add(gobo)

  // Shafts of light in the air of the room.
  const shaftMat = keep(new MeshBasicMaterial({ map: keep(beamTexture()), transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }))
  const shaftGeo = keep(new PlaneGeometry(1, 1))
  shaftGeo.translate(0, -0.5, 0)
  for (let i = 0; i < 6; i++) {
    const m = new Mesh(shaftGeo, shaftMat)
    const z = -1.75 + i * 0.5 + rand(r, -0.1, 0.1)
    m.position.set(-HALF + 0.1, 1.45, z)
    // Length runs down the beam, width stands upright.
    m.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), sunDir)
    m.rotateY(Math.PI / 2 + rand(r, -0.12, 0.12))
    m.scale.set(rand(r, 2.2, 3.4), 9, 1)
    m.renderOrder = 3
    g.add(m)
  }

  // Dust in the sunbeam.
  const dustN = 180
  const dp = new Float32Array(dustN * 3)
  const dustSeed: number[] = []
  for (let i = 0; i < dustN; i++) {
    const t = r()
    dp[i * 3] = -4.8 + sunDir.x * t * 8 + rand(r, -0.3, 0.3)
    dp[i * 3 + 1] = 2.4 + sunDir.y * t * 8 + rand(r, -0.9, 0.9)
    dp[i * 3 + 2] = -0.55 + sunDir.z * t * 8 + rand(r, -1.2, 1.2)
    dustSeed.push(r() * 100)
  }
  const dustGeo = keep(new BufferGeometry())
  dustGeo.setAttribute('position', new Float32BufferAttribute(dp, 3))
  const dustMat = keep(new PointsMaterial({ color: '#fff2cf', size: 0.008, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true }))
  const dust = new Points(dustGeo, dustMat)
  dust.frustumCulled = false
  g.add(dust)

  const warm = new Color('#ff9a52'); const day = new Color('#fff0d8'); const dusk = new Color('#8fa2c8'); const white = new Color('#ffffff')

  return {
    group: g,
    sun,
    blob,
    setSun (v: number) {
      sun.intensity = lerp(0.05, 2.7, v)
      sun.color.copy(warm).lerp(day, Math.min(1, v * 1.4))
      hemi.intensity = lerp(0.22, 1.25, v)
      fill.intensity = lerp(0.1, 0.6, v)
      lantern.intensity = lerp(20, 2.5, v)
      lanternPaper.emissiveIntensity = lerp(2.6, 0.7, v)
      for (const m of paperMats) {
        m.emissiveIntensity = lerp(0.05, 0.95, v)
        m.emissive.copy(dusk).lerp(white, Math.min(1, v * 1.5))
      }
      garden.setSun(v)
      dustMat.opacity = lerp(0, 0.45, v)
      shaftMat.opacity = lerp(0, 0.085, Math.max(0, v - 0.15) / 0.85)
      blob.opacity = lerp(0.5, 0.85, v)
    },
    setTableWood (wood: TableWood) {
      if (wood === tableWood) { return }
      tableWood = wood
      const [c1, c2, rings, rough] = woods[wood]
      const surface = woodSurface(c1, c2, seed + 1, rings)
      const old = [tableMat.map, tableMat.normalMap]
      keep(surface.map); keep(surface.normalMap)
      for (const t of [surface.map, surface.normalMap]) { t.repeat.set(1, 2.6); t.rotation = Math.PI / 2 }
      tableMat.map = surface.map; tableMat.normalMap = surface.normalMap
      tableMat.roughness = rough
      tableMat.clearcoat = wood === 'ebony' ? 0.5 : wood === 'keyaki' ? 0.25 : 0.1
      tableMat.needsUpdate = true
      for (const t of old) { t?.dispose() }
    },
    setWallPhoto (picture: Texture | null) {
      photoMat.map?.dispose()
      photoMat.map = picture
      photoMat.needsUpdate = true
      frame.visible = !!picture
    },
    setBasketGlow (on: boolean) { glow.opacity = on ? 0.8 : 0 },
    setSeason (season: Season) {
      garden.setSeason(season)
      // What stands in the alcove vase follows the year.
      budMat.color.set({ spring: '#f2c2d0', summer: '#7fae4a', autumn: '#d8521c', winter: '#f4f0e6' }[season])
    },
    update (time: number, dt: number) {
      const a = dustGeo.getAttribute('position')
      for (let i = 0; i < dustN; i++) {
        const s = dustSeed[i] as number
        a.setY(i, a.getY(i) + Math.sin(time * 0.3 + s) * 0.0004)
        a.setX(i, a.getX(i) + Math.cos(time * 0.2 + s * 1.3) * 0.0004)
      }
      a.needsUpdate = true
      lantern.intensity *= 1 + Math.sin(time * 9) * 0.004
      bell.rotation.z = Math.sin(time * 0.9) * 0.05
      tail.rotation.y = Math.sin(time * 1.7) * 0.9
      tail.rotation.z = Math.sin(time * 1.1 + 1) * 0.25
      // The leaves outside move, and so does their shadow.
      gobo.position.z = -0.75 + Math.sin(time * 0.3) * 0.035
      gobo.position.y = 3.3 + Math.sin(time * 0.23 + 2) * 0.02
      return garden.update(time, dt)
    },
    dispose () { garden.dispose(); for (const d of disposables) { d.dispose() } }
  }
}
