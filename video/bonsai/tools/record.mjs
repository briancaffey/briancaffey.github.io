// Films the simulator. Drives the real page in a browser with a graphics
// card, one scene at a time, and writes each scene as an MP4 in ../footage.
//
//   node tools/record.mjs            # every scene
//   node tools/record.mjs 05 06      # only these
//
// BONSAI_URL is the page to film (default: the dev server). CHROME is the
// browser to use; Playwright's own Chromium is used when it is not set.
import { createRequire } from 'module'
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../..')
const require = createRequire(path.join(repo, 'package.json'))
const { chromium } = require('@playwright/test')
const out = path.resolve(here, '../footage')
fs.mkdirSync(out, { recursive: true })
const URL = process.env.BONSAI_URL || 'http://localhost:3000/2026/12/06/bonsai-simulator-threejs'
const only = process.argv.slice(2)
const W = 1920; const H = 1080

const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
})
const page = await browser.newPage({ viewport: { width: W, height: H } })
page.on('pageerror', e => console.log('PAGEERROR', e.message))
await page.goto(URL, { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 90; i++) {
  try {
    if (await page.evaluate(() => !!window.__bonsai)) { break }
    await page.evaluate(() => document.querySelector('[data-testid=bonsai]')?.scrollIntoView({ block: 'center' }))
  } catch { /* the dev server reloaded the page */ }
  await page.waitForTimeout(1000)
}
await page.click('[data-testid=bonsai-fullscreen]')
await page.waitForTimeout(800)
// A pointer that the recording can see.
await page.evaluate(() => {
  const dot = document.createElement('div')
  dot.style.cssText = 'position:absolute;z-index:9999;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid rgba(255,255,255,.9);background:rgba(255,217,160,.35);box-shadow:0 0 6px rgba(0,0,0,.6);pointer-events:none;left:-50px;top:-50px;transition:transform .08s'
  document.querySelector('[data-testid=bonsai]').appendChild(dot)
  window.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px' }, true)
  window.addEventListener('mousedown', () => { dot.style.transform = 'scale(.7)' }, true)
  window.addEventListener('mouseup', () => { dot.style.transform = '' }, true)
})

const sleep = ms => page.waitForTimeout(ms)
const g = (fn, arg) => page.evaluate(fn, arg)
const move = (p, steps = 14) => page.mouse.move(p.x, p.y, { steps })
const click = async (p) => { await move(p); await sleep(250); await page.mouse.down(); await sleep(90); await page.mouse.up() }
const press = async (sel) => { const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await sleep(150); const b = await el.boundingBox(); await click({ x: b.x + b.width / 2, y: b.y + b.height / 2 }) }
const tableIds = () => g(() => window.__bonsai.state.trees.filter(t => t.where === 'table').sort((a, b) => a.slot - b.slot).map(t => t.id))
const idOf = sp => g(sp => window.__bonsai.state.trees.find(t => t.species === sp)?.id, sp)

const cdp = await page.context().newCDPSession(page)
async function film (name, fn) {
  if (only.length && !only.some(o => name.startsWith(o))) { return false }
  const dir = path.join(out, name)
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  const frames = []
  const onFrame = async (ev) => {
    const file = path.join(dir, `f${String(frames.length).padStart(5, '0')}.jpg`)
    fs.writeFileSync(file, Buffer.from(ev.data, 'base64'))
    frames.push({ file, t: ev.metadata.timestamp })
    cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {})
  }
  cdp.on('Page.screencastFrame', onFrame)
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 })
  const t0 = Date.now()
  await fn()
  await cdp.send('Page.stopScreencast')
  cdp.off('Page.screencastFrame', onFrame)
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${Math.min(0.25, Math.max(0.001, ((frames[i + 1]?.t ?? f.t + 0.033) - f.t))).toFixed(4)}`).join('\n') + `\nfile '${frames[frames.length - 1].file}'\n`
  fs.writeFileSync(path.join(dir, 'list.txt'), list)
  const mp4 = path.join(out, name + '.mp4')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', `fps=30,scale=${W}:${H}:flags=lanczos`, '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', mp4])
  fs.rmSync(dir, { recursive: true, force: true })
  console.log(name, frames.length, 'frames', ((Date.now() - t0) / 1000).toFixed(1) + 's')
  return true
}

// ---------------------------------------------------------------- the cast
// A table of three, and a shelf with variety on it.
await g(() => {
  const b = window.__bonsai
  b.setSpeed(0)
  b.addTree({ species: 'sakura', style: 'moyogi', seed: 77 })
})
await sleep(1600)
await g(() => { const b = window.__bonsai; b.addTree({ species: 'cedar', style: 'yoseue', seed: 31 }) })
await sleep(1600)
await g(() => { const b = window.__bonsai; b.moveTree(b.state.trees.find(t => t.species === 'cedar').id, 'shelf') })
await sleep(1600)
await g(() => { const b = window.__bonsai; b.addTree({ species: 'ficus', style: 'ishizuki', seed: 12 }) })
await sleep(1600)
await g(() => { const b = window.__bonsai; b.moveTree(b.state.trees.find(t => t.species === 'ficus').id, 'shelf') })
await sleep(1600)
await g(() => { const b = window.__bonsai; b.moveTree(b.state.trees.find(t => t.species === 'maple').id, 'table') })
await sleep(2200)
// A season of growth on the pine, so there is something to trim.
await g(() => { const b = window.__bonsai; b.setFocus(b.state.trees.find(t => t.species === 'pine').id, false); b.debug.days(70) })
await g(() => window.__bonsai.frameAll(false))
await page.mouse.move(960, 300)
await sleep(800)

// ---------------------------------------------------------------- scenes
await film('01-room', async () => {
  await g(() => { const b = window.__bonsai; b.debug.view(0.55, 1.22, 5.3, [0, 0.72, -0.2]); b.debug.orbit(-1.6) })
  await sleep(9500)
  await g(() => window.__bonsai.debug.orbit(0))
})

await film('02-variety', async () => {
  await press('[data-testid=bonsai-tree]'); await sleep(2600)
  for (const sp of ['willow', 'wisteria', 'ginkgo', 'willow']) { await press(`[data-testid=bonsai-species-${sp}]`); await sleep(1500) }
  await press('[data-testid=bonsai-another]'); await sleep(1400)
  await press('[data-testid=bonsai-another]'); await sleep(1400)
  await g(() => window.__bonsai.viewShelf())
  await press('[data-testid=bonsai-new]'); await sleep(900)
  await press('[data-testid=bonsai-tree]')
  await page.mouse.move(700, 420, { steps: 10 })
  await sleep(3200)
})

await film('03-pots', async () => {
  const ids = await tableIds()
  await press('[data-testid=bonsai-tool-tweezers]')
  for (const [i, id] of ids.entries()) {
    await g(([id, i]) => { const b = window.__bonsai; const t = b.debug.spec(id); const p = t.group.position; b.setFocus(id, false); b.debug.fly(0.5 - i * 0.35, 0.95, 1.45, [p.x, t.pot.rimY, p.z]) }, [id, i])
    await sleep(2600)
  }
  const last = ids[ids.length - 1]
  await g(id => window.__bonsai.debug.weed(id), last)
  await sleep(500)
  await click(await g(id => window.__bonsai.debug.soil(id, 0.16, 0.16), last)); await sleep(700)
  await click(await g(id => window.__bonsai.debug.soil(id, -0.14, 0.18), last)); await sleep(700)
  await click(await g(id => { const t = window.__bonsai.debug.spec(id); return window.__bonsai.debug.soil(id, t.pot.hx * 0.45, t.pot.hz * 0.3) }, last)); await sleep(900)
  await page.mouse.move(960, 250, { steps: 10 }); await sleep(600)
})

await film('04-shears', async () => {
  const pine = await idOf('pine')
  await g(() => window.__bonsai.debug.fly(0.2, 0.75, 1.9, [0, 0.25, 0.55])); await sleep(2200)
  await click(await g(() => window.__bonsai.debug.tool('cutter'))); await sleep(900)
  await click(await g(() => window.__bonsai.debug.tool('shears'))); await sleep(900)
  await g((id) => { const b = window.__bonsai; b.setSettings({ guide: true }); b.setFocus(id, false); const t = b.debug.spec(id); const m = t.mid(t.centre.clone()); b.debug.fly(0.5, 1.2, 2.0, [m.x, m.y + 0.1, m.z]) }, pine)
  await sleep(2400)
  const tips = await g((id) => {
    const b = window.__bonsai; const t = b.debug.spec(id)
    const ps = t.tree.nodes.filter(n => n.ext > 2 && n.children.length === 0 && n.parent).map(n => b.debug.project(n, id)).filter(p => p.x > 500 && p.x < 1500 && p.y > 150 && p.y < 760)
    ps.sort((a, c) => a.x - c.x)
    return ps.filter((_, i) => i % Math.max(1, Math.ceil(ps.length / 16)) === 0)
  }, pine)
  if (tips.length) {
    await move(tips[0]); await sleep(900)
    await page.mouse.down()
    for (const p of tips) { await page.mouse.move(p.x, p.y, { steps: 9 }); await sleep(110) }
    await page.mouse.up()
  }
  await sleep(2200)
  await g(() => window.__bonsai.setSettings({ guide: false }))
  await sleep(600)
})

await film('05-saw', async () => {
  const pine = await idOf('pine')
  await press('[data-testid=bonsai-tool-saw]'); await sleep(500)
  // A side branch a finger thick that the pointer can reach without the trunk
  // in the way: try candidates until the saw is on one that carries a modest
  // share of the tree.
  const cands = await g((id) => {
    const b = window.__bonsai; const t = b.debug.spec(id)
    const c = t.tree.nodes.filter(n => n.order >= 1 && n.parent && n.parent.order >= 1 && n.radius > 0.0095 && n.radius < 0.03)
    return c.map((n) => { const p = b.debug.project(n, id); const q = b.debug.project(n.parent, id); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } })
      .filter(p => p.x > 300 && p.x < 1600 && p.y > 120 && p.y < 800)
  }, pine)
  let pt = cands[0]
  for (const c of cands) {
    await page.mouse.move(c.x, c.y, { steps: 3 }); await sleep(120)
    const h = await g(() => window.__bonsai.state.hover)
    if (h && h.kind === 'cut' && h.ok && h.share > 0.04 && h.share < 0.3) { pt = c; break }
  }
  await move(pt); await sleep(1100)
  await page.mouse.down()
  for (let i = 0; i < 60; i++) {
    await page.mouse.move(pt.x + (i % 2 ? -34 : 34), pt.y + (i % 2 ? 10 : -10), { steps: 7 }); await sleep(45)
    if (await g(() => window.__bonsai.debug.pieces() > 0 && window.__bonsai.state.hover?.kind !== 'cut')) { break }
  }
  await page.mouse.up(); await sleep(2200)
  await g(() => window.__bonsai.debug.fly(0.55, 1.05, 3.4, [0.6, 0.45, 0.2])); await sleep(1600)
  const piece = await g(() => window.__bonsai.debug.piece())
  if (piece) {
    await move(piece); await sleep(500); await page.mouse.down()
    const basket = await g(() => window.__bonsai.debug.basket())
    await page.mouse.move(basket.x, basket.y, { steps: 40 }); await sleep(500); await page.mouse.up()
  }
  await sleep(1200)
  await press('[data-testid=bonsai-sweep]'); await sleep(1800)
})

await film('06-branch-view', async () => {
  const pine = await idOf('pine')
  await g((id) => { const b = window.__bonsai; b.setFocus(id, false); const t = b.debug.spec(id); const m = t.mid(t.centre.clone()); b.debug.fly(0.45, 1.2, 2.3, [m.x, m.y, m.z]) }, pine)
  await press('[data-testid=bonsai-tool-cutter]'); await sleep(700)
  await press('[data-testid=bonsai-branch-toggle]'); await sleep(1800)
  const box = await page.locator('[data-testid=bonsai-branch]').boundingBox()
  const at = (u, v) => ({ x: box.x + box.width * u, y: box.y + box.height * v })
  // First click: pick a limb, and the diagram zooms in on it.
  for (const [u, v] of [[0.3, 0.5], [0.7, 0.5], [0.35, 0.4], [0.65, 0.4], [0.3, 0.3], [0.7, 0.3]]) {
    await move(at(u, v), 16); await sleep(500)
    if (await g(() => window.__bonsai.state.hover?.kind === 'cut')) {
      await page.mouse.down(); await sleep(90); await page.mouse.up(); await sleep(900)
      if (await page.locator('[data-testid=bonsai-branch-whole]').count()) { break }
    }
  }
  await sleep(900)
  // Then look for the base of a side branch, where the cut snaps, and cut there.
  let done = false
  for (let v = 0.86; v > 0.1 && !done; v -= 0.03) {
    for (let u = 0.12; u < 0.9 && !done; u += 0.03) {
      await page.mouse.move(at(u, v).x, at(u, v).y, { steps: 2 }); await sleep(16)
      const note = await page.locator('.branch__note').innerText()
      if (note.includes('base') && !note.includes('too thick')) { await sleep(1300); await page.mouse.down(); await sleep(90); await page.mouse.up(); done = true }
    }
  }
  await sleep(2400)
  await press('[data-testid=bonsai-branch-toggle]'); await sleep(500)
})

await film('07-water-roots', async () => {
  const ids = await tableIds()
  const mid = ids[1]
  await press('[data-testid=bonsai-tool-shears]')
  await g(() => window.__bonsai.debug.fly(0.35, 1.1, 3.6, [-0.4, 0.5, 0.2])); await sleep(1800)
  await move(await g(() => window.__bonsai.debug.can())); await sleep(500)
  await page.mouse.down()
  await page.mouse.move(...Object.values(await g((id) => { const b = window.__bonsai; const t = b.debug.spec(id); const p = t.group.position; return b.debug.screen(p.x + 0.4, 0.62, p.z + 0.22) }, mid)), { steps: 45 })
  await sleep(3600)
  await page.mouse.up(); await sleep(1300)
  await g(id => window.__bonsai.setFocus(id, false), mid)
  await press('[data-testid=bonsai-water] + button'); await sleep(1500)
  await g((id) => { const b = window.__bonsai; const t = b.debug.spec(id); const p = t.group.position; b.debug.fly(0.5, 1.02, 1.7, [p.x, t.pot.rimY - 0.05, p.z]) }, mid); await sleep(1700)
  await page.keyboard.press('x'); await sleep(900)
  await g(() => window.__bonsai.debug.orbit(-5)); await sleep(3600)
  await g(() => window.__bonsai.debug.orbit(0))
  await page.keyboard.press('x'); await sleep(700)
})

await film('08-shelf', async () => {
  await g(() => window.__bonsai.debug.fly(0.42, 1.02, 6.2, [1.1, 0.7, -1.7])); await sleep(2000)
  const p = await g(() => { const b = window.__bonsai; const t = b.debug.trees().find(x => x.speciesId === 'cedar'); const m = t.mid(t.centre.clone()); return b.debug.screen(m.x, m.y, m.z) })
  await click(p); await sleep(3200)
  await g(() => { const b = window.__bonsai; const t = b.state.trees.filter(t => t.where === 'table').sort((a, c) => a.slot - c.slot)[0]; b.shiftOnTable(t.id, 1) }); await sleep(2400)
  const pot = await g(() => { const b = window.__bonsai; const t = b.debug.trees().filter(x => x.where === 'table').sort((a, c) => a.slot - c.slot)[1]; const q = t.group.position; return b.debug.screen(q.x, t.pot.standTop + 0.06, q.z + t.pot.hz * 0.9) })
  await move(pot); await sleep(400); await page.mouse.down(); await page.mouse.move(pot.x + 190, pot.y, { steps: 40 }); await page.mouse.up(); await sleep(900)
})

await film('09-seasons', async () => {
  await g(() => { const b = window.__bonsai; b.frameAll(false); b.debug.view(0.6, 1.2, 5.2, [0, 0.72, -0.2]); b.debug.orbit(-1.2); b.setSpeed(20) })
  await sleep(2600)
  for (const s of ['summer', 'autumn', 'winter']) { await g(s => window.__bonsai.setSeason(s), s); await sleep(3000) }
  await g(() => { window.__bonsai.debug.orbit(0); window.__bonsai.setSpeed(0) })
  await press('[data-testid=bonsai-stats-tab]'); await sleep(3600)
  await press('[data-testid=bonsai-stats-tab]'); await sleep(400)
})

await film('10-garden', async () => {
  await g(() => { const b = window.__bonsai; b.setSeason('summer'); b.viewGarden() })
  await sleep(5200)
  await g(() => window.__bonsai.setSun(0.5)); await sleep(700)
  await g(() => window.__bonsai.setSun(0.3)); await sleep(700)
  await g(() => window.__bonsai.setSun(0.14)); await sleep(2000)
  await g(() => window.__bonsai.debug.fly(0.5, 1.2, 5.0, [0.2, 0.75, -0.6])); await sleep(3200)
})

await film('11-photo', async () => {
  await g(() => { const b = window.__bonsai; b.setSun(0.75); b.setSeason('spring'); b.debug.fly(0.5, 1.2, 4.6, [0, 0.72, -0.2]) })
  await sleep(2600)
  await press('[data-testid=bonsai-photo]'); await sleep(1200)
  await press('[data-testid=bonsai-photos-tab]'); await sleep(1400)
  await press('[data-testid=bonsai-hang]'); await sleep(900)
  await press('[data-testid=bonsai-photos-tab]')
  await g(() => window.__bonsai.debug.fly(0.2, 1.3, 3.2, [-0.1, 1.9, -3.6])); await sleep(2600)
  await press('[data-testid=bonsai-lang-ja]'); await sleep(1500)
})

await film('12-outro', async () => {
  await g(() => { const b = window.__bonsai; b.debug.view(-0.2, 1.18, 5.6, [0, 0.8, -0.2]); b.debug.orbit(1.4) })
  await sleep(8000)
})

await browser.close()
