// Lapidary: the Earth as a surface to set with stones.
//
// Two small images describe the planet. The relief map (built by scripts/lapidary/build-earth.mjs)
// gives height above or below sea level and what is there: ocean, lake, land, ice sheet,
// ice shelf, river. NASA's Blue Marble gives the colour of the land. From those this file
// answers the three questions the engine asks: where should stones be small, what stone
// goes here, and how tall should it stand.

import { CUT_INDEX, CUT_MIXES, SPECIES, SPECIES_INDEX, mixColor } from './stones'
import type { Vec3 } from './stones'
import type { Candidate, Pin, StoneStyle, Surface } from './engine'
import { CITIES, LAKES, PEAKS } from './places'

export interface EarthData {
  relief: ArrayLike<number>, rw: number, rh: number
  color: ArrayLike<number>, cw: number, ch: number
}

export interface EarthOptions {
  palette: string
  cutMix: string
  // 0 = stones the same size everywhere; 1 = small along coasts, mountains and ridges, large on open water.
  detail: number
  // How much the height of a stone follows the height of the land or the depth of the sea.
  relief: number
}

export const DEFAULT_EARTH: EarthOptions = { palette: 'earth', cutMix: 'jeweller', detail: 1, relief: 1 }

export function latLonToVec (lat: number, lon: number): Vec3 {
  const p = lat * Math.PI / 180
  const l = lon * Math.PI / 180
  // +Y is north; longitude 0 faces +Z so the texture seam sits at the back.
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]
}

export function vecToLatLon (v: Vec3): [number, number] {
  return [Math.asin(Math.max(-1, Math.min(1, v[1]))) * 180 / Math.PI, Math.atan2(v[0], v[2]) * 180 / Math.PI]
}

// ---------------------------------------------------------------- what is where

export const ZONES = [
  'abyss', 'deep', 'slope', 'shelf', 'reef', 'sea ice', 'ice sheet', 'ice shelf', 'lake', 'river',
  'jungle', 'forest', 'grassland', 'desert', 'dry highland', 'alpine', 'snow', 'tundra'
] as const
const Z = Object.fromEntries(ZONES.map((z, i) => [z, i])) as Record<typeof ZONES[number], number>

const OCEAN = 0; const LAKE = 1; const ICE = 3; const SHELF = 4; const RIVER = 5

export interface EarthSample { metres: number, cls: number, r: number, g: number, b: number }

export function makeSampler (d: EarthData) {
  return (lat: number, lon: number): EarthSample => {
    const u = ((lon + 180) / 360 % 1 + 1) % 1
    const v = Math.min(0.9999, Math.max(0, (90 - lat) / 180))
    const ri = (Math.floor(v * d.rh) * d.rw + Math.floor(u * d.rw)) * 4
    const ci = (Math.floor(v * d.ch) * d.cw + Math.floor(u * d.cw)) * 4
    const h = d.relief[ri]!
    const metres = h >= 128 ? ((h - 128) / 127) ** 2 * 8850 : -(((127 - h) / 127) ** 2) * 11000
    return { metres, cls: Math.round(d.relief[ri + 1]! / 40), r: d.color[ci]!, g: d.color[ci + 1]!, b: d.color[ci + 2]! }
  }
}

export function zoneOf (s: EarthSample, lat: number): number {
  const lum = (s.r + s.g + s.b) / 3
  const lo = Math.min(s.r, s.g, s.b)
  const hi = Math.max(s.r, s.g, s.b)
  const white = lum > 150 && hi - lo < 60
  const polar = Math.abs(lat)
  if (s.cls === ICE) { return Z['ice sheet'] }
  if (s.cls === SHELF) { return Z['ice shelf'] }
  if (s.cls === LAKE) { return Z.lake }
  if (s.cls === RIVER) { return Z.river }
  if (s.cls === OCEAN) {
    if (white && polar > 56) { return Z['sea ice'] }
    const depth = -s.metres
    if (depth < 70 && polar < 30) { return Z.reef }
    if (depth < 220) { return Z.shelf }
    if (depth < 2600) { return Z.slope }
    return depth < 4700 ? Z.deep : Z.abyss
  }
  if (s.metres > 5300 || (white && s.metres > 1500) || (white && polar > 60)) { return Z.snow }
  if (s.metres > 2900) { return Z.alpine }
  if (polar > 60 && lum > 62) { return Z.tundra }
  if (s.g >= s.r * 0.98) { return lum < 72 ? (polar < 23 ? Z.jungle : Z.forest) : Z.grassland }
  if (lum > 118) { return Z.desert }
  return s.g > s.r * 0.86 ? Z.grassland : Z['dry highland']
}

type Mix = [string, number][]

// The Earth palette: which stones each kind of place is set with, and in what proportions.
const EARTH: Mix[] = [
  /* abyss */ [['midnight-sapphire', 3], ['sapphire', 4], ['iolite', 1], ['blue-spinel', 1.5]],
  /* deep */ [['sapphire', 5], ['ceylon-sapphire', 1.5], ['kyanite', 1.5], ['tanzanite', 1]],
  /* slope */ [['ceylon-sapphire', 3], ['london-topaz', 3], ['swiss-topaz', 1.5]],
  /* shelf */ [['swiss-topaz', 4], ['ceylon-sapphire', 2], ['aquamarine', 1], ['blue-zircon', 1], ['apatite', 1]],
  /* reef */ [['paraiba', 3], ['apatite', 2], ['swiss-topaz', 2]],
  /* sea ice */ [['diamond', 3], ['ice-topaz', 3], ['rock-crystal', 2], ['white-sapphire', 1]],
  /* ice sheet */ [['diamond', 5], ['white-sapphire', 2], ['rock-crystal', 2]],
  /* ice shelf */ [['ice-topaz', 4], ['diamond', 2], ['aquamarine', 0.6]],
  /* lake */ [['apatite', 2], ['paraiba', 2], ['swiss-topaz', 2], ['blue-opal', 1]],
  /* river */ [['swiss-topaz', 2], ['apatite', 2]],
  /* jungle */ [['emerald', 5], ['chrome-diopside', 2], ['tsavorite', 2], ['jade', 0.4]],
  /* forest */ [['chrome-diopside', 2], ['green-tourmaline', 3], ['emerald', 2], ['tsavorite', 2]],
  /* grassland */ [['peridot', 4], ['tsavorite', 2], ['chrysoberyl', 2], ['demantoid', 1], ['prasiolite', 0.6]],
  /* desert */ [['citrine', 3], ['yellow-sapphire', 2], ['heliodor', 2], ['champagne-diamond', 1.5], ['imperial-topaz', 1.5], ['fire-opal', 0.25]],
  /* dry highland */ [['hessonite', 3], ['spessartine', 1.5], ['andalusite', 2], ['cognac-diamond', 1.5], ['smoky-quartz', 1]],
  /* alpine */ [['smoky-quartz', 3], ['grey-spinel', 2], ['andalusite', 1.5], ['morganite', 0.7], ['amethyst', 0.7]],
  /* snow */ [['diamond', 3], ['white-sapphire', 2], ['ice-topaz', 1]],
  /* tundra */ [['prasiolite', 3], ['smoky-quartz', 1.5], ['green-tourmaline', 1], ['andalusite', 1], ['grey-spinel', 1]]
]

// Other palettes are coarser: deep water, shallow water, ice, green land, dry land, high land.
const GROUP = [0, 0, 1, 1, 1, 2, 2, 2, 1, 1, 3, 3, 3, 4, 4, 5, 2, 5]
const everything: Mix = SPECIES.map(g => [g.key, 1] as [string, number])

export const PALETTES: Record<string, { name: string, groups: Mix[] | null }> = {
  earth: { name: 'Earth', groups: null },
  royal: {
    name: 'Rubies and diamonds',
    groups: [
      [['ruby', 4], ['red-spinel', 2], ['rhodolite', 1.5]], [['pink-sapphire', 3], ['red-spinel', 2], ['morganite', 1]],
      [['diamond', 1]], [['diamond', 3], ['white-sapphire', 1]], [['diamond', 2], ['champagne-diamond', 1.5]], [['diamond', 2], ['rock-crystal', 1]]
    ]
  },
  ice: {
    name: 'Diamonds and sapphires',
    groups: [
      [['sapphire', 4], ['midnight-sapphire', 1.5]], [['ceylon-sapphire', 3], ['swiss-topaz', 2]],
      [['diamond', 1]], [['diamond', 3], ['white-sapphire', 1]], [['diamond', 3], ['rock-crystal', 1]], [['diamond', 2], ['ice-topaz', 1]]
    ]
  },
  midnight: {
    name: 'Black and gold',
    groups: [
      [['black-diamond', 3], ['onyx', 2], ['black-opal', 1]], [['black-opal', 2], ['midnight-sapphire', 2], ['iolite', 1]],
      [['diamond', 1]], [['yellow-sapphire', 3], ['citrine', 2], ['heliodor', 1]], [['champagne-diamond', 3], ['imperial-topaz', 1.5], ['citrine', 1]], [['cognac-diamond', 2], ['champagne-diamond', 2]]
    ]
  },
  opal: {
    name: 'Opals and moonstones',
    groups: [
      [['black-opal', 3], ['lapis', 2], ['blue-opal', 1]], [['blue-opal', 3], ['turquoise', 2], ['chalcedony', 2]],
      [['moonstone', 3], ['rock-crystal', 1]], [['chrysoprase', 3], ['jade', 2], ['malachite', 1.5]], [['fire-opal', 3], ['carnelian', 2], ['tigers-eye', 1.5]], [['rose-quartz', 2], ['moonstone', 2], ['carnelian', 1]]
    ]
  },
  treasure: { name: 'Treasure chest', groups: [everything, everything, everything, everything, everything, everything] }
}

function pick (mix: Mix, r: number): number {
  let total = 0
  for (const m of mix) { total += m[1] }
  let x = r * total
  for (const m of mix) {
    x -= m[1]
    if (x <= 0) { return SPECIES_INDEX[m[0]]! }
  }
  return SPECIES_INDEX[mix[mix.length - 1]![0]]!
}

const cutList = (mix: [string, number][]): [number, number][] => mix.map(([k, w]) => [CUT_INDEX[k]!, w])
const DOMES = cutList([['cabochon', 4], ['bead', 1.5], ['sugarloaf', 1]])
const POINTED = cutList([['french', 3], ['trillion', 2], ['kite', 1.5], ['calibre', 3], ['rose', 1]])

// ---------------------------------------------------------------- the surface

// Size map: how big stones are at each point, relative to the average.
const GW = 1024
const GH = 512

function sizeMap (sample: (lat: number, lon: number) => EarthSample, detail: number) {
  const n = GW * GH
  const metres = new Float32Array(n)
  const kind = new Uint8Array(n) // 0 water, 1 land, 2 ice, 3 fresh water
  const f = new Float32Array(n)
  for (let j = 0; j < GH; j++) {
    const lat = 90 - (j + 0.5) / GH * 180
    for (let i = 0; i < GW; i++) {
      const s = sample(lat, (i + 0.5) / GW * 360 - 180)
      const k = j * GW + i
      metres[k] = s.metres
      // Rivers count as land here: they are thin, and a shoreline's worth of detail along
      // every one of them would use up most of the stones.
      kind[k] = s.cls === OCEAN ? 0 : s.cls === ICE || s.cls === SHELF ? 2 : s.cls === LAKE ? 3 : s.cls === RIVER ? 4 : 1
    }
  }
  // Distance to the nearest shoreline or ice edge, in degrees, by two sweeps.
  const dist = new Float32Array(n).fill(1e3)
  const step = 180 / GH
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i
      const right = j * GW + (i + 1) % GW
      const down = j + 1 < GH ? k + GW : k
      const here = kind[k] === 4 ? 1 : kind[k]
      const r = kind[right] === 4 ? 1 : kind[right]
      const d = kind[down] === 4 ? 1 : kind[down]
      if (here !== r || here !== d) { dist[k] = 0; dist[right] = 0; dist[down] = 0 }
    }
  }
  const sweep = (j: number, i: number, dj: number, di: number, across: number) => {
    const k = j * GW + i
    const jj = j + dj
    if (jj < 0 || jj >= GH) { return }
    const other = jj * GW + ((i + di) % GW + GW) % GW
    const cost = Math.hypot(dj * step, di * across)
    if (dist[other]! + cost < dist[k]!) { dist[k] = dist[other]! + cost }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < GH; j++) {
      const across = step * Math.max(0.05, Math.cos((90 - (j + 0.5) / GH * 180) * Math.PI / 180))
      for (let i = 0; i < GW; i++) { sweep(j, i, 0, -1, across); sweep(j, i, -1, 0, across); sweep(j, i, -1, -1, across); sweep(j, i, -1, 1, across) }
    }
    for (let j = GH - 1; j >= 0; j--) {
      const across = step * Math.max(0.05, Math.cos((90 - (j + 0.5) / GH * 180) * Math.PI / 180))
      for (let i = GW - 1; i >= 0; i--) { sweep(j, i, 0, 1, across); sweep(j, i, 1, 0, across); sweep(j, i, 1, 1, across); sweep(j, i, 1, -1, across) }
    }
  }
  for (let j = 0; j < GH; j++) {
    const lat = 90 - (j + 0.5) / GH * 180
    const across = step * Math.max(0.05, Math.cos(lat * Math.PI / 180))
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i
      const here = metres[k]!
      // Steepness, in metres per degree.
      const dx = (metres[j * GW + (i + 1) % GW]! - metres[j * GW + (i + GW - 1) % GW]!) / (2 * across)
      const dy = (metres[Math.min(GH - 1, j + 1) * GW + i]! - metres[Math.max(0, j - 1) * GW + i]!) / (2 * step)
      const steep = Math.hypot(dx, dy)
      let size: number
      if (kind[k] === 0) {
        const depth = -here
        size = depth < 220 ? 1.0 : depth < 2600 ? 1.0 + 0.7 * (depth - 220) / 2380 : 2.1
        // Ridges, trenches and seamounts show up as steep sea floor.
        size *= 1 - 0.38 * Math.min(1, steep / 2500)
      } else if (kind[k] === 2) {
        size = 1.45
      } else if (kind[k] === 3) {
        size = 0.5
      } else if (kind[k] === 4) {
        size = 0.42
      } else {
        size = 1.02 * (1 - 0.42 * Math.min(1, steep / 1800))
      }
      // Shorelines carry the most information of all.
      // Smallest right at the water's edge, back to normal within about a degree and a half.
      // The far north and south have very long, very crinkled coasts; they get less of it.
      const shore = Math.min(1, dist[k]! / 1.1)
      const least = Math.abs(lat) > 62 ? 0.45 : 0.2
      size = Math.min(size, least + (size - least) * Math.pow(shore, 1.5))
      f[k] = Math.pow(size, detail)
    }
  }
  // Smooth, so sizes change gradually and stones of different sizes still pack.
  const tmp = new Float32Array(n)
  for (let pass = 0; pass < 1; pass++) {
    for (let j = 0; j < GH; j++) {
      for (let i = 0; i < GW; i++) {
        const a = j * GW
        tmp[a + i] = (f[a + (i + GW - 1) % GW]! + f[a + i]! * 2 + f[a + (i + 1) % GW]!) / 4
      }
    }
    for (let j = 0; j < GH; j++) {
      for (let i = 0; i < GW; i++) {
        f[j * GW + i] = (tmp[Math.max(0, j - 1) * GW + i]! + tmp[j * GW + i]! * 2 + tmp[Math.min(GH - 1, j + 1) * GW + i]!) / 4
      }
    }
  }
  return f
}

export function earthSurface (data: EarthData | null, options: EarthOptions): Surface {
  const sample = data ? makeSampler(data) : null
  const detail = Math.max(0, Math.min(1.6, options.detail))
  const f = sample ? sizeMap(sample, detail) : null
  // Chance of picking each cell of the size map: its area over the square of its stone size.
  let cdf: Float64Array | null = null
  let meanInvF2 = 1
  if (f) {
    cdf = new Float64Array(GW * GH)
    let total = 0; let area = 0
    for (let j = 0; j < GH; j++) {
      const w = Math.cos((90 - (j + 0.5) / GH * 180) * Math.PI / 180)
      for (let i = 0; i < GW; i++) {
        const k = j * GW + i
        total += w / (f[k]! * f[k]!)
        area += w
        cdf[k] = total
      }
    }
    meanInvF2 = total / area
  }
  const sizeAt = (p: Vec3): number => {
    if (!f) { return 1 }
    const [lat, lon] = vecToLatLon(p)
    const i = Math.min(GW - 1, Math.floor((lon + 180) / 360 * GW))
    const j = Math.min(GH - 1, Math.floor((90 - lat) / 180 * GH))
    return f[j * GW + i]!
  }
  const palette = PALETTES[options.palette] || PALETTES.earth!
  const cuts = cutList((CUT_MIXES[options.cutMix] || CUT_MIXES.jeweller!).mix)
  const relief = Math.max(0, options.relief)

  const styleFor = (zone: number, s: EarthSample | null, rng: () => number): StoneStyle => {
    const mix = palette.groups ? palette.groups[GROUP[zone]!]! : EARTH[zone]!
    const species = pick(mix, rng())
    const spec = SPECIES[species]!
    const shade = 0.88 + 0.24 * rng()
    let tint: Vec3 = [spec.color[0], spec.color[1], spec.color[2]]
    let height = 1
    if (s) {
      if (s.cls === OCEAN) {
        // Deeper water is darker and its stones lie lower.
        const deep = Math.min(1, -s.metres / 6500)
        const k = 1.0 - 0.3 * deep
        tint = [tint[0] * k, tint[1] * k, tint[2] * k]
        height = 1 - 0.38 * relief * deep
      } else {
        if (!palette.groups && zone >= Z.jungle && zone !== Z.snow) {
          // Land takes a little of its real colour from the photograph.
          const top = Math.max(s.r, s.g, s.b, 26)
          tint = mixColor(tint, [s.r / top * 0.8, s.g / top * 0.8, s.b / top * 0.8], 0.3)
        }
        height = 1 + 0.95 * relief * Math.sqrt(Math.max(0, s.metres) / 6000)
      }
    }
    const clamp = (v: number) => Math.min(1, Math.max(0.012, v * shade))
    const colourless = spec.family === 'Diamond' ? spec.key === 'diamond' : ['rock-crystal', 'white-sapphire', 'ice-topaz', 'moonstone'].includes(spec.key)
    return {
      species,
      tint: [clamp(tint[0]), clamp(tint[1]), clamp(tint[2])],
      cuts: spec.milk > 0.4 ? DOMES : (zone === Z.alpine || zone === Z.snow) && options.cutMix === 'jeweller' ? POINTED : cuts,
      height,
      whiteFoil: colourless
    }
  }

  return {
    area: 4 * Math.PI,
    meanInvF2,
    candidate (rng): Candidate {
      if (!cdf || !f) {
        const z = rng() * 2 - 1
        const a = rng() * Math.PI * 2
        const r = Math.sqrt(1 - z * z)
        const p: Vec3 = [r * Math.cos(a), z, r * Math.sin(a)]
        return { p, n: p, f: 1 }
      }
      const x = rng() * cdf[cdf.length - 1]!
      let lo = 0; let hi = cdf.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (cdf[mid]! < x) { lo = mid + 1 } else { hi = mid }
      }
      const j = Math.floor(lo / GW); const i = lo % GW
      const p = latLonToVec(90 - (j + rng()) / GH * 180, (i + rng()) / GW * 360 - 180)
      return { p, n: p, f: f[lo]! }
    },
    pins (rho, count): Pin[] {
      if (!sample) { return [] }
      const pins: Pin[] = []
      // A sparse setting has room for only the most famous places.
      const share = (most: number, per: number) => Math.min(most, Math.floor(count / per))
      const pinRng = (() => { let a = 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } })()
      const earthly = !palette.groups
      // Summits: a tall pointed diamond, taller the higher the mountain.
      for (const [name, lat, lon, m] of PEAKS.slice(0, share(PEAKS.length, 70))) {
        const p = latLonToVec(lat, lon)
        const r = rho * Math.min(0.62, 0.36 + 0.3 * (m - 2500) / 6300) * Math.max(0.6, Math.min(1, sizeAt(p) + 0.25))
        const style = styleFor(Z.snow, null, pinRng)
        pins.push({
          p, n: p, r, guard: r * 1.7,
          style: { ...style, species: SPECIES_INDEX.diamond!, tint: [0.97, 0.98, 1], cuts: [[CUT_INDEX.peak!, 1]], height: 0.75 + 0.55 * relief * m / 8850, whiteFoil: true, tag: name }
        })
      }
      // Lakes too small for the map to catch get one round opal each.
      for (const [name, lat, lon, deg] of LAKES.slice(0, share(LAKES.length, 60))) {
        const p = latLonToVec(lat, lon)
        const true_ = deg * Math.PI / 180
        const local = rho * sizeAt(p)
        if (true_ > local * 2.4) { continue }
        const r = Math.max(true_ * 0.9, rho * 0.2)
        const base = styleFor(Z.lake, null, pinRng)
        const species = earthly ? SPECIES_INDEX['blue-opal']! : base.species
        const c = SPECIES[species]!.color
        pins.push({ p, n: p, r, guard: r * 1.1, style: { ...base, species, tint: [c[0], c[1], c[2]], cuts: [[CUT_INDEX.cabochon!, 1]], height: 0.8, whiteFoil: false, tag: name } })
      }
      // Big cities: one small ruby each.
      for (const [name, lat, lon] of CITIES.slice(0, share(CITIES.length, 45))) {
        const p = latLonToVec(lat, lon)
        const r = rho * 0.36
        pins.push({ p, n: p, r, guard: rho * 0.9, style: { species: SPECIES_INDEX.ruby!, tint: [0.86, 0.035, 0.13], cuts: [[CUT_INDEX.round!, 1]], height: 1.15, whiteFoil: false, tag: name } })
      }
      return pins
    },
    project (p) {
      const l = Math.hypot(p[0], p[1], p[2]) || 1
      const q: Vec3 = [p[0] / l, p[1] / l, p[2] / l]
      return { p: q, n: q }
    },
    sag () { return 0 },
    style (p, _n, _r, rng): StoneStyle {
      if (!sample) { return styleFor(Math.floor(rng() * ZONES.length), null, rng) }
      const [lat, lon] = vecToLatLon(p)
      const s = sample(lat, lon)
      return styleFor(zoneOf(s, lat), s, rng)
    },
    depth (p) { return 1 - Math.hypot(p[0], p[1], p[2]) }
  }
}
