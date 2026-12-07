// The room: a washitsu with tatami, shoji on two sides (two panels slid
// back to open it to the garden), painted fusuma, an alcove with a scroll
// and a stepped shelf for the trees that are not on the table. Scene units
// are about 40 cm, so the low table stands 0.8 above the floor.
//
// Shapes come from roomParts.ts and the room's own textures from
// roomTextures.ts. Every object carries `userData.info`, the key the game
// uses to say what it is.

import {
  Group, Mesh, InstancedMesh, BoxGeometry, PlaneGeometry, CircleGeometry, CylinderGeometry, TorusGeometry, SphereGeometry, ShapeGeometry,
  Shape, Path, MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, PointsMaterial, Points, BufferGeometry, Float32BufferAttribute,
  DirectionalLight, HemisphereLight, PointLight, Color, Vector2, Vector3, Matrix4, Quaternion, DoubleSide, AdditiveBlending,
  type Material, type Texture, type Object3D
} from 'three'
import { makeRng, rand, lerp } from './rng'
import {
  woodSurface, tatamiSurface, plasterSurface, scrollTexture, fusumaTexture, heriTexture, weaveSurface,
  blobTexture, beamTexture, type Surface
} from './textures'
import {
  shojiPaperTexture, moonPaperTexture, lanternPaperTexture, boardsSurface, clothSurface, speckleSurface, glazeTexture, shadeTexture,
  leafShadowTexture, bookCoverTexture, pageEdgeTexture, bellPaintTexture, tanzakuTexture, logSurface
} from './roomTextures'
import {
  woodBox, merge, at, uvMap, tube, lathe, tableLeg, apron, cushion, kyusu, teacup, saucer, tray, vase, logPost, branch, blossom, leaf, book,
  type Part, type WoodOpts
} from './roomParts'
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
/** Where the book lies on the table (its centre, on the table top). */
export const BOOK = new Vector3(-1.25, 0, 0.9)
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

interface Look { cast?: boolean, receive?: boolean, ry?: number, rx?: number, rz?: number }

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
  /** A labelled group: everything inside it answers to `info` when asked what it is. */
  const part = (info: string, parent: Object3D = g) => {
    const x = new Group()
    x.userData.info = info
    parent.add(x)
    return x
  }
  const add = (parent: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0, o: Look = {}) => {
    const m = new Mesh(keep(geo), mat)
    m.position.set(x, y, z)
    m.rotation.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)
    m.castShadow = !!o.cast
    m.receiveShadow = o.receive !== false
    parent.add(m)
    return m
  }
  /** Light, shade and air are not things: a click passes through them. */
  const ghost = <T extends Object3D>(m: T): T => { m.raycast = () => {}; return m }
  /** Collect pieces that share a material, then draw them as one mesh. */
  const batch = () => {
    const parts: Part[] = []
    return {
      put (geo: BufferGeometry, m: Matrix4) { parts.push({ geo, m }) },
      box (w: number, h: number, d: number, x: number, y: number, z: number, o: WoodOpts & { ry?: number, rx?: number, rz?: number } = {}) {
        parts.push({ geo: woodBox(w, h, d, { off: r(), ...o }), m: at(x, y, z, o.ry, o.rx, o.rz) })
      },
      build (parent: Object3D, mat: Material, o: Look = {}) { return add(parent, merge(parts), mat, 0, 0, 0, o) }
    }
  }

  const darkWood = woodSurface('#1c110b', '#4a2c1a', seed + 1, 22)
  const postWood = woodSurface('#3a2416', '#6b4528', seed + 2, 40)
  const cedar = woodSurface('#8a6a44', '#b89466', seed + 3, 34)
  const tatami = tatamiSurface(seed + 4)
  const plaster = plasterSurface('#b9ad8c', '#cfc4a4', seed + 5)
  const weave = weaveSurface(seed + 6)
  const speckle = speckleSurface(seed + 7)
  const ceilBoards = boardsSurface(cedar, 6, seed + 8, 0.55)
  const floorBoards = boardsSurface(cedar, 8, seed + 9, 0.85)
  const log = logSurface(seed + 14)
  for (const s of [darkWood, postWood, cedar, tatami, plaster, weave, speckle, ceilBoards, floorBoards, log]) { keep(s.map); keep(s.normalMap) }

  // Timber takes its texture coordinates from the piece (see woodBox), so one
  // material serves every post, rail and bar of the same wood.
  const postMat = std(postWood, [1, 1], { roughness: 0.62 })
  const darkMat = std(darkWood, [1, 1], { roughness: 0.5, normalScale: new Vector2(0.5, 0.5) })
  const lacquer = keep(new MeshPhysicalMaterial({
    color: '#14100e', roughness: 0.34, roughnessMap: speckle.map, clearcoat: 0.55, clearcoatRoughness: 0.25, normalMap: speckle.normalMap, normalScale: new Vector2(0.12, 0.12)
  }))

  // ------------------------------------------------------------ floor
  const floor = part('tatami')
  const matMat = std(tatami, [4, 4.6], { color: '#d9d4c4' })
  const heri = keep(heriTexture()); heri.repeat.set(1, 60)
  const heriMat = keep(new MeshStandardMaterial({ map: heri, roughness: 0.9 }))
  const mw = HALF * 2 / 4; const ml = HALF
  const matGeo = new PlaneGeometry(ml, mw - 0.16); const heriGeo = new PlaneGeometry(0.085, ml)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const x = -HALF + mw * (i + 0.5); const z = -HALF + ml * (j + 0.5)
      add(floor, matGeo, matMat, x, FLOOR, z, { rx: -Math.PI / 2, rz: Math.PI / 2 })
      for (const s of [-1, 1]) { add(floor, heriGeo, heriMat, x + s * (mw / 2 - 0.04), FLOOR + 0.002, z, { rx: -Math.PI / 2 }) }
    }
  }

  // ------------------------------------------------------------ soft shade
  // Contact shade: under anything that stands on a surface, and along the
  // foot of the walls. It is what seats an object on the mats.
  const blob = keep(new MeshBasicMaterial({ map: keep(blobTexture()), transparent: true, depthWrite: false, opacity: 0.85 }))
  const shadeMaps = { rect: keep(shadeTexture('rect')), round: keep(shadeTexture('round')) }
  const shades: Array<{ mat: MeshBasicMaterial, base: number }> = []
  const shadeMat = (shape: 'rect' | 'round', strength: number) => {
    const mat = keep(new MeshBasicMaterial({ map: shadeMaps[shape], color: '#120a04', transparent: true, depthWrite: false, opacity: strength }))
    shades.push({ mat, base: strength })
    return mat
  }
  const shadeGeo = keep(new PlaneGeometry(1, 1))
  const shade = (x: number, y: number, z: number, w: number, d: number, strength = 0.6, shape: 'rect' | 'round' = 'rect', ry = 0) => {
    const m = ghost(new Mesh(shadeGeo, shadeMat(shape, strength)))
    m.position.set(x, y, z)
    m.rotation.set(-Math.PI / 2, 0, ry)
    m.scale.set(w, d, 1)
    m.renderOrder = 1
    g.add(m)
    return m
  }

  // ------------------------------------------------------------ structure
  const walls = part('plaster')
  const wallMat = std(plaster, [5, 3])
  const stripMat = std(plaster, [0.2, 2.2])
  const H = CEIL - FLOOR
  const shojiH = BEAM - FLOOR
  const panelW = 2.2
  // Frieze above the lintel on every wall, and full plaster on the back.
  add(walls, new PlaneGeometry(HALF * 2, H), wallMat, 0, FLOOR + H / 2, -HALF)
  const friezeGeo = new PlaneGeometry(HALF * 2, CEIL - BEAM)
  for (const [x, z, ry] of [[-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2], [0, HALF, Math.PI]] as const) {
    add(walls, friezeGeo, wallMat, x, (CEIL + BEAM) / 2, z, { ry })
  }
  // Short lengths of wall between the corner posts and the first screen.
  const sideGeo = new BoxGeometry(0.2, shojiH, 0.06)
  const endGeo = new BoxGeometry(0.34, shojiH, 0.06)
  for (const s of [-1, 1]) {
    add(walls, sideGeo, stripMat, -HALF + 0.02, FLOOR + shojiH / 2, s * 4.68, { ry: Math.PI / 2 })
    add(walls, endGeo, stripMat, s * 4.61, FLOOR + shojiH / 2, HALF - 0.03)
    add(walls, endGeo, stripMat, HALF - 0.03, FLOOR + shojiH / 2, s * 4.61, { ry: Math.PI / 2 })
  }

  const frame = batch()
  // Corner posts, with their arrises planed off.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    frame.box(0.26, H, 0.26, x * (HALF - 0.1), FLOOR + H / 2, z * (HALF - 0.1), { r: 0.022, grain: 'y' })
  }
  // Jambs where the screens and doors stop.
  for (const s of [-1, 1]) {
    frame.box(0.1, shojiH, 0.06, -HALF + 0.05, FLOOR + shojiH / 2, s * 4.58, { grain: 'y' })
    frame.box(0.06, shojiH, 0.1, s * 4.43, FLOOR + shojiH / 2, HALF - 0.05, { grain: 'y' })
    frame.box(0.1, shojiH, 0.06, HALF - 0.05, FLOOR + shojiH / 2, s * 4.43, { grain: 'y' })
  }
  for (const [x, z, ry, sill] of [[0, -HALF + 0.08, 0, false], [0, HALF - 0.08, 0, true], [-HALF + 0.08, 0, Math.PI / 2, true], [HALF - 0.08, 0, Math.PI / 2, true]] as const) {
    // The lintel the screens run in, and the track they run on.
    frame.box(HALF * 2, 0.2, 0.16, x, BEAM + 0.1, z, { ry, r: 0.012, grain: 'x' })
    if (sill) {
      frame.box(HALF * 2 - 0.3, 0.05, 0.2, x, FLOOR - 0.012, z, { ry, r: 0.006, grain: 'x' })
    } else {
      frame.box(HALF * 2 - 0.3, 0.07, 0.03, x, FLOOR + 0.035, -HALF + 0.015, { grain: 'x' })
    }
  }
  // A rail above the lintel, standing proud of it, all round the room except over the alcove.
  for (const [x, z, ry, len] of [[2.14, -HALF + 0.185, 0, 5.3], [0, HALF - 0.185, 0, 9.5], [-HALF + 0.185, 0, Math.PI / 2, 9.5], [HALF - 0.185, 0, Math.PI / 2, 9.5]] as const) {
    frame.box(len, 0.15, 0.06, x, BEAM + 0.215, z, { ry, r: 0.01, grain: 'x' })
  }
  // Ceiling: cedar boards on dark battens, with a rail where it meets the walls.
  for (let i = -4; i <= 4; i++) { frame.box(HALF * 2, 0.07, 0.09, 0, CEIL - 0.035, i * 1.1, { r: 0.008, grain: 'x' }) }
  for (const [x, z, ry] of [[0, -HALF + 0.05, 0], [0, HALF - 0.05, 0], [-HALF + 0.05, 0, Math.PI / 2], [HALF - 0.05, 0, Math.PI / 2]] as const) {
    frame.box(HALF * 2, 0.12, 0.1, x, CEIL - 0.06, z, { ry, r: 0.01, grain: 'x' })
  }
  const beams = part('beams')
  frame.build(beams, postMat)
  const ceilMat = std(ceilBoards, [5.2, 4.6], { roughness: 0.8 })
  add(beams, new PlaneGeometry(HALF * 2 + 4, HALF * 2 + 1), ceilMat, -1.5, CEIL, 0, { rx: Math.PI / 2, cast: true })
  // Shade where the mats meet the walls.
  for (const [x, z, ry] of [[0, -HALF + 0.3, 0], [0, HALF - 0.3, 0], [-HALF + 0.3, 0, Math.PI / 2], [HALF - 0.3, 0, Math.PI / 2]] as const) {
    shade(x, FLOOR + 0.003, z, HALF * 2 + 1.2, 1.3, 0.34, 'rect', ry)
  }

  // ------------------------------------------------------------ shoji
  // Each screen is a frame of stiles and rails with a board at the foot and a
  // lattice of thin bars standing in front of the paper.
  const paperMats: MeshStandardMaterial[] = []
  const COLS = 4; const ROWS = 8
  const paperTex = keep(shojiPaperTexture(COLS, ROWS, seed + 10))
  const paperMat = keep(new MeshStandardMaterial({ map: paperTex, emissiveMap: paperTex, emissive: new Color('#ffffff'), emissiveIntensity: 1, roughness: 0.92, side: DoubleSide }))
  paperMats.push(paperMat)
  const screens = part('shoji')
  const stile = 0.09; const hip = 0.72; const footRail = 0.14; const midRail = 0.07; const headRail = 0.1
  const latticeW = panelW - stile * 2
  const lattice0 = -shojiH / 2 + footRail + hip + midRail
  const latticeH = shojiH / 2 - headRail - lattice0
  const paperGeo = keep(new PlaneGeometry(latticeW, latticeH))
  const shojiFrame = batch()
  const bars: Matrix4[] = []
  const BAR = 0.024; const BAR_D = 0.036
  const size = new Matrix4()
  const shoji = (x: number, z: number, ry: number) => {
    const pm = at(x, FLOOR + shojiH / 2, z, ry)
    const local = (lx: number, ly: number, lz: number) => pm.clone().multiply(at(lx, ly, lz))
    for (const s of [-1, 1]) { shojiFrame.put(woodBox(stile, shojiH, 0.07, { grain: 'y', r: 0.006, off: r() }), local(s * (panelW / 2 - stile / 2), 0, 0)) }
    shojiFrame.put(woodBox(latticeW, headRail, 0.06, { grain: 'x', off: r() }), local(0, shojiH / 2 - headRail / 2, 0))
    shojiFrame.put(woodBox(latticeW, footRail, 0.06, { grain: 'x', off: r() }), local(0, -shojiH / 2 + footRail / 2, 0))
    shojiFrame.put(woodBox(latticeW, midRail, 0.06, { grain: 'x', off: r() }), local(0, lattice0 - midRail / 2, 0))
    // The board at the foot: two thin planks, set back in the frame.
    for (const s of [-1, 1]) {
      shojiFrame.put(woodBox(latticeW / 2 + 0.004, hip + 0.004, 0.016, { grain: 'x', off: r(), u: 0.6 }), local(s * latticeW / 4, -shojiH / 2 + footRail + hip / 2, -0.008))
    }
    shojiFrame.put(woodBox(0.032, hip, 0.03, { grain: 'y', off: r() }), local(0, -shojiH / 2 + footRail + hip / 2, 0.004))
    const p = new Mesh(paperGeo, paperMat)
    p.applyMatrix4(local(0, lattice0 + latticeH / 2, -0.014))
    p.receiveShadow = false
    screens.add(p)
    for (let i = 1; i < COLS; i++) {
      bars.push(local(-latticeW / 2 + latticeW * i / COLS, lattice0 + latticeH / 2, 0.005).multiply(size.makeScale(BAR, latticeH, BAR_D)))
    }
    for (let j = 1; j < ROWS; j++) {
      bars.push(local(0, lattice0 + latticeH * j / ROWS, 0.003).multiply(size.makeScale(latticeW, BAR, BAR_D - 0.004)))
    }
  }
  // Left wall: the two middle panels are slid back over their neighbours,
  // opening the room to the veranda and the garden.
  shoji(-HALF + 0.04, -3.45, Math.PI / 2)
  shoji(-HALF + 0.12, -3.05, Math.PI / 2)
  shoji(-HALF + 0.12, 1.95, Math.PI / 2)
  shoji(-HALF + 0.04, 3.45, Math.PI / 2)
  // Front wall, closed.
  for (let i = 0; i < 4; i++) { shoji(-3.3 + i * panelW, HALF - 0.06, Math.PI) }
  shojiFrame.build(screens, postMat)
  const barGeo = keep(new BoxGeometry(1, 1, 1))
  const lath = (parent: Object3D, list: Matrix4[], mat: Material) => {
    const m = keep(new InstancedMesh(barGeo, mat, list.length))
    list.forEach((mx, i) => m.setMatrixAt(i, mx))
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  const barMat = std(postWood, [0.08, 0.6], { roughness: 0.7, color: '#d9c9b8' })
  lath(screens, bars, barMat)
  // The screens on the sunny side stop the sun, so it enters only where they
  // are open: an unseen sheet stands in for each closed half of that wall.
  const unseen = keep(new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide }))
  for (const [z0, z1] of [[-5.3, -1.95], [0.85, 5.3]] as const) {
    const sheet = ghost(add(g, new PlaneGeometry(z1 - z0, shojiH + 0.6), unseen, -HALF - 0.035, FLOOR + shojiH / 2, (z0 + z1) / 2, { ry: Math.PI / 2, cast: true, receive: false }))
    sheet.renderOrder = -1
  }

  // The veranda: boards, an eave on rafters overhead and two posts.
  const veranda = part('engawa')
  const boardMat = std(floorBoards, [1, 6.4], { roughness: 0.5, color: '#86694a' })
  add(veranda, new PlaneGeometry(1.9, 14), boardMat, -HALF - 0.95, FLOOR - 0.02, 0, { rx: -Math.PI / 2 })
  const eaveGroup = new Group()
  eaveGroup.position.set(-HALF - 1.5, BEAM + 0.42, 0)
  eaveGroup.rotation.set(Math.PI / 2, 0.16, 0)
  veranda.add(eaveGroup)
  const eave = std(darkWood, [1.5, 6], { side: DoubleSide })
  add(eaveGroup, new PlaneGeometry(3.2, 14), eave, 0, 0, 0, { cast: true, receive: false })
  const rafters = batch()
  for (let i = 0; i < 28; i++) { rafters.box(2.95, 0.07, 0.1, -0.125, -6.75 + i * 0.5, 0.052, { grain: 'x', r: 0.006 }) }
  rafters.build(eaveGroup, postMat, { receive: false })
  const porch = batch()
  for (const z of [-4.3, 3.1]) { porch.box(0.2, 4.5, 0.2, -HALF - 1.75, FLOOR - 0.02 + 2.25, z, { r: 0.02, grain: 'y' }) }
  porch.box(0.16, 0.2, 14, -HALF - 1.75, FLOOR + 4.56, 0, { r: 0.012, grain: 'z' })
  porch.build(veranda, postMat)
  // The wall above the lintel also keeps the sun out.
  ghost(add(g, new PlaneGeometry(HALF * 2 + 0.6, CEIL - BEAM + 0.4), unseen, -HALF - 0.02, (CEIL + BEAM) / 2 + 0.2, 0, { ry: Math.PI / 2, cast: true, receive: false })).renderOrder = -1

  const garden = buildGarden(seed + 30, -HALF - 1.9, wind)
  g.add(garden.group)

  // A glass wind bell under the eave, with a paper tail to catch the breeze.
  const bell = part('furin')
  bell.position.set(-HALF - 0.9, BEAM + 0.2, -0.5)
  const glass = keep(new MeshPhysicalMaterial({
    color: '#eaf6f8', map: keep(bellPaintTexture(seed + 31)), roughness: 0.05, transmission: 0.6, thickness: 0.02, ior: 1.5, transparent: true, opacity: 0.9, side: DoubleSide, envMapIntensity: 1.6
  }))
  const cord = keep(new MeshStandardMaterial({ color: '#3a2c20', roughness: 0.9 }))
  const tailTex = keep(tanzakuTexture(seed + 32))
  const tailMat = keep(new MeshStandardMaterial({ map: tailTex, roughness: 0.9, side: DoubleSide, emissive: new Color('#ffffff'), emissiveMap: tailTex, emissiveIntensity: 0.22 }))
  const dome = add(bell, lathe([[0.007, 0], [0.03, -0.004], [0.062, -0.02], [0.088, -0.05], [0.102, -0.09], [0.106, -0.125], [0.108, -0.15], [0.114, -0.166], [0.121, -0.174]], 40, 18), glass, 0, -0.22, 0, { receive: false })
  dome.renderOrder = 2
  add(bell, new CylinderGeometry(0.0035, 0.0035, 0.66, 5), cord, 0, -0.33, 0, { receive: false })
  add(bell, new TorusGeometry(0.014, 0.003, 6, 16), cord, 0, 0.012, 0, { receive: false })
  // The clapper: a glass bead that strikes the rim.
  add(bell, new SphereGeometry(0.014, 16, 12), glass, 0, -0.385, 0, { receive: false })
  const tail = add(bell, new PlaneGeometry(0.085, 0.4, 1, 6), tailMat, 0, -0.86, 0, { receive: false })

  // ------------------------------------------------------------ fusuma (right wall)
  // Four painted doors in black lacquer frames, each with a pull let into it.
  const doors = part('fusuma')
  const fusMat = keep(new MeshStandardMaterial({ map: keep(fusumaTexture(seed + 40)), roughness: 0.78, normalMap: speckle.normalMap, normalScale: new Vector2(0.18, 0.18) }))
  const pullMat = keep(new MeshStandardMaterial({ color: '#5a4426', roughness: 0.38, metalness: 0.85, roughnessMap: speckle.map }))
  const pullGeo = lathe([[0.084, 0], [0.083, 0.005], [0.078, 0.008], [0.068, 0.0075], [0.064, 0.004], [0.062, -0.003], [0.06, -0.02], [0.054, -0.026], [0, -0.027]], 40)
  const fw = panelW - 0.09; const fh = shojiH - 0.1
  const paintings: Part[] = []; const pulls: Part[] = []
  const doorFrame = batch()
  for (let i = 0; i < 4; i++) {
    const z = 3.3 - i * panelW
    const px = i % 2 ? 0.85 : -0.85; const py = 1.75 - shojiH / 2
    const face = new Shape()
    face.moveTo(-fw / 2, -fh / 2); face.lineTo(fw / 2, -fh / 2); face.lineTo(fw / 2, fh / 2); face.lineTo(-fw / 2, fh / 2); face.closePath()
    const hole = new Path(); hole.absarc(px, py, 0.0625, 0, Math.PI * 2, true)
    face.holes.push(hole)
    // The painting runs across all four doors, left to right as the room sees them.
    const sheet = uvMap(new ShapeGeometry(face, 32), p => [(p.x / fw + 0.5 + i) / 4, p.y / fh + 0.5])
    paintings.push({ geo: sheet, m: at(HALF - 0.075, FLOOR + shojiH / 2, z, -Math.PI / 2) })
    pulls.push({ geo: pullGeo.clone(), m: at(HALF - 0.075, FLOOR + 1.75, z + px, 0, 0, Math.PI / 2) })
    for (const s of [-1, 1]) { doorFrame.box(0.05, shojiH, 0.045, HALF - 0.075, FLOOR + shojiH / 2, z + s * (panelW / 2 - 0.0225), { r: 0.01, grain: 'y' }) }
    for (const s of [-1, 1]) { doorFrame.box(0.05, 0.05, fw, HALF - 0.075, FLOOR + shojiH / 2 + s * (shojiH / 2 - 0.025), z, { r: 0.01, grain: 'z' }) }
  }
  pullGeo.dispose()
  add(doors, merge(paintings), fusMat)
  add(doors, merge(pulls), pullMat)
  doorFrame.build(doors, lacquer)

  // ------------------------------------------------------------ alcove (back wall)
  const alcove = part('tokonoma')
  const niche = std(plaster, [2, 3], { color: '#8a8068' })
  add(alcove, new PlaneGeometry(3.3, BEAM - FLOOR), niche, -2.2, FLOOR + (BEAM - FLOOR) / 2, -HALF + 0.02)
  // The raised floor: a polished board behind a lacquered sill.
  const tokoMat = keep(new MeshPhysicalMaterial({
    map: darkWood.map, normalMap: darkWood.normalMap, normalScale: new Vector2(0.3, 0.3), color: '#e8c9a8', roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.3
  }))
  add(alcove, woodBox(3.3, 0.17, 0.84, { r: 0.012, grain: 'x', u: 1.3 }), tokoMat, -2.2, FLOOR + 0.115, -HALF + 0.42, { cast: true })
  add(alcove, woodBox(3.34, 0.205, 0.075, { r: 0.016, grain: 'x' }), lacquer, -2.2, FLOOR + 0.1, -HALF + 0.87, { cast: true })
  // The corner post is a peeled log, kept for its shape.
  const logMat = keep(new MeshPhysicalMaterial({ color: '#b08a66', map: log.map, normalMap: log.normalMap, normalScale: new Vector2(0.7, 0.7), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4 }))
  add(alcove, logPost(BEAM - FLOOR, 0.118, seed % 7), logMat, -0.55, FLOOR, -HALF + 0.75, { cast: true })
  const tokoFrame = batch()
  tokoFrame.box(3.3, 0.16, 0.16, -2.2, BEAM - 0.5, -HALF + 0.8, { r: 0.012, grain: 'x' })
  tokoFrame.box(0.12, shojiH, 0.12, -3.85, FLOOR + shojiH / 2, -HALF + 0.8, { r: 0.01, grain: 'y' })
  tokoFrame.build(alcove, postMat)
  // Plaster above the alcove's lintel and down its closed side.
  add(alcove, new BoxGeometry(3.2, 0.42, 0.05), wallMat, -2.2, BEAM - 0.21, -HALF + 0.8)
  add(alcove, new BoxGeometry(0.05, shojiH, 0.76), stripMat, -3.85, FLOOR + shojiH / 2, -HALF + 0.38)
  shade(-2.2, FLOOR + 0.004, -HALF + 0.75, 4.2, 1.2, 0.5)
  shade(-2.2, FLOOR + 0.204, -HALF + 0.2, 3.6, 0.9, 0.4)

  // The hanging scroll: the mounted painting between a top rod and a
  // weighted roller, on a cord from a nail.
  const scroll = part('scroll', alcove)
  scroll.position.set(-2.5, FLOOR + 2.25, -HALF + 0.045)
  const scrollTex = keep(scrollTexture(seed + 50))
  // The texture's last few rows paint a roller; a real one hangs there now.
  const cut = 44 / 1024
  scrollTex.repeat.set(1, 1 - cut); scrollTex.offset.set(0, cut)
  const scrollMat = keep(new MeshStandardMaterial({ map: scrollTex, roughness: 0.92, normalMap: speckle.normalMap, normalScale: new Vector2(0.25, 0.25), side: DoubleSide }))
  const sh = 2.66 * (1 - cut)
  const hang = new PlaneGeometry(1.0, sh, 6, 12)
  {
    // It never hangs dead flat: a slight bow across, and a curl toward the roller.
    const p = hang.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 0.5; const t = 0.5 - p.getY(i) / sh
      p.setZ(i, 0.012 * (1 - x * x) * Math.sin(t * Math.PI) + 0.02 * t * t)
    }
    hang.computeVertexNormals()
  }
  add(scroll, hang, scrollMat, 0, 1.33 - sh / 2, 0, { cast: true })
  const bone = keep(new MeshPhysicalMaterial({ color: '#d9cdb0', roughness: 0.4, roughnessMap: speckle.map, clearcoat: 0.3 }))
  const rollerY = 1.33 - sh - 0.02
  add(scroll, new CylinderGeometry(0.036, 0.036, 1.0, 20, 1, true), keep(new MeshStandardMaterial({ color: '#5b6248', roughness: 0.9, map: speckle.map })), 0, rollerY, 0.03, { rz: Math.PI / 2, cast: true })
  const knob = lathe([[0, 0], [0.03, 0], [0.034, 0.006], [0.03, 0.014], [0.027, 0.03], [0.031, 0.05], [0.036, 0.062], [0.033, 0.072], [0.02, 0.078], [0, 0.079]], 24, 30)
  add(scroll, merge([{ geo: knob.clone(), m: at(0.5, rollerY, 0.03, 0, 0, -Math.PI / 2) }, { geo: knob, m: at(-0.5, rollerY, 0.03, 0, 0, Math.PI / 2) }]), bone, 0, 0, 0, { cast: true })
  const rod = batch()
  rod.box(1.02, 0.03, 0.022, 0, 1.335, 0.004, { r: 0.008, grain: 'x' })
  rod.build(scroll, darkMat)
  // Cord, nail, and the two loose strips that hang from the top.
  const silk = keep(new MeshStandardMaterial({ color: '#a58c4e', roughness: 0.8, side: DoubleSide }))
  const strings: Part[] = []
  for (const s of [-1, 1]) {
    strings.push({ geo: tube([new Vector3(s * 0.3, 1.35, 0.006), new Vector3(s * 0.15, 1.44, 0.004), new Vector3(0, 1.525, 0.008)], () => 0.004, 5) })
    strings.push({ geo: new PlaneGeometry(0.035, 0.42), m: at(s * 0.2, 1.11, 0.008 + 0.006) })
  }
  strings.push({ geo: new CylinderGeometry(0.006, 0.006, 0.05, 8), m: at(0, 1.53, -0.01, 0, Math.PI / 2) })
  add(scroll, merge(strings), silk)
  ghost(add(scroll, new PlaneGeometry(1.5, 3.2), shadeMat('rect', 0.42), 0.05, -0.06, -0.02, { receive: false })).renderOrder = 1

  // Flowers in the alcove: a glazed vase, and a branch whose twigs carry
  // what the season gives them.
  const flowers = part('vase', alcove)
  flowers.position.set(-1.35, FLOOR + 0.2, -HALF + 0.5)
  const vaseMat = keep(new MeshPhysicalMaterial({
    map: keep(glazeTexture(seed + 51, ['#1d2c40', '#2f4a5e'], '#b9cfd0', '#7a5a44')), roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, normalMap: speckle.normalMap, normalScale: new Vector2(0.1, 0.1), envMapIntensity: 1.3
  }))
  add(flowers, vase(), vaseMat, 0, 0, 0, { cast: true })
  shade(-1.35, FLOOR + 0.205, -HALF + 0.5, 0.5, 0.5, 0.6, 'round')
  const sprig = branch(makeRng(seed + 52))
  {
    // Shuffled, so that whatever share of the nodes a season dresses is spread over the whole branch.
    const sr = makeRng(seed + 55)
    for (let i = sprig.buds.length - 1; i > 0; i--) {
      const j = Math.floor(sr() * (i + 1)); const t = sprig.buds[i] as typeof sprig.buds[number]
      sprig.buds[i] = sprig.buds[j] as typeof sprig.buds[number]; sprig.buds[j] = t
    }
  }
  const twigMat = keep(new MeshStandardMaterial({ color: '#5a4030', map: speckle.map, normalMap: speckle.normalMap, roughness: 0.85 }))
  add(flowers, sprig.wood, twigMat, 0, 0, 0, { cast: true })
  const petalMat = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: DoubleSide, emissive: new Color('#ffd0dc'), emissiveIntensity: 0.06 }))
  const leafMat = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide }))
  const berryMat = keep(new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.25, clearcoat: 0.8 }))
  const budMat = keep(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }))
  const ballGeo = keep(new SphereGeometry(1, 10, 7))
  const nBuds = sprig.buds.length
  const blooms = keep(new InstancedMesh(keep(blossom(0.034)), petalMat, nBuds))
  const budsMesh = keep(new InstancedMesh(ballGeo, budMat, nBuds))
  const leaves = keep(new InstancedMesh(keep(leaf(0.088)), leafMat, nBuds))
  const berries = keep(new InstancedMesh(ballGeo, berryMat, nBuds * 3))
  for (const m of [blooms, budsMesh, leaves, berries]) { m.castShadow = false; m.receiveShadow = false; flowers.add(m) }
  {
    const q = new Quaternion(); const spin = new Quaternion(); const m = new Matrix4(); const s = new Vector3(); const up = new Vector3(0, 1, 0); const fwd = new Vector3(0, 0, 1)
    const br = makeRng(seed + 53)
    let nb = 0; let nu = 0; let nl = 0; let ne = 0
    const c = new Color()
    for (const b of sprig.buds) {
      // Spring: most nodes open, the rest still in bud.
      if (b.k < 0.62) {
        q.setFromUnitVectors(up, b.d).multiply(spin.setFromAxisAngle(up, br() * 6.28))
        const k = rand(br, 0.75, 1.15)
        blooms.setMatrixAt(nb, m.compose(b.p, q, s.set(k, k, k)))
        blooms.setColorAt(nb++, c.setHSL(0.95, 0.6, rand(br, 0.86, 0.97)))
      } else {
        q.setFromUnitVectors(up, b.d)
        const k = rand(br, 0.009, 0.014)
        budsMesh.setMatrixAt(nu, m.compose(b.p.clone().addScaledVector(b.d, k), q, s.set(k, k * 1.5, k)))
        budsMesh.setColorAt(nu++, c.setHSL(0.94, 0.55, rand(br, 0.55, 0.75)))
      }
      // Leaves: one at each node, turned to face up and outward.
      q.setFromUnitVectors(fwd, b.d.clone().multiplyScalar(0.7).addScaledVector(b.side, 0.6).add(new Vector3(0, -0.15, 0)).normalize()).multiply(spin.setFromAxisAngle(fwd, rand(br, -0.7, 0.7)))
      const k = rand(br, 0.65, 1.1)
      leaves.setMatrixAt(nl++, m.compose(b.p, q, s.set(k, k, k)))
      // Berries: in twos and threes at some of the nodes.
      if (b.k > 0.35) {
        const n = 1 + Math.floor(br() * 3)
        for (let i = 0; i < n; i++) {
          const k2 = rand(br, 0.014, 0.019)
          berries.setMatrixAt(ne++, m.compose(b.p.clone().addScaledVector(b.side, k2 * 0.9).add(new Vector3(rand(br, -0.02, 0.02), rand(br, -0.022, 0.012), rand(br, -0.02, 0.02))), q, s.set(k2, k2, k2)))
        }
      }
    }
    blooms.count = nb; budsMesh.count = nu; leaves.count = nl; berries.count = ne
  }
  const leafTones: Record<'summer' | 'autumn', Array<[number, number, number]>> = {
    summer: [[0.29, 0.5, 0.2], [0.27, 0.55, 0.25], [0.31, 0.45, 0.17], [0.25, 0.5, 0.29]],
    autumn: [[0.02, 0.75, 0.4], [0.06, 0.8, 0.45], [0.1, 0.8, 0.48], [0.99, 0.6, 0.32]]
  }
  const allLeaves = leaves.count; const allBerries = berries.count
  const dress = (season: Season) => {
    blooms.visible = budsMesh.visible = season === 'spring'
    leaves.visible = season === 'summer' || season === 'autumn'
    berries.visible = season === 'autumn' || season === 'winter'
    const c = new Color(); const lr = makeRng(seed + 54)
    if (leaves.visible) {
      // By autumn half the leaves have fallen and the rest have turned.
      leaves.count = season === 'summer' ? allLeaves : Math.ceil(allLeaves * 0.45)
      const tones = leafTones[season as 'summer' | 'autumn']
      for (let i = 0; i < leaves.count; i++) {
        const t = tones[Math.floor(lr() * tones.length)] as [number, number, number]
        leaves.setColorAt(i, c.setHSL(t[0], t[1], t[2] * rand(lr, 0.85, 1.15)))
      }
      if (leaves.instanceColor) { leaves.instanceColor.needsUpdate = true }
    }
    if (berries.visible) {
      berries.count = season === 'winter' ? allBerries : Math.ceil(allBerries * 0.3)
      for (let i = 0; i < berries.count; i++) { berries.setColorAt(i, season === 'winter' ? c.setHSL(rand(lr, 0.99, 1.01) % 1, 0.82, rand(lr, 0.3, 0.4)) : c.setHSL(rand(lr, 0.05, 0.09), 0.9, rand(lr, 0.42, 0.52))) }
      if (berries.instanceColor) { berries.instanceColor.needsUpdate = true }
    }
  }
  dress('spring')

  // Round window on the right of the back wall: a paper screen behind a
  // lattice, in a heavy wooden ring.
  const moon = part('marumado')
  const MR = 1.15; const mx = 2.6; const my = FLOOR + 2.7
  const moonTex = keep(moonPaperTexture(seed + 60))
  const moonMat = keep(new MeshStandardMaterial({ map: moonTex, emissiveMap: moonTex, emissive: new Color('#ffffff'), emissiveIntensity: 1, roughness: 0.92 }))
  paperMats.push(moonMat)
  add(moon, new CircleGeometry(MR, 72), moonMat, mx, my, -HALF + 0.03, { receive: false })
  const moonBars: Matrix4[] = []
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.31
    moonBars.push(at(mx + x, my, -HALF + 0.05).multiply(size.makeScale(BAR, 2 * Math.sqrt(MR * MR - x * x), 0.03)))
  }
  for (let j = -4; j <= 4; j++) {
    const y = j * 0.245 + 0.06
    moonBars.push(at(mx, my + y, -HALF + 0.048).multiply(size.makeScale(2 * Math.sqrt(MR * MR - y * y), BAR, 0.026)))
  }
  lath(moon, moonBars, barMat).receiveShadow = false
  // The ring: a bent rail, wider than it is deep, with its edges rounded over.
  const ringGeo = uvMap(lathe([[1.283, 0], [1.28, 0.04], [1.262, 0.068], [1.225, 0.08], [1.16, 0.078], [1.125, 0.062], [1.105, 0.03], [1.1, 0]], 96, 16), (_p, _n, u, v) => [v * 0.35, u * 6])
  add(moon, ringGeo, darkMat, mx, my, -HALF + 0.01, { rx: Math.PI / 2, receive: false })

  // Floor lantern (andon): a paper box in a slender frame, with a handle over the top.
  const andon = part('andon')
  const lx = -0.05; const lz = -4.15
  andon.position.set(lx, FLOOR, lz)
  const lanternTex = keep(lanternPaperTexture(seed + 61)); lanternTex.repeat.set(4, 1)
  const lanternPaper = keep(new MeshStandardMaterial({ map: lanternTex, color: '#f3e3bd', emissive: new Color('#ffb45e'), emissiveMap: lanternTex, emissiveIntensity: 1.2, roughness: 0.9, side: DoubleSide }))
  add(andon, new CylinderGeometry(0.25 * Math.SQRT2, 0.25 * Math.SQRT2, 0.86, 4, 1, true), lanternPaper, 0, 0.6, 0, { ry: Math.PI / 4, receive: false })
  const lamp = batch()
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    lamp.box(0.042, 1.2, 0.042, sx * 0.262, 0.6, sz * 0.262, { r: 0.008, grain: 'y' })
    lamp.box(0.07, 0.022, 0.07, sx * 0.262, 0.011, sz * 0.262, { r: 0.008 })
  }
  for (const y of [0.155, 1.045]) {
    for (const s of [-1, 1]) {
      lamp.box(0.5, 0.034, 0.03, 0, y, s * 0.262, { r: 0.006, grain: 'x' })
      lamp.box(0.03, 0.034, 0.5, s * 0.262, y, 0, { r: 0.006, grain: 'z' })
    }
  }
  lamp.box(0.52, 0.014, 0.52, 0, 0.165, 0)
  // The handle: a bar from side to side over the open top.
  for (const s of [-1, 1]) { lamp.box(0.03, 0.03, 0.56, s * 0.262, 1.185, 0, { r: 0.006, grain: 'z' }) }
  lamp.box(0.56, 0.036, 0.036, 0, 1.2, 0, { r: 0.012, grain: 'x' })
  lamp.build(andon, lacquer, { cast: true })
  const slats: Matrix4[] = []
  for (const y of [0.39, 0.6, 0.81]) {
    for (const s of [-1, 1]) {
      slats.push(at(0, y, s * 0.253).multiply(size.makeScale(0.5, 0.012, 0.01)))
      slats.push(at(s * 0.253, y, 0).multiply(size.makeScale(0.01, 0.012, 0.5)))
    }
  }
  lath(andon, slats, lacquer).receiveShadow = false
  // The light inside: an oil dish and its flame.
  add(andon, lathe([[0, 0], [0.05, 0], [0.085, 0.02], [0.09, 0.03], [0.08, 0.028], [0.045, 0.012], [0, 0.01]], 24), lacquer, 0, 0.175, 0)
  const flame = keep(new MeshBasicMaterial({ color: '#ffd28a' }))
  add(andon, new SphereGeometry(0.022, 12, 10), flame, 0, 0.24, 0, { receive: false }).scale.set(1, 1.9, 1)
  const lantern = new PointLight('#ffb866', 6, 12, 1.8)
  lantern.position.set(lx, FLOOR + 0.7, lz)
  g.add(lantern)
  shade(lx, FLOOR + 0.004, lz, 0.9, 0.9, 0.45)

  // ------------------------------------------------------------ table
  // A low table: one wide board with a cross-grained batten let into each
  // end, on an arched apron and four legs that turn out at the foot.
  const table = part('table')
  const tableMat = keep(new MeshPhysicalMaterial({ map: keep(darkWood.map.clone()), normalMap: keep(darkWood.normalMap.clone()), roughness: 0.66, clearcoat: 0.1, clearcoatRoughness: 0.5, envMapIntensity: 0.6, normalScale: new Vector2(0.45, 0.45) }))
  const TOP = 0.09; const END = 0.26
  const legH = -FLOOR - TOP
  const tableParts: Part[] = [
    { geo: woodBox(TABLE.hx * 2 - END * 2 + 0.004, TOP, TABLE.hz * 2, { r: 0.016, seg: 2, grain: 'x' }), m: at(0, -TOP / 2, 0) }
  ]
  for (const s of [-1, 1]) {
    tableParts.push({ geo: woodBox(END, TOP, TABLE.hz * 2, { r: 0.016, seg: 2, grain: 'z', off: 0.3 + s * 0.2 }), m: at(s * (TABLE.hx - END / 2), -TOP / 2, 0) })
    tableParts.push({ geo: apron(TABLE.hx * 2 - 0.86, 0.17, 0.07, 0.05, 0.4 + s * 0.1), m: at(0, -TOP, s * (TABLE.hz - 0.27)) })
    tableParts.push({ geo: apron(TABLE.hz * 2 - 0.66, 0.17, 0.05, 0.05, 0.7 + s * 0.1), m: at(s * (TABLE.hx - 0.37), -TOP, 0, Math.PI / 2) })
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    tableParts.push({ geo: tableLeg(legH, sx, sz, 0.2 * (sx + 2 * sz)), m: at(sx * (TABLE.hx - 0.37), FLOOR, sz * (TABLE.hz - 0.27)) })
  }
  add(table, merge(tableParts), tableMat, 0, 0, 0, { cast: true })
  shade(0, FLOOR + 0.004, 0, TABLE.hx * 2 + 1.5, TABLE.hz * 2 + 1.3, 0.62)
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    shade(sx * (TABLE.hx - 0.34), FLOOR + 0.005, sz * (TABLE.hz - 0.25), 0.5, 0.5, 0.55, 'round')
  }
  const woods: Record<TableWood, [string, string, number, number]> = {
    walnut: ['#1c110b', '#4a2c1a', 22, 0.66],
    keyaki: ['#5a2e14', '#b06e34', 13, 0.5],
    cedar: ['#8a6a44', '#c8a070', 34, 0.7],
    ebony: ['#090808', '#2a201a', 30, 0.38]
  }
  let tableWood: TableWood = 'walnut'

  // A stitched book on the table beside the watering can: the guide.
  const tome = part('book', table)
  tome.userData.action = 'guide'
  tome.position.copy(BOOK)
  tome.rotation.y = 0.24
  const bk = book(0.3, 0.42, 0.036)
  const pageMat = keep(new MeshStandardMaterial({ map: keep(pageEdgeTexture()), roughness: 0.95 }))
  const coverMat = keep(new MeshStandardMaterial({ map: keep(bookCoverTexture(seed + 62)), roughness: 0.88, normalMap: speckle.normalMap, normalScale: new Vector2(0.3, 0.3) }))
  const threadMat = keep(new MeshStandardMaterial({ color: '#e9dfc4', roughness: 0.7 }))
  for (const m of [add(tome, bk.pages, pageMat, 0, 0, 0, { cast: true }), add(tome, bk.cover, coverMat, 0, 0, 0, { cast: true }), add(tome, bk.thread, threadMat)]) {
    m.userData.info = 'book'; m.userData.action = 'guide'
  }
  shade(BOOK.x, 0.003, BOOK.z, 0.5, 0.6, 0.6, 'rect', 0.24)

  // A plain frame on the back wall for a photograph of one of the trees.
  const picture = part('photo')
  picture.position.set(-0.03, 2.25, -HALF + 0.035)
  const photoMat = keep(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }))
  add(picture, new PlaneGeometry(0.78, 0.52), photoMat, 0, 0, 0.014, { receive: false })
  add(picture, new PlaneGeometry(0.92, 0.66), keep(new MeshStandardMaterial({ color: '#e9e2cf', roughness: 0.95, map: speckle.map })), 0, 0, 0.008)
  const moulding = batch()
  for (const [w, h, x, y] of [[1.03, 0.05, 0, 0.345], [1.03, 0.05, 0, -0.345], [0.05, 0.74, 0.49, 0], [0.05, 0.74, -0.49, 0]] as const) {
    moulding.box(w, h, 0.045, x, y, 0.012, { r: 0.012, seg: 2 })
  }
  moulding.build(picture, lacquer)
  add(picture, merge([-1, 1].map(s => ({ geo: tube([new Vector3(s * 0.3, 0.37, 0), new Vector3(s * 0.15, 0.47, 0), new Vector3(0, 0.56, 0)], () => 0.004, 5) }))), cord)
  ghost(add(picture, new PlaneGeometry(1.4, 1.1), shadeMat('rect', 0.4), 0.03, -0.04, -0.02, { receive: false })).renderOrder = 1
  picture.visible = false

  // Cushions to kneel on: squares of dyed cotton, plump, tufted in the middle.
  const cushions = part('zabuton')
  const pad = cushion(1.35, 0.17)
  keep(pad.body); keep(pad.trim)
  const tuftMat = keep(new MeshStandardMaterial({ color: '#d8ccb0', roughness: 0.9 }))
  const zabuton = (x: number, z: number, ry: number, base: string, ink: string, pattern: 'kasuri' | 'stripe', s: number) => {
    const cloth = clothSurface(base, ink, pattern, s)
    keep(cloth.map); keep(cloth.normalMap)
    const mat = keep(new MeshStandardMaterial({ map: cloth.map, normalMap: cloth.normalMap, normalScale: new Vector2(0.8, 0.8), roughness: 0.96 }))
    const body = new Mesh(pad.body, mat); const trim = new Mesh(pad.trim, tuftMat)
    for (const m of [body, trim]) { m.position.set(x, FLOOR, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; cushions.add(m) }
    shade(x, FLOOR + 0.004, z, 1.85, 1.85, 0.6, 'rect', ry)
  }
  zabuton(0.2, 2.45, 0.08, '#2c3d66', '#c9d2e0', 'kasuri', seed + 63)
  zabuton(-1.75, 2.6, -0.3, '#84382c', '#3a1410', 'stripe', seed + 64)

  // Tea, on a lacquer tray beside the cushion.
  const tea = part('teaset')
  const tx = 1.75; const tz = 2.55
  tea.position.set(tx, FLOOR, tz)
  tea.rotation.y = -0.12
  add(tea, tray(0.95, 0.62, 0.07, 0.034), lacquer, 0, 0, 0, { cast: true })
  const clay = keep(new MeshStandardMaterial({ color: '#a3492f', map: speckle.map, normalMap: speckle.normalMap, normalScale: new Vector2(0.35, 0.35), roughness: 0.5 }))
  add(tea, kyusu(), clay, -0.2, 0.021, 0.01, { cast: true, ry: 0.5 })
  const celadon = keep(new MeshPhysicalMaterial({
    map: keep(glazeTexture(seed + 65, ['#8fae9c', '#a9c4b2'], '#d6e3d6', '#9a8468')), roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.1, normalMap: speckle.normalMap, normalScale: new Vector2(0.08, 0.08)
  }))
  const teaMat = keep(new MeshPhysicalMaterial({ color: '#8a9a34', roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.9 }))
  const cupGeo = keep(teacup()); const saucerGeo = keep(saucer()); const teaGeo = keep(new CircleGeometry(0.0478, 32))
  for (const [cx, cz, ry] of [[0.14, -0.11, 0.4], [0.3, 0.1, 2.1]] as const) {
    add(tea, saucerGeo, darkMat, cx, 0.021, cz, { cast: true })
    add(tea, cupGeo, celadon, cx, 0.028, cz, { cast: true, ry })
    add(tea, teaGeo, teaMat, cx, 0.028 + 0.072, cz, { rx: -Math.PI / 2 })
  }
  shade(tx, FLOOR + 0.004, tz, 1.3, 0.9, 0.6, 'rect', -0.12)
  ghost(add(tea, shadeGeo, shadeMat('round', 0.5), -0.2, 0.0215, 0.01, { rx: -Math.PI / 2, receive: false })).scale.set(0.34, 0.34, 1)

  // ------------------------------------------------------------ shelf
  // A stepped stand, the way bonsai are kept between showings: two long
  // boards on trestles, the back one higher.
  const stand = part('shelf')
  const shX = 2.6; const sw = 4.3
  const low = SHELF[0] as Vector3; const high = SHELF[3] as Vector3
  const steps = batch()
  for (const [top, depth] of [[low, 1.25], [high, 1.1]] as const) {
    const hgt = top.y - 0.07 - FLOOR; const span = depth - 0.22
    steps.box(sw, 0.07, depth, shX, top.y - 0.035, top.z, { r: 0.014, seg: 2, grain: 'x' })
    steps.box(sw - 0.34, 0.1, 0.04, shX, top.y - 0.12, top.z + span / 2, { r: 0.006, grain: 'x' })
    for (const e of [-1, 0, 1]) {
      const x = shX + e * (sw / 2 - 0.2)
      for (const s of [-1, 1]) { steps.box(0.085, hgt, 0.085, x, FLOOR + hgt / 2, top.z + s * span / 2, { r: 0.01, grain: 'y' }) }
      steps.box(0.06, 0.1, span, x, top.y - 0.12, top.z, { r: 0.006, grain: 'z' })
      steps.box(0.05, 0.07, span, x, FLOOR + Math.min(0.2, hgt * 0.4), top.z, { r: 0.006, grain: 'z' })
      if (hgt > 1) { steps.box(0.05, 0.07, span, x, FLOOR + hgt * 0.55, top.z, { r: 0.006, grain: 'z' }) }
    }
  }
  steps.build(stand, std(darkWood, [1, 1], { roughness: 0.55, normalScale: new Vector2(0.35, 0.35) }), { cast: true })
  shade(shX, FLOOR + 0.004, -3.75, sw + 0.9, 2.9, 0.62)

  // ------------------------------------------------------------ clippings basket
  const basket = part('basket')
  const basketMat = std(weave, [6, 4])
  const R = BASKET.r; const BH = BASKET.h
  add(basket, lathe([
    [0, 0.001], [R * 0.72, 0.001], [R * 0.78, 0.008], [R * 0.86, BH * 0.3], [R * 0.95, BH * 0.68], [R, BH],
    [R - 0.014, BH], [R * 0.95 - 0.014, BH * 0.68], [R * 0.86 - 0.014, BH * 0.3], [R * 0.76, 0.022], [R * 0.6, 0.015], [0, 0.015]
  ], 56), basketMat, BASKET.x, 0, BASKET.z, { cast: true })
  add(basket, new TorusGeometry(R - 0.005, 0.017, 12, 56), std(weave, [16, 1], { color: '#8a6a3a' }), BASKET.x, BH, BASKET.z, { rx: Math.PI / 2, cast: true })
  add(basket, new TorusGeometry(R * 0.76, 0.012, 8, 48), std(weave, [14, 1], { color: '#8a6a3a' }), BASKET.x, 0.012, BASKET.z, { rx: Math.PI / 2 })
  const glow = keep(new MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }))
  ghost(add(basket, new TorusGeometry(R + 0.03, 0.02, 8, 48), glow, BASKET.x, BH + 0.005, BASKET.z, { rx: Math.PI / 2, receive: false }))
  shade(BASKET.x, 0.003, BASKET.z, 0.8, 0.8, 0.7, 'round')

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
  // missed would be lit as if the walls were not there. It is drawn just
  // wide enough for the room and the veranda in front of the open screens.
  sun.shadow.mapSize.set(4096, 4096)
  const sc = sun.shadow.camera
  sc.left = -5.9; sc.right = 5.9; sc.top = 6.5; sc.bottom = -4.2; sc.near = 0.5; sc.far = 24
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.014
  sun.shadow.radius = 4
  g.add(sun, sun.target)
  const fill = new DirectionalLight('#dfe8ff', 0.5)
  fill.position.set(3, 4, 6)
  g.add(fill)
  const sunDir = sun.target.position.clone().sub(sun.position).normalize()

  // Bamboo leaves between the sun and the room. They are never drawn, only
  // their shadow: dappled light that moves across the mats.
  const goboMat = keep(new MeshBasicMaterial({ map: keep(leafShadowTexture(seed + 70)), alphaTest: 0.5, side: DoubleSide, colorWrite: false, depthWrite: false }))
  const gobo = ghost(new Mesh(keep(new PlaneGeometry(6.5, 6.5)), goboMat))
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
    const m = ghost(new Mesh(shaftGeo, shaftMat))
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
  const dust = ghost(new Points(dustGeo, dustMat))
  dust.frustumCulled = false
  g.add(dust)

  const warm = new Color('#ff9a52'); const day = new Color('#fff0d8'); const dusk = new Color('#8fa2c8'); const white = new Color('#ffffff')

  return {
    group: g,
    sun,
    blob,
    setSun (v: number) {
      sun.intensity = lerp(0.05, 3.3, v)
      sun.color.copy(warm).lerp(day, Math.min(1, v * 1.4))
      hemi.intensity = lerp(0.22, 1.1, v)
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
      for (const s of shades) { s.mat.opacity = s.base * lerp(0.7, 1, v) }
    },
    setTableWood (wood: TableWood) {
      if (wood === tableWood) { return }
      tableWood = wood
      const [c1, c2, rings, rough] = woods[wood]
      const surface = woodSurface(c1, c2, seed + 1, rings)
      const old = [tableMat.map, tableMat.normalMap]
      keep(surface.map); keep(surface.normalMap)
      tableMat.map = surface.map; tableMat.normalMap = surface.normalMap
      tableMat.roughness = rough
      tableMat.clearcoat = wood === 'ebony' ? 0.5 : wood === 'keyaki' ? 0.25 : 0.1
      tableMat.needsUpdate = true
      for (const t of old) { t?.dispose() }
    },
    setWallPhoto (pic: Texture | null) {
      photoMat.map?.dispose()
      photoMat.map = pic
      photoMat.needsUpdate = true
      picture.visible = !!pic
    },
    setBasketGlow (on: boolean) { glow.opacity = on ? 0.8 : 0 },
    setSeason (season: Season) {
      garden.setSeason(season)
      // What stands in the alcove vase follows the year.
      dress(season)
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
