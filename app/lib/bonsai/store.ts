// The collection and the photo book are kept in the browser between visits.
// Nothing leaves it.
//
// The main copy is in IndexedDB, which holds far more than localStorage and
// can store photographs as they are. A second copy of the collection goes to
// localStorage, because that write is synchronous and so still succeeds when
// a tab is closed in a hurry. On load, whichever copy is newer wins.

import type { SpecimenData } from './specimen'
import type { Schedule } from './care'

export type TableWood = 'walnut' | 'keyaki' | 'cedar' | 'ebony'
export type ToolId = 'shears' | 'cutter' | 'saw' | 'tweezers' | 'wire' | 'knife'

export interface Settings {
  /** Show the can and the spray when a tree is watered. */
  waterAnim: boolean
  waterSound: boolean
  /** Leave the watering can standing on the table to be picked up. */
  showCan: boolean
  /** Tint this year's growth that has run past two internodes. */
  guide: boolean
  tableWood: TableWood
  tool: ToolId
  /** Show the key for each control on its button. */
  keys: boolean
  /** How readily a cut jumps to the base of a branch: 0 never, 1 when very close, 2 from further off. */
  snap: 0 | 1 | 2
}

export const defaultSettings = (): Settings => ({ waterAnim: true, waterSound: true, showCan: true, guide: false, tableWood: 'walnut', tool: 'shears', keys: true, snap: 1 })

export interface SaveData {
  v: 2
  /** When this copy was written, in milliseconds. */
  at: number
  day: number
  sun: number
  speed: number
  focus: number
  nextId: number
  tidied: number
  schedule: Schedule
  settings: Settings
  /** The photograph hung in the alcove, if any. */
  wallPhoto: number
  trees: SpecimenData[]
}

export interface Photo { id: number, at: number, day: number, title: string, blob: Blob }

const DB = 'bonsai-garden'
const KEY = 'bonsai-garden-v2'
const OLD_KEY = 'bonsai-garden-v1'

let opening: Promise<IDBDatabase | null> | null = null

function open (): Promise<IDBDatabase | null> {
  if (opening) { return opening }
  opening = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('state')) { db.createObjectStore('state') }
        if (!db.objectStoreNames.contains('photos')) { db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }) }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return opening
}

function run<T> (store: 'state' | 'photos', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(db => new Promise<T | null>((resolve) => {
    if (!db) { resolve(null); return }
    try {
      const tx = db.transaction(store, mode)
      const req = fn(tx.objectStore(store))
      // A write counts only once the transaction has committed.
      if (mode === 'readwrite') { tx.oncomplete = () => resolve(req.result) } else { req.onsuccess = () => resolve(req.result) }
      tx.onerror = () => resolve(null)
      tx.onabort = () => resolve(null)
    } catch {
      resolve(null)
    }
  }))
}

function fromLocal (): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)
    if (!raw) { return null }
    const d = JSON.parse(raw) as SaveData
    return d && Array.isArray(d.trees) && d.trees.length ? d : null
  } catch {
    return null
  }
}

const valid = (d: SaveData | null | undefined): d is SaveData => !!d && Array.isArray(d.trees) && d.trees.length > 0

export async function loadGame (): Promise<SaveData | null> {
  const a = await run<SaveData>('state', 'readonly', s => s.get('game'))
  const b = fromLocal()
  if (valid(a) && valid(b)) { return (b.at ?? 0) > (a.at ?? 0) ? b : a }
  return valid(a) ? a : valid(b) ? b : null
}

/** The quick copy. Safe to call while the page is closing. */
export function saveLocal (d: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
    localStorage.removeItem(OLD_KEY)
    return true
  } catch {
    // Too big for localStorage: the IndexedDB copy is the one that counts.
    try { localStorage.removeItem(KEY) } catch { /* nothing to remove */ }
    return false
  }
}

export async function saveGame (d: SaveData): Promise<boolean> {
  const local = saveLocal(d)
  const ok = await run('state', 'readwrite', s => s.put(d, 'game'))
  return ok !== null || local
}

/** Ask the browser not to clear this site's storage when it runs short of space. */
export async function keepStorage (): Promise<boolean> {
  try {
    if (navigator.storage?.persist) { return (await navigator.storage.persisted()) || await navigator.storage.persist() }
  } catch { /* not supported */ }
  return false
}

export async function addPhoto (p: Omit<Photo, 'id'>): Promise<number> {
  return (await run('photos', 'readwrite', s => s.add(p)) as number | null) ?? -1
}

export async function listPhotos (): Promise<Photo[]> {
  return (await run<Photo[]>('photos', 'readonly', s => s.getAll())) ?? []
}

export async function getPhoto (id: number): Promise<Photo | null> {
  return (await run<Photo>('photos', 'readonly', s => s.get(id))) ?? null
}

export async function deletePhoto (id: number): Promise<void> {
  await run('photos', 'readwrite', s => s.delete(id))
}
