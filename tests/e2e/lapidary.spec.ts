import { expect, test } from '@playwright/test'
import { DEFAULT_SET, setStones, verifySetting } from '../../app/utils/lapidary/engine'
import type { Stone } from '../../app/utils/lapidary/engine'
import { DEFAULT_EARTH, earthSurface } from '../../app/utils/lapidary/earth'
import { DEFAULT_FIGURE, figureSurface } from '../../app/utils/lapidary/figure'
import { CUTS, DEFAULT_RECIPE } from '../../app/utils/lapidary/stones'
import { cutLooseStone } from '../../app/utils/lapidary/worker'
import { open } from './helpers'

const ARTICLE = '/2026/11/28/a-globe-made-of-gems'

test('the article shows its three stages without widening the page', async ({ page }) => {
  await open(page, ARTICLE)

  await expect(page.locator('.gg-stage')).toHaveCount(3)
  for (const subject of ['globe', 'stone', 'figure']) {
    await expect(page.locator(`.gg-stage[data-subject="${subject}"]`)).toBeVisible()
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

// The promise the article makes: stones touch their neighbours and never cut into them or
// into what they sit on. These run the stone-setting code directly, so they do not need a
// graphics card.
for (const options of [
  { ...DEFAULT_SET, count: 2500 },
  { ...DEFAULT_SET, count: 600, seed: 3, variety: 1, gap: 0, irregularity: 1, height: 1.4, fill: 1 },
  { ...DEFAULT_SET, count: 4000, seed: 11, variety: 0, fill: 0, facets: 46 }
]) {
  // Playwright requires the first argument to be written as a destructuring pattern.
  // eslint-disable-next-line no-empty-pattern
  test(`${options.count} stones on a globe (seed ${options.seed}) fit without overlapping`, ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the setting does not depend on the screen')
    const surface = earthSurface(null, DEFAULT_EARTH)
    const report = verifySetting(setStones(surface, options), surface.depth)

    expect(report.stones).toBeGreaterThan(options.count * 0.7)
    expect(report.pairsChecked).toBeGreaterThan(report.stones)
    expect(report.overlapping).toBe(0)
    expect(report.worstSink).toBeLessThanOrEqual(1e-9)
    expect(report.minClearance).toBeGreaterThanOrEqual(-1e-9)
    expect(report.tallest).toBeLessThan(1)
  })
}

// A ring doughnut with a thin fin through the hole: curved both ways, with a sheet thin
// enough that stones on its two sides sit back to back.
function testMesh () {
  const position: number[] = []
  const color: number[] = []
  const index: number[] = []
  const U = 72; const V = 36
  for (let i = 0; i < U; i++) {
    for (let j = 0; j < V; j++) {
      const a = i / U * Math.PI * 2; const b = j / V * Math.PI * 2
      const r = 0.7 + 0.28 * Math.cos(b)
      position.push(r * Math.cos(a), 1 + 0.28 * Math.sin(b), r * Math.sin(a))
      color.push(0.5 + 0.5 * Math.cos(a), 0.3, 0.5 + 0.5 * Math.sin(a * 3))
      const n = (i + 1) % U; const m = (j + 1) % V
      index.push(i * V + j, i * V + m, n * V + j, n * V + j, i * V + m, n * V + m)
    }
  }
  const base = position.length / 3
  const t = 0.012
  const corners = [[-0.4, 0.75], [0.4, 0.75], [0.4, 1.25], [-0.4, 1.25]]
  for (const z of [t, -t]) { for (const [x, y] of corners) { position.push(x!, y!, z); color.push(0.1, 0.8, 0.3) } }
  index.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 4, base + 6, base + 5, base + 4, base + 7, base + 6)
  return { position: new Float32Array(position), color: new Float32Array(color), index: new Uint32Array(index) }
}

// eslint-disable-next-line no-empty-pattern
test('stones on a model with thin and curved parts fit without overlapping', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the setting does not depend on the screen')
  const options = { ...DEFAULT_SET, count: 1500 }
  const report = verifySetting(setStones(figureSurface(testMesh(), DEFAULT_FIGURE, options.count), options))

  expect(report.stones).toBeGreaterThan(800)
  expect(report.pairsChecked).toBeGreaterThan(report.stones)
  expect(report.overlapping).toBe(0)
})

// Every corner of a closed solid with flat faces obeys corners - edges + faces = 2.
function euler (stone: Stone) {
  const key = (x: number, y: number, z: number) => [x, y, z].map(v => Math.round(v * 1e5)).join(',')
  const corners = new Set<string>(); const edges = new Set<string>()
  for (const f of stone.faces) {
    const n = f.pts.length / 3
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n
      const a = key(f.pts[k * 3]!, f.pts[k * 3 + 1]!, f.pts[k * 3 + 2]!)
      const b = key(f.pts[m * 3]!, f.pts[m * 3 + 1]!, f.pts[m * 3 + 2]!)
      corners.add(a)
      if (a !== b) { edges.add(a < b ? `${a}|${b}` : `${b}|${a}`) }
    }
  }
  return corners.size - edges.size + stone.faces.length
}

// eslint-disable-next-line no-empty-pattern
test('every cut makes a closed stone, with a flat back and with a pavilion', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the cuts do not depend on the screen')
  for (const cut of CUTS) {
    for (const pavilion of [0, 1]) {
      const made = cutLooseStone({ ...DEFAULT_RECIPE, cut: cut.key, pavilion, facets: 60, irregularity: 0, aspect: (cut.aspect[0] + cut.aspect[1]) / 2 })
      expect(made, `${cut.key} could not be cut`).not.toBeNull()
      expect(euler(made!.setting.stones[0]!), `${cut.key} with pavilion ${pavilion} is not closed`).toBe(2)
    }
  }
})

test('the stone picker starts, cuts a random stone and reports it', async ({ page }) => {
  // Software rendering on a CI runner takes minutes per frame of this shader.
  test.skip(!!process.env.CI, 'needs a real graphics card')
  test.setTimeout(180_000)
  await open(page, ARTICLE)
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
  test.skip(!webgl, 'this browser has no WebGL 2')

  const stage = page.locator('.gg-stage[data-subject="stone"]')
  await stage.scrollIntoViewIfNeeded()
  // The stage usually starts itself when it scrolls into view; the button is the fallback.
  await stage.locator('.gg-start').click({ timeout: 2000 }).catch(() => {})
  await expect(stage.getByRole('button', { name: 'Controls' })).toBeVisible({ timeout: 90_000 })
  const before = await stage.locator('.gg-hint').textContent()
  await stage.getByRole('button', { name: 'Random stone' }).first().click()
  await expect(stage.locator('.gg-hint')).not.toHaveText(before || '', { timeout: 20_000 })

  await stage.getByRole('button', { name: 'Controls' }).click()
  const box = await stage.locator('.gg-panel').boundingBox()
  const outer = await stage.boundingBox()
  expect(box!.x).toBeGreaterThanOrEqual(outer!.x)
  expect(box!.x + box!.width).toBeLessThanOrEqual(outer!.x + outer!.width + 1)
})
