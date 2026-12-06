// The collection is kept in the browser between visits. Nothing leaves it.

import type { SpecimenData } from './specimen'
import type { Schedule } from './care'

export interface Settings {
  /** Show the can and the spray when a tree is watered. */
  waterAnim: boolean
  waterSound: boolean
  /** Leave the watering can standing on the table to be picked up. */
  showCan: boolean
  /** Tint this year's growth that has run past two internodes. */
  guide: boolean
}

export const defaultSettings = (): Settings => ({ waterAnim: true, waterSound: true, showCan: true, guide: false })

export interface SaveData {
  v: 1
  day: number
  sun: number
  speed: number
  focus: number
  nextId: number
  tidied: number
  schedule: Schedule
  settings: Settings
  trees: SpecimenData[]
}

const KEY = 'bonsai-garden-v1'

export function loadGame (): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) { return null }
    const d = JSON.parse(raw) as SaveData
    return d && d.v === 1 && Array.isArray(d.trees) && d.trees.length ? d : null
  } catch {
    return null
  }
}

export function saveGame (d: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
    return true
  } catch {
    // Storage is full or unavailable: the garden simply starts fresh next time.
    return false
  }
}

export function clearGame () {
  try { localStorage.removeItem(KEY) } catch { /* nothing to clear */ }
}
