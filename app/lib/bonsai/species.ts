// Species and styles. A species decides how the wood ramifies, what the
// bark and foliage look like and how the tree responds to care; a style
// decides the line of the trunk and where the branches sit on it.

export type SpeciesId = 'pine' | 'maple' | 'juniper' | 'sakura' | 'elm' | 'willow' | 'ginkgo' | 'azalea' | 'wisteria' | 'cedar' | 'ficus' | 'crabapple'
export type BarkId = 'pine' | 'maple' | 'juniper' | 'sakura' | 'elm'
export type StyleId = 'chokkan' | 'moyogi' | 'shakan' | 'fukinagashi' | 'hankengai' | 'kengai' | 'bunjingi' | 'hokidachi' | 'sokan' | 'kabudachi' | 'yoseue' | 'shidare' | 'ishizuki'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export type FoliageKind = 'needle' | 'scale' | 'leaf' | 'blossom' | 'hang' | 'none'

export interface FoliageLook {
  kind: FoliageKind
  texture: 'pine' | 'juniper' | 'maple' | 'elm' | 'cherryLeaf' | 'blossom' | 'willow' | 'ginkgo' | 'oval' | 'wisteria' | 'cedar' | 'berry'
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
  /** Which bark recipe to paint, and a tint over it. */
  bark?: BarkId
  barkTint?: string
  /** How strongly new shoots hang: 0 for most trees, high for a willow. */
  droop?: number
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
      spring: { kind: 'needle', texture: 'pine', colors: ['#3f7032', '#6d9a3f'], size: 0.105, perNode: 2 },
      summer: { kind: 'needle', texture: 'pine', colors: ['#2c5a2b', '#467a36'], size: 0.105, perNode: 2 },
      autumn: { kind: 'needle', texture: 'pine', colors: ['#2a5429', '#4a7434'], size: 0.105, perNode: 2 },
      winter: { kind: 'needle', texture: 'pine', colors: ['#27492a', '#3d6534'], size: 0.105, perNode: 2 }
    },
    styles: { moyogi: 4, shakan: 2, bunjingi: 2, chokkan: 2, kengai: 1, hankengai: 1, fukinagashi: 1, sokan: 1, ishizuki: 1 }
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
    styles: { moyogi: 4, hokidachi: 3, shakan: 1, chokkan: 1, sokan: 1, kabudachi: 2, yoseue: 2, ishizuki: 1 }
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
    styles: { kengai: 3, hankengai: 3, moyogi: 3, fukinagashi: 2, shakan: 2, bunjingi: 1, ishizuki: 2 }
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
    styles: { moyogi: 4, shakan: 3, chokkan: 1, hankengai: 1, shidare: 2 }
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
    styles: { hokidachi: 4, moyogi: 3, chokkan: 1, shakan: 1, yoseue: 2, kabudachi: 1 }
  },
  willow: {
    id: 'willow', name: 'Weeping willow', latin: 'Salix babylonica', kanji: '柳',
    blurb: 'Long shoots that hang like rain. Grows fast, drinks a great deal, and is cut back hard every winter.',
    conifer: false, bark: 'pine', barkTint: '#b9b3a6', droop: 0.6,
    twig: 0.0022, pipe: 2.2, seg: [0.04, 0.034, 0.03], maxOrder: 3, pitchLow: 28, pitchHigh: 62, tipUp: -30, every: 1,
    subRatio: 0.7, spread: 32, wander: 0.7, foliageDepth: 3, apical: 0.55, fork: 0.34, flush: 5, growth: 0.0078,
    light: 0.75, lightTol: 0.35, thirst: 0.125,
    foliage: {
      spring: { kind: 'hang', texture: 'willow', colors: ['#a9cf52', '#d2e27a'], size: 0.12, perNode: 3 },
      summer: { kind: 'hang', texture: 'willow', colors: ['#6f9e3a', '#93b84a'], size: 0.13, perNode: 3 },
      autumn: { kind: 'hang', texture: 'willow', colors: ['#c9b032', '#e0cc56'], size: 0.13, perNode: 3 },
      winter: none
    },
    styles: { shidare: 6, shakan: 1 }
  },
  ginkgo: {
    id: 'ginkgo', name: 'Ginkgo', latin: 'Ginkgo biloba', kanji: '銀杏',
    blurb: 'Fan-shaped leaves on stubby spurs, and branches that reach up like a flame. Turns pure gold for a week in autumn.',
    conifer: false, bark: 'elm', barkTint: '#c9c2b4',
    twig: 0.0032, pipe: 2.3, seg: [0.04, 0.032, 0.026], maxOrder: 3, pitchLow: 38, pitchHigh: 68, tipUp: 10, every: 1,
    subRatio: 0.6, spread: 26, wander: 0.45, foliageDepth: 2, apical: 0.6, fork: 0.3, flush: 3, growth: 0.005,
    light: 0.8, lightTol: 0.35, thirst: 0.085,
    foliage: {
      spring: { kind: 'leaf', texture: 'ginkgo', colors: ['#9ccc4a', '#c2de62'], size: 0.05, perNode: 3 },
      summer: { kind: 'leaf', texture: 'ginkgo', colors: ['#5c9632', '#84b444'], size: 0.054, perNode: 3 },
      autumn: { kind: 'leaf', texture: 'ginkgo', colors: ['#eab818', '#f6dc4c'], size: 0.054, perNode: 3 },
      winter: none
    },
    styles: { chokkan: 4, moyogi: 2, sokan: 2, hokidachi: 1 }
  },
  azalea: {
    id: 'azalea', name: 'Satsuki azalea', latin: 'Rhododendron indicum', kanji: '皐月',
    blurb: 'Small evergreen leaves, and in late spring so many flowers that the leaves disappear. Grows strongest low down, the opposite of most trees.',
    conifer: false, bark: 'maple', barkTint: '#b89478',
    twig: 0.0022, pipe: 2.15, seg: [0.034, 0.026, 0.02], maxOrder: 4, pitchLow: 14, pitchHigh: 46, tipUp: 8, every: 1,
    subRatio: 0.72, spread: 40, wander: 0.9, foliageDepth: 2, apical: 0.47, fork: 0.5, flush: 3, growth: 0.0052,
    light: 0.6, lightTol: 0.3, thirst: 0.1,
    foliage: {
      spring: { kind: 'blossom', texture: 'blossom', colors: ['#ff4f9a', '#ffb6d6'], size: 0.052, perNode: 3 },
      summer: { kind: 'leaf', texture: 'oval', colors: ['#3f7a34', '#5f9a40'], size: 0.034, perNode: 4 },
      autumn: { kind: 'leaf', texture: 'oval', colors: ['#44743a', '#7a8a3a'], size: 0.034, perNode: 4 },
      winter: { kind: 'leaf', texture: 'oval', colors: ['#3d5e38', '#6a5a3a'], size: 0.032, perNode: 3 }
    },
    styles: { moyogi: 3, kabudachi: 3, shakan: 1, hankengai: 1, ishizuki: 1 }
  },
  wisteria: {
    id: 'wisteria', name: 'Japanese wisteria', latin: 'Wisteria floribunda', kanji: '藤',
    blurb: 'A twisting vine trained as a tree, grown for one fortnight in spring when the flowers hang in long purple chains.',
    conifer: false, bark: 'juniper', barkTint: '#b3aa9c', droop: 0.2,
    twig: 0.003, pipe: 2.25, seg: [0.042, 0.034, 0.028], maxOrder: 3, pitchLow: 10, pitchHigh: 42, tipUp: 0, every: 1,
    subRatio: 0.66, spread: 44, wander: 1.5, foliageDepth: 2, apical: 0.56, fork: 0.34, flush: 3, growth: 0.007,
    light: 0.85, lightTol: 0.35, thirst: 0.115,
    foliage: {
      spring: { kind: 'hang', texture: 'wisteria', colors: ['#a884f0', '#d2bcff'], size: 0.15, perNode: 1 },
      summer: { kind: 'hang', texture: 'willow', colors: ['#5d9438', '#86b44a'], size: 0.1, perNode: 2 },
      autumn: { kind: 'hang', texture: 'willow', colors: ['#c8aa30', '#e2c850'], size: 0.1, perNode: 2 },
      winter: none
    },
    styles: { moyogi: 3, shakan: 2, shidare: 2, hankengai: 1 }
  },
  cedar: {
    id: 'cedar', name: 'Japanese cedar', latin: 'Cryptomeria japonica', kanji: '杉',
    blurb: 'A straight trunk and tier on tier of short branches: the tree of temple avenues. Bronzes in the cold and greens again in spring.',
    conifer: true, bark: 'juniper', barkTint: '#c2a892',
    twig: 0.0034, pipe: 2.4, seg: [0.034, 0.028, 0.022], maxOrder: 3, pitchLow: -4, pitchHigh: 30, tipUp: 14, every: 1,
    subRatio: 0.6, spread: 46, wander: 0.3, foliageDepth: 2, apical: 0.62, fork: 0.4, flush: 3, growth: 0.0046,
    light: 0.8, lightTol: 0.35, thirst: 0.09,
    foliage: {
      spring: { kind: 'scale', texture: 'cedar', colors: ['#4c8a3c', '#7cb04c'], size: 0.075, perNode: 2 },
      summer: { kind: 'scale', texture: 'cedar', colors: ['#356e34', '#55903e'], size: 0.075, perNode: 2 },
      autumn: { kind: 'scale', texture: 'cedar', colors: ['#3c6a34', '#6a8a3c'], size: 0.075, perNode: 2 },
      winter: { kind: 'scale', texture: 'cedar', colors: ['#5a6234', '#8a6a3a'], size: 0.075, perNode: 2 }
    },
    styles: { chokkan: 5, yoseue: 3, sokan: 2, kabudachi: 1 }
  },
  ficus: {
    id: 'ficus', name: 'Chinese banyan', latin: 'Ficus microcarpa', kanji: '榕',
    blurb: 'Glossy leaves and a fat, pale trunk that swells at the base. Tropical, evergreen, and happy indoors in less light than the others.',
    conifer: false, bark: 'maple', barkTint: '#dcd6cc',
    twig: 0.003, pipe: 2.05, seg: [0.04, 0.03, 0.024], maxOrder: 4, pitchLow: 16, pitchHigh: 52, tipUp: 6, every: 1,
    subRatio: 0.7, spread: 38, wander: 0.8, foliageDepth: 2, apical: 0.52, fork: 0.46, flush: 4, growth: 0.0064,
    light: 0.55, lightTol: 0.45, thirst: 0.09,
    foliage: {
      spring: { kind: 'leaf', texture: 'oval', colors: ['#3f8a34', '#74b44a'], size: 0.052, perNode: 3 },
      summer: { kind: 'leaf', texture: 'oval', colors: ['#2c6e30', '#4c9038'], size: 0.054, perNode: 3 },
      autumn: { kind: 'leaf', texture: 'oval', colors: ['#2c6a30', '#4a8a38'], size: 0.054, perNode: 3 },
      winter: { kind: 'leaf', texture: 'oval', colors: ['#2a6030', '#447e36'], size: 0.054, perNode: 3 }
    },
    styles: { moyogi: 3, kabudachi: 2, hokidachi: 2, ishizuki: 2, shakan: 1 }
  },
  crabapple: {
    id: 'crabapple', name: 'Hall crabapple', latin: 'Malus halliana', kanji: '海棠',
    blurb: 'White blossom in spring and, if the flowers are left alone, small red apples that hang on into autumn.',
    conifer: false, bark: 'sakura', barkTint: '#c4b4a4',
    twig: 0.003, pipe: 2.25, seg: [0.04, 0.032, 0.026], maxOrder: 3, pitchLow: 10, pitchHigh: 44, tipUp: 6, every: 1,
    subRatio: 0.68, spread: 42, wander: 0.9, foliageDepth: 2, apical: 0.55, fork: 0.38, flush: 3, growth: 0.006,
    light: 0.8, lightTol: 0.35, thirst: 0.1,
    foliage: {
      spring: { kind: 'blossom', texture: 'blossom', colors: ['#ffffff', '#ffd4e0'], size: 0.046, perNode: 4 },
      summer: { kind: 'leaf', texture: 'cherryLeaf', colors: ['#3f7e30', '#66a03c'], size: 0.06, perNode: 3 },
      autumn: { kind: 'leaf', texture: 'berry', colors: ['#e23a1c', '#f08a24'], size: 0.07, perNode: 3 },
      winter: none
    },
    styles: { moyogi: 4, shakan: 2, sokan: 1, hankengai: 1 }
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
  /** How many trunks rise from the one root, for the styles that have several. */
  trunks?: [number, number]
  /** Separate trunks planted across a tray. */
  forest?: boolean
  /** Branches arch over and hang. */
  weeping?: boolean
  /** The tree sits on a rock with its roots running down to the soil. */
  rock?: boolean
}

export const STYLES: Record<StyleId, Style> = {
  chokkan: { id: 'chokkan', name: 'Formal upright', kanji: '直幹', note: 'A straight, tapering trunk with the apex directly over the base.', length: [0.95, 1.1], girth: [0.062, 0.078], first: 0.3, branches: [7, 9], reach: 0.5, stand: 0, tallPot: false },
  moyogi: { id: 'moyogi', name: 'Informal upright', kanji: '模様木', note: 'The trunk moves in curves, with branches on the outside of each bend.', length: [0.95, 1.15], girth: [0.058, 0.076], first: 0.28, branches: [6, 8], reach: 0.46, stand: 0, tallPot: false },
  shakan: { id: 'shakan', name: 'Slanting', kanji: '斜幹', note: 'The whole tree leans, as if it grew toward the light.', length: [0.9, 1.1], girth: [0.055, 0.07], first: 0.3, branches: [5, 7], reach: 0.44, stand: 0, tallPot: false },
  fukinagashi: { id: 'fukinagashi', name: 'Windswept', kanji: '吹き流し', note: 'Trunk and branches all stream one way.', length: [0.9, 1.1], girth: [0.05, 0.066], first: 0.3, branches: [5, 7], reach: 0.55, stand: 0, tallPot: false },
  hankengai: { id: 'hankengai', name: 'Semi-cascade', kanji: '半懸崖', note: 'The trunk reaches out over the rim and dips to about the level of the pot.', length: [1.0, 1.2], girth: [0.052, 0.066], first: 0.22, branches: [6, 8], reach: 0.4, stand: 0.12, tallPot: true },
  kengai: { id: 'kengai', name: 'Cascade', kanji: '懸崖', note: 'The trunk falls below the base of the pot, like a tree on a cliff.', length: [1.25, 1.5], girth: [0.05, 0.064], first: 0.2, branches: [6, 8], reach: 0.3, stand: 0.42, tallPot: true },
  bunjingi: { id: 'bunjingi', name: 'Literati', kanji: '文人木', note: 'A tall, slender, wandering trunk with a little foliage near the top.', length: [1.15, 1.35], girth: [0.03, 0.04], first: 0.62, branches: [3, 4], reach: 0.26, stand: 0, tallPot: false },
  hokidachi: { id: 'hokidachi', name: 'Broom', kanji: '箒立ち', note: 'A short straight trunk that divides into a fan of fine branches.', length: [0.34, 0.42], girth: [0.056, 0.07], first: 0.86, branches: [5, 7], reach: 1.75, stand: 0, tallPot: false },
  sokan: { id: 'sokan', name: 'Twin trunk', kanji: '双幹', note: 'Two trunks from one root, one clearly the elder.', length: [0.95, 1.12], girth: [0.056, 0.072], first: 0.34, branches: [5, 7], reach: 0.4, stand: 0, tallPot: false, trunks: [2, 2] },
  kabudachi: { id: 'kabudachi', name: 'Clump', kanji: '株立ち', note: 'Several trunks rising from a single base, like a tree cut down and regrown.', length: [0.8, 1.0], girth: [0.04, 0.052], first: 0.4, branches: [4, 5], reach: 0.34, stand: 0, tallPot: false, trunks: [3, 5] },
  yoseue: { id: 'yoseue', name: 'Forest', kanji: '寄せ植え', note: 'Many trees in one tray, the tallest off-centre, read as a grove seen from far away.', length: [0.85, 1.05], girth: [0.026, 0.036], first: 0.45, branches: [4, 6], reach: 0.24, stand: 0, tallPot: false, trunks: [5, 7], forest: true },
  shidare: { id: 'shidare', name: 'Weeping', kanji: '枝垂れ', note: 'Branches rise a little and then fall, and the shoots hang straight down.', length: [0.85, 1.05], girth: [0.05, 0.066], first: 0.42, branches: [6, 8], reach: 0.5, stand: 0.1, tallPot: false, weeping: true },
  ishizuki: { id: 'ishizuki', name: 'Root over rock', kanji: '石付き', note: 'The tree clings to a stone and its roots run down the face of it to reach the soil.', length: [0.75, 0.92], girth: [0.048, 0.062], first: 0.3, branches: [5, 7], reach: 0.46, stand: 0, tallPot: false, rock: true }
}

export const SPECIES_ORDER: SpeciesId[] = ['pine', 'maple', 'juniper', 'sakura', 'elm', 'willow', 'ginkgo', 'azalea', 'wisteria', 'cedar', 'ficus', 'crabapple']
export const STYLE_ORDER: StyleId[] = ['moyogi', 'chokkan', 'shakan', 'fukinagashi', 'hankengai', 'kengai', 'bunjingi', 'hokidachi', 'sokan', 'kabudachi', 'yoseue', 'shidare', 'ishizuki']
