// Lapidary: the stones themselves. What each one is made of, and the shapes it can be cut to.
//
// Nothing here touches the DOM or three.js, so it runs in the page, in a worker and in Node.

export type Vec3 = [number, number, number]

export function mulberry32 (seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- species

export interface Species {
  key: string
  name: string
  // Colour of white light after crossing one stone, sRGB 0..1.
  color: Vec3
  // Refractive index, and how far apart it bends red and blue (n at 430 nm minus n at 686 nm).
  ior: number
  dispersion: number
  // 0 is water-clear. 1 lets no light through: the stone is lit like a painted surface.
  milk: number
  // Play of colour, as in opal: patches of spectral colour that move with the view.
  play: number
  // Mohs hardness, shown in the stone picker.
  hardness: number
  family: string
}

const s = (key: string, name: string, family: string, color: Vec3, ior: number, dispersion: number, hardness: number, milk = 0, play = 0): Species =>
  ({ key, name, family, color, ior, dispersion, hardness, milk, play })

export const SPECIES: Species[] = [
  // Colourless
  s('diamond', 'Diamond', 'Diamond', [0.97, 0.98, 1.0], 2.417, 0.044, 10),
  s('rock-crystal', 'Rock crystal', 'Quartz', [0.95, 0.97, 0.98], 1.55, 0.013, 7),
  s('white-sapphire', 'White sapphire', 'Corundum', [0.94, 0.96, 1.0], 1.77, 0.018, 9),
  s('ice-topaz', 'Ice blue topaz', 'Topaz', [0.74, 0.9, 0.97], 1.62, 0.014, 8),
  // Blues
  s('sapphire', 'Sapphire', 'Corundum', [0.04, 0.26, 0.84], 1.77, 0.018, 9),
  s('ceylon-sapphire', 'Ceylon sapphire', 'Corundum', [0.16, 0.42, 0.93], 1.77, 0.018, 9),
  s('midnight-sapphire', 'Midnight sapphire', 'Corundum', [0.02, 0.09, 0.46], 1.77, 0.018, 9),
  s('tanzanite', 'Tanzanite', 'Zoisite', [0.3, 0.22, 0.86], 1.69, 0.021, 6.5),
  s('iolite', 'Iolite', 'Cordierite', [0.2, 0.2, 0.66], 1.55, 0.017, 7),
  s('kyanite', 'Kyanite', 'Kyanite', [0.1, 0.3, 0.7], 1.72, 0.02, 6),
  s('blue-spinel', 'Cobalt spinel', 'Spinel', [0.05, 0.2, 0.75], 1.72, 0.02, 8),
  s('london-topaz', 'London blue topaz', 'Topaz', [0.06, 0.4, 0.62], 1.62, 0.014, 8),
  s('swiss-topaz', 'Swiss blue topaz', 'Topaz', [0.16, 0.6, 0.93], 1.62, 0.014, 8),
  s('aquamarine', 'Aquamarine', 'Beryl', [0.45, 0.85, 0.93], 1.58, 0.014, 7.5),
  s('blue-zircon', 'Blue zircon', 'Zircon', [0.25, 0.75, 0.88], 1.95, 0.039, 7),
  s('paraiba', 'Paraíba tourmaline', 'Tourmaline', [0.05, 0.86, 0.84], 1.64, 0.017, 7),
  s('apatite', 'Neon apatite', 'Apatite', [0.08, 0.7, 0.86], 1.64, 0.013, 5),
  // Greens
  s('emerald', 'Emerald', 'Beryl', [0.02, 0.6, 0.27], 1.58, 0.014, 7.5),
  s('tsavorite', 'Tsavorite', 'Garnet', [0.12, 0.74, 0.2], 1.74, 0.028, 7),
  s('chrome-diopside', 'Chrome diopside', 'Diopside', [0.02, 0.4, 0.14], 1.69, 0.018, 5.5),
  s('green-tourmaline', 'Verdelite', 'Tourmaline', [0.1, 0.5, 0.3], 1.64, 0.017, 7),
  s('demantoid', 'Demantoid', 'Garnet', [0.3, 0.72, 0.1], 1.88, 0.057, 6.5),
  s('peridot', 'Peridot', 'Olivine', [0.6, 0.8, 0.14], 1.67, 0.02, 6.5),
  s('chrysoberyl', 'Chrysoberyl', 'Chrysoberyl', [0.78, 0.8, 0.22], 1.75, 0.015, 8.5),
  s('prasiolite', 'Prasiolite', 'Quartz', [0.66, 0.82, 0.62], 1.55, 0.013, 7),
  s('sphene', 'Sphene', 'Titanite', [0.7, 0.74, 0.1], 1.95, 0.051, 5),
  // Yellows, oranges, browns
  s('citrine', 'Citrine', 'Quartz', [0.99, 0.76, 0.14], 1.55, 0.013, 7),
  s('yellow-sapphire', 'Yellow sapphire', 'Corundum', [0.99, 0.84, 0.2], 1.77, 0.018, 9),
  s('heliodor', 'Heliodor', 'Beryl', [0.95, 0.88, 0.42], 1.58, 0.014, 7.5),
  s('champagne-diamond', 'Champagne diamond', 'Diamond', [0.93, 0.78, 0.55], 2.417, 0.044, 10),
  s('imperial-topaz', 'Imperial topaz', 'Topaz', [0.99, 0.52, 0.14], 1.63, 0.014, 8),
  s('spessartine', 'Mandarin garnet', 'Garnet', [0.98, 0.42, 0.04], 1.81, 0.027, 7),
  s('hessonite', 'Hessonite', 'Garnet', [0.76, 0.3, 0.07], 1.75, 0.027, 7),
  s('cognac-diamond', 'Cognac diamond', 'Diamond', [0.62, 0.32, 0.12], 2.417, 0.044, 10),
  s('smoky-quartz', 'Smoky quartz', 'Quartz', [0.42, 0.3, 0.22], 1.55, 0.013, 7),
  s('andalusite', 'Andalusite', 'Andalusite', [0.6, 0.42, 0.26], 1.64, 0.016, 7.5),
  // Reds, pinks, purples
  s('ruby', 'Ruby', 'Corundum', [0.86, 0.035, 0.13], 1.77, 0.018, 9),
  s('red-spinel', 'Red spinel', 'Spinel', [0.9, 0.1, 0.2], 1.72, 0.02, 8),
  s('rhodolite', 'Rhodolite', 'Garnet', [0.72, 0.12, 0.4], 1.76, 0.026, 7),
  s('pink-sapphire', 'Pink sapphire', 'Corundum', [0.97, 0.36, 0.62], 1.77, 0.018, 9),
  s('morganite', 'Morganite', 'Beryl', [0.97, 0.72, 0.68], 1.58, 0.014, 7.5),
  s('kunzite', 'Kunzite', 'Spodumene', [0.9, 0.62, 0.9], 1.67, 0.017, 7),
  s('amethyst', 'Amethyst', 'Quartz', [0.56, 0.26, 0.84], 1.55, 0.013, 7),
  s('grey-spinel', 'Grey spinel', 'Spinel', [0.5, 0.52, 0.6], 1.72, 0.02, 8),
  s('black-diamond', 'Black diamond', 'Diamond', [0.03, 0.03, 0.035], 2.417, 0.044, 10, 0.9),
  // Translucent stones: light gets in but scatters
  s('moonstone', 'Rainbow moonstone', 'Feldspar', [0.82, 0.88, 0.98], 1.52, 0.012, 6, 0.45, 0.35),
  s('chalcedony', 'Blue chalcedony', 'Quartz', [0.56, 0.7, 0.9], 1.54, 0.01, 7, 0.6),
  s('chrysoprase', 'Chrysoprase', 'Quartz', [0.3, 0.8, 0.45], 1.54, 0.01, 7, 0.6),
  s('jade', 'Imperial jade', 'Jadeite', [0.06, 0.55, 0.24], 1.66, 0.01, 7, 0.75),
  s('rose-quartz', 'Rose quartz', 'Quartz', [0.96, 0.7, 0.74], 1.55, 0.013, 7, 0.5),
  s('carnelian', 'Carnelian', 'Quartz', [0.85, 0.28, 0.08], 1.54, 0.01, 7, 0.55),
  // Opals
  s('blue-opal', 'Blue opal', 'Opal', [0.2, 0.62, 0.86], 1.45, 0.01, 6, 0.6, 0.7),
  s('black-opal', 'Black opal', 'Opal', [0.05, 0.1, 0.22], 1.45, 0.01, 6, 0.85, 1),
  s('fire-opal', 'Fire opal', 'Opal', [0.98, 0.42, 0.06], 1.45, 0.01, 6, 0.25, 0.45),
  // Opaque stones
  s('turquoise', 'Turquoise', 'Turquoise', [0.1, 0.72, 0.74], 1.62, 0.01, 6, 1),
  s('lapis', 'Lapis lazuli', 'Lazurite', [0.07, 0.16, 0.56], 1.5, 0.01, 5.5, 1),
  s('malachite', 'Malachite', 'Malachite', [0.03, 0.45, 0.28], 1.75, 0.01, 4, 1),
  s('coral', 'Red coral', 'Coral', [0.9, 0.22, 0.16], 1.49, 0.01, 3.5, 1),
  s('onyx', 'Onyx', 'Quartz', [0.02, 0.02, 0.025], 1.54, 0.01, 7, 1),
  s('tigers-eye', "Tiger's eye", 'Quartz', [0.62, 0.38, 0.08], 1.54, 0.01, 7, 0.95, 0.25)
]

export const SPECIES_INDEX = Object.fromEntries(SPECIES.map((g, i) => [g.key, i])) as Record<string, number>

// ---------------------------------------------------------------- cuts

export type Outline = 'cell' | 'round' | 'oval' | 'marquise' | 'pear' | 'cushion' | 'square' | 'rect' | 'octagon' | 'hexagon' | 'trillion' | 'kite' | 'shield'
export type Crown = 'brilliant' | 'step' | 'rose' | 'cabochon' | 'pyramid' | 'table' | 'rough'

export interface Cut {
  key: string
  name: string
  outline: Outline
  crown: Crown
  // Length to width the outline likes. A cell much longer or rounder than this is a poor home for it.
  aspect: [number, number]
  // Height as a multiple of the usual height for a stone this wide.
  tall: number
  // Rows of facets between girdle and table, for step cuts and cabochons.
  tiers: number
  about: string
}

const c = (key: string, name: string, outline: Outline, crown: Crown, aspect: [number, number], tall: number, tiers: number, about: string): Cut =>
  ({ key, name, outline, crown, aspect, tall, tiers, about })

export const CUTS: Cut[] = [
  c('calibre', 'Calibré brilliant', 'cell', 'brilliant', [1, 3], 1, 1, 'Cut to fill its place in the setting exactly, with a brilliant-style crown.'),
  c('calibre-step', 'Calibré step', 'cell', 'step', [1, 3], 0.9, 2, 'Cut to fill its place, with long parallel steps.'),
  c('round', 'Round brilliant', 'round', 'brilliant', [1, 1.12], 1, 1, 'The classic: a circle, a table, and a ring of kite and star facets.'),
  c('oval', 'Oval', 'oval', 'brilliant', [1.2, 1.7], 1, 1, 'A stretched brilliant.'),
  c('marquise', 'Marquise', 'marquise', 'brilliant', [1.6, 2.4], 0.95, 1, 'A boat shape with two points.'),
  c('pear', 'Pear', 'pear', 'brilliant', [1.3, 1.8], 1, 1, 'A drop: round at one end, pointed at the other.'),
  c('cushion', 'Cushion', 'cushion', 'brilliant', [1, 1.35], 1.05, 1, 'A square with soft corners.'),
  c('princess', 'Princess', 'square', 'brilliant', [1, 1.12], 1.05, 1, 'A sharp square brilliant.'),
  c('emerald', 'Emerald cut', 'octagon', 'step', [1.25, 1.75], 0.85, 2, 'A rectangle with cut corners and long steps.'),
  c('asscher', 'Asscher', 'octagon', 'step', [1, 1.1], 1, 3, 'A square emerald cut with three steps.'),
  c('baguette', 'Baguette', 'rect', 'step', [1.9, 3.4], 0.75, 1, 'A long thin rectangle with one step.'),
  c('trillion', 'Trillion', 'trillion', 'brilliant', [1, 1.15], 0.95, 1, 'A triangle with slightly curved sides.'),
  c('hexagon', 'Hexagon', 'hexagon', 'step', [1, 1.3], 0.9, 2, 'Six sides, stepped.'),
  c('kite', 'Kite', 'kite', 'step', [1.2, 1.7], 0.85, 1, 'A four-sided kite, stepped.'),
  c('shield', 'Shield', 'shield', 'brilliant', [1, 1.3], 0.95, 1, 'Five sides, like a coat of arms.'),
  c('rose', 'Rose cut', 'round', 'rose', [1, 1.2], 0.9, 2, 'No table: a low dome of triangular facets rising to a point.'),
  c('portrait', 'Portrait cut', 'cushion', 'table', [1, 1.5], 0.45, 1, 'Very flat with a huge table, like a window.'),
  c('french', 'French cut', 'square', 'pyramid', [1, 1.15], 1.15, 1, 'A square with four facets meeting at a point.'),
  c('peak', 'Peak', 'hexagon', 'pyramid', [1, 1.2], 2.6, 1, 'A tall six-sided point, used here for mountains.'),
  c('cabochon', 'Cabochon', 'oval', 'cabochon', [1, 1.6], 0.85, 4, 'Not faceted: a polished dome.'),
  c('bead', 'High dome', 'round', 'cabochon', [1, 1.1], 1.5, 4, 'A tall round dome, close to half a sphere.'),
  c('sugarloaf', 'Sugarloaf', 'cushion', 'cabochon', [1, 1.3], 1.4, 3, 'A dome over a square, rising like a pyramid with curved sides.'),
  c('rough', 'Rough', 'cell', 'rough', [1, 3], 1.05, 1, 'Barely worked: a few flat faces at odd angles.')
]

export const CUT_INDEX = Object.fromEntries(CUTS.map((g, i) => [g.key, i])) as Record<string, number>

// Which cuts a setting draws from. The numbers are weights.
export const CUT_MIXES: Record<string, { name: string, mix: [string, number][] }> = {
  jeweller: {
    name: "Jeweller's mix",
    mix: [['calibre', 5], ['calibre-step', 2], ['round', 4], ['oval', 3], ['cushion', 2], ['princess', 1.5], ['emerald', 2.5], ['asscher', 1], ['baguette', 3], ['marquise', 2.5], ['pear', 2], ['trillion', 1], ['hexagon', 1], ['kite', 0.7], ['shield', 0.5], ['rose', 1.5], ['cabochon', 0.8], ['portrait', 0.4]]
  },
  calibre: { name: 'All calibré', mix: [['calibre', 3], ['calibre-step', 1]] },
  brilliant: { name: 'Brilliants', mix: [['round', 5], ['oval', 2], ['cushion', 1.5], ['pear', 1], ['marquise', 1]] },
  step: { name: 'Step cuts', mix: [['emerald', 3], ['asscher', 2], ['baguette', 3], ['hexagon', 1], ['kite', 1], ['calibre-step', 2]] },
  antique: { name: 'Antique', mix: [['rose', 4], ['cabochon', 3], ['french', 1.5], ['sugarloaf', 1.5], ['portrait', 1], ['cushion', 2]] },
  cabochon: { name: 'Cabochons', mix: [['cabochon', 4], ['bead', 2], ['sugarloaf', 1]] },
  rough: { name: 'Rough stones', mix: [['rough', 5], ['calibre', 1]] }
}

// The edge of a cut, long axis along x, reaching 1 at its furthest point, counter-clockwise.
export function outlinePoints (outline: Outline, aspect: number, sides: number, rng: () => number): number[] {
  const pts: number[] = []
  const w = 1 / Math.max(1, aspect)
  const n = Math.max(6, sides)
  switch (outline) {
    case 'round':
    case 'oval': {
      const turn = rng() * Math.PI * 2 / n
      for (let k = 0; k < n; k++) {
        const a = turn + k * Math.PI * 2 / n
        pts.push(Math.cos(a), Math.sin(a) * w)
      }
      break
    }
    case 'cushion': {
      for (let k = 0; k < n; k++) {
        const a = (k + 0.5) * Math.PI * 2 / n
        const cx = Math.cos(a); const sy = Math.sin(a)
        pts.push(Math.sign(cx) * Math.pow(Math.abs(cx), 0.6), Math.sign(sy) * Math.pow(Math.abs(sy), 0.6) * w)
      }
      break
    }
    case 'marquise': {
      // Two arcs of a circle that passes through both tips.
      const R = (1 + w * w) / (2 * w)
      const half = Math.asin(1 / R)
      const m = Math.max(3, Math.round(n / 2))
      for (let k = 0; k < m; k++) {
        const a = -half + 2 * half * k / m
        pts.push(-R * Math.sin(a), -R * Math.cos(a) + (R - w))
      }
      for (let k = 0; k < m; k++) {
        const a = -half + 2 * half * k / m
        pts.push(R * Math.sin(a), R * Math.cos(a) - (R - w))
      }
      // Built clockwise from the left tip; flip to counter-clockwise.
      const rev: number[] = []
      for (let k = pts.length - 2; k >= 0; k -= 2) { rev.push(pts[k]!, pts[k + 1]!) }
      return rev
    }
    case 'pear': {
      // A circle and a point, joined by the two lines from the point that just touch the circle.
      const rad = Math.min(0.72, w * 1.25)
      const cx = -1 + rad
      const reach = 1 - cx
      const alpha = Math.acos(Math.min(1, rad / reach))
      pts.push(1, 0)
      const m = Math.max(5, n - 1)
      for (let k = 0; k <= m; k++) {
        const a = alpha + (2 * Math.PI - 2 * alpha) * k / m
        pts.push(cx + rad * Math.cos(a), rad * Math.sin(a))
      }
      break
    }
    case 'square':
      pts.push(0.7071, -0.7071, 0.7071, 0.7071, -0.7071, 0.7071, -0.7071, -0.7071)
      break
    case 'rect':
      pts.push(1, -w, 1, w, -1, w, -1, -w)
      break
    case 'octagon': {
      const k = 0.3 * w
      pts.push(1, -w + k, 1, w - k, 1 - k, w, -1 + k, w, -1, w - k, -1, -w + k, -1 + k, -w, 1 - k, -w)
      break
    }
    case 'hexagon':
      for (let k = 0; k < 6; k++) { pts.push(Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3) * Math.min(1, w * 1.1)) }
      break
    case 'trillion':
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3
        pts.push(Math.cos(a), Math.sin(a), 0.6 * Math.cos(a + Math.PI / 3), 0.6 * Math.sin(a + Math.PI / 3))
      }
      break
    case 'kite':
      pts.push(1, 0, -0.3, w * 0.95, -0.85, 0, -0.3, -w * 0.95)
      break
    case 'shield':
      pts.push(1, 0, 0.1, 0.85, -0.8, 0.6, -0.8, -0.6, 0.1, -0.85)
      break
    default:
      break
  }
  return pts
}

// ---------------------------------------------------------------- colour helpers

export const srgbToLinear = (v: number) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)

// Oklab, for asking which stone a colour is closest to.
export function oklab (c: Vec3): Vec3 {
  const r = srgbToLinear(c[0]); const g = srgbToLinear(c[1]); const b = srgbToLinear(c[2])
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s2 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s2,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s2,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s2
  ]
}

export const mixColor = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// ---------------------------------------------------------------- one stone, described

// Everything that makes one stone different from the next. The stone picker edits these;
// the globe and the figures fill them in from the surface they are covering.
export interface StoneRecipe {
  species: string
  cut: string
  // Overrides the species colour when set.
  color: Vec3 | null
  // 1 is the usual height for the cut.
  height: number
  // Width of the flat top as a share of the stone, 0.25 to 0.75.
  table: number
  // 0 crisp and even, 1 hand-cut.
  irregularity: number
  // Planes the stone may spend; more gives rounder outlines and extra star facets.
  facets: number
  // Length to width.
  aspect: number
  // Depth of the pointed underside, where 1 is the classic proportion. 0 leaves a flat back.
  pavilion: number
  seed: number
}

export const DEFAULT_RECIPE: StoneRecipe = {
  species: 'sapphire', cut: 'oval', color: null, height: 1, table: 0.5, irregularity: 0.05, facets: 44, aspect: 1.35, pavilion: 1, seed: 1
}

export function randomRecipe (seed: number): StoneRecipe {
  const rng = mulberry32(seed * 2654435761 + 17)
  const species = SPECIES[Math.floor(rng() * SPECIES.length)]!
  const soft = species.milk > 0.4
  // Stones that are not clear are almost always cut as domes.
  const pool = soft && rng() < 0.75 ? ['cabochon', 'bead', 'sugarloaf', 'rose'] : CUTS.filter(k => k.key !== 'peak').map(k => k.key)
  const cut = CUTS[CUT_INDEX[pool[Math.floor(rng() * pool.length)]!]!]!
  const shade = 0.75 + rng() * 0.45
  const drift = () => (rng() - 0.5) * 0.14
  const color: Vec3 = [
    Math.min(1, Math.max(0.01, species.color[0] * shade + drift())),
    Math.min(1, Math.max(0.01, species.color[1] * shade + drift())),
    Math.min(1, Math.max(0.01, species.color[2] * shade + drift()))
  ]
  return {
    species: species.key,
    cut: cut.key,
    color,
    height: 0.75 + rng() * 0.6,
    table: 0.34 + rng() * 0.34,
    irregularity: rng() < 0.3 ? rng() * 0.8 : rng() * 0.15,
    facets: 44,
    aspect: cut.aspect[0] + rng() * (cut.aspect[1] - cut.aspect[0]),
    // Domes, rose cuts and rough stones keep a flat back, as they do in real settings.
    pavilion: ['cabochon', 'rose', 'rough'].includes(cut.crown) ? 0 : 0.8 + rng() * 0.4,
    seed: Math.floor(rng() * 1e6)
  }
}
