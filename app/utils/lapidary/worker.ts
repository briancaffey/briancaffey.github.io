// Lapidary: the web worker. Setting thousands of stones takes a few seconds, so it happens
// here and the page stays responsive. The result comes back as typed arrays ready for the
// graphics card, followed a moment later by the report from checking the fit.

import { baseOutline, clipSolid, cutStone, looseCell, looseStone, packStones, setStones, verifySetting } from './engine'
import type { CutResult, Face, Packed, SetOptions, Setting, SettingReport } from './engine'
import { earthSurface } from './earth'
import type { EarthData, EarthOptions } from './earth'
import { figureSurface } from './figure'
import type { FigureMesh, FigureOptions } from './figure'
import { CUTS, CUT_INDEX, SPECIES, SPECIES_INDEX, mulberry32 } from './stones'
import type { StoneRecipe } from './stones'

export type Job =
  | { id: number, kind: 'earth-data', data: EarthData }
  | { id: number, kind: 'figure-data', key: string, mesh: FigureMesh }
  | { id: number, kind: 'globe', set: SetOptions, earth: EarthOptions, maxRows: number }
  | { id: number, kind: 'figure', key: string, set: SetOptions, figure: FigureOptions, maxRows: number }
  | { id: number, kind: 'stone', recipe: StoneRecipe }

export type Reply =
  | { id: number, kind: 'progress', done: number, label: string }
  | { id: number, kind: 'packed', packed: Packed, ms: number, info: StoneInfo | null }
  | { id: number, kind: 'report', report: SettingReport }
  | { id: number, kind: 'error', message: string }

// What the stone picker shows about the stone it just cut.
export interface StoneInfo { species: string, cut: string, facets: number, ratio: number, lift: number }

let earth: EarthData | null = null
const figures = new Map<string, FigureMesh>()

export function cutLooseStone (recipe: StoneRecipe): { setting: Setting, info: StoneInfo } | null {
  const cutIndex = CUT_INDEX[recipe.cut] ?? 0
  const cut = CUTS[cutIndex]!
  const speciesIndex = SPECIES_INDEX[recipe.species] ?? 0
  const spec = SPECIES[speciesIndex]!
  const rng = mulberry32(recipe.seed * 31 + 7)
  for (let attempt = 0; attempt < 6; attempt++) {
    const own = cut.outline === 'cell'
    const { solid, planes } = looseCell(own ? 5 + Math.floor(rng() * 4) : 28, own ? recipe.aspect : 1, rng, own)
    const result = cutStone(solid, planes, {
      cut,
      // A loose stone carries most of its depth below the girdle, so its crown is lower.
      height: (recipe.pavilion > 0 ? 0.5 : 0.8) * recipe.height,
      table: recipe.table,
      irregularity: recipe.irregularity,
      fill: 0,
      facets: recipe.facets,
      aspect: recipe.aspect,
      maxTall: 3.4
    }, rng, 1e-7)
    if (!result) { continue }
    const depth = recipe.pavilion > 0 ? addPavilion(result, recipe.pavilion) : 0
    const stone = looseStone(result, speciesIndex, cutIndex, recipe.color || spec.color)
    stone.loose = depth > 0
    return {
      setting: { options: {} as SetOptions, stones: [stone], scale: result.inradius, maxPlanes: stone.planes.length / 4 },
      info: { species: spec.name, cut: cut.name, facets: stone.planes.length / 4, ratio: (result.height + depth) / (2 * result.inradius), lift: depth }
    }
  }
  return null
}

// Give a flat-backed stone the pointed underside of a loose one: below every edge of the
// girdle, a facet sloping in to the culet. Rebuilds the solid from all of its planes.
function addPavilion (result: CutResult, amount: number): number {
  const eps = 1e-7
  const o = baseOutline(result.solid, eps)
  if (!o) { return 0 }
  // 40.75 degrees is the classic pavilion angle; the culet is a small flat, not a point.
  const depth = o.inradius * 0.862 * amount
  const floor = depth * 0.96
  const B = 4
  let solid: Face[] = [
    { plane: 0, pts: [-B, -B, -floor, -B, B, -floor, B, B, -floor, B, -B, -floor] },
    { plane: -1, pts: [-B, -B, B, B, -B, B, B, B, B, -B, B, B] },
    { plane: -1, pts: [-B, -B, -floor, B, -B, -floor, B, -B, B, -B, -B, B] },
    { plane: -1, pts: [B, -B, -floor, B, B, -floor, B, B, B, B, -B, B] },
    { plane: -1, pts: [B, B, -floor, -B, B, -floor, -B, B, B, B, B, B] },
    { plane: -1, pts: [-B, B, -floor, -B, -B, -floor, -B, -B, B, -B, B, B] }
  ]
  const planes = result.planes
  planes[0] = [0, 0, -1, floor]
  for (let k = 1; k < planes.length; k++) {
    const pl = planes[k]!
    solid = clipSolid(solid, pl[0]!, pl[1]!, pl[2]!, pl[3]!, k, eps)
  }
  for (const e of o.edges) {
    const l = Math.hypot(depth, e.dist)
    const pl = [e.mx * depth / l, e.my * depth / l, -e.dist / l, 0]
    pl[3] = pl[0]! * e.px + pl[1]! * e.py
    planes.push(pl)
    solid = clipSolid(solid, pl[0]!, pl[1]!, pl[2]!, pl[3]!, planes.length - 1, eps)
  }
  result.solid = solid
  return floor
}

function transfer (p: Packed): Transferable[] {
  return [p.position.buffer, p.ref.buffer, p.index.buffer, p.table.buffer, p.species.buffer]
}

function run (job: Job, post: (reply: Reply, transfer?: Transferable[]) => void) {
  if (job.kind === 'earth-data') { earth = job.data; return }
  if (job.kind === 'figure-data') { figures.set(job.key, job.mesh); return }
  const started = performance.now()
  const progress = (done: number, label: string) => post({ id: job.id, kind: 'progress', done, label })
  if (job.kind === 'stone') {
    const cut = cutLooseStone(job.recipe)
    if (!cut) { post({ id: job.id, kind: 'error', message: 'That stone could not be cut.' }); return }
    const packed = packStones(cut.setting)
    post({ id: job.id, kind: 'packed', packed, ms: performance.now() - started, info: cut.info }, transfer(packed))
    return
  }
  let surface
  if (job.kind === 'globe') {
    progress(0.02, 'Reading the map')
    surface = earthSurface(earth, job.earth)
  } else {
    const mesh = figures.get(job.key)
    if (!mesh) { post({ id: job.id, kind: 'error', message: 'The model has not arrived yet.' }); return }
    progress(0.02, 'Measuring the model')
    surface = figureSurface(mesh, job.figure, job.set.count, job.set.seed)
  }
  const setting = setStones(surface, job.set, progress)
  const packed = packStones(setting, job.maxRows)
  post({ id: job.id, kind: 'packed', packed, ms: performance.now() - started, info: null }, transfer(packed))
  post({ id: job.id, kind: 'report', report: verifySetting(setting, surface.depth) })
}

// Only wire up messaging when this file is running as a worker.
const scope = globalThis as unknown as { onmessage: unknown, postMessage: (m: unknown, t?: Transferable[]) => void, document?: unknown }
if (typeof scope.document === 'undefined' && typeof scope.postMessage === 'function') {
  scope.onmessage = (event: MessageEvent<Job>) => {
    try {
      run(event.data, (reply, list) => scope.postMessage(reply, list))
    } catch (error) {
      scope.postMessage({ id: event.data.id, kind: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }
}
