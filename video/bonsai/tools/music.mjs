// Renders the simulator's own generative music to ../music/bed.wav, by
// asking the page to play it into an offline audio context.
//   node tools/music.mjs [seconds] [seed]
import { createRequire } from 'module'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const here = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(path.join(path.resolve(here, '../../..'), 'package.json'))
const { chromium } = require('@playwright/test')
const URL = process.env.BONSAI_URL || 'http://localhost:3000/2026/12/06/bonsai-simulator-threejs'
const seconds = Number(process.argv[2] || 200); const seed = Number(process.argv[3] || 7)

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
await page.goto(URL, { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 90; i++) {
  try {
    if (await page.evaluate(() => !!window.__bonsaiAudio)) { break }
    await page.evaluate(() => document.querySelector('[data-testid=bonsai]')?.scrollIntoView({ block: 'center' }))
  } catch { /* reloading */ }
  await page.waitForTimeout(1000)
}
const b64 = await page.evaluate(async ([seconds, seed]) => {
  const buf = await window.__bonsaiAudio.renderMusic(seconds, seed)
  const n = buf.length; const ch = buf.numberOfChannels
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2))
  const str = (o, s) => { for (let i = 0; i < s.length; i++) { out.setUint8(o + i, s.charCodeAt(i)) } }
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true)
  out.setUint16(22, ch, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true)
  str(36, 'data'); out.setUint32(40, n * ch * 2, true)
  const data = []; for (let c = 0; c < ch; c++) { data.push(buf.getChannelData(c)) }
  let o = 44
  for (let i = 0; i < n; i++) { for (let c = 0; c < ch; c++) { out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2 } }
  let s = ''; const u8 = new Uint8Array(out.buffer)
  for (let i = 0; i < u8.length; i += 0x8000) { s += String.fromCharCode(...u8.subarray(i, i + 0x8000)) }
  return btoa(s)
}, [seconds, seed])
fs.mkdirSync(path.resolve(here, '../music'), { recursive: true })
fs.writeFileSync(path.resolve(here, '../music/bed.wav'), Buffer.from(b64, 'base64'))
await browser.close()
console.log('wrote music/bed.wav', seconds + 's')
