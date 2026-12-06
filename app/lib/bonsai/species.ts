// Species and styles. A species decides how the wood ramifies, what the
// bark and foliage look like and how the tree responds to care; a style
// decides the line of the trunk and where the branches sit on it.

export type SpeciesId = 'pine' | 'maple' | 'juniper' | 'sakura' | 'elm'
export type StyleId = 'chokkan' | 'moyogi' | 'shakan' | 'fukinagashi' | 'hankengai' | 'kengai' | 'bunjingi' | 'hokidachi'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export type FoliageKind = 'needle' | 'scale' | 'leaf' | 'blossom' | 'none'

export interface FoliageLook {
  kind: FoliageKind
  texture: 'pine' | 'juniper' | 'maple' | 'elm' | 'cherryLeaf' | 'blossom'
  /** Two colours to blend between per leaf. */
  colors: [string, string]
  size: number
  perNode: number
}

export interface Species {
  id: SpeciesId
  name: string
  latin: string
  kanji: string
  blurb: string
  conifer: boolean
  /** Radius of the youngest twig. */
  twig: number
  /** Exponent of the pipe model: r_parent^n = sum(r_child^n). */
  pipe: number
  /** Internode length for branch orders 1, 2, 3+. */
  seg: [number, number, number]
  maxOrder: number
  /** Degrees above horizontal where a low branch leaves the trunk, and a high one. */
  pitchLow: number
  pitchHigh: number
  /** How much a branch's tip turns up (degrees added over its length). */
  tipUp: number
  /** How far apart side branches sit, in internodes. */
  every: number
  /** Side branch length as a share of what is left of the parent. */
  subRatio: number
  /** Degrees a side branch diverges from its parent. */
  spread: number
  /** How far the branch line wanders. */
  wander: number
  /** Leaves live on wood at most this many internodes from a tip. */
  foliageDepth: number
  /** Share of resources the leading shoot takes at each fork (Borchert-Honda lambda). */
  apical: number
  /** Chance per finished internode that a growing shoot forks. */
  fork: number
  /** Internodes a shoot adds in one flush before it rests. */
  flush: number
  /** Shoot extension per day at full vigour. */
  growth: number
  /** Preferred light (0..1) and tolerance around it. */
  light: number
  lightTol: number
  /** Moisture lost per day in full sun. */
  thirst: number
  foliage: Record<Season, FoliageLook>
  styles: Partial<Record<StyleId, number>>
}

const none: FoliageLook = { kind: 'none', texture: 'maple', colors: ['#000', '#000'], size: 0, perNode: 0 }

export const SPECIES: Record<SpeciesId, Species> = {
  pine: {
    id: 'pine',
    name: 'Japanese black pine',
    latin: 'Pinus thunbergii',
    kanji: '黒松',
    blurb: 'Plated bark, needles in upright tufts. Wants full sun and dries out between waterings. Will not bud from bare wood.',
    conifer: true,
    twig: 0.0042,
    pipe: 2.35,
    seg: [0.04, 0.032, 0.026],
    maxOrder: 3,
    pitchLow: -14,
    pitchHigh: 22,
    tipUp: 26,
    every: 1,
    subRatio: 0.62,
    spread: 48,
    wander: 0.5,
    foliageDepth: 2,
    apical: 0.58,
    fork: 0.3,
    flush: 2,
    growth: 0.0052,
    light: 0.9,
    lightTol: 0.35,
    thirst: 0.07,
    foliage: {
      spring: { kind: 'needle', texture: 'pine', colors: ['#3f7032', '#6d9a3f'], size: 0.105, perNode: 1 },
      summer: { kind: 'needle', texture: 'pine', colors: ['#2c5a2b', '#467a36'], size: 0.105, perNode: 1 },
      autumn: { kind: 'needle', texture: 'pine', colors: ['#2a5429', '#4a7434'], size: 0.105, perNode: 1 },
      winter: { kind: 'needle', texture: 'pine', colors: ['#27492a', '#3d6534'], size: 0.105, perNode: 1 }
    },
    styles: { moyogi: 4, shakan: 2, bunjingi: 2, chokkan: 2, kengai: 1, hankengai: 1, fukinagashi: 1 }
  },
  maple: {
    id: 'maple',
    name: 'Japanese maple',
    latin: 'Acer palmatum',
    kanji: '紅葉',
    blurb: 'Smooth grey bark and fine twigs. Likes dappled light; leaves scorch in hard sun and turn red in autumn.',
    conifer: false,
    twig: 0.0026,
    pipe: 2.2,
    seg: [0.038, 0.03, 0.024],
    maxOrder: 4,
    pitchLow: 18,
    pitchHigh: 48,
    tipUp: 8,
    every: 1,
    subRatio: 0.7,
    spread: 36,
    wander: 0.7,
    foliageDepth: 2,
    apical: 0.54,
    fork: 0.42,
    flush: 3,
    growth: 0.0062,
    light: 0.6,
    lightTol: 0.3,
    thirst: 0.1,
    foliage: {
      spring: { kind: 'leaf', texture: 'maple', colors: ['#9cc24a', '#d0623c'], size: 0.062, perNode: 3 },
      summer: { kind: 'leaf', texture: 'maple', colors: ['#4d8a2e', '#79aa3c'], size: 0.066, perNode: 3 },
      autumn: { kind: 'leaf', texture: 'maple', colors: ['#c22a16', '#ee8420'], size: 0.066, perNode: 3 },
      winter: none
    },
    styles: { moyogi: 4, hokidachi: 3, shakan: 1, chokkan: 1 }
  },
  juniper: {
    id: 'juniper',
    name: 'Shimpaku juniper',
    latin: 'Juniperus chinensis',
    kanji: '真柏',
    blurb: 'Stringy red bark, cloud-like pads of scale foliage, and silver deadwood where branches are stripped.',
    conifer: true,
    twig: 0.0036,
    pipe: 2.4,
    seg: [0.036, 0.028, 0.022],
    maxOrder: 3,
    pitchLow: -8,
    pitchHigh: 26,
    tipUp: 18,
    every: 1,
    subRatio: 0.66,
    spread: 52,
    wander: 0.9,
    foliageDepth: 2,
    apical: 0.55,
    fork: 0.45,
    flush: 3,
    growth: 0.0046,
    light: 0.85,
    lightTol: 0.35,
    thirst: 0.065,
    foliage: {
      spring: { kind: 'scale', texture: 'juniper', colors: ['#4a8050', '#74a65e'], size: 0.07, perNode: 2 },
      summer: { kind: 'scale', texture: 'juniper', colors: ['#3a6e48', '#5a9058'], size: 0.07, perNode: 2 },
      autumn: { kind: 'scale', texture: 'juniper', colors: ['#3a6a46', '#5f8a52'], size: 0.07, perNode: 2 },
      winter: { kind: 'scale', texture: 'juniper', colors: ['#44664a', '#72804c'], size: 0.07, perNode: 2 }
    },
    styles: { kengai: 3, hankengai: 3, moyogi: 3, fukinagashi: 2, shakan: 2, bunjingi: 1 }
  },
  sakura: {
    id: 'sakura',
    name: 'Flowering cherry',
    latin: 'Prunus serrulata',
    kanji: '桜',
    blurb: 'Glossy banded bark. Flowers on bare wood in spring, so prune after the blossom falls, not before.',
    conifer: false,
    twig: 0.003,
    pipe: 2.25,
    seg: [0.042, 0.034, 0.028],
    maxOrder: 3,
    pitchLow: 12,
    pitchHigh: 40,
    tipUp: 4,
    every: 1,
    subRatio: 0.68,
    spread: 40,
    wander: 0.8,
    foliageDepth: 2,
    apical: 0.56,
    fork: 0.36,
    flush: 3,
    growth: 0.006,
    light: 0.75,
    lightTol: 0.35,
    thirst: 0.095,
    foliage: {
      spring: { kind: 'blossom', texture: 'blossom', colors: ['#ffd6e2', '#f7a6c0'], size: 0.05, perNode: 4 },
      summer: { kind: 'leaf', texture: 'cherryLeaf', colors: ['#44802e', '#6ea23c'], size: 0.072, perNode: 3 },
      autumn: { kind: 'leaf', texture: 'cherryLeaf', colors: ['#d2541c', '#eaa02a'], size: 0.072, perNode: 3 },
      winter: none
    },
    styles: { moyogi: 4, shakan: 3, chokkan: 1, hankengai: 1 }
  },
  elm: {
    id: 'elm',
    name: 'Chinese elm',
    latin: 'Ulmus parvifolia',
    kanji: '楡',
    blurb: 'Mottled, flaking bark and tiny leaves that ramify into a fine dome. Forgiving, and buds back anywhere.',
    conifer: false,
    twig: 0.0022,
    pipe: 2.15,
    seg: [0.034, 0.026, 0.02],
    maxOrder: 4,
    pitchLow: 22,
    pitchHigh: 55,
    tipUp: 6,
    every: 1,
    subRatio: 0.72,
    spread: 34,
    wander: 0.6,
    foliageDepth: 2,
    apical: 0.53,
    fork: 0.5,
    flush: 4,
    growth: 0.0066,
    light: 0.7,
    lightTol: 0.4,
    thirst: 0.09,
    foliage: {
      spring: { kind: 'leaf', texture: 'elm', colors: ['#7fb542', '#a6cf52'], size: 0.036, perNode: 4 },
      summer: { kind: 'leaf', texture: 'elm', colors: ['#3f7d2c', '#63a038'], size: 0.038, perNode: 4 },
      autumn: { kind: 'leaf', texture: 'elm', colors: ['#c9a227', '#e2c544'], size: 0.038, perNode: 4 },
      winter: none
    },
    styles: { hokidachi: 4, moyogi: 3, chokkan: 1, shakan: 1 }
  }
}

export interface Style {
  id: StyleId
  name: string
  kanji: string
  note: string
  /** Trunk path length and base radius, in scene units. */
  length: [number, number]
  girth: [number, number]
  /** Where the first branch sits along the trunk, 0..1. */
  first: number
  branches: [number, number]
  /** Longest branch as a share of trunk length. */
  reach: number
  /** Extra height under the pot so a cascade has somewhere to fall. */
  stand: number
  tallPot: boolean
}

export const STYLES: Record<StyleId, Style> = {
  chokkan: { id: 'chokkan', name: 'Formal upright', kanji: '直幹', note: 'A straight, tapering trunk with the apex directly over the base.', length: [0.95, 1.1], girth: [0.062, 0.078], first: 0.3, branches: [7, 9], reach: 0.5, stand: 0, tallPot: false },
  moyogi: { id: 'moyogi', name: 'Informal upright', kanji: '模様木', note: 'The trunk moves in curves, with branches on the outside of each bend.', length: [0.95, 1.15], girth: [0.058, 0.076], first: 0.28, branches: [6, 8], reach: 0.46, stand: 0, tallPot: false },
  shakan: { id: 'shakan', name: 'Slanting', kanji: '斜幹', note: 'The whole tree leans, as if it grew toward the light.', length: [0.9, 1.1], girth: [0.055, 0.07], first: 0.3, branches: [5, 7], reach: 0.44, stand: 0, tallPot: false },
  fukinagashi: { id: 'fukinagashi', name: 'Windswept', kanji: '吹き流し', note: 'Trunk and branches all stream one way.', length: [0.9, 1.1], girth: [0.05, 0.066], first: 0.3, branches: [5, 7], reach: 0.55, stand: 0, tallPot: false },
  hankengai: { id: 'hankengai', name: 'Semi-cascade', kanji: '半懸崖', note: 'The trunk reaches out over the rim and dips to about the level of the pot.', length: [1.0, 1.2], girth: [0.052, 0.066], first: 0.22, branches: [6, 8], reach: 0.4, stand: 0.12, tallPot: true },
  kengai: { id: 'kengai', name: 'Cascade', kanji: '懸崖', note: 'The trunk falls below the base of the pot, like a tree on a cliff.', length: [1.25, 1.5], girth: [0.05, 0.064], first: 0.2, branches: [6, 8], reach: 0.3, stand: 0.42, tallPot: true },
  bunjingi: { id: 'bunjingi', name: 'Literati', kanji: '文人木', note: 'A tall, slender, wandering trunk with a little foliage near the top.', length: [1.15, 1.35], girth: [0.03, 0.04], first: 0.62, branches: [3, 4], reach: 0.26, stand: 0, tallPot: false },
  hokidachi: { id: 'hokidachi', name: 'Broom', kanji: '箒立ち', note: 'A short straight trunk that divides into a fan of fine branches.', length: [0.34, 0.42], girth: [0.056, 0.07], first: 0.86, branches: [5, 7], reach: 1.75, stand: 0, tallPot: false }
}

export const SPECIES_ORDER: SpeciesId[] = ['pine', 'maple', 'juniper', 'sakura', 'elm']
export const STYLE_ORDER: StyleId[] = ['moyogi', 'chokkan', 'shakan', 'fukinagashi', 'hankengai', 'kengai', 'bunjingi', 'hokidachi']
