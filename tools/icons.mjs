// Run bun -i tools/icons.mjs after changing an app's icon.svg.
// Setup also uses the 64 px frame in its app list.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Resvg } from '@resvg/resvg-js@2.6.2'

const sizes = [16, 20, 24, 28, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256]
const apps = join(import.meta.dirname, '..', 'apps')

for (const app of readdirSync(apps, { withFileTypes: true })) {
  if (!app.isDirectory()) continue
  const base = join(apps, app.name, 'icon')
  const svg = readFileSync(base + '.svg')
  const directory = Buffer.alloc(6 + 16 * sizes.length)
  directory.writeUInt16LE(1, 2)
  directory.writeUInt16LE(sizes.length, 4)
  let offset = directory.length
  const images = sizes.map((width, i) => {
    const fitTo = { mode: 'width', value: width }
    const png = new Resvg(svg, { fitTo, font: { loadSystemFonts: false } }).render().asPng()
    const at = 6 + 16 * i
    directory[at] = directory[at + 1] = width & 255
    directory.writeUInt16LE(1, at + 4)
    directory.writeUInt16LE(32, at + 6)
    directory.writeUInt32LE(png.length, at + 8)
    directory.writeUInt32LE(offset, at + 12)
    offset += png.length
    return png
  })
  writeFileSync(base + '.ico', Buffer.concat([directory, ...images]))
}
