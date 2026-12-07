// Textures that only the room uses: paper, cloth, glaze, boards, the soft
// shade under things. Painted on canvases at load, like everything else.
// Canvas filters are avoided on purpose (Safari has none).

import type { CanvasTexture } from 'three'
import { makeRng, rand, clamp, smooth, pfbm2, pnoise2, pworley2, type Rng } from './rng'
import { canvas, tex, paint, normalFromHeight, type Surface } from './textures'

const MINCHO = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Songti SC", serif'

/** Handmade paper: an uneven ground with long pale fibres in it. */
function washi (ctx: CanvasRenderingContext2D, W: number, H: number, r: Rng, base: string, fibres = 1) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 16; i++) {
    const x = rand(r, 0, W); const y = rand(r, 0, H); const rad = rand(r, W * 0.15, W * 0.55)
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, r() < 0.5 ? 'rgba(120,96,56,0.07)' : 'rgba(255,255,250,0.09)'); g.addColorStop(1, 'rgba(128,128,128,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  const n = Math.round(W * H / 900 * fibres)
  ctx.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const x = rand(r, 0, W); const y = rand(r, 0, H)
    ctx.strokeStyle = r() < 0.62 ? `rgba(255,253,244,${rand(r, 0.1, 0.4)})` : `rgba(140,112,72,${rand(r, 0.05, 0.2)})`
    ctx.lineWidth = rand(r, 0.4, 1.2)
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + rand(r, -22, 22), y + rand(r, -22, 22), x + rand(r, -40, 40), y + rand(r, -40, 40))
    ctx.stroke()
  }
}

/**
 * The paper of one shoji panel, seen from the room. The lattice is real
 * geometry in front of it; here the paper is only a little duller where each
 * bar lies against it, and brighter in the middle of each pane.
 */
export function shojiPaperTexture (cols: number, rows: number, seed: number): CanvasTexture {
  const W = 512; const H = 1024
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  washi(ctx, W, H, r, '#f3ebd6')
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, 'rgba(255,251,238,0.3)'); g.addColorStop(0.55, 'rgba(255,250,235,0)'); g.addColorStop(1, 'rgba(176,152,110,0.3)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const edge = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    const lg = ctx.createLinearGradient(x0, y0, x1, y1)
    lg.addColorStop(0, `rgba(96,74,44,${a})`); lg.addColorStop(1, 'rgba(96,74,44,0)')
    ctx.fillStyle = lg
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H)
  }
  const soft = 16
  for (let i = 0; i <= cols; i++) {
    const x = W * i / cols
    edge(x, 0, x + soft, 0, 0.3); edge(x, 0, x - soft, 0, 0.3)
  }
  for (let j = 0; j <= rows; j++) {
    const y = H * j / rows
    edge(0, y, 0, y + soft, 0.3); edge(0, y, 0, y - soft, 0.3)
  }
  // Old paper: a patch or two where a pane was mended with a newer sheet.
  for (let i = 0; i < 2; i++) {
    const px = Math.floor(rand(r, 0, cols)); const py = Math.floor(rand(r, 0, rows))
    ctx.fillStyle = 'rgba(255,253,246,0.2)'
    ctx.fillRect(W * px / cols, H * py / rows, W / cols, H / rows)
  }
  return tex(c, { repeat: false })
}

/** Paper behind the round window: darker toward the rim, where the wall shades it. */
export function moonPaperTexture (seed: number): CanvasTexture {
  const W = 512
  const { c, ctx } = canvas(W, W)
  const r = makeRng(seed)
  washi(ctx, W, W, r, '#f1e8d2')
  const g = ctx.createRadialGradient(W / 2, W / 2, W * 0.3, W / 2, W / 2, W / 2)
  g.addColorStop(0, 'rgba(80,60,30,0)'); g.addColorStop(0.8, 'rgba(80,60,30,0.12)'); g.addColorStop(1, 'rgba(60,44,22,0.55)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, W)
  const lg = ctx.createLinearGradient(0, 0, 0, W)
  lg.addColorStop(0, 'rgba(255,252,240,0.2)'); lg.addColorStop(1, 'rgba(150,128,90,0.25)')
  ctx.fillStyle = lg; ctx.fillRect(0, 0, W, W)
  return tex(c, { repeat: false })
}

/** One face of the floor lantern: warm paper, brightest where the flame stands behind it. */
export function lanternPaperTexture (seed: number): CanvasTexture {
  const W = 128; const H = 256
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  washi(ctx, W, H, r, '#f6e6c0', 1.6)
  ctx.save(); ctx.translate(W / 2, H * 0.6); ctx.scale(1, 1.7)
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, W * 0.75)
  g.addColorStop(0, 'rgba(255,250,225,0.5)'); g.addColorStop(0.35, 'rgba(255,220,150,0)'); g.addColorStop(1, 'rgba(150,84,26,0.55)')
  ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 2, H * 2)
  ctx.restore()
  for (const x of [0, W]) {
    const lg = ctx.createLinearGradient(x, 0, x ? W - 12 : 12, 0)
    lg.addColorStop(0, 'rgba(110,60,20,0.4)'); lg.addColorStop(1, 'rgba(110,60,20,0)')
    ctx.fillStyle = lg; ctx.fillRect(x ? W - 12 : 0, 0, 12, H)
  }
  return tex(c)
}

/**
 * Lay a wood surface out as boards: each board takes a different stretch of
 * the grain and a slightly different tone, with a dark joint between.
 */
export function boardsSurface (src: Surface, n: number, seed: number, joint = 0.8): Surface {
  const W = 512
  const r = makeRng(seed)
  const col = src.map.image as HTMLCanvasElement
  const nor = src.normalMap.image as HTMLCanvasElement
  const a = canvas(W, W); const b = canvas(W, W)
  const bw = W / n
  for (let i = 0; i < n; i++) {
    const sx = Math.floor(rand(r, 0, W - bw)); const sy = Math.floor(rand(r, 0, W))
    for (const [dst, img] of [[a.ctx, col], [b.ctx, nor]] as const) {
      dst.drawImage(img, sx, 0, bw, W, i * bw, -sy, bw, W)
      dst.drawImage(img, sx, 0, bw, W, i * bw, W - sy, bw, W)
    }
    a.ctx.fillStyle = r() < 0.5 ? `rgba(20,10,4,${rand(r, 0, 0.22)})` : `rgba(255,224,170,${rand(r, 0, 0.1)})`
    a.ctx.fillRect(i * bw, 0, bw, W)
    a.ctx.fillStyle = `rgba(8,5,3,${joint})`; a.ctx.fillRect(i * bw - 1, 0, 2.5, W)
    a.ctx.fillStyle = 'rgba(255,230,190,0.1)'; a.ctx.fillRect(i * bw + 2, 0, 1.5, W)
    // The joint is a small groove: the normals lean into it from both sides.
    b.ctx.fillStyle = 'rgb(205,128,215)'; b.ctx.fillRect(i * bw - 2.5, 0, 2, W)
    b.ctx.fillStyle = 'rgb(50,128,215)'; b.ctx.fillRect(i * bw + 0.5, 0, 2, W)
  }
  // The first joint straddles the edge of the tile.
  a.ctx.fillStyle = `rgba(8,5,3,${joint})`; a.ctx.fillRect(W - 1, 0, 1, W)
  return { map: tex(a.c, { aniso: 16 }), normalMap: tex(b.c, { srgb: false, aniso: 16 }), roughness: src.roughness }
}

/** Plain-woven cotton, pale, to be dyed by drawing over it. Returns the shading and the relief. */
function weave (seed: number) {
  const W = 256; const T = 64
  return paint(W, W, (u, v) => {
    const x = u * T; const y = v * T
    const over = (Math.floor(x) + Math.floor(y)) % 2 === 0
    const fx = x % 1; const fy = y % 1
    const across = over ? fy : fx; const along = over ? fx : fy
    const dome = Math.sin(across * Math.PI) * (0.7 + 0.3 * Math.sin(along * Math.PI))
    const slub = pfbm2(u * (over ? 8 : 96), v * (over ? 96 : 8), over ? 8 : 96, over ? 96 : 8, 2, seed)
    const tone = pfbm2(u * 3, v * 3, 3, 3, 3, seed + 5)
    const k = clamp(0.62 + 0.26 * dome + 0.16 * (slub - 0.5) + 0.2 * (tone - 0.5)) * 255
    return { c: [k, k, k], h: dome * 0.8 + slub * 0.2 }
  })
}

export type ClothPattern = 'kasuri' | 'stripe'

/** Cushion cloth: dyed cotton with a woven pattern (splashed crosses, or fine stripes). */
export function clothSurface (base: string, ink: string, pattern: ClothPattern, seed: number): Surface {
  const W = 256
  const w = weave(seed)
  const { c, ctx } = canvas(W, W)
  const r = makeRng(seed)
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, W)
  ctx.strokeStyle = ink; ctx.fillStyle = ink
  if (pattern === 'kasuri') {
    // Well-curb crosses, their ends feathered the way tied-and-dyed thread blurs.
    const step = W / 4
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const cx = (i + 0.5 + (j % 2) * 0.5) * step; const cy = (j + 0.5) * step
        for (const wrap of [0, -W]) {
          for (let k = 0; k < 40; k++) {
            const t = rand(r, -1, 1); const off = r() < 0.5 ? -5 : 5
            const vertical = r() < 0.5
            ctx.globalAlpha = rand(r, 0.25, 0.8) * (1 - Math.abs(t) * 0.6)
            const len = rand(r, 2, 6)
            if (vertical) { ctx.fillRect(cx + wrap + off - 1, cy + t * 15 - len / 2, 2, len) } else { ctx.fillRect(cx + wrap + t * 15 - len / 2, cy + off - 1, len, 2) }
          }
        }
      }
    }
  } else {
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.5) * W / 16
      ctx.globalAlpha = rand(r, 0.25, 0.6)
      ctx.fillRect(x - 1, 0, i % 4 === 0 ? 3 : 1.5, W)
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'multiply'
  ctx.drawImage(w.c, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  return { map: tex(c), normalMap: tex(normalFromHeight(w.height, W, W, 2.2), { srgb: false }), roughness: 0.95 }
}

/**
 * Fine grain for fired clay, lacquer and glaze: nearly white, with small pits
 * and iron specks, so a material's colour multiplies it and nothing is flat.
 */
export function speckleSurface (seed: number): Surface {
  const W = 256
  const p = paint(W, W, (u, v) => {
    const fine = pfbm2(u * 40, v * 40, 40, 40, 3, seed)
    const cloud = pfbm2(u * 4, v * 4, 4, 4, 3, seed + 3)
    const w = pworley2(u * 36, v * 36, 36, 36, seed + 7)
    const speck = w.id > 0.9 ? smooth(0.2, 0.05, w.f1) : 0
    const k = clamp(0.8 + 0.14 * (fine - 0.5) + 0.2 * (cloud - 0.5) - speck * 0.3) * 255
    return { c: [k, k * (1 - speck * 0.1), k * (1 - speck * 0.15)], h: fine * 0.6 + cloud * 0.4 - speck * 0.8 }
  })
  return { map: tex(p.c), normalMap: tex(normalFromHeight(p.height, W, W, 1.1), { srgb: false }), roughness: 0.6 }
}

/**
 * A glaze that has run: a dark body, a paler glaze poured over the shoulder
 * and dripping down, and a bare clay foot. `u` goes round the pot, `v` up it.
 */
export function glazeTexture (seed: number, body: [string, string], pour: string, clay: string): CanvasTexture {
  const W = 256; const H = 256
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, body[1]); g.addColorStop(0.5, body[0]); g.addColorStop(1, body[0])
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  // Mottling in the body glaze.
  for (let i = 0; i < 900; i++) {
    const x = rand(r, 0, W); const y = rand(r, 0, H)
    ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${rand(r, 0.01, 0.05)})` : `rgba(0,0,0,${rand(r, 0.02, 0.09)})`
    ctx.beginPath(); ctx.ellipse(x, y, rand(r, 1, 5), rand(r, 2, 12), 0, 0, Math.PI * 2); ctx.fill()
  }
  // The poured glaze: an uneven skirt from the top, with a few long runs.
  const runs = [0, 1, 2, 3, 4].map(() => ({ x: rand(r, 0, W), len: rand(r, 0.08, 0.3) * H, wide: rand(r, 7, 16) }))
  const skirt = (x: number) => {
    let y = H * (0.3 + 0.09 * pnoise2(x / W * 5, 0.5, 5, 1, seed) + 0.04 * pnoise2(x / W * 16, 0.5, 16, 1, seed + 1))
    for (const run of runs) {
      const d = Math.min(Math.abs(x - run.x), W - Math.abs(x - run.x))
      y += run.len * Math.exp(-(d * d) / (run.wide * run.wide))
    }
    return y
  }
  for (let x = 0; x < W; x++) {
    const y = skirt(x)
    const lg = ctx.createLinearGradient(0, 0, 0, y)
    lg.addColorStop(0, pour); lg.addColorStop(0.5, pour); lg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = lg; ctx.globalAlpha = 0.9; ctx.fillRect(x, 0, 1, y)
  }
  ctx.globalAlpha = 1
  // Bare foot, where the potter held it.
  ctx.fillStyle = clay
  ctx.beginPath(); ctx.moveTo(0, H)
  for (let x = 0; x <= W; x += 4) { ctx.lineTo(x, H * (0.955 - 0.012 * pnoise2(x / W * 6, 0.2, 6, 1, seed + 4))) }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill()
  return tex(c)
}

/**
 * Soft shade under something that stands on a surface. `rect` is for things
 * with corners (a table, a tray, a cushion); the game's own round blob stays
 * for pots.
 */
export function shadeTexture (shape: 'rect' | 'round'): CanvasTexture {
  const W = 128
  const { c, ctx } = canvas(W, W)
  const img = ctx.createImageData(W, W)
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const u = Math.abs((x + 0.5) / W * 2 - 1); const v = Math.abs((y + 0.5) / W * 2 - 1)
      const m = shape === 'rect' ? Math.pow(Math.pow(u, 6) + Math.pow(v, 6), 1 / 6) : Math.hypot(u, v)
      const a = Math.pow(1 - smooth(0.42, 1, m), 1.6)
      img.data[(y * W + x) * 4 + 3] = a * 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return tex(c, { repeat: false })
}

/**
 * What stands between the sun and the open screens: bamboo. Stems, twigs and
 * fans of leaves, thick at the top and open below, with clear gaps so the
 * light falls in pools. Only its shadow is ever seen.
 */
export function leafShadowTexture (seed: number): CanvasTexture {
  const W = 512
  const { c, ctx } = canvas(W, W)
  const r = makeRng(seed)
  ctx.clearRect(0, 0, W, W)
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000'; ctx.lineCap = 'round'
  const leaf = (x: number, y: number, ang: number, len: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang)
    ctx.beginPath(); ctx.moveTo(0, 0)
    ctx.bezierCurveTo(len * 0.25, -len * 0.085, len * 0.6, -len * 0.075, len, 0)
    ctx.bezierCurveTo(len * 0.6, len * 0.06, len * 0.25, len * 0.075, 0, 0)
    ctx.fill(); ctx.restore()
  }
  const fan = (x: number, y: number, dir: number, size: number) => {
    const k = 2 + Math.floor(r() * 3)
    for (let i = 0; i < k; i++) { leaf(x, y, dir + (i - (k - 1) / 2) * rand(r, 0.4, 0.75), size * rand(r, 0.7, 1.15)) }
  }
  // Where the canopy is open: fans falling inside these are dropped.
  const gaps = [0, 1, 2].map(() => ({ x: rand(r, 0.15, 0.85) * W, y: rand(r, 0.3, 0.85) * W, r: rand(r, 0.09, 0.16) * W }))
  const open = (x: number, y: number) => gaps.some(g => Math.hypot(x - g.x, y - g.y) < g.r)
  for (let i = 0; i < 4; i++) {
    const x = W * (0.1 + 0.26 * i) + rand(r, -24, 24); const lean = rand(r, -40, 40); const wide = rand(r, 7, 12)
    const joints = 6
    for (let j = 0; j < joints; j++) {
      const t0 = j / joints; const t1 = (j + 1) / joints
      const x0 = x + lean * (1 - t0); const x1 = x + lean * (1 - t1)
      ctx.lineCap = 'butt'; ctx.lineWidth = wide * (0.75 + 0.25 * (1 - t0))
      ctx.beginPath(); ctx.moveTo(x0, W * (1 - t0)); ctx.lineTo(x1, W * (1 - t1) + 2.5); ctx.stroke()
      // A twig at each joint, arching out and down under its leaves.
      const side = (j + i) % 2 ? 1 : -1
      const tx = x1 + side * rand(r, 50, 120); const ty = W * (1 - t1) - rand(r, -10, 46)
      ctx.lineCap = 'round'; ctx.lineWidth = 2.2
      ctx.beginPath(); ctx.moveTo(x1, W * (1 - t1)); ctx.quadraticCurveTo((x1 + tx) / 2, ty - 26, tx, ty); ctx.stroke()
      for (let k = 0; k < 4; k++) {
        const f = rand(r, 0.35, 1)
        const fx = x1 + (tx - x1) * f; const fy = W * (1 - t1) + (ty - W * (1 - t1)) * f - 14 * Math.sin(f * Math.PI)
        if (!open(fx, fy)) { fan(fx, fy, Math.PI / 2 + side * rand(r, -0.9, 0.2), rand(r, 26, 44)) }
      }
    }
  }
  for (let i = 0; i < 110; i++) {
    const y = W * Math.pow(r(), 1.7) * 0.9; const x = rand(r, 0, W)
    if (!open(x, y)) { fan(x, y, Math.PI / 2 + rand(r, -1.2, 1.2), rand(r, 18, 34)) }
  }
  return tex(c, { repeat: false })
}

/** Cover of the stitched book: dyed paper, a pasted title slip, cloth at the spine corners. */
export function bookCoverTexture (seed: number): CanvasTexture {
  const W = 256; const H = 368
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  washi(ctx, W, H, r, '#24385a', 0.5)
  // A faint blind-printed hemp-leaf pattern.
  ctx.strokeStyle = 'rgba(150,180,220,0.09)'; ctx.lineWidth = 1
  const s = 32
  for (let y = -s; y < H + s; y += s) {
    for (let x = -s; x < W + s; x += s) {
      const ox = x + ((y / s) % 2 ? s / 2 : 0)
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3
        ctx.beginPath(); ctx.moveTo(ox, y); ctx.lineTo(ox + Math.cos(a) * s * 0.58, y + Math.sin(a) * s * 0.58); ctx.stroke()
      }
    }
  }
  // Worn, paler edges and a darker, handled middle.
  const g = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, H * 0.62)
  g.addColorStop(0, 'rgba(0,0,10,0.12)'); g.addColorStop(1, 'rgba(190,200,220,0.16)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  // Cloth corner pieces at the spine (the right edge).
  ctx.fillStyle = '#7a3b2a'
  ctx.fillRect(W - 30, 0, 30, 26); ctx.fillRect(W - 30, H - 26, 30, 26)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(W - 31, 0, 1.5, 26); ctx.fillRect(W - 31, H - 26, 1.5, 26); ctx.fillRect(W - 30, 26, 30, 1.5); ctx.fillRect(W - 30, H - 27.5, 30, 1.5)
  // Title slip, top left, a little askew, with a thin ruled border.
  ctx.save(); ctx.translate(40, 128); ctx.rotate(-0.012)
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-21, -107, 46, 218)
  ctx.beginPath(); ctx.rect(-23, -110, 46, 218); ctx.clip()
  ctx.translate(-23, -110)
  washi(ctx, 46, 218, r, '#efe4c6', 2)
  ctx.strokeStyle = 'rgba(60,40,24,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(3.5, 3.5, 39, 211)
  ctx.fillStyle = '#1b1714'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `600 30px ${MINCHO}`
  ;['盆', '栽', '手', '引'].forEach((ch, i) => ctx.fillText(ch, 23, 36 + i * 41))
  ctx.fillStyle = '#b3261a'; ctx.fillRect(15, 186, 16, 16)
  ctx.restore()
  return tex(c, { repeat: false })
}

/** The cut edges of a block of pages. */
export function pageEdgeTexture (): CanvasTexture {
  const { c, ctx } = canvas(64, 64)
  ctx.fillStyle = '#e4d8b8'; ctx.fillRect(0, 0, 64, 64)
  const r = makeRng(11)
  for (let y = 0; y < 64; y += 2) {
    ctx.fillStyle = `rgba(110,90,58,${rand(r, 0.12, 0.42)})`
    ctx.fillRect(0, y, 64, rand(r, 0.5, 1.1))
  }
  return tex(c)
}

/** Paint on the glass wind bell: a red rim and a few goldfish. */
export function bellPaintTexture (seed: number): CanvasTexture {
  const W = 256; const H = 128
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  ctx.fillStyle = '#e6f3f5'; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#c83a2c'; ctx.fillRect(0, H - 9, W, 4)
  for (let i = 0; i < 3; i++) {
    const x = W * (i + 0.5) / 3 + rand(r, -14, 14); const y = H * rand(r, 0.45, 0.68); const s = rand(r, 0.8, 1.15)
    ctx.save(); ctx.translate(x, y); ctx.rotate(rand(r, -0.5, 0.5)); ctx.scale(s, s)
    ctx.fillStyle = i === 1 ? '#d84a28' : '#e2622e'
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-26, -15, -31, -8); ctx.quadraticCurveTo(-22, 0, -31, 9); ctx.quadraticCurveTo(-25, 14, -12, 0); ctx.fill()
    ctx.fillStyle = '#16120f'; ctx.beginPath(); ctx.arc(9, -2, 1.6, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = 'rgba(70,130,150,0.6)'
  for (let i = 0; i < 5; i++) {
    const x = rand(r, 0, W); const y = H * rand(r, 0.3, 0.8)
    ctx.beginPath(); ctx.ellipse(x, y, rand(r, 2, 4), rand(r, 9, 20), rand(r, -0.3, 0.3), 0, Math.PI * 2); ctx.fill()
  }
  return tex(c)
}

/** The paper strip that hangs from the wind bell, with a line of writing. */
export function tanzakuTexture (seed: number): CanvasTexture {
  const W = 64; const H = 256
  const { c, ctx } = canvas(W, H)
  const r = makeRng(seed)
  washi(ctx, W, H, r, '#f1e7cb', 2)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, 'rgba(90,140,170,0.45)'); g.addColorStop(0.3, 'rgba(90,140,170,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#1b1714'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `600 34px ${MINCHO}`
  ;['涼', '風', '至'].forEach((ch, i) => ctx.fillText(ch, W / 2, 70 + i * 50))
  ctx.fillStyle = '#b3261a'; ctx.fillRect(W / 2 - 8, 214, 16, 16)
  return tex(c, { repeat: false })
}

/** The skin of a peeled, polished cedar log. */
export function logSurface (seed: number): Surface {
  const W = 256
  const a: [number, number, number] = [150, 108, 66]; const b: [number, number, number] = [196, 156, 104]; const d: [number, number, number] = [92, 60, 34]
  const p = paint(W, W, (u, v) => {
    // Fine ripples across a peeled, polished cedar log, and a few small knots.
    const ripple = pfbm2(u * 3, v * 22, 3, 22, 3, seed)
    const streak = pfbm2(u * 24, v * 2, 24, 2, 3, seed + 2)
    const w = pworley2(u * 3, v * 5, 3, 5, seed + 5)
    const knot = w.id > 0.7 ? smooth(0.2, 0.02, w.f1) : 0
    const t = clamp(0.25 + 0.4 * ripple + 0.35 * streak)
    const c: [number, number, number] = [0, 1, 2].map(i => (a[i] as number) + ((b[i] as number) - (a[i] as number)) * t) as [number, number, number]
    const k = knot * 0.8
    return { c: [c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k, c[2] + (d[2] - c[2]) * k], h: ripple * 0.7 + streak * 0.2 + knot * 0.6 }
  })
  return { map: tex(p.c), normalMap: tex(normalFromHeight(p.height, W, W, 1.6), { srgb: false }), roughness: 0.4 }
}
