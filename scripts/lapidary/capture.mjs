// Takes pictures of the lapidary stages in a real browser, for the article and for review.
//
//   node scripts/lapidary/capture.mjs --url http://localhost:3000/2026/11/28/a-globe-made-of-gems
//        --out <dir> [--shots shots.json] [--only name,name] [--size 1280x860] [--fps]
//
// Each shot names a stage (globe, stone or figure), the settings to apply, and for the
// globe a place to look at. The pictures are what the stage itself draws, with no page
// around them. With --fps the stage is left running for a few seconds and its own frame
// counter is printed.
//
// This is the first half of the review loop described in the article: capture.mjs takes
// the pictures, critique.mjs (or a person) looks at them, and the settings change.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const url = arg('url', 'http://localhost:3000/2026/11/28/a-globe-made-of-gems')
const out = resolve(arg('out', 'captures'))
const [width, height] = arg('size', '1280x860').split('x').map(Number)
const only = arg('only', '').split(',').filter(Boolean)
const wantFps = args.includes('--fps')

const DEFAULT_SHOTS = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'))
const file = arg('shots', '')
const shots = (file ? JSON.parse(readFileSync(file, 'utf8')) : DEFAULT_SHOTS).filter(s => !only.length || only.includes(s.name))

mkdirSync(out, { recursive: true })
// The shader needs a real graphics card; Chrome's own build can reach it when headless.
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-features=Vulkan']
}).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
page.on('pageerror', e => console.error('page error:', e.message))
page.on('console', (m) => { if (m.type() === 'error') { console.error('console:', m.text()) } })
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.addStyleTag({ content: '.gg-stage { height: 100vh !important; }' })

const results = []
for (const shot of shots) {
  // Find the stage afresh each time: a dev server may reload the page under us.
  await page.waitForFunction((subject) => {
    const el = document.querySelector(`.gg-stage[data-subject="${subject}"]`)
    if (!el) { return false }
    if (!el.lapidary) {
      el.scrollIntoView({ block: 'center' })
      el.querySelector('.gg-start')?.click()
      return false
    }
    return el.lapidary.measured.stones > 0
  }, shot.subject, { timeout: 240_000, polling: 500 })
  const data = await page.evaluate(async ({ shot, wantFps }) => {
    const el = document.querySelector(`.gg-stage[data-subject="${shot.subject}"]`)
    const scene = el.lapidary
    // Pictures are taken at full resolution, whatever the frame rate.
    await scene.set({ autoResolution: false, ...(shot.set || {}) })
    let fps = null
    if (wantFps) {
      scene.start()
      await new Promise(resolve => setTimeout(resolve, 4000))
      fps = { ...scene.measured }
    }
    scene.stop()
    if (shot.look) { scene.lookAt(shot.look[0], shot.look[1], shot.look[2]) }
    if (shot.camera) { scene.camera.position.set(...shot.camera) }
    if (shot.spin !== undefined) { scene.globe.rotation.y = shot.spin }
    scene.controls.update()
    // Let the checker's report arrive, then draw twice so shadows and the back pass settle.
    await new Promise(resolve => setTimeout(resolve, shot.wait || 300))
    scene.render(0); scene.render(0)
    const blob = await scene.screenshot('image/jpeg', 0.9)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) { binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)) }
    return { image: btoa(binary), measured: { ...scene.measured }, fps }
  }, { shot, wantFps })
  writeFileSync(resolve(out, `${shot.name}.jpg`), Buffer.from(data.image, 'base64'))
  results.push({ name: shot.name, ...data.measured, ...(data.fps ? { fps: Math.round(data.fps.fps), pixelRatio: data.fps.pixelRatio } : {}) })
  console.log(shot.name, JSON.stringify(results.at(-1)))
}
writeFileSync(resolve(out, 'captures.json'), JSON.stringify(results, null, 2))
await browser.close()
