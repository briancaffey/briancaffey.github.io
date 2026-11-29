// Bakes the Earth data the gem globe reads into one small image and one list of places.
//
//   node scripts/lapidary/build-earth.mjs --src <dir>
//
// <dir> holds two things, both public domain:
//   ne/     Natural Earth 1:10m GeoJSON (land, minor_islands, lakes, glaciated_areas,
//           antarctic_ice_shelves_polys, rivers_lake_centerlines,
//           geography_regions_elevation_points, populated_places_simple)
//           from https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
//   tiles/  the 256 zoom-4 "terrarium" elevation tiles, saved as <x>-<y>.png, from
//           https://s3.amazonaws.com/elevation-tiles-prod/terrarium/4/<x>/<y>.png
//
// Output:
//   public/static/gem-globe/earth-relief.webp  2048 x 1024, equirectangular, lossless
//       red    height: 128 and up is land, below is sea, square-root scaled (see ENCODING)
//       green  what is there: CLASS * 40
//       blue   0
//   app/utils/lapidary/places.ts               peaks, lakes and cities to pin stones on

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const src = resolve(args[args.indexOf('--src') + 1] || '.')
const W = 2048
const H = 1024

export const CLASS = { ocean: 0, lake: 1, land: 2, ice: 3, shelf: 4, river: 5 }
// ENCODING: land v = 128 + 127 * sqrt(metres / 8850); sea v = 127 - 127 * sqrt(depth / 11000).

const read = name => JSON.parse(readFileSync(resolve(src, 'ne', `ne_10m_${name}.geojson`), 'utf8'))

// ---- polygons and lines to masks, by way of SVG
const ring = r => 'M' + r.map(([x, y]) => `${(x + 180).toFixed(3)} ${(90 - y).toFixed(3)}`).join('L') + 'Z'
const polygonPath = (g) => {
  if (!g) { return '' }
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  return polys.map(p => p.map(ring).join('')).join('')
}
const linePath = (g) => {
  if (!g) { return '' }
  const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
  return lines.map(l => 'M' + l.map(([x, y]) => `${(x + 180).toFixed(3)} ${(90 - y).toFixed(3)}`).join('L')).join('')
}
async function mask (body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 360 180"><rect width="360" height="180" fill="black"/>${body}</svg>`
  const { data } = await sharp(Buffer.from(svg), { unlimited: true }).resize(W, H).greyscale().raw().toBuffer({ resolveWithObject: true })
  return data
}
const filled = features => `<path fill="white" fill-rule="evenodd" d="${features.map(f => polygonPath(f.geometry)).join('')}"/>`

const land = await mask(filled([...read('land').features, ...read('minor_islands').features]))
const lakeFeatures = read('lakes').features
const lakes = await mask(filled(lakeFeatures))
const ice = await mask(filled(read('glaciated_areas').features))
const shelf = await mask(filled(read('antarctic_ice_shelves_polys').features))
// Only the great rivers, drawn about a third of a degree wide.
const rivers = read('rivers_lake_centerlines').features.filter(f => (f.properties.scalerank ?? 9) <= 2 && f.properties.featurecla === 'River')
const river = await mask(`<path fill="none" stroke="white" stroke-width="0.3" stroke-linecap="round" d="${rivers.map(f => linePath(f.geometry)).join('')}"/>`)

// ---- elevation: stitch the mercator tiles, then resample to latitude and longitude
const TILE = 256
const N = 16
const merc = new Float32Array(TILE * N * TILE * N)
for (let x = 0; x < N; x++) {
  for (let y = 0; y < N; y++) {
    const { data, info } = await sharp(resolve(src, 'tiles', `${x}-${y}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    for (let j = 0; j < TILE; j++) {
      for (let i = 0; i < TILE; i++) {
        const k = (j * TILE + i) * info.channels
        merc[(y * TILE + j) * TILE * N + x * TILE + i] = data[k] * 256 + data[k + 1] + data[k + 2] / 256 - 32768
      }
    }
  }
}
const M = TILE * N
const elevationAt = (lat, lon) => {
  if (lat > 85 || lat < -85) { return null }
  const x = (lon + 180) / 360 * M
  const s = Math.sin(lat * Math.PI / 180)
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * M
  const i = Math.min(M - 1, Math.max(0, Math.floor(x)))
  const j = Math.min(M - 1, Math.max(0, Math.floor(y)))
  return merc[j * M + i]
}

const out = Buffer.alloc(W * H * 3)
const count = {}
for (let j = 0; j < H; j++) {
  const lat = 90 - (j + 0.5) / H * 180
  for (let i = 0; i < W; i++) {
    const lon = (i + 0.5) / W * 360 - 180
    const k = j * W + i
    let cls = CLASS.ocean
    if (land[k] > 127) { cls = CLASS.land }
    if (cls === CLASS.land && river[k] > 110) { cls = CLASS.river }
    if (lakes[k] > 127) { cls = CLASS.lake }
    if (ice[k] > 127) { cls = CLASS.ice }
    if (shelf[k] > 127) { cls = CLASS.shelf }
    let metres = elevationAt(lat, lon)
    // Past the edge of the mercator tiles: the ice sheet in the south, deep water in the north.
    if (metres === null) { metres = lat < 0 ? 2800 : -3200 }
    const isLand = cls === CLASS.land || cls === CLASS.ice || cls === CLASS.shelf || cls === CLASS.river
    if (isLand) { metres = Math.max(1, metres) } else if (cls === CLASS.ocean) { metres = Math.min(-1, metres) }
    const v = metres >= 0
      ? 128 + Math.round(127 * Math.sqrt(Math.min(1, metres / 8850)))
      : 127 - Math.round(127 * Math.sqrt(Math.min(1, -metres / 11000)))
    // Heights are kept in steps of two, which makes the file a quarter smaller.
    const q = Math.min(254, Math.round(v / 2) * 2)
    out[k * 3] = cls === CLASS.lake || isLand ? Math.max(128, q) : Math.min(126, q)
    out[k * 3 + 1] = cls * 40
    count[cls] = (count[cls] || 0) + 1
  }
}
const file = resolve(root, 'public/static/gem-globe/earth-relief.webp')
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(file)
console.log('wrote', file, count)

// ---- places
const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d

// Peaks: the highest named summit in each neighbourhood, so one range gets one tall stone.
const peaks = read('geography_regions_elevation_points').features
  .filter(f => /mountain|summit|peak|volcano/i.test(f.properties.featurecla || '') && f.properties.elevation > 1500)
  .map(f => ({ name: f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], m: f.properties.elevation }))
  .sort((a, b) => b.m - a.m)
const keptPeaks = []
for (const p of peaks) {
  const near = keptPeaks.some(q => Math.hypot(q.lat - p.lat, (q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180)) < 3.5)
  if (!near) { keptPeaks.push(p) }
}

// Lakes: centre and the radius of a circle with the same area, in degrees.
const lakeList = []
for (const f of lakeFeatures) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  let area = 0; let cx = 0; let cy = 0
  for (const p of polys) {
    const r = p[0]
    const k = Math.cos(r[0][1] * Math.PI / 180)
    for (let i = 0; i < r.length - 1; i++) {
      const w = (r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]) * k
      area += w; cx += (r[i][0] + r[i + 1][0]) * w; cy += (r[i][1] + r[i + 1][1]) * w
    }
  }
  if (Math.abs(area) < 1e-9) { continue }
  cx /= 3 * area; cy /= 3 * area
  const radius = Math.sqrt(Math.abs(area) / 2 / Math.PI)
  if (radius > 0.12 && f.properties.name) { lakeList.push({ name: f.properties.name, lat: cy, lon: cx, r: radius }) }
}
lakeList.sort((a, b) => b.r - a.r)

const cities = read('populated_places_simple').features
  .filter(f => f.properties.pop_max > 2500000 || (f.properties.scalerank <= 1 && f.properties.pop_max > 800000))
  .map(f => ({ name: f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], pop: f.properties.pop_max }))
  .sort((a, b) => b.pop - a.pop)

const rows = (list, f) => list.map(f).join(',\n')
writeFileSync(resolve(root, 'app/utils/lapidary/places.ts'), `// Written by scripts/lapidary/build-earth.mjs from Natural Earth. Do not edit by hand.

// [name, latitude, longitude, height in metres]
export const PEAKS: [string, number, number, number][] = [
${rows(keptPeaks.slice(0, 90), p => `  [${JSON.stringify(p.name)}, ${round(p.lat)}, ${round(p.lon)}, ${Math.round(p.m)}]`)}
]

// [name, latitude, longitude, radius in degrees of a circle with the same area]
export const LAKES: [string, number, number, number][] = [
${rows(lakeList.slice(0, 160), l => `  [${JSON.stringify(l.name)}, ${round(l.lat)}, ${round(l.lon)}, ${round(l.r, 3)}]`)}
]

// [name, latitude, longitude]
export const CITIES: [string, number, number][] = [
${rows(cities.slice(0, 170), c => `  [${JSON.stringify(c.name)}, ${round(c.lat)}, ${round(c.lon)}]`)}
]
`)
console.log('peaks', keptPeaks.length, 'lakes', lakeList.length, 'cities', cities.length)
console.log(lakeList.filter(l => /Okeechobee|Tahoe|Titicaca|Baikal|Salt/.test(l.name)), keptPeaks.slice(0, 8))
