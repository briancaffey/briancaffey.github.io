// The simulator itself: scene, input, the collection of trees, the tools,
// clippings, care and time.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Vector2, Vector3, Color, Ray, Plane, MOUSE, TOUCH, Raycaster, Quaternion, Euler, Box3,
  PCFShadowMap, ACESFilmicToneMapping, SRGBColorSpace, PMREMGenerator, CanvasTexture,
  type Material, type WebGLRenderTarget, type InstancedMesh, type Object3D
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeRng, rand, clamp, lerp } from './rng'
import { SPECIES, type SpeciesId, type StyleId, type Season } from './species'
import { subtree, type TNode } from './tree'
import { buildWood, type Wood } from './treeMesh'
import { dropTexture } from './textures'
import { newSeed } from './code'
import * as roomParts from './room'
import * as gardenParts from './garden'
import { buildRoom, tableSpot, FLOOR, TABLE, BASKET, CAN_REST, SHELF, MAX_TABLE, TOOL_ROLL, type Room } from './room'
import { Body, type World } from './physics'
import { BonsaiAudio } from './audio'
import { ToolKit, WateringCan, cutMarker, TOOL_ORDER, TOOL_REACH, type PotTarget } from './tools'
import { TreeAssets } from './assets'
import { Specimen, type SpecimenData } from './specimen'
import { disposePotSurfaces } from './pot'
import { Thumbnailer } from './thumbs'
import {
  stepCare, runSchedule, pour, feed, waterUse, lightScore, outlook, newCare, defaultSchedule, seasonOf,
  SEASON_DAYS, YEAR_DAYS, DRY_AT, type Schedule, type Outlook
} from './care'
import {
  loadGame, saveGame, saveLocal, keepStorage, addPhoto, getPhoto, defaultSettings,
  type Settings, type SaveData, type ToolId
} from './store'

export const MAX_TREES = MAX_TABLE + SHELF.length
export const VERSION = '1.2'

export interface TreeInfo {
  id: number
  species: SpeciesId
  style: StyleId
  where: 'table' | 'shelf'
  slot: number
  moisture: number
  nutrients: number
  cakes: number
  health: number
  soggy: number
  /** How full the pot is: foliage relative to what the roots can support. */
  fill: number
  /** Days in the collection. */
  age: number
  cuts: number
  /** Moisture used per day, and days until the soil is dry. */
  use: number
  dryIn: number
  light: number
  loose: boolean
  tied: boolean
  weeds: number
  glass: boolean
  /** Changes when the tree does, so pictures of it know to be redrawn. */
  stamp: string
}

export interface Message { key: string, args?: Record<string, string | number> }
/** Something that happened, for the activity feed. */
export interface Event extends Message { id: number, day: number }

export type HoverInfo =
  | { kind: 'cut', share: number, ok: boolean, saw: number, look: boolean }
  | { kind: 'shelf' | 'turn' | 'can' | 'piece' | 'soil' | 'stone' | 'weed' | 'wire' | 'book' }
  | { kind: 'tool', tool: ToolId }

export interface GameState {
  day: number
  season: Season
  sun: number
  speed: number
  music: boolean
  focus: number
  trees: TreeInfo[]
  onTable: number
  cuts: number
  tidied: number
  clippings: number
  hint: Message | null
  events: Event[]
  /** What the pointer is over. */
  hover: HoverInfo | null
  canUndo: boolean
  schedule: Schedule
  settings: Settings
  wallPhoto: number
  /** Walking about on foot, as against circling the table. */
  walk: boolean
  /** The thing the player asked about, by its key; null when nothing is open. */
  about: string | null
  /** Goes up by one each time the book on the table is opened. */
  guide: number
  /** Whether the browser has agreed to keep the saved garden. */
  kept: boolean
}

interface Piece {
  group: Group
  body: Body
  wood: Wood
  foliage: InstancedMesh | null
  leafiness: number
  size: number
  state: 'free' | 'bin' | 'sweep'
  t: number
  from: Vector3
  lastSound: number
}

type Hover =
  | { kind: 'cut', spec: Specimen, node: TNode, t: number, point: Vector3, radius: number }
  | { kind: 'piece', piece: Piece }
  | { kind: 'turn', spec: Specimen }
  | { kind: 'shelf', spec: Specimen }
  | { kind: 'can' }
  | { kind: 'tool', tool: ToolId }
  | { kind: 'soil', spec: Specimen, x: number, z: number, point: Vector3 }
  | { kind: 'stone', spec: Specimen, index: number, point: Vector3 }
  | { kind: 'weed', spec: Specimen, index: number, point: Vector3 }
  | { kind: 'wire', spec: Specimen }
  | { kind: 'book' }

const DAY_SECONDS = 12
/** The thickest limb that training wire will bend, as a radius. */
const WIRE_REACH = 0.028
/** The book on the table. */
const BOOK: Vector3 = (roomParts as unknown as { BOOK?: Vector3 }).BOOK ?? new Vector3(-1.25, 0.03, 0.9)
/** Eye height of someone standing, above the floor they stand on. */
const EYE = 3.6
/** The gap in the screens that leads out to the veranda. */
const DOOR = { z0: -1.95, z1: 0.85 }
/** Furniture a walker cannot pass through, as rectangles on the floor. */
const SOLIDS = [
  { x0: -TABLE.hx, x1: TABLE.hx, z0: -TABLE.hz, z1: TABLE.hz },
  { x0: 0.45, x1: 4.75, z0: -4.95, z1: -2.55 },
  { x0: -3.85, x1: -0.55, z0: -5, z1: -4.1 },
  { x0: -0.35, x1: 0.25, z0: -4.45, z1: -3.85 }
]
/** The ground outside: where the garden wall stands, where the step down is, and what is in the way. */
const GROUNDS: { wallX: number, stepX: number, z0: number, z1: number, y: number, solids: Array<{ x: number, z: number, r: number }> } = {
  wallX: -10.6, stepX: -6.9, z0: -6, z1: 5, y: -1.35, solids: [],
  ...((gardenParts as unknown as { GARDEN_BOUNDS?: object }).GARDEN_BOUNDS ?? {})
}
const UP = new Vector3(0, 1, 0)
/**
 * The garden a newcomer walks into: nine trees, each a different species,
 * each chosen by eye from its seed. Three stand on the table, left to right,
 * with the pine in the middle; six fill the shelf.
 */
const STARTERS: Array<{ species: SpeciesId, style: StyleId, seed: number, where: 'table' | 'shelf', slot: number }> = [
  { species: 'maple', style: 'moyogi', seed: 49169, where: 'table', slot: 0 },
  { species: 'pine', style: 'moyogi', seed: 41119, where: 'table', slot: 1 },
  { species: 'juniper', style: 'hankengai', seed: 9836, where: 'table', slot: 2 },
  { species: 'sakura', style: 'moyogi', seed: 1786, where: 'shelf', slot: 0 },
  { species: 'elm', style: 'hokidachi', seed: 9312, where: 'shelf', slot: 1 },
  { species: 'willow', style: 'shidare', seed: 49300, where: 'shelf', slot: 2 },
  { species: 'wisteria', style: 'shidare', seed: 33724, where: 'shelf', slot: 3 },
  { species: 'cedar', style: 'yoseue', seed: 17493, where: 'shelf', slot: 4 },
  { species: 'ficus', style: 'ishizuki', seed: 49169, where: 'shelf', slot: 5 }
]
/** The camera's look-at point may not leave this box, which is the room less a margin. */
const ROOM = { x0: -3.6, x1: 4.3, y0: -0.4, y1: 3.0, z0: -4.3, z1: 3.3 }

export class BonsaiGame {
  readonly state: GameState
  readonly audio = new BonsaiAudio()
  private container: HTMLElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera: PerspectiveCamera
  private controls: OrbitControls
  private assets = new TreeAssets()
  private thumbs: Thumbnailer
  private room: Room
  private trees: Specimen[] = []
  private nextId = 1
  private nextEvent = 1
  private dayF = 0
  private pieces: Piece[] = []
  private undos: Array<{ spec: Specimen, piece: Piece, undo: () => boolean }> = []
  private world: World = { floor: FLOOR, boxes: [], pots: [], limbs: [] }
  private worldDirty = true
  private kit = new ToolKit(TOOL_ROLL)
  private marker = cutMarker()
  private can: WateringCan
  private pots: PotTarget[] = []
  private hover: Hover | null = null
  private drag: { piece: Piece, plane: Plane } | null = null
  private turn: { spec: Specimen, x: number, yaw: number, moved: boolean } | null = null
  private sawing: { hover: Extract<Hover, { kind: 'cut' }>, progress: number, x: number, y: number, dir: number, sound: number } | null = null
  private strip = false
  private pointer = new Vector2(-9, -9)
  private pointerInside = false
  private byMouse = false
  private down: { x: number, y: number, hover: Hover | null } | null = null
  private ray = new Ray()
  private clock = 0
  private last = 0
  private raf = 0
  private frameNo = 0
  private active = true
  private turnNext = 0
  private stateTimer = 0
  private saveTimer = 0
  private dirty = false
  private camGoal: { target: Vector3, pos: Vector3 | null } | null = null
  /** The tree the camera is on, or -1 when it is standing back from the table. */
  private camTree = -1
  /** A tool just picked up, held near the eye to be looked at before it is used. */
  private showing: { t: number, from: Vector3 } | null = null
  private showBox = new Box3()
  /** A limb being bent with wire. */
  private bending: { spec: Specimen, node: TNode, grab: Vector3, plane: Plane, total: number, drawn: number } | null = null
  /** On foot: where the walker stands, where they look, and which way they are moving. */
  private feet = { x: 0.2, z: 2.9, yaw: 0, pitch: -0.12, fwd: 0, side: 0, y: FLOOR }
  private looking: { x: number, y: number } | null = null
  private asking: { x: number, y: number } | null = null
  /** The next click asks "what is this?" instead of acting: for screens with no right button. */
  askNext = false
  private caster = new Raycaster()
  private onState: (s: GameState) => void
  private pmrem: PMREMGenerator
  private env: WebGLRenderTarget | null = null
  private envTimer = 0
  private slow = 0
  private pixelRatio = 1
  private shadowEvery = 1
  private disposed = false

  /** Read what was saved, then build the room. */
  static async create (container: HTMLElement, onState: (s: GameState) => void): Promise<BonsaiGame> {
    const saved = await loadGame()
    const game = new BonsaiGame(container, onState, saved)
    void keepStorage().then((ok) => { game.state.kept = ok })
    return game
  }

  private constructor (container: HTMLElement, onState: (s: GameState) => void, saved: SaveData | null) {
    this.container = container
    this.onState = onState
    this.state = {
      day: 0, season: 'spring', sun: 0.75, speed: 1, music: false, focus: -1, trees: [], onTable: 0, cuts: 0, tidied: 0, clippings: 0,
      hint: null, events: [], hover: null, canUndo: false, schedule: defaultSchedule(), settings: defaultSettings(), wallPhoto: -1, kept: false, walk: false, about: null, guide: 0
    }

    const renderer = this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(this.pixelRatio)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.outputColorSpace = SRGBColorSpace
    container.appendChild(renderer.domElement)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.touchAction = 'none'

    this.scene.background = new Color('#14110d')
    this.pmrem = new PMREMGenerator(renderer)
    // Until the room itself has been photographed, light it with a neutral one.
    this.env = this.pmrem.fromScene(new RoomEnvironment(), 0.04)
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = 0.3

    this.camera = new PerspectiveCamera(36, 1, 0.05, 80)
    this.camera.position.set(1.25, 1.3, 2.75)
    const c = this.controls = new OrbitControls(this.camera, renderer.domElement)
    c.enableDamping = true
    c.dampingFactor = 0.08
    // Left drag turns the view, right or middle drag slides it, the wheel leans in.
    c.enablePan = true
    c.screenSpacePanning = true
    c.panSpeed = 0.8
    c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN }
    c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }
    c.minDistance = 0.9
    c.maxDistance = 6.6
    c.minPolarAngle = 0.1 * Math.PI
    c.maxPolarAngle = 0.56 * Math.PI
    c.rotateSpeed = 0.6
    c.zoomSpeed = 0.7
    c.autoRotate = true
    c.autoRotateSpeed = 0.25
    c.target.set(0, 0.7, 0)
    c.addEventListener('start', this.onOrbit)

    this.room = buildRoom(7, this.assets.uniforms)
    this.can = new WateringCan(CAN_REST, dropTexture())
    this.thumbs = new Thumbnailer(renderer, this.assets)
    this.scene.add(this.room.group, this.kit.hand, this.kit.roll, this.kit.sawdust, this.marker, this.can.group, this.can.spray)

    const el = renderer.domElement
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerdown', this.onDown, { capture: true })
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('pointerleave', this.onLeave)
    el.addEventListener('pointerdown', this.onAskDown)
    el.addEventListener('pointerup', this.onAskUp)
    document.addEventListener('visibilitychange', this.onVisibility)
    window.addEventListener('pagehide', this.onHide)

    this.setSun(this.state.sun)
    this.restore(saved)
    this.resize()
    this.frameAll(false)
    // A new garden opens on the tree in the middle of the table.
    if (!saved) { this.present(false) }
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  // ------------------------------------------------------------ the collection

  private restore (d: SaveData | null) {
    const s = this.state
    if (d) {
      this.dayF = d.day; s.day = Math.floor(d.day); s.season = seasonOf(s.day)
      s.speed = d.speed; s.tidied = d.tidied
      s.schedule = { ...defaultSchedule(), ...d.schedule }
      s.settings = { ...defaultSettings(), ...d.settings }
      this.nextId = d.nextId
      this.setSun(d.sun)
      for (const t of d.trees) {
        try { this.adopt(t) } catch (e) { console.error('A saved tree could not be restored', e) }
      }
      s.focus = this.trees.some(t => t.id === d.focus) ? d.focus : -1
      if (typeof d.wallPhoto === 'number' && d.wallPhoto >= 0) { void this.hangPhoto(d.wallPhoto) }
    } else {
      // A new garden looks after itself until its owner decides otherwise.
      s.schedule = { ...defaultSchedule(), water: 'dry', feed: 'days', feedEvery: 40 }
    }
    if (!this.trees.length) {
      this.plantStarters()
      s.focus = this.table()[1]?.id ?? -1
    }
    this.applySettings()
    this.layout(false)
    if (!this.spec(s.focus)) { s.focus = (this.table()[0] ?? this.trees[0])?.id ?? -1 }
    this.pushState()
  }

  private plantStarters () {
    for (const t of STARTERS) { this.adopt(this.fresh(t.species, t.style, t.where, t.slot, t.seed)) }
  }

  /** Give every tree away and begin again with the nine the garden starts with, on the first day of spring. */
  startOver () {
    for (const t of this.trees) { t.dispose() }
    this.trees = []
    this.undos = []
    this.hover = null
    for (const p of this.pieces) { this.disposePiece(p) }
    this.pieces = []
    const s = this.state
    this.dayF = 0; s.day = 0; s.season = seasonOf(0); s.cuts = 0; s.tidied = 0; s.events = []
    this.applySeason()
    this.plantStarters()
    this.layout(false)
    s.focus = this.table()[1]?.id ?? -1
    this.showHover()
    this.present(false)
    void this.save()
    this.pushState()
  }

  /** Bring the camera round to the tree in focus. */
  lookAtFocus () { if (this.spec(this.state.focus)) { this.setFocus(this.state.focus, true) } }

  /**
   * The view the garden opens on: the tree in focus seen whole, a little from
   * the left and a little from above, with the alcove behind it.
   */
  present (glide: boolean) {
    const spec = this.spec(this.state.focus)
    if (!spec) { return }
    this.controls.autoRotate = false
    this.camTree = spec.id
    const target = spec.mid(new Vector3())
    target.y += 0.08
    const az = 0.42; const polar = 1.3; const dist = 3.35
    const pos = new Vector3(target.x + dist * Math.sin(polar) * Math.sin(az), target.y + dist * Math.cos(polar), target.z + dist * Math.sin(polar) * Math.cos(az))
    if (glide) { this.camGoal = { target, pos }; return }
    this.camGoal = null
    this.controls.target.copy(target)
    this.camera.position.copy(pos)
    this.controls.update()
  }

  private pickStyle (species: SpeciesId, seed: number): StyleId {
    const r = makeRng(seed ^ 0x9e3779b9)
    const w = SPECIES[species].styles
    const ids = Object.keys(w) as StyleId[]
    let total = 0
    for (const id of ids) { total += w[id] as number }
    let roll = r() * total
    for (const id of ids) { roll -= w[id] as number; if (roll <= 0) { return id } }
    return ids[0] as StyleId
  }

  /** The style a species would choose for itself with this seed. */
  styleFor (species: SpeciesId, style: StyleId | 'random', seed: number): StyleId {
    return style === 'random' ? this.pickStyle(species, seed) : style
  }

  private fresh (species: SpeciesId, style: StyleId | 'random', where: 'table' | 'shelf', slot: number, seed = newSeed()): SpecimenData {
    const care = newCare()
    care.lastWater = care.lastFeed = this.state.day
    return { id: this.nextId++, species, style: this.styleFor(species, style, seed), seed, yaw: 0, where, slot, care, cuts: 0, born: this.state.day }
  }

  private adopt (d: SpecimenData): Specimen {
    const spec = new Specimen(this.assets, d, this.state.season, this.room.blob)
    this.trees.push(spec)
    this.scene.add(spec.group)
    return spec
  }

  private spec (id: number) { return this.trees.find(t => t.id === id) }
  private table () { return this.trees.filter(t => t.where === 'table').sort((a, b) => a.slot - b.slot) }

  /**
   * Put every tree where it belongs. `sides` says which way a tree's path
   * should bow, so that two changing places go round each other.
   */
  private layout (animate: boolean, sides?: Map<Specimen, number>) {
    const table = this.table()
    table.forEach((t, i) => {
      t.slot = i
      const side = sides?.get(t) ?? 0
      t.place(tableSpot(i, table.length), animate, side, side ? 0.3 : 0)
    })
    for (const t of this.trees) {
      if (t.where === 'shelf') {
        const side = sides?.get(t) ?? 0
        t.place(SHELF[t.slot] as Vector3, animate, side, side ? 0.3 : 0)
      }
    }
    this.state.onTable = table.length
    this.worldDirty = true
    this.saveSoon()
  }

  private freeShelf (): number {
    for (let i = 0; i < SHELF.length; i++) {
      if (!this.trees.some(t => t.where === 'shelf' && t.slot === i)) { return i }
    }
    return -1
  }

  /** Grow a new tree. It goes on the table if there is room, otherwise on the shelf. */
  addTree (opts: { species?: SpeciesId, style?: StyleId | 'random', seed?: number }): boolean {
    if (this.trees.length >= MAX_TREES) { this.log('full'); return false }
    const onTable = this.table().length < MAX_TABLE
    const d = this.fresh(opts.species ?? 'pine', opts.style ?? 'random', onTable ? 'table' : 'shelf', onTable ? 99 : this.freeShelf(), opts.seed)
    const spec = this.adopt(d)
    // It is carried in from the alcove side.
    spec.group.position.set(-3.5, 0.2, -3.2)
    this.layout(true, new Map([[spec, 1]]))
    this.audio.slide()
    this.state.focus = spec.id
    if (onTable) { this.frameAll(true) }
    this.log(onTable ? 'grew' : 'toShelf', { species: d.species })
    this.pushState()
    return true
  }

  removeTree (id: number) {
    const spec = this.spec(id)
    if (!spec) { return }
    this.trees = this.trees.filter(t => t !== spec)
    this.undos = this.undos.filter(u => u.spec !== spec)
    if (this.hover && 'spec' in this.hover && this.hover.spec === spec) { this.hover = null; this.showHover() }
    this.log('gave', { species: spec.speciesId })
    spec.dispose()
    this.layout(true)
    if (this.state.focus === id) { this.state.focus = (this.table()[0] ?? this.trees[0])?.id ?? -1 }
    this.pushState()
  }

  /** Carry a tree between the shelf and the table. */
  moveTree (id: number, to: 'table' | 'shelf') {
    const spec = this.spec(id)
    if (!spec || spec.where === to || spec.moving) { return }
    const sides = new Map<Specimen, number>([[spec, 1]])
    if (to === 'shelf') {
      const slot = this.freeShelf()
      if (slot < 0) { this.log('shelfFull'); return }
      spec.where = 'shelf'; spec.slot = slot
      if (this.state.focus === id) { this.state.focus = this.table()[0]?.id ?? id }
    } else {
      const table = this.table()
      if (table.length >= MAX_TABLE) {
        // The table is full: the tree being worked on changes places with it,
        // each going round the other.
        const out = this.spec(this.state.focus)?.where === 'table' ? this.spec(this.state.focus) as Specimen : table[table.length - 1] as Specimen
        out.where = 'shelf'; const s = spec.slot; spec.slot = out.slot; out.slot = s
        out.stale = true
        sides.set(out, 1)
      } else {
        spec.slot = 99
      }
      spec.where = 'table'
      this.state.focus = id
    }
    spec.stale = true
    this.audio.start(); this.audio.slide()
    this.layout(true, sides)
    this.log(to === 'table' ? 'toTable' : 'toShelfMove', { species: spec.speciesId })
    this.pushState()
  }

  /** Move a tree one place along the table, changing places with its neighbour. */
  shiftOnTable (id: number, by: number) {
    const table = this.table()
    const i = table.findIndex(t => t.id === id)
    const j = i + by
    if (i < 0 || j < 0 || j >= table.length) { return }
    const a = table[i] as Specimen; const b = table[j] as Specimen
    if (a.moving || b.moving) { return }
    a.slot = j; b.slot = i
    this.audio.start(); this.audio.slide()
    // Both bow to their own left, which puts one in front and one behind.
    this.layout(true, new Map([[a, 1], [b, 1]]))
    this.pushState()
  }

  /** Make a tree the one the meters describe; optionally turn the camera to it. */
  setFocus (id: number, look: boolean) {
    const spec = this.spec(id)
    if (!spec) { return }
    this.state.focus = id
    if (look) {
      this.controls.autoRotate = false
      this.camTree = id
      const target = spec.mid(new Vector3())
      if (spec.where === 'shelf') {
        this.camGoal = { target, pos: new Vector3(target.x - 0.9, target.y + 0.9, target.z + 3.6) }
      } else {
        const off = this.camera.position.clone().sub(this.controls.target).setLength(2.7)
        this.camGoal = { target, pos: target.clone().add(off) }
      }
    }
    this.pushState()
  }

  /** Look at the nth tree: 1 to 3 across the table, then the shelf. */
  focusNumber (n: number) {
    const order = [...this.table(), ...this.trees.filter(t => t.where === 'shelf').sort((a, b) => a.slot - b.slot)]
    const t = order[n - 1]
    if (t) { this.setFocus(t.id, true) }
  }

  /** Stand back far enough to see everything on the table. */
  frameAll (animate: boolean) {
    this.camTree = -1
    const table = this.table()
    const n = Math.max(1, table.length)
    let y = 0.7
    if (table.length) {
      y = 0
      for (const t of table) { y += t.pot.baseY + t.centre.y }
      y /= table.length
    }
    const target = new Vector3(0, y, -0.2)
    const dist = [3.0, 4.1, 5.2][n - 1] as number
    const off = this.camera.position.clone().sub(this.controls.target).setLength(dist)
    if (animate) {
      this.camGoal = { target, pos: target.clone().add(off) }
    } else {
      this.controls.target.copy(target)
      this.camera.position.copy(target).add(off)
    }
  }

  /** Turn to look at the shelf, or out at the garden. */
  viewShelf () {
    this.camTree = -1
    this.controls.autoRotate = false
    this.camGoal = { target: new Vector3(2.6, 0.75, -3.7), pos: new Vector3(1.2, 1.9, 2.4) }
  }

  viewGarden () {
    this.camTree = -1
    this.controls.autoRotate = false
    // Stand at the near corner of the table, clear of the trees on it, and look out.
    this.camGoal = { target: new Vector3(-4.6, 0.5, -0.6), pos: new Vector3(-1.2, 1.3, 1.6) }
  }

  rotate (id: number, by: number) {
    const spec = this.spec(id)
    if (!spec) { return }
    spec.setYaw(spec.yaw + by)
    this.worldDirty = true
    this.saveSoon()
  }

  // ------------------------------------------------------------ public controls

  setSun (v: number) {
    this.state.sun = clamp(v)
    this.room.setSun(this.state.sun)
    this.assets.uniforms.uSun.value = this.state.sun
    // The room has changed: photograph it again for the reflections, shortly.
    this.envTimer = 0.35
    this.dirty = true
  }

  setSpeed (v: number) { this.state.speed = Math.max(0, v); this.dirty = true }

  setSchedule (s: Partial<Schedule>) {
    Object.assign(this.state.schedule, s)
    this.state.schedule.waterEvery = clamp(Math.round(this.state.schedule.waterEvery), 1, 60)
    this.state.schedule.feedEvery = clamp(Math.round(this.state.schedule.feedEvery), 5, 120)
    this.saveSoon()
    this.pushState()
  }

  setSettings (s: Partial<Settings>) {
    const guide = this.state.settings.guide
    Object.assign(this.state.settings, s)
    this.applySettings(guide !== this.state.settings.guide)
    this.saveSoon()
    this.pushState()
  }

  private applySettings (redraw = true) {
    const st = this.state.settings
    this.audio.setWaterSound(st.waterSound)
    this.can.shown = st.showCan
    this.room.setTableWood(st.tableWood)
    if (this.kit.active !== st.tool) { this.kit.select(st.tool) }
    if (redraw) { for (const t of this.trees) { t.stale = true } }
  }

  /** Take up another tool from the roll. */
  setTool (tool: ToolId) {
    if (this.state.settings.tool === tool) { return }
    this.state.settings.tool = tool
    this.kit.select(tool)
    // Bring it up to the eye for a moment: a new tool is looked at before it is used.
    this.showing = { t: 0, from: this.kit.slot(tool, new Vector3()) }
    this.audio.start(); this.audio.click()
    this.hover = null; this.showHover()
    this.saveSoon()
    this.pushState()
  }

  /** Make a pot glass to see the roots, or put it back. */
  setGlass (id: number, on: boolean) {
    const spec = this.spec(id)
    if (!spec) { return }
    spec.setGlass(on)
    this.pushState()
  }

  setMusic (on: boolean) {
    this.state.music = on
    this.audio.start()
    this.audio.setMusic(on)
  }

  setSeason (season: Season) {
    const i = ['spring', 'summer', 'autumn', 'winter'].indexOf(season)
    const year = Math.floor(this.dayF / YEAR_DAYS)
    let day = year * YEAR_DAYS + i * SEASON_DAYS
    if (day < this.state.day) { day += YEAR_DAYS }
    // The calendar jumps; the trees' own clocks for water and food jump with it.
    const skip = day - this.state.day
    for (const t of this.trees) { t.care.lastWater += skip; t.care.lastFeed += skip }
    this.dayF = day; this.state.day = day
    this.applySeason()
    this.pushState()
  }

  /** Water one tree, or the one in focus. */
  water (id?: number) {
    const spec = this.spec(id ?? this.state.focus)
    if (!spec) { return }
    this.audio.start()
    if (spec.where === 'table' && this.state.settings.waterAnim) {
      if (!this.can.busy) { this.can.pour([spec.id], this.camera) }
    } else {
      pour(spec.care, this.state.day)
      this.audio.click()
    }
    this.log('wateredOne', { species: spec.speciesId })
    this.dirty = true
  }

  /** Water every tree: the can goes round the table, the shelf is watered quietly. */
  waterAll () {
    this.audio.start()
    const table = this.table()
    for (const t of this.trees) {
      if (t.where === 'shelf' || !this.state.settings.waterAnim) { pour(t.care, this.state.day) }
    }
    if (this.state.settings.waterAnim && !this.can.busy) { this.can.pour(table.map(t => t.id), this.camera) }
    this.log('watered', { n: this.trees.length })
    this.dirty = true
  }

  feed (id?: number) {
    const spec = this.spec(id ?? this.state.focus)
    if (!spec) { return }
    this.audio.start(); this.audio.pat()
    feed(spec.care, this.state.day)
    spec.pot.setCakes(spec.care.cakes)
    this.log('fedOne', { species: spec.speciesId })
    this.dirty = true
    this.pushState()
  }

  feedAll () {
    this.audio.start(); this.audio.pat()
    for (const t of this.trees) { feed(t.care, this.state.day); t.pot.setCakes(t.care.cakes) }
    this.log('fed', { n: this.trees.length })
    this.dirty = true
    this.pushState()
  }

  /** Send every clipping to the basket. */
  sweep () {
    this.audio.start()
    let i = 0
    for (const p of this.pieces) {
      if (p.state !== 'free') { continue }
      p.state = 'sweep'; p.t = -i * 0.1; p.from.copy(p.body.pos); p.body.held = false
      i++
    }
    if (i) { this.log('swept', { n: i }) }
    this.undos = []
  }

  /** Put the last cutting back, if nothing has grown from the wound since. */
  undo () {
    const u = this.undos.pop()
    if (!u) { return }
    if (u.piece.state === 'free' && u.undo()) {
      this.disposePiece(u.piece)
      this.pieces = this.pieces.filter(p => p !== u.piece)
      u.spec.cuts = Math.max(0, u.spec.cuts - 1)
      u.spec.rebuild(this.state.settings.guide)
      this.worldDirty = true
      this.saveSoon()
      this.audio.click()
      this.log('undone')
    } else {
      this.log('tooLate')
    }
    this.pushState()
  }

  /** What a year under the current schedule holds for each tree. */
  outlooks (): Record<number, Outlook> {
    const out: Record<number, Outlook> = {}
    for (const t of this.trees) { out[t.id] = outlook(t.care, t.species, this.state.sun, t.fill, this.state.schedule, this.state.day) }
    return out
  }

  /** Measurements of one tree. */
  info (id: number) {
    const t = this.spec(id)
    return t ? { ...t.measure(), lean: t.lean, shape: t.pot.shape, seed: t.seed } : null
  }

  /** A small picture of a tree that could be grown. */
  preview (species: SpeciesId, style: StyleId, seed: number) { return this.thumbs.preview(species, style, seed, this.state.season) }
  /** A small picture of a tree in the collection. */
  portrait (id: number, stamp: string) {
    const t = this.spec(id)
    return t ? this.thumbs.portrait(t, stamp) : Promise.resolve('')
  }

  private draw (clean: boolean) {
    const tools = [this.kit.hand.visible, this.marker.visible]
    if (clean) {
      this.kit.hand.visible = false; this.marker.visible = false
      for (const t of this.trees) { t.highlight(null) }
    }
    this.renderer.render(this.scene, this.camera)
    this.kit.hand.visible = tools[0] as boolean; this.marker.visible = tools[1] as boolean
  }

  /** Photograph the view and keep it in the photo book. Resolves to the photo's number. */
  async takePhoto (): Promise<number> {
    this.audio.start(); this.audio.shutter()
    this.draw(true)
    const canvas = this.renderer.domElement
    // Keep photographs to a sensible size however large the window is.
    const scale = Math.min(1, 1600 / canvas.width)
    const out = document.createElement('canvas')
    out.width = Math.round(canvas.width * scale); out.height = Math.round(canvas.height * scale)
    ;(out.getContext('2d') as CanvasRenderingContext2D).drawImage(canvas, 0, 0, out.width, out.height)
    const blob = await new Promise<Blob | null>(resolve => out.toBlob(resolve, 'image/jpeg', 0.9))
    if (!blob) { return -1 }
    const f = this.spec(this.state.focus)
    const id = await addPhoto({ at: Date.now(), day: this.state.day, title: f ? f.speciesId : '', blob })
    this.log(id >= 0 ? 'photo' : 'photoFailed')
    return id
  }

  /** Hang a photograph from the book in the frame on the wall; -1 takes it down. */
  async hangPhoto (id: number) {
    this.state.wallPhoto = id
    if (id < 0) { this.room.setWallPhoto(null); this.saveSoon(); this.pushState(); return }
    const p = await getPhoto(id)
    if (!p || this.disposed) { this.state.wallPhoto = -1; return }
    const bitmap = await createImageBitmap(p.blob)
    // Crop to the frame, which is three by two.
    const c = document.createElement('canvas')
    c.width = 768; c.height = 512
    const want = c.width / c.height; const have = bitmap.width / bitmap.height
    const sw = have > want ? bitmap.height * want : bitmap.width
    const sh = have > want ? bitmap.height : bitmap.width / want
    ;(c.getContext('2d') as CanvasRenderingContext2D).drawImage(bitmap, (bitmap.width - sw) / 2, (bitmap.height - sh) / 2, sw, sh, 0, 0, c.width, c.height)
    const tex = new CanvasTexture(c)
    tex.colorSpace = SRGBColorSpace
    this.room.setWallPhoto(tex)
    this.envTimer = 0.3
    this.saveSoon()
    this.pushState()
  }

  setActive (on: boolean) {
    if (on === this.active) { return }
    this.active = on
    if (on && !this.disposed) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame) }
    if (!on) { this.audio.setWater(0); void this.save() }
  }

  resize () {
    const w = Math.max(1, this.container.clientWidth); const h = Math.max(1, this.container.clientHeight)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.camera.aspect = w / h
    // Keep the whole tree in view in a tall, narrow frame.
    this.camera.fov = w / h < 0.8 ? 56 : w / h < 1.2 ? 44 : 36
    // The controls cover the bottom of the frame, so the picture is drawn a
    // little high: what the camera looks at sits above the middle, and the
    // front of the table, with the tool roll on it, stays in sight.
    this.camera.setViewOffset(w, h, 0, Math.round(h * 0.085), w, h)
    this.camera.updateProjectionMatrix()
  }

  private snapshot (): SaveData {
    const s = this.state
    return {
      v: 2, at: Date.now(), day: this.dayF, sun: s.sun, speed: s.speed, focus: s.focus, nextId: this.nextId, tidied: s.tidied,
      schedule: s.schedule, settings: s.settings, wallPhoto: s.wallPhoto, trees: this.trees.map(t => t.data())
    }
  }

  /** Write the garden to the browser's storage. */
  async save (): Promise<boolean> {
    if (this.disposed || !this.trees.length) { return false }
    this.dirty = false
    this.saveTimer = 0
    return saveGame(this.snapshot())
  }

  /** Something worth keeping has changed: save within a couple of seconds. */
  private saveSoon () { this.dirty = true; this.saveTimer = Math.max(this.saveTimer, 13) }

  dispose () {
    if (this.trees.length) { saveLocal(this.snapshot()); void saveGame(this.snapshot()) }
    this.disposed = true
    cancelAnimationFrame(this.raf)
    const el = this.renderer.domElement
    el.removeEventListener('pointermove', this.onMove)
    el.removeEventListener('pointerdown', this.onDown, { capture: true })
    el.removeEventListener('pointerup', this.onUp)
    el.removeEventListener('pointercancel', this.onUp)
    el.removeEventListener('pointerleave', this.onLeave)
    el.removeEventListener('pointerdown', this.onAskDown)
    el.removeEventListener('pointerup', this.onAskUp)
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('pagehide', this.onHide)
    for (const p of this.pieces) { this.disposePiece(p) }
    for (const t of this.trees) { t.dispose() }
    this.controls.removeEventListener('start', this.onOrbit)
    this.controls.dispose()
    this.audio.dispose()
    this.room.dispose()
    this.thumbs.dispose()
    this.assets.dispose()
    disposePotSurfaces()
    this.kit.dispose(); this.can.dispose()
    this.marker.geometry.dispose(); (this.marker.material as Material).dispose()
    this.env?.dispose()
    this.pmrem.dispose()
    this.renderer.dispose()
    el.remove()
  }

  // ------------------------------------------------------------ the branch view

  /**
   * A diagram of a tree's structure for the branch view. It is not a picture
   * of the tree: every limb is drawn straight, and each side branch is laid
   * flat to the left or right of the limb it leaves, so nothing hides behind
   * anything else. Lengths and thicknesses are the real ones.
   *
   * Eight numbers a segment: both ends, thickness, flags (1 leafy, 2 dead,
   * 4 this year's overlong growth, 8 the first segment of a side branch),
   * the node's id, and the id of the node where its limb begins (-1 on a trunk).
   * With `under`, only the part of the tree beyond that node is returned.
   */
  diagram (id: number, under = -1): Float64Array {
    const spec = this.spec(id)
    if (!spec) { return new Float64Array(0) }
    const out: number[] = []
    const spread = [0, 1.08, 0.74, 0.54, 0.46]
    const stack: Array<{ n: TNode, x: number, y: number, ang: number, limb: number, show: boolean }> = [{ n: spec.tree.root, x: 0, y: 0, ang: 0, limb: -1, show: under < 0 }]
    while (stack.length) {
      const f = stack.pop() as { n: TNode, x: number, y: number, ang: number, limb: number, show: boolean }
      let sides = 0
      f.n.children.forEach((c, i) => {
        // The first child carries the limb on in a straight line; the others leave it, alternately left and right.
        const side = i === 0 ? 0 : ((f.n.index + sides++) % 2 ? 1 : -1)
        const ang = f.ang + side * (spread[Math.min(4, Math.max(1, c.order))] as number)
        const len = c.pos.distanceTo(f.n.pos)
        const x = f.x + Math.sin(ang) * len; const y = f.y + Math.cos(ang) * len
        const limb = i === 0 ? f.limb : c.id
        const show = f.show || c.id === under
        if (show && c.pos.y >= 0) {
          out.push(f.x, f.y, x, y, (c.radius + f.n.radius) / 2, (c.leafy ? 1 : 0) + (c.dead ? 2 : 0) + (c.ext > 2 ? 4 : 0) + (i > 0 && f.n.parent ? 8 : 0), c.id, f.n.parent ? limb : -1)
        }
        stack.push({ n: c, x, y, ang, limb: f.n.parent ? limb : -1, show })
      })
    }
    return Float64Array.from(out)
  }

  /**
   * The limb worth zooming in on for a node: the branch it belongs to, or,
   * if that is only a twig, the branch the twig grows from. Returns the id
   * of the limb's first node, or -1 for the trunk.
   */
  limbOf (id: number, node: number, atLeast = 14): number {
    const spec = this.spec(id)
    let n = spec?.wood.nodes.find(x => x.id === node)
    if (!spec || !n) { return -1 }
    for (;;) {
      // Back to where this limb leaves its parent.
      while (n.parent && n.parent.children[0] === n) { n = n.parent }
      const p: TNode | null = n.parent
      if (!p || !p.parent) { return -1 }
      // Big enough to be worth a view of its own, or already a main branch.
      let up: TNode = p
      while (up.parent && up.parent.children[0] === up) { up = up.parent }
      if (subtree(n).length >= atLeast || !up.parent || !up.parent.parent) { return n.id }
      n = p
    }
  }

  /** Point the tool at a place on a branch chosen in the branch view. `node` is the node's id. */
  aim (id: number, node: number, t: number) {
    const spec = this.spec(id)
    const n = node < 0 ? undefined : spec?.wood.nodes.find(x => x.id === node)
    if (!spec || !n || !n.parent || !n.parent.parent || spec.where !== 'table') { this.hover = null; this.showHover(); return }
    const p = n.parent
    this.hover = { kind: 'cut', spec, node: n, t, radius: lerp(p.radius, n.radius, t), point: spec.toWorld(p.pos.clone().lerp(n.pos, t)) }
    this.showHover()
  }

  /** Cut where the tool is aimed. With the saw this goes straight through. */
  fire () {
    const h = this.hover
    if (h && h.kind === 'cut') { this.tryCut(h, true) }
  }

  /** Node under the pointer in the room, for the branch view to mark. */
  aimed (): { id: number, node: number, radius: number, share: number, ok: boolean } | null {
    const h = this.hover
    return h && h.kind === 'cut' ? { id: h.spec.id, node: h.node.id, radius: h.radius, share: h.spec.leafShare(h.node), ok: this.reaches(h) } : null
  }

  /** Hooks for automated checks. */
  debug = {
    tree: () => this.spec(this.state.focus)?.tree,
    spec: (id?: number) => this.spec(id ?? this.state.focus),
    trees: () => this.trees,
    pieces: () => this.pieces.length,
    eye: () => ({ x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z }),
    info: () => ({ ...this.renderer.info.render, pixelRatio: this.pixelRatio, shadowEvery: this.shadowEvery }),
    cutRandom: (minOrder = 1) => {
      const spec = this.spec(this.state.focus)
      if (!spec) { return false }
      const c = spec.tree.nodes.filter(n => n.order >= minOrder && n.parent && n.parent.parent && n.children.length > 0)
      const n = c[Math.floor(Math.random() * c.length)]
      if (n) { this.doCut({ kind: 'cut', spec, node: n, t: 0.5, point: new Vector3(), radius: n.radius }) }
      return !!n
    },
    cut: (n: TNode, t = 0.5) => {
      const spec = this.spec(this.state.focus)
      if (spec) { this.doCut({ kind: 'cut', spec, node: n, t, point: new Vector3(), radius: n.radius }) }
    },
    hover: () => {
      const h = this.hover
      return h ? (h.kind === 'cut' ? { kind: h.kind, order: h.node.order, radius: h.radius, id: h.node.id } : { kind: h.kind }) : null
    },
    days: (n: number, g = 1) => {
      const spec = this.spec(this.state.focus)
      if (!spec) { return }
      for (let i = 0; i < n; i++) { spec.tree.growDay(g) }
      spec.rebuild(this.state.settings.guide); this.worldDirty = true
    },
    view: (az: number, polar: number, dist: number, target?: [number, number, number]) => {
      this.controls.autoRotate = false
      this.camGoal = null
      const t = this.controls.target
      if (target) { t.set(...target) }
      this.camera.position.set(t.x + dist * Math.sin(polar) * Math.sin(az), t.y + dist * Math.cos(polar), t.z + dist * Math.sin(polar) * Math.cos(az))
      this.controls.update()
    },
    /** Glide the camera to a view, for filming. */
    fly: (az: number, polar: number, dist: number, target: [number, number, number]) => {
      this.controls.autoRotate = false
      const t = new Vector3(...target)
      this.camGoal = { target: t, pos: new Vector3(t.x + dist * Math.sin(polar) * Math.sin(az), t.y + dist * Math.cos(polar), t.z + dist * Math.sin(polar) * Math.cos(az)) }
    },
    orbit: (speed: number) => { this.camGoal = null; this.controls.autoRotate = speed !== 0; this.controls.autoRotateSpeed = speed },
    piece: () => {
      const p = this.pieces.find(x => x.state === 'free')
      return p ? this.toScreen(p.body.pos.clone()) : null
    },
    basket: () => this.toScreen(new Vector3(BASKET.x, BASKET.h + 0.25, BASKET.z)),
    weed: (id?: number) => {
      const t = this.spec(id ?? this.state.focus) as Specimen
      t.setWeeds([...t.weeds, { x: t.pot.hx * 0.45, z: t.pot.hz * 0.3, s: 1 }, { x: -t.pot.hx * 0.4, z: t.pot.hz * 0.45, s: 0.8 }])
    },
    project: (n: TNode, id?: number) => this.toScreen((this.spec(id ?? this.state.focus) as Specimen).toWorld(n.pos.clone())),
    screen: (x: number, y: number, z: number) => this.toScreen(new Vector3(x, y, z)),
    can: () => this.toScreen(this.can.centre.clone()),
    tool: (id: ToolId) => this.toScreen(this.kit.slot(id, new Vector3())),
    soil: (id?: number, x = 0.2, z = 0.1) => {
      const t = this.spec(id ?? this.state.focus) as Specimen
      return this.toScreen(t.potToWorld(new Vector3(x, t.pot.soilAt(x, z) ?? t.pot.soilY, z)))
    }
  }

  private toScreen (v: Vector3) {
    v.project(this.camera)
    const rect = this.renderer.domElement.getBoundingClientRect()
    return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height }
  }

  // ------------------------------------------------------------ world

  /** The surfaces clippings can land on, and the pots the can can reach. */
  private rebuildWorld () {
    const table = this.table()
    if (table.some(t => t.moving)) { return }
    this.worldDirty = false
    const w = this.world
    w.boxes = [{ x: 0, z: 0, hx: TABLE.hx, hz: TABLE.hz, top: 0 }]
    w.pots = []; w.limbs = []
    this.pots = []
    for (const t of table) {
      const p = t.group.position
      w.boxes.push({ x: p.x, z: p.z, hx: t.pot.stand.hx, hz: t.pot.stand.hz, top: t.pot.standTop })
      w.pots.push({ x: p.x, z: p.z, hx: t.pot.hx, hz: t.pot.hz, power: t.pot.power, yaw: t.yaw, top: t.pot.rimY - 0.02 })
      t.limbs(w.limbs)
      this.pots.push({ id: t.id, x: p.x, z: p.z, r: Math.min(t.pot.hx, t.pot.hz), rim: t.pot.rimY, soil: t.pot.soilY })
    }
  }

  private applySeason () {
    const s = this.state
    s.season = seasonOf(s.day)
    for (const t of this.trees) { t.setSeason(s.season) }
    this.room.setSeason(s.season)
  }

  /** Photograph the room from the table, to light and reflect in everything on it. */
  private refreshEnv () {
    const hidden = [this.kit.hand, this.marker, this.can.group, this.can.spray, ...this.trees.map(t => t.group), ...this.pieces.map(p => p.group)]
    const was = hidden.map(o => o.visible)
    for (const o of hidden) { o.visible = false }
    const old = this.env
    this.scene.environmentIntensity = 0.25
    this.env = this.pmrem.fromScene(this.scene, 0.035, 0.1, 60, { size: 128, position: new Vector3(0, 1.5, 0.4) })
    hidden.forEach((o, i) => { o.visible = was[i] as boolean })
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = 0.95
    old?.dispose()
  }

  // ------------------------------------------------------------ picking

  private setRay () {
    this.ray.origin.setFromMatrixPosition(this.camera.matrixWorld)
    this.ray.direction.set(this.pointer.x, this.pointer.y, 0.5).unproject(this.camera).sub(this.ray.origin).normalize()
  }

  /** Distance along the ray to a sphere, or -1. */
  private hitSphere (c: Vector3, r: number): number {
    const oc = c.clone().sub(this.ray.origin)
    const s = oc.dot(this.ray.direction)
    if (s < 0) { return -1 }
    return oc.lengthSq() - s * s < r * r ? s : -1
  }

  private updateHover () {
    this.setRay()
    const O = this.ray.origin; const D = this.ray.direction
    const tool = this.state.settings.tool
    let best: Hover | null = null
    let bestScore = Infinity

    // Clippings: a sphere around each is close enough.
    const oc = new Vector3()
    for (const p of this.pieces) {
      if (p.state !== 'free') { continue }
      for (const cp of p.body.points) {
        oc.copy(cp.local).applyQuaternion(p.body.quat).add(p.body.pos).sub(O)
        const s = oc.dot(D)
        if (s < 0) { continue }
        const d2 = oc.lengthSq() - s * s
        const rr = Math.max(cp.r * 1.3, 0.035)
        // A clipping lying against the tree is still the easier thing to mean.
        if (d2 < rr * rr && s - 0.25 < bestScore) { bestScore = s - 0.25; best = { kind: 'piece', piece: p } }
      }
    }

    // With the tweezers in hand, a weed or a stone under the pointer is what
    // is meant, whatever foliage hangs in front of it.
    if (tool === 'tweezers') {
      for (const spec of this.trees) {
        if (spec.where !== 'table' || spec.moving) { continue }
        const hit = this.hitSoil(spec)
        if (hit && hit.hover.kind !== 'soil' && hit.s < bestScore + 100) { best = hit.hover; bestScore = -1e6 }
      }
    }

    // Branches of the trees on the table: nearest approach of the ray to each
    // segment, with a little slack so thin twigs are not fiddly to hit. The
    // tweezers only take what they can pinch; the wire tool takes no wood.
    const lo = new Vector3(); const ld = new Vector3(); const u = new Vector3(); const w0 = new Vector3(); const c = new Vector3()
    const snap = [0, 0.011, 0.03][this.state.settings.snap] as number
    {
      for (const spec of this.trees) {
        if (spec.where !== 'table' || spec.moving) { continue }
        if (this.hitSphere(spec.mid(c), spec.radius + 0.05) < 0) { continue }
        spec.toLocalRay(O, D, lo, ld)
        for (const n of spec.wood.nodes) {
          const par = n.parent
          if (!par || !par.parent || n.pos.y < 0.004) { continue }
          if (tool === 'tweezers' && n.radius > TOOL_REACH.tweezers) { continue }
          if (tool === 'wire' && n.radius > WIRE_REACH) { continue }
          u.copy(n.pos).sub(par.pos)
          w0.copy(lo).sub(par.pos)
          const b = ld.dot(u); const cc = u.dot(u); const d = ld.dot(w0); const e = u.dot(w0)
          const den = cc - b * b
          let t = den > 1e-9 ? (e - b * d) / den : 0
          t = clamp(t)
          const s = t * b - d
          if (s < 0.05) { continue }
          const px = lo.x + ld.x * s - (par.pos.x + u.x * t)
          const py = lo.y + ld.y * s - (par.pos.y + u.y * t)
          const pz = lo.z + ld.z * s - (par.pos.z + u.z * t)
          const dist = Math.hypot(px, py, pz)
          const radius = lerp(par.radius, n.radius, t)
          const tol = Math.max(radius, 0.005 + 0.0045 * s)
          if (dist > tol) { continue }
          // Wood the pointer is squarely on beats a twig it merely passes near.
          const score = dist < radius ? s - Math.min(radius, 0.03) * 6 : s + (dist / tol) * 0.03 + 100
          if (score < bestScore) {
            bestScore = score
            // Close to where a side branch leaves its parent, the cut jumps to the base.
            if (snap > 0 && par.children[0] !== n && t * Math.sqrt(cc) < snap) { t = 0 }
            best = { kind: 'cut', spec, node: n, t, radius, point: spec.toWorld(new Vector3(par.pos.x + u.x * t, par.pos.y + u.y * t, par.pos.z + u.z * t)) }
          }
        }
      }
    }

    if (!best) {
      let near = Infinity
      // The tools in the roll.
      const at = new Vector3()
      for (const id of TOOL_ORDER) {
        this.kit.slot(id, at)
        for (const dz of [-0.14, 0, 0.14]) {
          const s = this.hitSphere(c.set(at.x, at.y, at.z + dz), 0.08)
          if (s > 0 && s < near && id !== tool) { near = s; best = { kind: 'tool', tool: id } }
        }
      }
      // The book on the table.
      { const s = this.hitSphere(BOOK, 0.17); if (s > 0 && s < near) { near = s; best = { kind: 'book' } } }
      // The can, a pot to turn, or a tree on the shelf.
      if (this.can.idle && this.state.settings.showCan) {
        const s = this.hitSphere(this.can.centre, 0.17)
        if (s > 0 && s < near) { near = s; best = { kind: 'can' } }
      }
      for (const spec of this.trees) {
        if (spec.moving) { continue }
        if (spec.where === 'table') {
          // The soil, for the tweezers: weeds to pull, stones to lift or set down.
          if (tool === 'tweezers') {
            const hit = this.hitSoil(spec)
            if (hit && hit.s < near) { near = hit.s; best = hit.hover }
          }
          const s = this.hitBase(spec, tool !== 'tweezers')
          if (s > 0 && s < near) { near = s; best = tool === 'wire' ? { kind: 'wire', spec } : { kind: 'turn', spec } }
        } else {
          const s = this.hitSphere(spec.mid(c), spec.radius * 0.75)
          if (s > 0 && s < near) { near = s; best = { kind: 'shelf', spec } }
        }
      }
    }
    this.hover = best
    this.showHover()
  }

  /** Where the ray meets the soil of a pot, and what is there. */
  private hitSoil (spec: Specimen): { s: number, hover: Hover } | null {
    const O = this.ray.origin; const D = this.ray.direction
    if (D.y > -0.02) { return null }
    const y = spec.group.position.y + spec.pot.soilY + 0.012
    const s = (y - O.y) / D.y
    if (s <= 0) { return null }
    const world = new Vector3(O.x + D.x * s, y, O.z + D.z * s)
    const local = spec.worldToPot(world.clone())
    if (spec.pot.soilAt(local.x, local.z) === null) { return null }
    for (let i = 0; i < spec.weeds.length; i++) {
      const w = spec.weeds[i] as { x: number, z: number }
      if (Math.hypot(w.x - local.x, w.z - local.z) < 0.055) { return { s, hover: { kind: 'weed', spec, index: i, point: world } } }
    }
    for (let i = 0; i < spec.stones.length; i++) {
      const st = spec.stones[i] as { x: number, z: number, s: number }
      if (Math.hypot(st.x - local.x, st.z - local.z) < st.s * 1.2) { return { s, hover: { kind: 'stone', spec, index: i, point: world } } }
    }
    if (Math.hypot(local.x, local.z) < spec.tree.girth * 1.6) { return null }
    // A stone needs room: not hard against the wall of the pot.
    if (!spec.pot.inside(local.x, local.z, 0.2)) { return null }
    return { s, hover: { kind: 'soil', spec, x: local.x, z: local.z, point: world } }
  }

  /**
   * Distance along the ray to the base of a tree (its stand, its pot, or
   * the soil in it), or -1.
   */
  private hitBase (spec: Specimen, soil: boolean): number {
    const O = this.ray.origin; const D = this.ray.direction
    const p = spec.group.position
    let best = -1
    const take = (s: number) => { if (s > 0 && (best < 0 || s < best)) { best = s } }
    // The pot, as an upright cylinder.
    const ox = O.x - p.x; const oz = O.z - p.z
    const rr = spec.pot.radius * 0.94
    const a = D.x * D.x + D.z * D.z
    const b = 2 * (ox * D.x + oz * D.z)
    const c = ox * ox + oz * oz - rr * rr
    const disc = b * b - 4 * a * c
    if (disc >= 0 && a > 1e-9) {
      const s = (-b - Math.sqrt(disc)) / (2 * a)
      const y = O.y + D.y * s
      if (y > p.y + spec.pot.standTop - 0.01 && y < p.y + spec.pot.rimY + 0.01) { take(s) }
    }
    // The top of the stand, and the soil.
    if (D.y < -0.02) {
      const st = (p.y + spec.pot.standTop - O.y) / D.y
      if (Math.abs(O.x + D.x * st - p.x) < spec.pot.stand.hx && Math.abs(O.z + D.z * st - p.z) < spec.pot.stand.hz) { take(st) }
      if (soil) {
        const ss = (p.y + spec.pot.soilY - O.y) / D.y
        const local = spec.worldToPot(new Vector3(O.x + D.x * ss, p.y + spec.pot.soilY, O.z + D.z * ss))
        if (spec.pot.soilAt(local.x, local.z) !== null) { take(ss) }
      }
    }
    return best
  }

  /** True when the camera is on one tree and this is another: a click then means "look at this one". */
  private elsewhere (spec: Specimen) { return this.camTree !== -1 && this.camTree !== spec.id }

  /** Whether the tool in hand can take this wood. */
  private reaches (h: Extract<Hover, { kind: 'cut' }>) {
    const tool = this.state.settings.tool
    return h.radius <= (tool === 'wire' ? WIRE_REACH : TOOL_REACH[tool] ?? 0)
  }

  private showHover () {
    const h = this.hover
    const el = this.renderer.domElement
    for (const t of this.trees) { t.highlight(h && h.kind === 'cut' && h.spec === t ? h.node : null) }
    let cursor = 'default'
    if (this.showing) {
      this.marker.visible = false
    } else if (h && h.kind === 'cut') {
      const ok = this.reaches(h)
      this.kit.hold(true)
      this.kit.place(h.point, h.spec.dirToWorld(h.node.dir.clone()), this.camera, h.radius)
      this.marker.visible = true
      this.marker.position.copy(h.point)
      this.marker.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), h.spec.dirToWorld(h.node.dir.clone()))
      this.marker.scale.setScalar(Math.max(h.radius * 1.5, 0.006))
      ;(this.marker.material as unknown as { color: Color }).color.set(ok ? '#ff5a2a' : '#8a8a8a')
      cursor = 'none'
    } else if (h && (h.kind === 'soil' || h.kind === 'stone' || h.kind === 'weed')) {
      this.kit.hold(true)
      this.kit.point(h.point, this.camera)
      this.marker.visible = false
      cursor = 'none'
    } else if (!h && this.inHand()) {
      // Over nothing in particular the tool still rides under the pointer, as it would in the hand.
      this.setRay()
      const reach = clamp(this.camera.position.distanceTo(this.controls.target) * 0.82, 1.2, 4.5)
      this.kit.hold(true)
      this.kit.point(this.ray.origin.clone().addScaledVector(this.ray.direction, reach), this.camera)
      this.marker.visible = false
    } else {
      this.kit.hold(false)
      this.marker.visible = false
      cursor = !h ? 'default' : h.kind === 'turn' ? 'ew-resize' : h.kind === 'shelf' || h.kind === 'tool' || h.kind === 'wire' || h.kind === 'book' ? 'pointer' : 'grab'
    }
    el.style.cursor = cursor
    // Tell the interface what is under the pointer.
    const prev = this.state.hover
    const next: HoverInfo | null = !h
      ? null
      : h.kind === 'cut'
        ? { kind: 'cut', share: h.spec.leafShare(h.node), ok: this.reaches(h), saw: this.sawing ? this.sawing.progress : 0, look: this.elsewhere(h.spec) }
        : h.kind === 'tool' ? { kind: 'tool', tool: h.tool } : { kind: h.kind }
    const same = JSON.stringify(prev) === JSON.stringify(next)
    const spec = h && 'spec' in h ? h.spec : null
    if (spec && h && h.kind !== 'shelf' && spec.id !== this.state.focus) { this.state.focus = spec.id; this.state.hover = next; this.pushState(); return }
    if (!same) { this.state.hover = next; this.pushState() }
  }

  /** Whether a tool should be shown riding the pointer: a mouse, inside the room, doing nothing else. */
  private inHand () {
    return this.byMouse && this.pointerInside && !this.state.walk && !this.down && !this.drag && !this.turn && !this.can.held && !this.askNext
  }

  private setPointer (ev: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
  }

  private onOrbit = () => { this.camGoal = null }

  private onMove = (ev: PointerEvent) => {
    this.pointerInside = true
    this.byMouse = ev.pointerType === 'mouse'
    this.setPointer(ev)
    if (this.drag) {
      this.setRay()
      const hit = this.ray.intersectPlane(this.drag.plane, new Vector3())
      if (hit) {
        hit.y = Math.max(hit.y, 0.04)
        this.drag.piece.body.target.copy(hit)
        this.room.setBasketGlow(Math.hypot(hit.x - BASKET.x, hit.z - BASKET.z) < BASKET.r * 1.5)
      }
      return
    }
    if (this.turn) {
      const dx = ev.clientX - this.turn.x
      if (Math.abs(dx) > 4) { this.turn.moved = true }
      if (this.turn.moved) { this.turn.spec.setYaw(this.turn.yaw + dx * 0.012) }
      return
    }
    if (this.can.held) {
      this.setRay()
      const hit = this.ray.intersectPlane(new Plane(UP, -0.62), new Vector3())
      if (hit) { this.can.moveTo(clamp(hit.x, -3, 3), clamp(hit.z, -1.9, 1.7)) }
      return
    }
    const bend = this.bending
    if (bend) {
      // The grabbed point follows the pointer, in the plane that faces the camera, about the joint.
      this.setRay()
      const hit = this.ray.intersectPlane(bend.plane, new Vector3())
      if (hit) {
        const pivot = bend.spec.toWorld((bend.node.parent as TNode).pos.clone())
        const from = bend.grab.clone().sub(pivot); const to = hit.clone().sub(pivot)
        if (from.lengthSq() > 1e-8 && to.lengthSq() > 1e-8) {
          const reach = from.length()
          const q = new Quaternion().setFromUnitVectors(from.normalize(), to.normalize())
          let angle = 2 * Math.acos(clamp(Math.abs(q.w)))
          // Wood bends only so far before it breaks: about sixty degrees in one go,
          // and never in a snap, however close to the joint it was grabbed.
          const most = Math.min(0.2, 1.05 - bend.total)
          if (angle > most && angle > 1e-6) { q.slerp(new Quaternion(), 1 - most / angle); angle = most }
          if (angle > 0.004) {
            bend.total += angle
            bend.spec.bend(bend.node, q)
            bend.grab.copy(from.applyQuaternion(q).multiplyScalar(reach).add(pivot))
            if (this.clock - bend.drawn > 0.05) { bend.drawn = this.clock; bend.spec.rebuild(this.state.settings.guide) }
          }
        }
      }
      return
    }
    if (this.looking) {
      this.feet.yaw -= (ev.clientX - this.looking.x) * 0.0042
      this.feet.pitch = clamp(this.feet.pitch - (ev.clientY - this.looking.y) * 0.0036, -1.2, 1.1)
      this.looking = { x: ev.clientX, y: ev.clientY }
      return
    }
    const saw = this.sawing
    if (saw) {
      // Every stroke takes the blade a little deeper; thick wood takes many.
      const dx = ev.clientX - saw.x; const dy = ev.clientY - saw.y
      const dist = Math.hypot(dx, dy)
      if (dist < 2) { return }
      saw.x = ev.clientX; saw.y = ev.clientY
      saw.progress += dist / (260 + saw.hover.radius * 22000)
      this.kit.saw(dist / 26, saw.hover.point)
      // The blade works its way through as the cut deepens.
      ;(this.kit as unknown as { bite: number }).bite = Math.min(1, saw.progress)
      this.kit.place(saw.hover.point, saw.hover.spec.dirToWorld(saw.hover.node.dir.clone()), this.camera, saw.hover.radius)
      const dir = Math.sign(dx || dy)
      if ((dir !== saw.dir && dist > 3) || this.clock - saw.sound > 0.16) {
        saw.dir = dir; saw.sound = this.clock
        this.audio.rasp(dir > 0, clamp(saw.hover.radius / 0.05))
      }
      if (saw.progress >= 1) {
        this.sawing = null
        // The press that sawed is used up: letting go must not count as a click.
        this.down = null
        ;(this.kit as unknown as { bite: number }).bite = 0
        this.doCut(saw.hover)
      } else {
        this.state.hover = { kind: 'cut', share: saw.hover.spec.leafShare(saw.hover.node), ok: true, saw: saw.progress, look: false }
      }
      return
    }
    const d = this.down
    if (d && d.hover && d.hover.kind === 'cut' && this.state.settings.tool === 'shears' && !this.elsewhere(d.hover.spec)) {
      // Pressing on a shoot and sweeping across others trims each as the
      // blades pass: twigs only, never a branch.
      if (!this.strip && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 10) { this.strip = true }
      if (this.strip) {
        this.updateHover()
        const h = this.hover
        if (h && h.kind === 'cut' && h.radius < 0.0075) { this.doCut(h) }
      }
      return
    }
    if (d && ev.pointerType !== 'mouse' && !d.hover) { return }
    if (ev.buttons && !d?.hover) { return }
    this.updateHover()
  }

  private onDown = (ev: PointerEvent) => {
    this.audio.start()
    this.controls.autoRotate = false
    if (ev.button !== 0) { return }
    this.showing = null
    this.setPointer(ev)
    this.updateHover()
    if (this.askNext) { return }
    this.down = { x: ev.clientX, y: ev.clientY, hover: this.hover }
    this.strip = false
    const h = this.hover
    if (h) {
      this.controls.enabled = false
      this.renderer.domElement.setPointerCapture(ev.pointerId)
    }
    if (h && h.kind === 'piece') {
      const p = h.piece
      const normal = this.camera.getWorldDirection(new Vector3()).negate()
      this.drag = { piece: p, plane: new Plane().setFromNormalAndCoplanarPoint(normal, p.body.pos) }
      p.body.held = true; p.body.wake(); p.body.target.copy(p.body.pos)
      this.renderer.domElement.style.cursor = 'grabbing'
    } else if (h && h.kind === 'turn') {
      this.turn = { spec: h.spec, x: ev.clientX, yaw: h.spec.yaw, moved: false }
    } else if (h && h.kind === 'can') {
      this.can.hold(true)
      this.can.moveTo(this.can.centre.x, this.can.centre.z)
      this.renderer.domElement.style.cursor = 'grabbing'
    } else if (h && h.kind === 'cut' && this.state.settings.tool === 'saw' && !this.elsewhere(h.spec)) {
      this.sawing = { hover: h, progress: 0, x: ev.clientX, y: ev.clientY, dir: 0, sound: -1 }
    } else if (h && h.kind === 'cut' && this.state.settings.tool === 'wire' && !this.elsewhere(h.spec)) {
      const normal = this.camera.getWorldDirection(new Vector3()).negate()
      this.bending = { spec: h.spec, node: h.node, grab: h.point.clone(), plane: new Plane().setFromNormalAndCoplanarPoint(normal, h.point), total: 0, drawn: 0 }
    } else if (!h && this.state.walk) {
      // On foot, dragging on nothing turns the head.
      this.looking = { x: ev.clientX, y: ev.clientY }
      this.renderer.domElement.setPointerCapture(ev.pointerId)
    }
  }

  private onUp = (ev: PointerEvent) => {
    const d = this.down
    this.down = null
    this.controls.enabled = !this.state.walk
    if (this.askNext && ev.button === 0) {
      this.askNext = false
      this.ask(ev)
      return
    }
    if (this.looking) { this.looking = null; return }
    if (this.bending) {
      const b = this.bending
      this.bending = null
      if (b.total > 0.01) {
        b.spec.rebuild(this.state.settings.guide)
        this.worldDirty = true
        this.audio.click()
        this.log('bent', { deg: Math.round(b.total * 57.3) })
      } else if (b.node.wired) {
        // A click with the cutter on a wired limb takes the wire off; the bend stays.
        b.spec.tree.wire(b.node, false)
        b.spec.rebuild(this.state.settings.guide)
        this.audio.snip(0)
        this.log('wireOff')
      } else {
        this.log('wireHow')
      }
      this.saveSoon()
      this.updateHover()
      return
    }
    if (this.drag) {
      const p = this.drag.piece
      this.drag = null
      p.body.held = false
      this.room.setBasketGlow(false)
      const b = p.body.pos
      if (Math.hypot(b.x - BASKET.x, b.z - BASKET.z) < BASKET.r * 1.5 && b.y < BASKET.h + 0.9) { this.bin(p) }
      this.updateHover()
      return
    }
    if (this.turn) {
      const t = this.turn
      this.turn = null
      if (t.moved) {
        this.worldDirty = true
        this.saveSoon()
      } else {
        // A click on a pot, without turning it: look at that tree and circle it.
        this.setFocus(t.spec.id, true)
      }
      return
    }
    if (this.can.held) {
      this.can.hold(false)
      this.updateHover()
      return
    }
    if (this.sawing) {
      // Let go before the wood is through: the cut is left unfinished.
      if (this.sawing.progress > 0.02) { this.log('sawMore') }
      this.sawing = null
      ;(this.kit as unknown as { bite: number }).bite = 0
      this.updateHover()
      return
    }
    const still = d && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 8
    if (d && d.hover && still && !this.strip) {
      const h = d.hover
      if (h.kind === 'cut') { if (this.elsewhere(h.spec)) { this.setFocus(h.spec.id, true) } else { this.tryCut(h, false) } }
      if (h.kind === 'shelf') { this.moveTree(h.spec.id, 'table') }
      if (h.kind === 'tool') { this.setTool(h.tool) }
      if (h.kind === 'book') { this.state.guide++; this.audio.slide(); this.pushState() }
      if (h.kind === 'wire') { this.toggleWire(h.spec) }
      if (h.kind === 'weed') { this.pullWeed(h.spec, h.index) }
      if (h.kind === 'stone') { this.liftStone(h.spec, h.index) }
      if (h.kind === 'soil') { this.setStone(h.spec, h.x, h.z) }
    }
    this.strip = false
    if (ev.pointerType !== 'mouse') {
      this.hover = null; this.showHover()
    }
  }

  private onLeave = () => {
    this.pointerInside = false
    if (!this.drag && !this.turn && !this.can.held && !this.sawing && !this.bending) { this.hover = null; this.showHover() }
  }

  // Right-click, without dragging, asks what a thing is.
  private onAskDown = (ev: PointerEvent) => { if (ev.button === 2) { this.asking = { x: ev.clientX, y: ev.clientY } } }
  private onAskUp = (ev: PointerEvent) => {
    const a = this.asking
    this.asking = null
    if (ev.button === 2 && a && Math.hypot(ev.clientX - a.x, ev.clientY - a.y) < 6) { this.ask(ev) }
  }

  /** Find what is under the pointer and say what it is called. */
  private ask (ev: PointerEvent) {
    this.setPointer(ev)
    this.caster.setFromCamera(this.pointer, this.camera)
    this.caster.far = 60
    let key: string | null = null
    for (const hit of this.caster.intersectObjects(this.scene.children, true)) {
      const first = hit.object as Mesh
      const mat = (Array.isArray(first.material) ? first.material[0] : first.material) as (Material & { colorWrite?: boolean }) | undefined
      // Shade, shafts of light, dust and the unseen sheet that casts the leaf shadows are not things.
      if (!first.visible || !mat || mat.colorWrite === false || (mat.transparent && !mat.depthWrite) || (first as unknown as { isPoints?: boolean }).isPoints) { continue }
      // Nor is anything hidden, or the tool in the hand, which is always under the pointer.
      let shown = true
      for (let o: Object3D | null = first; o; o = o.parent) { if (!o.visible || o === this.kit.hand || o === this.marker) { shown = false; break } }
      if (!shown) { continue }
      for (let o: Object3D | null = first; o && !key; o = o.parent) {
        if (typeof o.userData.info === 'string') { key = o.userData.info }
      }
      // The nearest thing with a name answers; nameless helpers in front of it are looked through.
      if (key) { break }
    }
    this.state.about = key
    if (key) { this.audio.click() }
    this.pushState()
  }

  /** Put the question away. */
  closeAbout () { this.state.about = null; this.pushState() }

  // ------------------------------------------------------------ on foot

  /** Get up and walk about, or kneel at the table again. */
  setWalk (on: boolean) {
    if (on === this.state.walk) { return }
    this.state.walk = on
    this.controls.enabled = !on
    this.controls.autoRotate = false
    this.camGoal = null
    this.camTree = -1
    if (on) {
      // Stand up where the camera is, facing the way it faces.
      const p = this.camera.position
      const f = this.feet
      f.x = clamp(p.x, -4.3, 4.3); f.z = clamp(p.z, -4.3, 4.3)
      if (!this.clear(f.x, f.z)) { f.x = 0.2; f.z = 2.9 }
      const d = this.camera.getWorldDirection(new Vector3())
      f.yaw = Math.atan2(-d.x, -d.z); f.pitch = clamp(Math.asin(clamp(d.y, -1, 1)), -0.6, 0.4)
      f.fwd = f.side = 0
    } else {
      this.frameAll(false)
    }
    this.pushState()
  }

  /** Which way the walker is being told to go: -1, 0 or 1 on each axis. */
  setMove (fwd: number, side: number) { this.feet.fwd = fwd; this.feet.side = side }

  /** Whether a person can stand at a point on the floor. */
  private clear (x: number, z: number): boolean {
    const m = 0.32
    const g = GROUNDS
    const inRoom = Math.abs(x) < 4.72 && Math.abs(z) < 4.72
    const inDoor = x <= -4.72 && x > -5.3 && z > DOOR.z0 + m && z < DOOR.z1 - m
    const outside = x <= -5.3 && x > g.wallX + m + 0.9 && z > g.z0 && z < g.z1
    if (!inRoom && !inDoor && !outside) { return false }
    for (const b of SOLIDS) { if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) { return false } }
    for (const c of g.solids) { if (Math.hypot(x - c.x, z - c.z) < c.r + m) { return false } }
    return true
  }

  private stepWalk (dt: number) {
    const f = this.feet
    if (f.fwd || f.side) {
      const sp = 2.6 * dt / Math.hypot(f.fwd, f.side)
      const dx = (-Math.sin(f.yaw) * f.fwd + Math.cos(f.yaw) * f.side) * sp
      const dz = (-Math.cos(f.yaw) * f.fwd - Math.sin(f.yaw) * f.side) * sp
      // Slide along whatever is in the way.
      if (this.clear(f.x + dx, f.z)) { f.x += dx }
      if (this.clear(f.x, f.z + dz)) { f.z += dz }
    }
    // The room and the veranda are raised; the garden is a step down.
    const ground = f.x < GROUNDS.stepX ? GROUNDS.y : FLOOR
    f.y += (ground - f.y) * (1 - Math.exp(-dt * 10))
    this.camera.position.set(f.x, f.y + EYE, f.z)
    this.camera.quaternion.setFromEuler(new Euler(f.pitch, f.yaw, 0, 'YXZ'))
  }

  private onVisibility = () => { this.last = performance.now(); if (document.hidden) { saveLocal(this.snapshot()); void this.save() } }
  private onHide = () => { if (this.trees.length) { saveLocal(this.snapshot()); void saveGame(this.snapshot()) } }

  // ------------------------------------------------------------ the tools at work

  /** Cut if the tool can; say why not if it cannot. */
  private tryCut (h: Extract<Hover, { kind: 'cut' }>, direct: boolean) {
    const tool = this.state.settings.tool
    if (tool === 'wire') { return }
    if (tool === 'knife') {
      // The knife does not cut a branch off: it strips it, and the branch becomes deadwood.
      if (!this.reaches(h) || h.node.order === 0) { this.log('jinNo'); this.audio.knock(0.2); return }
      const spec = h.spec
      spec.tree.strip(h.node)
      this.audio.rasp(true, 0.3)
      this.kit.cut()
      spec.rebuild(this.state.settings.guide)
      this.worldDirty = true
      this.log('jin', { species: spec.speciesId })
      this.saveSoon()
      this.pushState()
      return
    }
    if (!this.reaches(h)) { this.log(h.radius > TOOL_REACH.cutter ? 'needSaw' : 'needCutter'); this.audio.knock(0.2); return }
    // The saw is worked by strokes in the room; from the branch view it goes straight through.
    if (tool === 'saw' && !direct) { this.log('sawHow'); return }
    // A branch cutter bites flush: close to a fork it takes the limb off at the collar.
    if (tool === 'cutter' && h.t < 0.4) { h.t = 0 }
    this.doCut(h)
  }

  private doCut (h: Extract<Hover, { kind: 'cut' }>) {
    const spec = h.spec
    const res = spec.tree.cutAt(h.node, h.t)
    if (!res) { return }
    this.audio.snip(clamp((h.radius - 0.004) / 0.03))
    this.kit.cut()
    const piece = this.spawnPiece(spec, res.piece)
    spec.rebuild(this.state.settings.guide)
    spec.cuts++
    this.undos.push({ spec, piece, undo: res.undo })
    if (this.undos.length > 12) { this.undos.shift() }
    this.worldDirty = true
    this.saveSoon()
    this.hover = null
    if (this.pointerInside && !this.strip) { this.updateHover() } else { this.showHover() }
    this.pushState()
  }

  private toggleWire (spec: Specimen) {
    spec.setTied(!spec.tied)
    this.audio.click()
    this.log(spec.tied ? 'wired' : 'unwired', { species: spec.speciesId })
    this.saveSoon()
    this.pushState()
  }

  private pullWeed (spec: Specimen, index: number) {
    spec.setWeeds(spec.weeds.filter((_, i) => i !== index))
    this.audio.pick()
    this.kit.cut()
    this.log('weeded')
    this.saveSoon()
    this.hover = null; this.updateHover()
  }

  private liftStone (spec: Specimen, index: number) {
    spec.setStones(spec.stones.filter((_, i) => i !== index))
    this.audio.pick()
    this.saveSoon()
    this.hover = null; this.updateHover()
  }

  private setStone (spec: Specimen, x: number, z: number) {
    if (spec.stones.length >= 24) { this.log('stonesFull'); return }
    spec.setStones([...spec.stones, { x, z, s: rand(Math.random, 0.02, 0.05), r: rand(Math.random, 0, 6.28), k: Math.floor(Math.random() * 1e6) }])
    this.audio.knock(0.25)
    this.saveSoon()
    this.hover = null; this.updateHover()
  }

  private spawnPiece (spec: Specimen, root: TNode): Piece {
    const nodes = subtree(root)
    const look = spec.look
    // Mass and centre of mass: wood by volume, plus a little for each leaf cluster.
    const com = new Vector3(); let mass = 0; let leafMass = 0
    const mid = new Vector3()
    for (const n of nodes) {
      if (n.parent) {
        const len = n.pos.distanceTo(n.parent.pos)
        const r = (n.radius + n.parent.radius) / 2
        const m = Math.PI * r * r * len
        mid.copy(n.pos).add(n.parent.pos).multiplyScalar(0.5)
        com.addScaledVector(mid, m); mass += m
      }
      if (n.leafy && look.kind !== 'none') { com.addScaledVector(n.pos, 2.5e-6); mass += 2.5e-6; leafMass += 2.5e-6 }
    }
    if (mass <= 0) { com.copy(root.pos); mass = 1e-6 } else { com.multiplyScalar(1 / mass) }

    const wood = buildWood(root, { origin: com, seed: spec.tree.seed, flare: false })
    const group = new Group()
    const wm = new Mesh(wood.geometry, this.assets.bark(spec.speciesId)); const cm = new Mesh(wood.caps, this.assets.capMat)
    wm.castShadow = cm.castShadow = true; wm.receiveShadow = true
    group.add(wm, cm)
    const fol = this.assets.makeFoliage(wood.nodes, look, com, spec.care.health, 1)
    if (fol.mesh) { fol.mesh.frustumCulled = false; group.add(fol.mesh) }
    this.scene.add(group)

    const body = new Body()
    body.pos.copy(spec.toWorld(com.clone()))
    body.quat.setFromAxisAngle(UP, spec.yaw)
    let size = 0.02; let inertia = 0
    const step = Math.max(1, Math.floor(nodes.length / 22))
    nodes.forEach((n, i) => {
      const d = n.pos.distanceTo(com)
      size = Math.max(size, d)
      inertia += d * d
      const end = n.children.length === 0 || n === root
      if (!end && i % step !== 0) { return }
      const soft = n.leafy && look.kind !== 'none'
      body.points.push({ local: n.pos.clone().sub(com), r: Math.max(n.radius, soft ? look.size * 0.13 : 0.003), soft })
    })
    body.radius = size
    body.leafiness = clamp(leafMass / mass * 1.4)
    body.invInertia = 1 / Math.max(2e-4, 0.67 * inertia / nodes.length)
    // A cut branch springs away from the trunk a little as it lets go.
    const out = new Vector3(com.x, 0, com.z)
    if (out.lengthSq() > 1e-6) { out.normalize().applyQuaternion(body.quat) }
    body.vel.copy(out).multiplyScalar(0.22).add(new Vector3(0, 0.12, 0))
    body.ang.set(rand(Math.random, -1.4, 1.4), rand(Math.random, -0.8, 0.8), rand(Math.random, -1.4, 1.4))
    group.position.copy(body.pos)
    group.quaternion.copy(body.quat)
    const piece: Piece = { group, body, wood, foliage: fol.mesh, leafiness: body.leafiness, size, state: 'free', t: 0, from: new Vector3(), lastSound: -1 }
    this.pieces.push(piece)
    return piece
  }

  private bin (p: Piece) {
    if (p.state === 'bin') { return }
    p.state = 'bin'; p.t = 0; p.from.copy(p.body.pos); p.body.held = false
    this.undos = this.undos.filter(u => u.piece !== p)
    this.audio.drop()
  }

  private disposePiece (p: Piece) {
    this.scene.remove(p.group)
    p.wood.geometry.dispose(); p.wood.caps.dispose()
    p.foliage?.dispose()
  }

  // ------------------------------------------------------------ simulation

  /** Add a line to the activity feed. The same thing twice in a row is counted, not repeated. */
  private log (key: string, args?: Record<string, string | number>) {
    const ev = this.state.events
    const last = ev[ev.length - 1]
    if (last && last.key === key && last.day === this.state.day && JSON.stringify(last.args ?? {}) === JSON.stringify(args ?? {})) { last.id = this.nextEvent++ } else { ev.push({ id: this.nextEvent++, day: this.state.day, key, args }) }
    if (ev.length > 40) { ev.splice(0, ev.length - 40) }
    this.pushState()
  }

  private simulate (dt: number) {
    const s = this.state
    const days = dt * s.speed / DAY_SECONDS
    const before = s.day
    this.dayF += days
    s.day = Math.floor(this.dayF)
    const season = seasonOf(s.day)
    if (season !== s.season) { this.applySeason(); this.log('season', { season }) }

    // The can, held or sent: whatever it pours on takes the water up.
    const pouring = this.can.update(dt, this.pots)
    this.audio.setWater(pouring ? pouring.flow : 0)
    if (pouring) {
      const t = this.spec(pouring.id)
      if (t) {
        t.care.moisture = Math.min(1, t.care.moisture + 0.4 * pouring.flow * dt)
        t.care.lastWater = s.day
        this.dirty = true
      }
    }

    // Once for each new day: the schedule, and whatever sprouts in the soil.
    if (s.day !== before) {
      let watered = 0; let fed = 0
      for (let d = before + 1; d <= Math.min(s.day, before + 3); d++) {
        for (const t of this.trees) {
          const did = runSchedule(t.care, s.schedule, d, season)
          if (did.watered) { watered++ }
          if (did.fed) { fed++; t.pot.setCakes(t.care.cakes) }
          if (season !== 'winter' && t.weeds.length < 6 && Math.random() < 0.035) {
            const a = Math.random() * 6.28; const k = 0.3 + Math.random() * 0.5
            const x = Math.cos(a) * t.pot.hx * k; const z = Math.sin(a) * t.pot.hz * k
            if (t.pot.soilAt(x, z) !== null) { t.weeds.push({ x, z, s: 0.1 }) }
          }
          if (t.weeds.length) {
            for (const w of t.weeds) { w.s = Math.min(1, w.s + 0.04) }
            t.pot.setWeeds(t.weeds)
          }
        }
      }
      if (fed) { this.log('schedFed', { n: fed }) }
      if (watered) { this.log('schedWatered', { n: watered }) }
      this.dirty = true
    }

    for (const t of this.trees) {
      const g = stepCare(t.care, t.species, { sun: s.sun, season, fill: t.fill }, days)
      t.pending = Math.min(t.pending + days, 8)
      t.pot.setMoisture(t.care.moisture)
      if (s.day !== before) { t.pot.setCakes(t.care.cakes) }
      if (Math.abs(t.care.health - t.drawnHealth) > 0.05) { t.stale = true }
      if (days > 0) { t.vigour = g }
    }
    // Growth is taken a tree at a time, so a full shelf costs no more per frame than one tree.
    const n = this.trees.length
    if (n) {
      const t = this.trees[this.turnNext++ % n] as Specimen
      if (t.pending >= 1) {
        let k = Math.min(3, Math.floor(t.pending))
        t.pending -= k
        while (k-- > 0) { if (t.tree.growDay(t.vigour)) { t.stale = true } }
      }
    }
    // One mesh at most is rebuilt per frame; the table goes first.
    const stale = this.trees.find(t => t.stale && t.where === 'table' && !t.moving) ?? this.trees.find(t => t.stale && !t.moving)
    if (stale && !this.sawing) {
      stale.rebuild(s.settings.guide)
      if (stale.where === 'table') {
        this.worldDirty = true
        if (this.pointerInside && !this.drag && !this.down) { this.updateHover() }
      }
    }

    // Advice for the tree in focus, most urgent first.
    const f = this.spec(s.focus)
    s.hint = null
    if (f) {
      const c = f.care; const sp = f.species
      const light = lightScore(sp, s.sun)
      const dry = this.trees.filter(t => t !== f && t.care.moisture < 0.18).length
      s.hint = c.moisture < 0.2
        ? { key: 'dry' }
        : c.soggy > 0.45
          ? { key: 'wet' }
          : light < 0.6
            ? { key: s.sun > sp.light ? 'lessLight' : 'moreLight', args: { species: f.speciesId } }
            : c.nutrients > 1.15
              ? { key: 'rich' }
              : c.nutrients < 0.12 && season !== 'winter'
                ? { key: 'hungry' }
                : f.loose
                  ? { key: 'loose' }
                  : dry
                    ? { key: 'othersDry', args: { n: dry } }
                    : f.weeds.length >= 3
                      ? { key: 'weeds' }
                      : season === 'winter'
                        ? { key: 'winter' }
                        : f.fill > 0.96
                          ? { key: 'full' }
                          : null
    }
  }

  private stepPieces (dt: number) {
    const sub = 2
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i] as Piece
      if (p.state === 'free') {
        for (let k = 0; k < sub; k++) {
          p.body.step(dt / sub, this.world, this.clock)
          if (p.body.impact > 0.45 && this.clock - p.lastSound > 0.14) {
            p.lastSound = this.clock
            const a = clamp(p.body.impact / 3.2) * clamp(0.3 + p.size * 2.5)
            if (p.body.impactSoft || p.leafiness > 0.5) { this.audio.rustle(a) } else { this.audio.knock(a) }
          }
        }
        p.group.position.copy(p.body.pos)
        p.group.quaternion.copy(p.body.quat)
        // Anything that lands in the basket is put away.
        const b = p.body.pos
        if (!p.body.held && Math.hypot(b.x - BASKET.x, b.z - BASKET.z) < BASKET.r * 0.9 && b.y < BASKET.h + 0.12 && b.y > -0.05) { this.bin(p) }
      } else {
        p.t += dt
        if (p.t < 0) { continue }
        const dur = p.state === 'sweep' ? 0.75 : 0.4
        const e = clamp(p.t / dur)
        const ease = e * e * (3 - 2 * e)
        p.group.position.set(lerp(p.from.x, BASKET.x, ease), lerp(p.from.y, 0.07, ease) + (p.state === 'sweep' ? Math.sin(e * Math.PI) * 0.45 : 0), lerp(p.from.z, BASKET.z, ease))
        p.group.rotation.y += dt * 3
        p.group.scale.setScalar(1 - 0.92 * Math.pow(ease, 2))
        if (e >= 1) {
          if (p.state === 'sweep') { this.audio.drop() }
          this.disposePiece(p)
          this.pieces.splice(i, 1)
          this.state.tidied++
        }
      }
    }
    this.state.clippings = this.pieces.length
  }

  private pushState () {
    const s = this.state
    const season = s.season
    s.trees = this.trees.map((t): TreeInfo => {
      const use = waterUse(t.species, { sun: s.sun, season, fill: t.fill })
      return {
        id: t.id, species: t.speciesId, style: t.styleId, where: t.where, slot: t.slot,
        moisture: t.care.moisture, nutrients: t.care.nutrients, cakes: t.care.cakes, health: t.care.health, soggy: t.care.soggy,
        fill: t.fill, age: s.day - t.born, cuts: t.cuts, use, dryIn: Math.max(0, (t.care.moisture - DRY_AT) / Math.max(1e-5, use)),
        light: lightScore(t.species, s.sun), loose: t.loose, tied: t.tied, weeds: t.weeds.length, glass: t.glass,
        stamp: `${t.cuts}/${t.tree.nodes.length}/${t.look.texture}/${Math.round(t.care.health * 10)}`
      }
    })
    s.cuts = this.trees.reduce((n, t) => n + t.cuts, 0)
    s.canUndo = this.undos.length > 0
    this.onState({ ...s, events: [...s.events] })
  }

  /** Slide the view along the floor, for the arrow keys. */
  nudge (dx: number, dz: number) {
    const right = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize()
    const fwd = new Vector3(-right.z, 0, right.x)
    const by = right.multiplyScalar(dx).addScaledVector(fwd, -dz)
    this.camGoal = null
    this.controls.autoRotate = false
    this.controls.target.add(by); this.camera.position.add(by)
  }

  /** Ease the camera toward where it has been asked to look, and keep it in the room. */
  private moveCamera (dt: number) {
    if (this.state.walk) { this.stepWalk(dt); return }
    const goal = this.camGoal
    if (goal) {
      const k = 1 - Math.exp(-dt * 3.5)
      this.controls.target.lerp(goal.target, k)
      if (goal.pos) { this.camera.position.lerp(goal.pos, k) }
      if (this.controls.target.distanceToSquared(goal.target) < 1e-5 && (!goal.pos || this.camera.position.distanceToSquared(goal.pos) < 1e-4)) { this.camGoal = null }
    }
    // The point the camera circles may be slid about, but not out of the room.
    const t = this.controls.target
    const cx = clamp(t.x, ROOM.x0, ROOM.x1); const cy = clamp(t.y, ROOM.y0, ROOM.y1); const cz = clamp(t.z, ROOM.z0, ROOM.z1)
    if (cx !== t.x || cy !== t.y || cz !== t.z) {
      this.camera.position.x += cx - t.x; this.camera.position.y += cy - t.y; this.camera.position.z += cz - t.z
      t.set(cx, cy, cz)
    }
    this.controls.update()
    const p = this.camera.position
    p.x = clamp(p.x, -4.5, 4.6); p.z = clamp(p.z, -4.5, 4.6); p.y = clamp(p.y, FLOOR + 0.25, 4.6)
  }

  private frame = (now: number) => {
    if (this.disposed || !this.active) { return }
    this.raf = requestAnimationFrame(this.frame)
    const raw = (now - this.last) / 1000
    // The first frame can report a time a hair before the clock was started.
    const dt = clamp(raw, 0, 0.05)
    this.last = now
    this.clock += dt
    this.frameNo++

    this.simulate(dt)
    let moving = false
    for (const t of this.trees) { if (t.update(dt)) { moving = true } }
    if (this.worldDirty && !moving) { this.rebuildWorld() }
    this.stepPieces(dt)
    this.kit.update(dt)
    if (this.room.update(this.clock, dt)) { this.audio.thock() }
    this.moveCamera(dt)
    const h = this.hover
    if (h && h.kind === 'cut') {
      this.kit.place(h.point, h.spec.dirToWorld(h.node.dir.clone()), this.camera, h.radius)
      this.marker.scale.setScalar(Math.max(h.radius * 1.5, 0.006) * (1 + 0.08 * Math.sin(this.clock * 6)))
    }

    const u = this.assets.uniforms
    u.uTime.value = this.clock
    u.uSunDir.value.copy(this.room.sun.position).sub(this.room.sun.target.position).normalize().transformDirection(this.camera.matrixWorldInverse)

    if (this.envTimer > 0) {
      this.envTimer -= dt
      if (this.envTimer <= 0) { this.refreshEnv() }
    }
    const show = this.showing
    if (show) {
      // Up from the roll to a hand's breadth from the eye, turned over once, and back.
      show.t += dt
      const T = 1.15
      const k = show.t < 0.3 ? show.t / 0.3 : show.t > T - 0.28 ? Math.max(0, (T - show.t) / 0.28) : 1
      const e = k * k * (3 - 2 * k)
      const hand = this.kit.hand
      const fwd = this.camera.getWorldDirection(new Vector3())
      const up = new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
      this.kit.hold(true)
      hand.quaternion.copy(this.camera.quaternion).multiply(new Quaternion().setFromEuler(new Euler(0.3, 0.2 + show.t / T * Math.PI * 0.8, -0.75)))
      // Far enough off that the whole tool is in the picture, and held by its middle, not its tip.
      hand.position.set(0, 0, 0)
      hand.updateMatrixWorld(true)
      const box = this.showBox.setFromObject(hand)
      const mid = box.getCenter(new Vector3())
      const size = box.getSize(new Vector3()).length()
      const dist = Math.max(0.7, size / (2 * Math.tan(this.camera.fov * Math.PI / 360)) / 0.62)
      const at = this.camera.position.clone().addScaledVector(fwd, dist).addScaledVector(up, dist * 0.045).sub(mid)
      hand.position.lerpVectors(show.from, at, e)
      if (show.t >= T) { this.showing = null; this.kit.hold(false); this.showHover() }
    }
    this.thumbs.step()
    this.renderer.shadowMap.needsUpdate = this.frameNo % this.shadowEvery === 0
    this.renderer.render(this.scene, this.camera)

    // If the machine cannot keep up, give ground: resolution first, then shadows.
    if (raw < 0.2 && !this.thumbs.busy) {
      this.slow = this.slow * 0.97 + (raw > 0.024 ? 0.03 : 0)
      if (this.slow > 0.6 && this.clock > 4) {
        this.slow = 0
        if (this.pixelRatio > 1) { this.pixelRatio = Math.max(1, this.pixelRatio - 0.25); this.resize() } else if (this.shadowEvery < 3) { this.shadowEvery++ }
      }
    }

    this.stateTimer += dt
    if (this.stateTimer > 0.25) { this.stateTimer = 0; this.pushState() }
    this.saveTimer += dt
    if (this.dirty && this.saveTimer > 15) { void this.save() }
  }
}
