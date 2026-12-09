// A tree's code: the three things it grew from, written so that they can be
// copied, kept and typed back in. The same code always grows the same tree,
// in the same pot, on any machine: every choice the growth model makes is
// drawn from a generator started from the seed, never from the clock.
//
// A code describes the tree as it was first grown. What is done to it
// afterwards (cuts, wire, years) is saved with the collection, not in the code.

import { SPECIES, STYLES, type SpeciesId, type StyleId } from './species'

export interface TreeSpec { species: SpeciesId, style: StyleId, seed: number }

/** Seeds are whole numbers below this; it keeps them exact and the codes short. */
export const SEED_LIMIT = 2 ** 31

export function newSeed (): number { return Math.floor(Math.random() * SEED_LIMIT) }

export function treeCode (t: TreeSpec): string {
  return `${t.species}-${t.style}-${Math.floor(t.seed).toString(36)}`
}

/** Read a code back. Forgiving about case, spaces and the separator; null if it is not one. */
export function parseCode (text: string): TreeSpec | null {
  const parts = text.trim().toLowerCase().split(/[\s\-_.:/]+/).filter(Boolean)
  if (parts.length !== 3) { return null }
  const [species, style, digits] = parts as [string, string, string]
  if (!(species in SPECIES) || !(style in STYLES) || !/^[0-9a-z]{1,7}$/.test(digits)) { return null }
  // A species only grows in the styles that suit it.
  if (!((SPECIES[species as SpeciesId].styles as Record<string, number>)[style])) { return null }
  const seed = parseInt(digits, 36)
  if (!Number.isFinite(seed) || seed < 0 || seed >= SEED_LIMIT) { return null }
  return { species: species as SpeciesId, style: style as StyleId, seed }
}
