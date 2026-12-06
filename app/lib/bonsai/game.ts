// The simulator itself: scene, input, the collection of trees, pruning,
// clippings, care and time.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Vector2, Vector3, Color, Ray, Plane,
  PCFShadowMap, ACESFilmicToneMapping, SRGBColorSpace, PMREMGenerator,
  type Material, type WebGLRenderTarget, type InstancedMesh
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { makeRng, rand, clamp, lerp } from './rng'
import { SPECIES, type SpeciesId, type StyleId, type Season } from './species'
import { subtree, type TNode } from './tree'
import { buildWood, type Wood } from './treeMesh'
import { dropTexture } from './textures'
import { buildRoom, tableSpot, FLOOR, TABLE, BASKET, CAN_REST, SHELF, MAX_TABLE, type Room } from './room'
import { Body, type World } from './physics'
import { BonsaiAudio } from './audio'
import { Shears, WateringCan, cutMarker, type PotTarget } from './tools'
import { TreeAssets } from './assets'
import { Specimen, type SpecimenData } from './specimen'
import {
  stepCare, runSchedule, pour, feed, waterUse, lightScore, outlook, newCare, defaultSchedule, seasonOf,
  SEASON_DAYS, YEAR_DAYS, DRY_AT, type Schedule, type Outlook
} from './care'
import { loadGame, saveGame, defaultSettings, type Settings, type SaveData } from './store'

export const MAX_TREES = MAX_TABLE + SHELF.length

export interface TreeInfo {
  id: number
  species: SpeciesId
  style: StyleId
  where: 'table' | 'shelf'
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
}

export interface Message { key: string, args?: Record<string, string | number> }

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
  /** Something that just happened, shown briefly. */
  note: Message | null
  /** What the pointer is over. */
  hover: { kind: 'cut', share: number } | { kind: 'shelf' | 'turn' | 'can' | 'piece' } | null
  canUndo: boolean
  schedule: Schedule
  settings: Settings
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

const DAY_SECONDS = 12
const UP = new Vector3(0, 1, 0)
const STARTERS: Array<[SpeciesId, StyleId | 'random']> = [['pine', 'moyogi'], ['maple', 'random'], ['juniper', 'random']]

export class BonsaiGame {
  readonly state: GameState
  readonly audio = new BonsaiAudio()
  private container: HTMLElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera: PerspectiveCamera
  private controls: OrbitControls
  private assets = new TreeAssets()
  private room: Room
  private trees: Specimen[] = []
  private nextId = 1
  private dayF = 0
  private pieces: Piece[] = []
  private undos: Array<{ spec: Specimen, piece: Piece, undo: () => boolean }> = []
  private world: World = { floor: FLOOR, boxes: [], pots: [], limbs: [] }
  private worldDirty = true
  private shears = new Shears()
  private marker = cutMarker()
  private can: WateringCan
  private pots: PotTarget[] = []
  private hover: Hover | null = null
  private drag: { piece: Piece, plane: Plane } | null = null
  private turn: { spec: Specimen, x: number, yaw: number } | null = null
  private strip = false
  private pointer = new Vector2(-9, -9)
  private pointerInside = false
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
  private noteUntil = 0
  private camGoal: { target: Vector3, pos: Vector3 | null } | null = null
  private onState: (s: GameState) => void
  private pmrem: PMREMGenerator
  private env: WebGLRenderTarget | null = null
  private envTimer = 0
  private slow = 0
  private pixelRatio = 1
  private shadowEvery = 1
  private disposed = false

  constructor (container: HTMLElement, onState: (s: GameState) => void) {
    this.container = container
    this.onState = onState
    this.state = {
      day: 0, season: 'spring', sun: 0.75, speed: 1, music: false, focus: -1, trees: [], onTable: 0, cuts: 0, tidied: 0, clippings: 0,
      hint: null, note: null, hover: null, canUndo: false, schedule: defaultSchedule(), settings: defaultSettings()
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
    this.controls = new OrbitControls(this.camera, renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.enablePan = false
    this.controls.minDistance = 1.1
    this.controls.maxDistance = 6.6
    this.controls.minPolarAngle = 0.12 * Math.PI
    this.controls.maxPolarAngle = 0.54 * Math.PI
    this.controls.rotateSpeed = 0.6
    this.controls.zoomSpeed = 0.7
    this.controls.autoRotate = true
    this.controls.autoRotateSpeed = 0.3
    this.controls.target.set(0, 0.7, 0)
    this.controls.addEventListener('start', this.onOrbit)

    this.room = buildRoom(7, this.assets.uniforms)
    this.can = new WateringCan(CAN_REST, dropTexture())
    this.scene.add(this.room.group, this.shears.group, this.marker, this.can.group, this.can.spray)

    const el = renderer.domElement
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerdown', this.onDown, { capture: true })
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('pointerleave', this.onLeave)
    document.addEventListener('visibilitychange', this.onVisibility)
    window.addEventListener('pagehide', this.onHide)

    this.setSun(this.state.sun)
    this.restore(loadGame())
    this.resize()
    this.frameAll(false)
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
    }
    if (!this.trees.length) {
      STARTERS.forEach(([species, style], i) => {
        this.adopt(this.fresh(species, style, i === 0 ? 'table' : 'shelf', i === 0 ? 0 : i - 1))
      })
    }
    this.applySettings()
    this.layout(false)
    if (!this.spec(s.focus)) { s.focus = (this.table()[0] ?? this.trees[0])?.id ?? -1 }
    this.pushState()
  }

  private fresh (species: SpeciesId, style: StyleId | 'random', where: 'table' | 'shelf', slot: number): SpecimenData {
    const seed = Math.floor(Math.random() * 1e9)
    if (style === 'random') {
      const r = makeRng(seed ^ 0x9e3779b9)
      const w = SPECIES[species].styles
      const ids = Object.keys(w) as StyleId[]
      let total = 0
      for (const id of ids) { total += w[id] as number }
      let roll = r() * total
      style = ids[0] as StyleId
      for (const id of ids) { roll -= w[id] as number; if (roll <= 0) { style = id; break } }
    }
    const care = newCare()
    care.lastWater = care.lastFeed = this.state.day
    return { id: this.nextId++, species, style, seed, yaw: 0, where, slot, care, cuts: 0, born: this.state.day }
  }

  private adopt (d: SpecimenData): Specimen {
    const spec = new Specimen(this.assets, d, this.state.season, this.room.blob)
    this.trees.push(spec)
    this.scene.add(spec.group)
    return spec
  }

  private spec (id: number) { return this.trees.find(t => t.id === id) }
  private table () { return this.trees.filter(t => t.where === 'table').sort((a, b) => a.slot - b.slot) }

  /** Put every tree where it belongs. */
  private layout (animate: boolean) {
    const table = this.table()
    table.forEach((t, i) => { t.slot = i; t.place(tableSpot(i, table.length), animate) })
    for (const t of this.trees) {
      if (t.where === 'shelf') { t.place(SHELF[t.slot] as Vector3, animate) }
    }
    this.state.onTable = table.length
    this.worldDirty = true
    this.dirty = true
  }

  private freeShelf (): number {
    for (let i = 0; i < SHELF.length; i++) {
      if (!this.trees.some(t => t.where === 'shelf' && t.slot === i)) { return i }
    }
    return -1
  }

  /** Grow a new tree. It goes on the table if there is room, otherwise on the shelf. */
  addTree (opts: { species?: SpeciesId, style?: StyleId | 'random', seed?: number }): boolean {
    if (this.trees.length >= MAX_TREES) { this.note('full'); return false }
    const onTable = this.table().length < MAX_TABLE
    const d = this.fresh(opts.species ?? 'pine', opts.style ?? 'random', onTable ? 'table' : 'shelf', onTable ? 99 : this.freeShelf())
    if (opts.seed !== undefined) { d.seed = opts.seed }
    const spec = this.adopt(d)
    // It arrives from the alcove side, carried in.
    spec.group.position.set(-3.5, 0.2, -3.2)
    this.layout(true)
    this.audio.slide()
    this.state.focus = spec.id
    this.frameAll(true)
    if (!onTable) { this.note('toShelf') }
    this.pushState()
    return true
  }

  removeTree (id: number) {
    const spec = this.spec(id)
    if (!spec) { return }
    this.trees = this.trees.filter(t => t !== spec)
    this.undos = this.undos.filter(u => u.spec !== spec)
    if (this.hover && 'spec' in this.hover && this.hover.spec === spec) { this.hover = null; this.showHover() }
    spec.dispose()
    this.layout(true)
    if (this.state.focus === id) { this.state.focus = (this.table()[0] ?? this.trees[0])?.id ?? -1 }
    this.frameAll(true)
    this.pushState()
  }

  /** Carry a tree between the shelf and the table. */
  moveTree (id: number, to: 'table' | 'shelf') {
    const spec = this.spec(id)
    if (!spec || spec.where === to) { return }
    if (to === 'shelf') {
      const slot = this.freeShelf()
      if (slot < 0) { this.note('shelfFull'); return }
      spec.where = 'shelf'; spec.slot = slot
      if (this.state.focus === id) { this.state.focus = this.table()[0]?.id ?? id }
    } else {
      const table = this.table()
      if (table.length >= MAX_TABLE) {
        // The table is full: the tree being worked on changes places with it.
        const out = this.spec(this.state.focus)?.where === 'table' ? this.spec(this.state.focus) as Specimen : table[table.length - 1] as Specimen
        out.where = 'shelf'; const s = spec.slot; spec.slot = out.slot; out.slot = s
      } else {
        spec.slot = 99
      }
      spec.where = 'table'
      this.state.focus = id
    }
    spec.stale = true
    this.audio.start(); this.audio.slide()
    this.layout(true)
    this.frameAll(true)
    this.pushState()
  }

  /** Make a tree the one the meters describe; optionally turn the camera to it. */
  setFocus (id: number, look: boolean) {
    const spec = this.spec(id)
    if (!spec) { return }
    this.state.focus = id
    if (look) {
      this.controls.autoRotate = false
      const target = spec.mid(new Vector3())
      if (spec.where === 'shelf') {
        this.camGoal = { target, pos: new Vector3(target.x - 0.9, target.y + 0.9, target.z + 3.6) }
      } else {
        const off = this.camera.position.clone().sub(this.controls.target).setLength(2.9)
        this.camGoal = { target, pos: target.clone().add(off) }
      }
    }
    this.pushState()
  }

  /** Stand back far enough to see everything on the table. */
  frameAll (animate: boolean) {
    const table = this.table()
    const n = Math.max(1, table.length)
    let y = 0.7
    if (table.length) {
      y = 0
      for (const t of table) { y += t.pot.soilY + t.centre.y }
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

  /** Turn to look at the shelf. */
  viewShelf () {
    this.controls.autoRotate = false
    const target = new Vector3(2.6, 0.75, -3.7)
    this.camGoal = { target, pos: new Vector3(1.2, 1.9, 2.4) }
  }

  rotate (id: number, by: number) {
    const spec = this.spec(id)
    if (!spec) { return }
    spec.setYaw(spec.yaw + by)
    this.worldDirty = true; this.dirty = true
  }

  // ------------------------------------------------------------ public controls

  setSun (v: number) {
    this.state.sun = clamp(v)
    this.room.setSun(this.state.sun)
    this.assets.uniforms.uSun.value = lerp(0, 1, this.state.sun)
    // The room has changed: photograph it again for the reflections, shortly.
    this.envTimer = 0.35
    this.dirty = true
  }

  setSpeed (v: number) { this.state.speed = Math.max(0, v); this.dirty = true }

  setSchedule (s: Partial<Schedule>) {
    Object.assign(this.state.schedule, s)
    this.state.schedule.waterEvery = clamp(Math.round(this.state.schedule.waterEvery), 1, 60)
    this.state.schedule.feedEvery = clamp(Math.round(this.state.schedule.feedEvery), 5, 120)
    this.dirty = true
    this.pushState()
  }

  setSettings (s: Partial<Settings>) {
    Object.assign(this.state.settings, s)
    this.applySettings()
    this.dirty = true
    this.pushState()
  }

  private applySettings () {
    const st = this.state.settings
    this.audio.setWaterSound(st.waterSound)
    this.can.shown = st.showCan
    for (const t of this.trees) { t.stale = true }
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
    this.note('watered', { n: this.trees.length })
    this.dirty = true
  }

  feed (id?: number) {
    const spec = this.spec(id ?? this.state.focus)
    if (!spec) { return }
    this.audio.start(); this.audio.pat()
    feed(spec.care, this.state.day)
    spec.pot.setCakes(spec.care.cakes)
    this.dirty = true
    this.pushState()
  }

  feedAll () {
    this.audio.start(); this.audio.pat()
    for (const t of this.trees) { feed(t.care, this.state.day); t.pot.setCakes(t.care.cakes) }
    this.note('fed', { n: this.trees.length })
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
      this.worldDirty = true; this.dirty = true
      this.audio.click()
    } else {
      this.note('tooLate')
    }
    this.pushState()
  }

  /** What a year under the current schedule holds for each tree. */
  outlooks (): Record<number, Outlook> {
    const out: Record<number, Outlook> = {}
    for (const t of this.trees) { out[t.id] = outlook(t.care, t.species, this.state.sun, t.fill, this.state.schedule, this.state.day) }
    return out
  }

  /** The current view as a PNG, without the tools. */
  photo (): string {
    const tools = [this.shears.group.visible, this.marker.visible]
    this.shears.group.visible = false; this.marker.visible = false
    for (const t of this.trees) { t.highlight(null) }
    this.renderer.render(this.scene, this.camera)
    const url = this.renderer.domElement.toDataURL('image/png')
    this.shears.group.visible = tools[0] as boolean; this.marker.visible = tools[1] as boolean
    return url
  }

  setActive (on: boolean) {
    if (on === this.active) { return }
    this.active = on
    if (on && !this.disposed) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame) }
    if (!on) { this.audio.setWater(0); this.save() }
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
    this.camera.updateProjectionMatrix()
  }

  save () {
    if (this.disposed || !this.trees.length) { return }
    const s = this.state
    saveGame({
      v: 1, day: this.dayF, sun: s.sun, speed: s.speed, focus: s.focus, nextId: this.nextId, tidied: s.tidied,
      schedule: s.schedule, settings: s.settings, trees: this.trees.map(t => t.data())
    })
    this.dirty = false
    this.saveTimer = 0
  }

  dispose () {
    this.save()
    this.disposed = true
    cancelAnimationFrame(this.raf)
    const el = this.renderer.domElement
    el.removeEventListener('pointermove', this.onMove)
    el.removeEventListener('pointerdown', this.onDown, { capture: true })
    el.removeEventListener('pointerup', this.onUp)
    el.removeEventListener('pointercancel', this.onUp)
    el.removeEventListener('pointerleave', this.onLeave)
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('pagehide', this.onHide)
    for (const p of this.pieces) { this.disposePiece(p) }
    for (const t of this.trees) { t.dispose() }
    this.controls.removeEventListener('start', this.onOrbit)
    this.controls.dispose()
    this.audio.dispose()
    this.room.dispose()
    this.assets.dispose()
    this.shears.dispose(); this.can.dispose()
    this.marker.geometry.dispose(); (this.marker.material as Material).dispose()
    this.env?.dispose()
    this.pmrem.dispose()
    this.renderer.dispose()
    el.remove()
  }

  /** Hooks for automated checks. */
  debug = {
    tree: () => this.spec(this.state.focus)?.tree,
    spec: (id?: number) => this.spec(id ?? this.state.focus),
    trees: () => this.trees,
    pieces: () => this.pieces.length,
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
    project: (n: TNode, id?: number) => this.toScreen((this.spec(id ?? this.state.focus) as Specimen).toWorld(n.pos.clone())),
    screen: (x: number, y: number, z: number) => this.toScreen(new Vector3(x, y, z)),
    can: () => this.toScreen(this.can.centre.clone())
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
      w.pots.push({ x: p.x, z: p.z, r: t.pot.radius, top: t.pot.rimY - 0.02 })
      t.limbs(w.limbs)
      this.pots.push({ id: t.id, x: p.x, z: p.z, r: t.pot.radius, rim: t.pot.rimY, soil: t.pot.soilY })
    }
  }

  private applySeason () {
    const s = this.state
    s.season = seasonOf(s.day)
    for (const t of this.trees) { t.setSeason(s.season) }
  }

  /** Photograph the room from the table, to light and reflect in everything on it. */
  private refreshEnv () {
    const hidden = [this.shears.group, this.marker, this.can.group, this.can.spray, ...this.trees.map(t => t.group), ...this.pieces.map(p => p.group)]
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

    // Branches of the trees on the table: nearest approach of the ray to each
    // segment, with a little slack so thin twigs are not fiddly to hit.
    const lo = new Vector3(); const ld = new Vector3(); const u = new Vector3(); const w0 = new Vector3(); const c = new Vector3()
    for (const spec of this.trees) {
      if (spec.where !== 'table' || spec.moving) { continue }
      if (this.hitSphere(spec.mid(c), spec.radius + 0.05) < 0) { continue }
      spec.toLocalRay(O, D, lo, ld)
      for (const n of spec.wood.nodes) {
        const par = n.parent
        if (!par || !par.parent) { continue }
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
          best = { kind: 'cut', spec, node: n, t, radius, point: spec.toWorld(new Vector3(par.pos.x + u.x * t, par.pos.y + u.y * t, par.pos.z + u.z * t)) }
        }
      }
    }

    if (!best) {
      // The can, a pot to turn, or a tree on the shelf.
      let near = Infinity
      if (this.can.idle && this.state.settings.showCan) {
        const s = this.hitSphere(this.can.centre, 0.17)
        if (s > 0) { near = s; best = { kind: 'can' } }
      }
      for (const spec of this.trees) {
        if (spec.moving) { continue }
        if (spec.where === 'table') {
          const s = this.hitPot(spec)
          if (s > 0 && s < near) { near = s; best = { kind: 'turn', spec } }
        } else {
          const s = this.hitSphere(spec.mid(c), spec.radius * 0.75)
          if (s > 0 && s < near) { near = s; best = { kind: 'shelf', spec } }
        }
      }
    }
    this.hover = best
    this.showHover()
  }

  /** Distance along the ray to the side of a pot, or -1. */
  private hitPot (spec: Specimen): number {
    const O = this.ray.origin; const D = this.ray.direction
    const p = spec.group.position
    const ox = O.x - p.x; const oz = O.z - p.z
    const a = D.x * D.x + D.z * D.z
    const b = 2 * (ox * D.x + oz * D.z)
    const c = ox * ox + oz * oz - spec.pot.radius * spec.pot.radius
    const disc = b * b - 4 * a * c
    if (disc < 0 || a < 1e-9) { return -1 }
    const s = (-b - Math.sqrt(disc)) / (2 * a)
    const y = O.y + D.y * s
    return s > 0 && y > p.y + spec.pot.standTop - 0.01 && y < p.y + spec.pot.rimY + 0.01 ? s : -1
  }

  private showHover () {
    const h = this.hover
    const el = this.renderer.domElement
    for (const t of this.trees) { t.highlight(h && h.kind === 'cut' && h.spec === t ? h.node : null) }
    if (h && h.kind === 'cut') {
      this.shears.group.visible = true
      this.shears.place(h.point, h.spec.dirToWorld(h.node.dir.clone()), this.camera, h.radius)
      this.marker.visible = true
      this.marker.position.copy(h.point)
      this.marker.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), h.spec.dirToWorld(h.node.dir.clone()))
      this.marker.scale.setScalar(Math.max(h.radius * 1.5, 0.006))
      el.style.cursor = 'none'
    } else {
      this.shears.group.visible = false
      this.marker.visible = false
      el.style.cursor = !h ? 'default' : h.kind === 'turn' ? 'ew-resize' : h.kind === 'shelf' ? 'pointer' : 'grab'
    }
    // Tell the interface what is under the pointer.
    const prev = this.state.hover
    const next: GameState['hover'] = !h ? null : h.kind === 'cut' ? { kind: 'cut', share: h.spec.leafShare(h.node) } : { kind: h.kind }
    const same = prev?.kind === next?.kind && (prev?.kind !== 'cut' || next?.kind !== 'cut' || Math.abs(prev.share - next.share) < 0.005)
    if (h && (h.kind === 'cut' || h.kind === 'turn') && h.spec.id !== this.state.focus) { this.state.focus = h.spec.id; this.state.hover = next; this.pushState(); return }
    if (!same) { this.state.hover = next; this.pushState() }
  }

  private setPointer (ev: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
  }

  private onOrbit = () => { this.camGoal = null }

  private onMove = (ev: PointerEvent) => {
    this.pointerInside = true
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
      this.turn.spec.setYaw(this.turn.yaw + (ev.clientX - this.turn.x) * 0.012)
      return
    }
    if (this.can.held) {
      this.setRay()
      const hit = this.ray.intersectPlane(new Plane(UP, -0.62), new Vector3())
      if (hit) { this.can.moveTo(clamp(hit.x, -3, 3), clamp(hit.z, -1.9, 1.7)) }
      return
    }
    const d = this.down
    if (d && d.hover && d.hover.kind === 'cut') {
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
    this.setPointer(ev)
    this.updateHover()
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
      this.turn = { spec: h.spec, x: ev.clientX, yaw: h.spec.yaw }
    } else if (h && h.kind === 'can') {
      this.can.hold(true)
      this.can.moveTo(this.can.centre.x, this.can.centre.z)
      this.renderer.domElement.style.cursor = 'grabbing'
    }
  }

  private onUp = (ev: PointerEvent) => {
    const d = this.down
    this.down = null
    this.controls.enabled = true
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
      this.turn = null
      this.worldDirty = true; this.dirty = true
      return
    }
    if (this.can.held) {
      this.can.hold(false)
      this.updateHover()
      return
    }
    const still = d && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 8
    if (d && d.hover && still && !this.strip) {
      if (d.hover.kind === 'cut') { this.doCut(d.hover) }
      if (d.hover.kind === 'shelf') { this.moveTree(d.hover.spec.id, 'table') }
    }
    this.strip = false
    if (ev.pointerType !== 'mouse') {
      this.hover = null; this.showHover()
    }
  }

  private onLeave = () => {
    this.pointerInside = false
    if (!this.drag && !this.turn && !this.can.held) { this.hover = null; this.showHover() }
  }

  private onVisibility = () => { this.last = performance.now(); if (document.hidden) { this.save() } }
  private onHide = () => { this.save() }

  // ------------------------------------------------------------ cutting

  private doCut (h: Extract<Hover, { kind: 'cut' }>) {
    const spec = h.spec
    const res = spec.tree.cutAt(h.node, h.t)
    if (!res) { return }
    this.audio.snip(clamp((h.radius - 0.004) / 0.03))
    this.shears.cut()
    const piece = this.spawnPiece(spec, res.piece)
    spec.rebuild(this.state.settings.guide)
    spec.cuts++
    this.undos.push({ spec, piece, undo: res.undo })
    if (this.undos.length > 12) { this.undos.shift() }
    this.worldDirty = true; this.dirty = true
    this.hover = null
    if (this.pointerInside && !this.strip) { this.updateHover() } else { this.showHover() }
    this.pushState()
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
      body.points.push({ local: n.pos.clone().sub(com), r: Math.max(n.radius, soft ? look.size * 0.32 : 0.003), soft })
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

  private note (key: string, args?: Record<string, string | number>) {
    this.state.note = { key, args }
    this.noteUntil = this.clock + 4.5
    this.pushState()
  }

  private simulate (dt: number) {
    const s = this.state
    const days = dt * s.speed / DAY_SECONDS
    const before = s.day
    this.dayF += days
    s.day = Math.floor(this.dayF)
    const season = seasonOf(s.day)
    if (season !== s.season) { this.applySeason() }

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

    // The schedule runs once for each new day.
    if (s.day !== before) {
      let watered = 0; let fed = 0
      for (let d = before + 1; d <= Math.min(s.day, before + 3); d++) {
        for (const t of this.trees) {
          const did = runSchedule(t.care, s.schedule, d, season)
          if (did.watered) { watered++ }
          if (did.fed) { fed++; t.pot.setCakes(t.care.cakes) }
        }
      }
      if (fed) { this.note('schedFed', { n: fed }) } else if (watered) { this.note('schedWatered', { n: watered }) }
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
    if (stale) {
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
      const dryShelf = this.trees.filter(t => t !== f && t.care.moisture < 0.18).length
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
                : dryShelf
                  ? { key: 'othersDry', args: { n: dryShelf } }
                  : season === 'winter'
                    ? { key: 'winter' }
                    : f.fill > 0.96
                      ? { key: 'full' }
                      : null
    }
    if (s.note && this.clock > this.noteUntil) { s.note = null }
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
        id: t.id, species: t.speciesId, style: t.styleId, where: t.where,
        moisture: t.care.moisture, nutrients: t.care.nutrients, cakes: t.care.cakes, health: t.care.health, soggy: t.care.soggy,
        fill: t.fill, age: s.day - t.born, cuts: t.cuts, use, dryIn: Math.max(0, (t.care.moisture - DRY_AT) / Math.max(1e-5, use)),
        light: lightScore(t.species, s.sun)
      }
    })
    s.cuts = this.trees.reduce((n, t) => n + t.cuts, 0)
    s.canUndo = this.undos.length > 0
    this.onState({ ...s })
  }

  /** Ease the camera toward where it has been asked to look. */
  private moveCamera (dt: number) {
    const goal = this.camGoal
    if (goal) {
      const k = 1 - Math.exp(-dt * 3.5)
      this.controls.target.lerp(goal.target, k)
      if (goal.pos) { this.camera.position.lerp(goal.pos, k) }
      if (this.controls.target.distanceToSquared(goal.target) < 1e-5 && (!goal.pos || this.camera.position.distanceToSquared(goal.pos) < 1e-4)) { this.camGoal = null }
    }
    this.controls.update()
    // Stay inside the walls.
    const p = this.camera.position
    p.x = clamp(p.x, -4.5, 4.6); p.z = clamp(p.z, -4.5, 4.6); p.y = clamp(p.y, FLOOR + 0.25, 4.6)
  }

  private frame = (now: number) => {
    if (this.disposed || !this.active) { return }
    this.raf = requestAnimationFrame(this.frame)
    const raw = (now - this.last) / 1000
    const dt = Math.min(0.05, raw)
    this.last = now
    this.clock += dt
    this.frameNo++

    this.simulate(dt)
    let moving = false
    for (const t of this.trees) { if (t.update(dt)) { moving = true } }
    if (this.worldDirty && !moving) { this.rebuildWorld() }
    this.stepPieces(dt)
    this.shears.update(dt)
    this.room.update(this.clock, dt)
    this.moveCamera(dt)
    const h = this.hover
    if (h && h.kind === 'cut') {
      this.shears.place(h.point, h.spec.dirToWorld(h.node.dir.clone()), this.camera, h.radius)
      this.marker.scale.setScalar(Math.max(h.radius * 1.5, 0.006) * (1 + 0.08 * Math.sin(this.clock * 6)))
    }

    const u = this.assets.uniforms
    u.uTime.value = this.clock
    u.uSunDir.value.copy(this.room.sun.position).sub(this.room.sun.target.position).normalize().transformDirection(this.camera.matrixWorldInverse)

    if (this.envTimer > 0) {
      this.envTimer -= dt
      if (this.envTimer <= 0) { this.refreshEnv() }
    }
    this.renderer.shadowMap.needsUpdate = this.frameNo % this.shadowEvery === 0
    this.renderer.render(this.scene, this.camera)

    // If the machine cannot keep up, give ground: resolution first, then shadows.
    if (raw < 0.2) {
      this.slow = this.slow * 0.97 + (raw > 0.024 ? 0.03 : 0)
      if (this.slow > 0.6 && this.clock > 4) {
        this.slow = 0
        if (this.pixelRatio > 1) { this.pixelRatio = Math.max(1, this.pixelRatio - 0.25); this.resize() } else if (this.shadowEvery < 3) { this.shadowEvery++ }
      }
    }

    this.stateTimer += dt
    if (this.stateTimer > 0.25) { this.stateTimer = 0; this.pushState() }
    this.saveTimer += dt
    if (this.dirty && this.saveTimer > 15) { this.save() }
  }
}
