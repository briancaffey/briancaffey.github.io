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
  state: { cuts: number, focus: number, trees: Array<{ id: number, species: string, where: string, slot: number }> }
  removeTree(id: number): void
  setFocus(id: number, look: boolean): void
  debug: { cutRandom(order: number): boolean, pieces(): number, eye(): { x: number, y: number, z: number } }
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

test('bonsai simulator starts, prunes, grows a tree, changes tools and language, answers questions, walks and goes full screen', async ({ page }) => {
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

  await test.step('a new garden has nine different trees, and opens on the pine in the middle of the table', async () => {
    const garden = await page.evaluate(() => {
      const game = (window as unknown as { __bonsai: Hook }).__bonsai
      const table = game.state.trees.filter(t => t.where === 'table').sort((a, b) => a.slot - b.slot)
      return { count: game.state.trees.length, kinds: new Set(game.state.trees.map(t => t.species)).size, table: table.map(t => t.species), middle: table[1]?.id === game.state.focus }
    })
    expect(garden).toEqual({ count: 9, kinds: 9, table: ['maple', 'pine', 'juniper'], middle: true })
    await expect(page.getByTestId('bonsai-name')).toHaveText('Japanese black pine')
  })

  await test.step('a newcomer is offered the tour, and it can be walked through or left', async () => {
    const card = page.getByTestId('bonsai-tour')
    await expect(card).toBeVisible({ timeout: 10_000 })
    await page.getByTestId('bonsai-tour-yes').click()
    await expect(card.locator('h3')).toHaveText('The room')
    await page.getByTestId('bonsai-tour-next').click()
    await expect(card.locator('h3')).toHaveText('The garden')
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
    // It waits in the Guide for another time.
    await page.getByTestId('bonsai-guide-tab').click()
    await page.getByTestId('bonsai-tour-again').click()
    await expect(card.locator('h3')).toHaveText('The room')
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
  })

  await test.step('the notes on a tree are folded away until its name is pressed', async () => {
    await expect(page.getByTestId('bonsai-notes')).toBeHidden()
    await page.getByTestId('bonsai-title').click()
    await expect(page.getByTestId('bonsai-notes')).toContainText('Pinus thunbergii')
    await page.getByTestId('bonsai-title').click()
    await expect(page.getByTestId('bonsai-notes')).toBeHidden()
  })

  await test.step('zen hides the interface, and it comes back', async () => {
    await page.getByTestId('bonsai-zen').click()
    await expect(widget).toHaveClass(/bonsai--zen/)
    await expect(page.getByTestId('bonsai-water')).toBeHidden()
    await page.getByTestId('bonsai-zen-back').click({ force: true })
    await expect(widget).not.toHaveClass(/bonsai--zen/)
    await expect(page.getByTestId('bonsai-water')).toBeVisible()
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
    // The garden starts full: four trees are given away to make room.
    const before = await page.evaluate(() => {
      const game = (window as unknown as { __bonsai: Hook }).__bonsai
      for (const t of game.state.trees.filter(t => t.where === 'shelf').slice(0, 4)) { game.removeTree(t.id) }
      return game.state.trees.length
    })
    await page.getByTestId('bonsai-tree').click()
    await page.getByTestId('bonsai-species-elm').click()
    await page.getByTestId('bonsai-new').click()
    await expect(page.getByTestId('bonsai-name')).toHaveText('Chinese elm', { timeout: 30_000 })
    expect(await page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.state.trees.length)).toBe(before + 1)
  })

  await test.step('a code grows the same tree every time', async () => {
    const shape = () => page.evaluate(() => {
      const tree = (window as unknown as { __bonsai: { debug: { tree(): { nodes: Array<{ pos: { x: number, y: number }, radius: number }> } } } }).__bonsai.debug.tree()
      let h = 0
      for (const n of tree.nodes) { h = (h * 31 + Math.round(n.pos.x * 1e5) + Math.round(n.pos.y * 1e5) * 7 + Math.round(n.radius * 1e6)) | 0 }
      return tree.nodes.length + ':' + h
    })
    const grow = async (code: string) => {
      const count = await page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.state.trees.length)
      await page.getByTestId('bonsai-code-input').fill(code)
      await page.getByTestId('bonsai-code-grow').click()
      await expect.poll(() => page.evaluate(() => (window as unknown as { __bonsai: Hook }).__bonsai.state.trees.length)).toBe(count + 1)
      return shape()
    }
    const first = await grow('maple-moyogi-1z5')
    expect(await grow(' Maple Moyogi 1Z5 ')).toBe(first)
    await page.getByTestId('bonsai-code-input').fill('oak-moyogi-12')
    await page.getByTestId('bonsai-code-grow').click({ force: true })
    await expect(page.getByTestId('bonsai-code-input')).toHaveClass(/code__field--bad/)
    await page.getByTestId('bonsai-tree').click()
  })

  await test.step('tools change, and the branch view opens', async () => {
    await page.getByTestId('bonsai-tool-saw').click()
    await expect(page.getByTestId('bonsai-tool-saw')).toHaveClass(/dock__b--on/)
    await page.getByTestId('bonsai-tool-shears').click()
    // The branch view is of a tree on the table.
    await page.evaluate(() => {
      const game = (window as unknown as { __bonsai: Hook }).__bonsai
      const onTable = game.state.trees.find(t => t.where === 'table')
      if (onTable) { game.setFocus(onTable.id, false) }
    })
    await page.getByTestId('bonsai-branch-toggle').click()
    await expect(page.getByTestId('bonsai-branch')).toBeVisible()
    await page.getByTestId('bonsai-branch-toggle').click()
  })

  await test.step('the jin knife is in the roll', async () => {
    await page.getByTestId('bonsai-tool-knife').click()
    await expect(page.getByTestId('bonsai-tool-knife')).toHaveClass(/dock__b--on/)
    await page.getByTestId('bonsai-tool-shears').click()
  })

  await test.step('asking about a thing opens its card', async () => {
    await page.getByTestId('bonsai-ask').click()
    const box = await widget.boundingBox()
    if (!box) { throw new Error('no widget') }
    // The middle of the picture is always something: a tree, its pot, the table or the wall.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.55)
    await expect(page.getByTestId('bonsai-about')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('bonsai-about').locator('h3')).not.toBeEmpty()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('bonsai-about')).toBeHidden()
  })

  await test.step('walking about on foot', async () => {
    const eye = () => page.evaluate(() => { const p = (window as unknown as { __bonsai: Hook }).__bonsai.debug.eye(); return p.x + p.z * 100 })
    await page.getByTestId('bonsai-walk').click()
    await expect(widget).toHaveClass(/bonsai--walk/)
    const before = await eye()
    await widget.hover()
    await page.keyboard.down('s')
    await page.waitForTimeout(600)
    await page.keyboard.up('s')
    expect(await eye()).not.toBe(before)
    await page.getByTestId('bonsai-walk').click()
    await expect(widget).not.toHaveClass(/bonsai--walk/)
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
