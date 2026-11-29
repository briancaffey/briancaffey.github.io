// Shows the captured pictures to a vision-language model and asks it to judge them.
//
//   VLM_URL=http://host/v1 VLM_MODEL=model [VLM_KEY=...] node scripts/lapidary/critique.mjs --dir <captures>
//        [--only name,name] [--out critique.json]
//
// Works with any service that speaks the OpenAI chat API and accepts images. The model is
// asked the same questions about every picture and must answer in JSON, so two rounds can
// be compared number for number. This is the second half of the review loop: capture.mjs
// takes the pictures, this reads them, and whoever is driving changes the settings.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const dir = resolve(arg('dir', 'captures'))
const only = arg('only', '').split(',').filter(Boolean)
const url = process.env.VLM_URL
const model = process.env.VLM_MODEL
if (!url || !model) {
  console.error('Set VLM_URL (ending in /v1) and VLM_MODEL.')
  process.exit(1)
}

// What each kind of picture is supposed to show. The model is told, then asked to disagree.
const BRIEFS = {
  globe: 'a globe of the Earth whose whole surface is set with cut gemstones, as an expensive piece of jewellery: blue stones for sea, green and gold for land, white for ice',
  stone: 'one cut gemstone shown large, as in a jeweller\'s catalogue',
  figure: 'a small statue of a cartoon creature whose whole surface is set with cut gemstones in the creature\'s own colours'
}
const QUESTIONS = `Answer with JSON only, in this shape:
{"reads_as": "what the picture shows, in a few words, as if you had not been told",
 "recognisable": 0-10, "stones_look_real": 0-10, "variety_of_stones": 0-10, "lighting": 0-10, "detail": 0-10,
 "worst_problem": "the single thing most wrong with the picture",
 "change": "one concrete change that would improve it most"}
Scores: 10 is excellent. "recognisable" is how easily the subject can be identified (for a close-up of the globe: which part of the world it is). "lighting" should fall if parts are blown out to white or lost in black.`

const files = readdirSync(dir).filter(f => f.endsWith('.jpg') && !f.startsWith('m')).filter(f => !only.length || only.includes(f.replace('.jpg', '')))
const results = []
for (const file of files) {
  const kind = Object.keys(BRIEFS).find(k => file.startsWith(k[0] + '-') || file.startsWith(k)) || 'globe'
  const image = await sharp(readFileSync(resolve(dir, file))).resize(896, 896, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer()
  const body = {
    model,
    temperature: 0.2,
    max_tokens: 500,
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: `This picture is meant to show ${BRIEFS[kind]}. Judge it honestly as a critic would.\n${QUESTIONS}` },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image.toString('base64')}` } }
      ]
    }]
  }
  const response = await fetch(`${url}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(process.env.VLM_KEY ? { authorization: `Bearer ${process.env.VLM_KEY}` } : {}) },
    body: JSON.stringify(body)
  })
  if (!response.ok) {
    console.error(file, response.status, (await response.text()).slice(0, 300))
    continue
  }
  const text = (await response.json()).choices?.[0]?.message?.content || ''
  let verdict
  try { verdict = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { verdict = { raw: text } }
  results.push({ file, kind, ...verdict })
  console.log(file, JSON.stringify(verdict))
}
const scores = ['recognisable', 'stones_look_real', 'variety_of_stones', 'lighting', 'detail']
const mean = Object.fromEntries(scores.map(s => [s, +(results.reduce((a, r) => a + (Number(r[s]) || 0), 0) / Math.max(1, results.length)).toFixed(2)]))
console.log('mean', JSON.stringify(mean))
writeFileSync(resolve(arg('out', resolve(dir, 'critique.json'))), JSON.stringify({ model, mean, results }, null, 2))
