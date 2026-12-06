import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

// The bonsai simulator is a WebGL widget embedded in its article. This checks
// that it mounts without breaking the page around it, that pruning produces a
// clipping which can be put back or swept away, that a new tree joins the
// collection, that the language switch works, and that full screen works.
// Where the browser has no WebGL the widget must say so instead of throwing.
//
// The page checks run everywhere. The checks that drive the scene need a
// real graphics card: CI renders WebGL in software, and with the room, the
// garden and three trees a frame takes long enough that clicks time out.

const ARTICLE = '/2026/12/06/bonsai-simulator-threejs'

type Hook = {
  state: { cuts: number, trees: unknown[] }
  debug: { cutRandom(order: number): boolean, pieces(): number }
}

const pieces = (page: Page) => page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.debug.pieces())

test('the bonsai article lays out around its widget', async ({ page }) => {
  await open(page, ARTICLE)
  const widget = page.getByTestId('bonsai')
  await expect(widget).toBeVisible()
  // The article goes on after the widget: an unclosed component tag would swallow it.
  await expect(page.getByRole('heading', { name: 'What you can do' })).toBeVisible()

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
})

test('bonsai simulator starts, prunes, grows a tree, changes tools and language and goes full screen', async ({ page }) => {
  test.skip(!!process.env.CI, 'needs a real graphics card')
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))

  await open(page, ARTICLE)
  const widget = page.getByTestId('bonsai')
  await widget.scrollIntoViewIfNeeded()
  await expect(widget).toBeVisible()

  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
  if (!webgl) {
    await expect(widget).toContainText('could not start WebGL', { timeout: 60_000 })
    expect(errors).toEqual([])
    return
  }

  await test.step('the scene starts', async () => {
    await expect(page.getByTestId('bonsai-water')).toBeVisible({ timeout: 90_000 })
    await expect(widget.locator('canvas')).toBeVisible()
  })

  await test.step('a cut leaves a clipping, and sweeping puts it away', async () => {
    const cuts = await page.evaluate(() => {
      const game = (window as unknown as { __bonsai: Hook }).__bonsai
      game.debug.cutRandom(1)
      return game.state.cuts
    })
    expect(cuts).toBe(1)
    expect(await pieces(page)).toBe(1)
    await expect(page.getByTestId('bonsai-sweep')).toBeEnabled({ timeout: 30_000 })
    await page.getByTestId('bonsai-sweep').click()
    await expect.poll(() => pieces(page), { timeout: 90_000 }).toBe(0)
  })

  await test.step('a cut can be put back', async () => {
    await page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.debug.cutRandom(1))
    expect(await pieces(page)).toBe(1)
    await page.getByTestId('bonsai-undo').click()
    await expect.poll(() => pieces(page)).toBe(0)
  })

  await test.step('a new tree joins the collection', async () => {
    const before = await page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.state.trees.length)
    await page.getByTestId('bonsai-tree').click()
    await page.getByTestId('bonsai-species-elm').click()
    await page.getByTestId('bonsai-new').click()
    await expect(page.getByTestId('bonsai-name')).toHaveText('Chinese elm', { timeout: 30_000 })
    expect(await page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.state.trees.length)).toBe(before + 1)
    await page.getByTestId('bonsai-tree').click()
  })

  await test.step('tools change, and the branch view opens', async () => {
    await page.getByTestId('bonsai-tool-saw').click()
    await expect(page.getByTestId('bonsai-tool-saw')).toHaveClass(/dock__b--on/)
    await page.getByTestId('bonsai-tool-shears').click()
    await page.getByTestId('bonsai-branch-toggle').click()
    await expect(page.getByTestId('bonsai-branch')).toBeVisible()
    await page.getByTestId('bonsai-branch-toggle').click()
  })

  await test.step('a photograph goes into the book', async () => {
    await page.getByTestId('bonsai-photo').click()
    await page.getByTestId('bonsai-photos-tab').click()
    await expect(page.getByTestId('bonsai-photos').locator('img')).toHaveCount(1, { timeout: 15_000 })
    await page.getByTestId('bonsai-photos-tab').click()
  })

  await test.step('the interface changes language', async () => {
    await page.getByTestId('bonsai-lang-ja').click()
    await expect(page.getByTestId('bonsai-water')).toContainText('水やり')
    await page.getByTestId('bonsai-lang-zh').click()
    await expect(page.getByTestId('bonsai-water')).toContainText('浇水')
    await page.getByTestId('bonsai-lang-en').click()
    await expect(page.getByTestId('bonsai-water')).toContainText('Water')
  })

  await test.step('full screen and back', async () => {
    const button = page.getByTestId('bonsai-fullscreen')
    await button.click()
    await expect(widget).toHaveClass(/bonsai--full/)
    await button.click()
    await expect(widget).not.toHaveClass(/bonsai--full/)
  })

  expect(errors).toEqual([])
})
