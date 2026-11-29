// Runs the same stone-setting code as the web page for the globe, checks it, and writes it out.
//
//   node --experimental-strip-types --import ./scripts/lapidary/register.mjs scripts/lapidary/export-setting.mjs
//        [--count 12000] [--seed 7] [--variety 0.6] [--gap 0.035] [--height 0.8] [--irregularity 0.25]
//        [--fill 0.55] [--facets 30] [--palette earth] [--cuts jeweller] [--detail 1] [--relief 1]
//        [--out layout.json]      every stone's faces, for scripts/lapidary/render.py (Blender)
//        [--map map.jpg]          a flat map, one polygon per stone
//        [--window "lat0,lon0,lat1,lon1"]   crop the map to a region

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import sharp from 'sharp'
import { loadEarth } from './earth-data.mjs'
import { CUTS, DEFAULT_SET, SPECIES, setStones, verifySetting } from '../../app/utils/lapidary/engine.ts'
import { DEFAULT_EARTH, earthSurface, vecToLatLon } from '../../app/utils/lapidary/earth.ts'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const options = { ...DEFAULT_SET }
for (const key of Object.keys(options)) { options[key] = Number(arg(key, options[key])) }
const earthOptions = { palette: arg('palette', DEFAULT_EARTH.palette), cutMix: arg('cuts', DEFAULT_EARTH.cutMix), detail: Number(arg('detail', 1)), relief: Number(arg('relief', 1)) }
const out = arg('out', '')
const map = arg('map', '')

const surface = earthSurface(await loadEarth(), earthOptions)
const started = performance.now()
const setting = setStones(surface, options)
const elapsed = performance.now() - started
const report = verifySetting(setting, surface.depth)
console.log(`${setting.stones.length} stones in ${elapsed.toFixed(0)} ms`)
console.log(report)

const round = x => Math.round(x * 1e6) / 1e6
if (out) {
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify({
    options: { ...options, ...earthOptions },
    scale: round(setting.scale),
    species: SPECIES,
    report,
    stones: setting.stones.map(g => ({
      species: SPECIES[g.species].key,
      cut: CUTS[g.cut].key,
      tint: g.tint.map(round),
      smooth: !!g.dome,
      faces: g.faces.map(f => f.pts.map(round))
    }))
  }))
  console.log('wrote', out)
}

if (map) {
  const [lat0, lon0, lat1, lon1] = arg('window', '90,-180,-90,180').split(',').map(Number)
  const W = 2400
  const H = Math.round(W * (lat0 - lat1) / (lon1 - lon0))
  const hex = c => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
  const shapes = []
  for (const g of setting.stones) {
    const base = g.faces.find(f => f.plane === 0)
    if (!base) { continue }
    const pts = []
    let west = 0; let east = 0
    for (let k = 0; k < base.pts.length; k += 3) {
      const [lat, lon] = vecToLatLon([base.pts[k], base.pts[k + 1], base.pts[k + 2]])
      pts.push([lon, lat])
      if (lon < -90) { west++ } else if (lon > 90) { east++ }
    }
    // Stones that straddle the edge of the map are left out.
    if ((west && east) || pts.some(p => Math.abs(p[1]) > 88)) { continue }
    const d = pts.map(([lon, lat]) => `${((lon - lon0) / (lon1 - lon0) * W).toFixed(1)},${((lat0 - lat) / (lat0 - lat1) * H).toFixed(1)}`).join(' ')
    shapes.push(`<polygon points="${d}" fill="${hex(g.tint)}"/>`)
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#1a1510"/>${shapes.join('')}</svg>`
  mkdirSync(dirname(map), { recursive: true })
  await sharp(Buffer.from(svg), { unlimited: true }).jpeg({ quality: 86 }).toFile(map)
  console.log('wrote', map)
}
