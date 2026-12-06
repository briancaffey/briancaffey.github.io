// The care model: water, food and health for one tree. It is a pure
// function of its inputs, so the same code runs the live trees and the
// year-ahead projection the statistics panel shows for a watering schedule.

import { clamp } from './rng'
import { SEASONS, type Season, type Species } from './species'

export const SEASON_DAYS = 30
export const YEAR_DAYS = SEASON_DAYS * 4
export const seasonOf = (day: number): Season => SEASONS[Math.floor(((day % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS / SEASON_DAYS)] as Season

/** How hard the tree pulls on its soil in each season. */
const THIRST: Record<Season, number> = { spring: 1, summer: 1.35, autumn: 0.75, winter: 0.3 }
/** Nutrients used per day at full vigour. */
const APPETITE: Record<Season, number> = { spring: 0.016, summer: 0.012, autumn: 0.007, winter: 0.001 }
const VIGOUR: Record<Season, number> = { spring: 1.25, summer: 1, autumn: 0.5, winter: 0.06 }

/** One feeding is a set of cakes that lasts this long and gives this much. */
export const CAKE_DAYS = 32
export const CAKE_YIELD = 0.42
/** Soil moisture below which the scheduler's "when dry" mode waters. */
export const DRY_AT = 0.3

export interface Care {
  /** Soil moisture, 0 dust to 1 saturated. */
  moisture: number
  /** Dissolved nutrients the roots can take up. Above 1 the soil is too rich. */
  nutrients: number
  /** Fertiliser cakes left on the soil, in feedings. */
  cakes: number
  /** Vigour, 0..1: follows water, air at the roots, light and food. */
  health: number
  /** How long the roots have been short of air, 0..1. */
  soggy: number
  /** Water still soaking in from the last watering. */
  pouring: number
  lastWater: number
  lastFeed: number
}

export const newCare = (): Care => ({ moisture: 0.7, nutrients: 0.6, cakes: 0.4, health: 1, soggy: 0, pouring: 0, lastWater: 0, lastFeed: 0 })

export interface Env { sun: number, season: Season, fill: number }

export interface Schedule {
  water: 'off' | 'dry' | 'days'
  waterEvery: number
  feed: 'off' | 'days'
  feedEvery: number
  /** Do not feed a dormant tree. */
  restInWinter: boolean
}

export const defaultSchedule = (): Schedule => ({ water: 'off', waterEvery: 7, feed: 'off', feedEvery: 40, restInWinter: true })

/** Moisture the tree and the air take from the pot in a day. */
export function waterUse (sp: Species, env: Env): number {
  return sp.thirst * (0.3 + 0.7 * env.sun) * (0.55 + 0.45 * Math.min(1, env.fill)) * THIRST[env.season]
}

export const lightScore = (sp: Species, sun: number) => clamp(1 - Math.max(0, Math.abs(sun - sp.light) - 0.12) / sp.lightTol)

export function waterScore (c: Care): number {
  return c.moisture < 0.2 ? c.moisture / 0.2 : 1
}

/** A thorough watering: until it runs from the drainage holes. */
export function pour (c: Care, day: number) {
  c.pouring = Math.max(c.pouring, 1 - c.moisture)
  c.lastWater = day
  // Every watering carries a little of what is dissolved out of the pot.
  c.nutrients *= 0.96
}

export function feed (c: Care, day: number) {
  c.cakes = Math.min(2.5, c.cakes + 1)
  c.lastFeed = day
}

/** What the schedule does for this tree today. Returns what it did. */
export function runSchedule (c: Care, s: Schedule, day: number, season: Season): { watered: boolean, fed: boolean } {
  let watered = false; let fed = false
  if (s.water === 'dry' ? c.moisture + c.pouring < DRY_AT : s.water === 'days' && day - c.lastWater >= s.waterEvery) {
    pour(c, day); watered = true
  }
  if (s.feed === 'days' && day - c.lastFeed >= s.feedEvery && !(s.restInWinter && season === 'winter')) {
    feed(c, day); fed = true
  }
  return { watered, fed }
}

/**
 * Advance one tree by `days` (which may be a fraction). Returns the growth
 * the conditions allow, 0 to about 1.2.
 */
export function stepCare (c: Care, sp: Species, env: Env, days: number): number {
  if (days <= 0) { return 0 }
  if (c.pouring > 0) {
    // Water soaks in over about a tenth of a day.
    const take = Math.min(c.pouring, days * 10)
    c.pouring -= take
    c.moisture = Math.min(1, c.moisture + take)
  }
  c.moisture = Math.max(0, c.moisture - waterUse(sp, env) * days)

  // Roots need air. Soil that never dries below "wet" suffocates them
  // slowly; it recovers as the pot dries out.
  if (c.moisture > 0.88) {
    c.soggy = Math.min(1, c.soggy + 0.07 * days * (c.moisture - 0.88) / 0.12)
  } else if (c.moisture < 0.7) {
    c.soggy = Math.max(0, c.soggy - 0.07 * days)
  }

  // Cakes dissolve a little with every day; the tree eats what it grows on.
  if (c.cakes > 0) {
    // Every cake on the soil dissolves at its own pace, so piling them on feeds faster.
    const gone = Math.min(c.cakes, days / CAKE_DAYS * Math.max(1, c.cakes))
    c.cakes -= gone
    c.nutrients += gone * CAKE_YIELD
  }
  c.nutrients = clamp(c.nutrients - APPETITE[env.season] * (0.4 + 0.6 * c.health) * days, 0, 1.6)

  const light = lightScore(sp, env.sun)
  const water = waterScore(c)
  const rot = 1 - 0.75 * c.soggy
  const burn = 1 - clamp((c.nutrients - 1.15) * 1.6)
  const target = Math.min(0.35 + 0.65 * light, 0.2 + 0.8 * water, rot, burn)
  c.health += (target - c.health) * (1 - Math.exp(-days / 5))
  return c.health * water * (0.4 + 0.6 * light) * (0.45 + 0.55 * Math.min(1, c.nutrients)) * VIGOUR[env.season]
}

export type Verdict = 'ok' | 'dry' | 'wet' | 'hungry' | 'rich'

export interface Outlook {
  /** One verdict per season, spring first. */
  seasons: Verdict[]
  /** Lowest health reached over the year. */
  worst: number
  waterings: number
  feedings: number
}

/**
 * Run the care model a year ahead for one tree under a schedule, and say
 * how each season goes. Nothing is watered by hand in the projection.
 */
export function outlook (start: Care, sp: Species, sun: number, fill: number, s: Schedule, today: number): Outlook {
  const c = { ...start }
  const first = Math.ceil(today / SEASON_DAYS) * SEASON_DAYS
  // Settle into the schedule for the rest of this season before judging it.
  for (let d = today; d < first; d++) {
    runSchedule(c, s, d, seasonOf(d))
    stepCare(c, sp, { sun, fill, season: seasonOf(d) }, 1)
  }
  const tally = SEASONS.map(() => ({ dry: 0, wet: 0, hungry: 0, rich: 0 }))
  let worst = 1; let waterings = 0; let feedings = 0
  // Two years: the first lets food and wetness reach their rhythm, the second is scored.
  for (let d = first; d < first + YEAR_DAYS * 2; d++) {
    const season = seasonOf(d)
    const did = runSchedule(c, s, d, season)
    stepCare(c, sp, { sun, fill, season }, 1)
    if (d < first + YEAR_DAYS) { continue }
    if (did.watered) { waterings++ }
    if (did.fed) { feedings++ }
    const t = tally[SEASONS.indexOf(season)] as { dry: number, wet: number, hungry: number, rich: number }
    if (c.moisture < 0.12) { t.dry++ }
    if (c.soggy > 0.45) { t.wet++ }
    if (c.nutrients < 0.12 && season !== 'winter') { t.hungry++ }
    if (c.nutrients > 1.15) { t.rich++ }
    worst = Math.min(worst, c.health)
  }
  const seasons = tally.map((t): Verdict => t.dry > 3 ? 'dry' : t.wet > 5 ? 'wet' : t.rich > 5 ? 'rich' : t.hungry > 12 ? 'hungry' : 'ok')
  return { seasons, worst, waterings, feedings }
}
