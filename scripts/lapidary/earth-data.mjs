// Loads the two Earth images the way the page does, for the Node scripts.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export async function loadEarth () {
  const load = async (file) => {
    const { data, info } = await sharp(resolve(root, 'public/static/gem-globe', file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  }
  const relief = await load('earth-relief.webp')
  const color = await load('earth-color.jpg')
  return { relief: relief.data, rw: relief.width, rh: relief.height, color: color.data, cw: color.width, ch: color.height }
}
