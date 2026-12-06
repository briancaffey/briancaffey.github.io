// Seeded randomness and noise. Everything the simulator generates (tree
// shape, bark, leaves, room textures) comes from these, so a seed always
// produces the same tree.

export type Rng = () => number

/** mulberry32: small, fast, good enough for geometry. */
export function makeRng (seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const rand = (r: Rng, lo: number, hi: number) => lo + (hi - lo) * r()
export const randInt = (r: Rng, lo: number, hi: number) => Math.floor(rand(r, lo, hi + 1))
export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)] as T
export const gauss = (r: Rng) => (r() + r() + r() + r() - 2) / 0.577
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Integer hash to [0, 1). */
export function hash3 (x: number, y: number, z: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** 3D value noise in [-1, 1]. */
export function noise3 (x: number, y: number, z: number, seed = 0): number {
  const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z)
  const u = fade(x - xi); const v = fade(y - yi); const w = fade(z - zi)
  const c = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k, seed)
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u)
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u)
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u)
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u)
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 2 - 1
}

export function fbm3 (x: number, y: number, z: number, octaves = 4, seed = 0): number {
  let amp = 0.5; let sum = 0; let norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x, y, z, seed + o * 17)
    norm += amp
    x *= 2.03; y *= 2.03; z *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

/**
 * Tileable 2D value noise in [0, 1]. `px`/`py` are the integer periods, so
 * a texture sampled over [0, px) x [0, py) wraps without a seam.
 */
export function pnoise2 (x: number, y: number, px: number, py: number, seed = 0): number {
  const xi = Math.floor(x); const yi = Math.floor(y)
  const u = fade(x - xi); const v = fade(y - yi)
  const m = (a: number, p: number) => ((a % p) + p) % p
  const c = (i: number, j: number) => hash3(m(xi + i, px), m(yi + j, py), 0, seed)
  return lerp(lerp(c(0, 0), c(1, 0), u), lerp(c(0, 1), c(1, 1), u), v)
}

export function pfbm2 (x: number, y: number, px: number, py: number, octaves = 4, seed = 0): number {
  let amp = 0.5; let sum = 0; let norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * pnoise2(x, y, px, py, seed + o * 31)
    norm += amp
    x *= 2; y *= 2; px *= 2; py *= 2
    amp *= 0.5
  }
  return sum / norm
}

/**
 * Tileable Worley (cellular) noise. Returns the distances to the nearest and
 * second-nearest feature points and a hash of the nearest cell; `f2 - f1` is
 * small along cell borders, which is what makes bark fissures.
 */
export function pworley2 (x: number, y: number, px: number, py: number, seed = 0): { f1: number, f2: number, id: number } {
  const xi = Math.floor(x); const yi = Math.floor(y)
  let f1 = 9; let f2 = 9; let id = 0
  const m = (a: number, p: number) => ((a % p) + p) % p
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i; const cy = yi + j
      const wx = m(cx, px); const wy = m(cy, py)
      const fx = cx + hash3(wx, wy, 1, seed)
      const fy = cy + hash3(wx, wy, 2, seed)
      const d = Math.hypot(fx - x, fy - y)
      if (d < f1) { f2 = f1; f1 = d; id = hash3(wx, wy, 3, seed) } else if (d < f2) { f2 = d }
    }
  }
  return { f1, f2, id }
}
