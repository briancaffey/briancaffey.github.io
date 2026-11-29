// Settings for the lapidary scenes. Kept apart from scene.ts so the page can show the
// controls without loading three.js.

import { DEFAULT_SET } from './engine'
import type { SetOptions } from './engine'
import { DEFAULT_EARTH } from './earth'
import { DEFAULT_RECIPE } from './stones'
import type { StoneRecipe } from './stones'

export const GEM_BASE = '/static/gem-globe'

export type Subject = 'globe' | 'figure' | 'stone'

export interface OrbPreset {
  name: string
  color: string
  // metal: a mirror under the stones. clear: you can see through the globe. Otherwise matte.
  kind: 'metal' | 'matte' | 'clear' | 'none'
  roughness: number
  ior: number
  glow: number
  // How much room light a matte orb sends back up through the stones.
  albedo: number
}

export const ORBS: Record<string, OrbPreset> = {
  gold: { name: 'Gold', color: '#ffc558', kind: 'metal', roughness: 0.42, ior: 1, glow: 0, albedo: 0.5 },
  platinum: { name: 'Platinum', color: '#e9e9f0', kind: 'metal', roughness: 0.4, ior: 1, glow: 0, albedo: 0.5 },
  rose: { name: 'Rose gold', color: '#f0a98f', kind: 'metal', roughness: 0.42, ior: 1, glow: 0, albedo: 0.5 },
  rhodium: { name: 'Black rhodium', color: '#3c3c46', kind: 'metal', roughness: 0.35, ior: 1, glow: 0, albedo: 0.5 },
  porcelain: { name: 'Porcelain', color: '#f4efe4', kind: 'matte', roughness: 0.45, ior: 1, glow: 0, albedo: 0.42 },
  obsidian: { name: 'Obsidian', color: '#08080a', kind: 'matte', roughness: 0.08, ior: 1, glow: 0, albedo: 0.5 },
  glass: { name: 'Solid glass', color: '#e6f6f4', kind: 'clear', roughness: 0, ior: 1.5, glow: 0, albedo: 0.5 },
  hollow: { name: 'Hollow', color: '#ffffff', kind: 'none', roughness: 0, ior: 1, glow: 0, albedo: 0.5 },
  lantern: { name: 'Lantern', color: '#ffb45a', kind: 'matte', roughness: 0.6, ior: 1, glow: 1.1, albedo: 0.12 }
}

export const ENVIRONMENTS: Record<string, { name: string, file: string }> = {
  lounge: { name: 'Wooden lounge', file: 'env/wooden_lounge_1k.hdr' },
  loft: { name: 'Studio loft', file: 'env/photo_studio_loft_hall_1k.hdr' }
}

// How hard the scene works. Chosen by the visitor; the only thing guessed is whether to
// start a touch device one step lower.
export interface Quality {
  name: string
  // Stones on the globe and on a figure.
  globe: number
  figure: number
  // Planes each stone may spend.
  facets: number
  // Times light is followed around the inside of a stone.
  bounces: number
  // Most device pixels drawn per CSS pixel.
  pixelRatio: number
  shadow: number
  about: string
}

export const QUALITIES: Record<string, Quality> = {
  low: { name: 'Low', globe: 6000, figure: 4000, facets: 22, bounces: 3, pixelRatio: 1, shadow: 1024, about: 'Phones and older laptops' },
  medium: { name: 'Medium', globe: 14000, figure: 8000, facets: 30, bounces: 5, pixelRatio: 1.5, shadow: 2048, about: 'Most laptops' },
  high: { name: 'High', globe: 28000, figure: 16000, facets: 38, bounces: 6, pixelRatio: 2, shadow: 2048, about: 'A recent laptop or desktop' },
  ultra: { name: 'Ultra', globe: 56000, figure: 30000, facets: 46, bounces: 8, pixelRatio: 2, shadow: 4096, about: 'A desktop graphics card' }
}

export const MOTIONS: Record<string, string> = {
  still: 'Still',
  breathe: 'Breathe',
  wave: 'Wave',
  assemble: 'Assemble'
}

export interface GemParams extends SetOptions {
  quality: string
  // Earth and figure share these; each surface reads the ones it understands.
  palette: string
  cutMix: string
  detail: number
  relief: number
  match: number
  // Light inside the stones.
  bounces: number
  refraction: number
  fire: number
  saturation: number
  // The lighting rig: three small lamps, the room around them, and the camera's exposure.
  sparkle: number
  lampSize: number
  lampAngle: number
  lampHeight: number
  warmth: number
  keyLight: number
  roomLight: number
  exposure: number
  bloom: number
  // What the stones sit on.
  orb: string
  orbColor: string
  glow: number
  environment: string
  backgroundBlur: number
  spin: number
  table: boolean
  motion: string
  // Let the page lower the resolution when frames get slow.
  autoResolution: boolean
  // The stone picker.
  recipe: StoneRecipe
  // Which model a figure is cut from.
  model: string
}

export const DEFAULT_PARAMS: GemParams = {
  ...DEFAULT_SET,
  quality: 'medium',
  palette: DEFAULT_EARTH.palette,
  cutMix: DEFAULT_EARTH.cutMix,
  detail: 1,
  relief: 1,
  match: 0.55,
  bounces: 5,
  refraction: 1,
  fire: 1,
  saturation: 1,
  sparkle: 0.55,
  lampSize: 1,
  lampAngle: 0,
  lampHeight: 0,
  warmth: 0,
  keyLight: 1,
  roomLight: 1,
  exposure: 0.8,
  bloom: 0.07,
  orb: 'gold',
  orbColor: ORBS.gold!.color,
  glow: 0,
  environment: 'lounge',
  backgroundBlur: 0.18,
  spin: 0.1,
  table: true,
  motion: 'still',
  autoResolution: true,
  recipe: { ...DEFAULT_RECIPE },
  model: ''
}

export const LAYOUT_KEYS: (keyof GemParams)[] = ['count', 'seed', 'variety', 'gap', 'height', 'irregularity', 'fill', 'facets', 'palette', 'cutMix', 'detail', 'relief', 'match', 'model']
