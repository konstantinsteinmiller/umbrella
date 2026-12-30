// Renders the Puffy Pastel mood board's SVG boards into layout references for the paint pass
// (captions hidden: text in a reference comes back painted as art).
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '../../..')
const { chromium } = createRequire(join(root, 'package.json'))('playwright-core')
const out = join(root, 'docs/design/puffy-pastel/refs')
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1.5 })
await page.goto(pathToFileURL(join(root, 'docs/design/moodboard-puffy-pastel.html')).href)
await page.addStyleTag({ content: `
  .hero-text, svg text, .card h3, .card small { display: none !important }
  *, *::before { animation: none !important }
  .card svg { border: 0 !important }
  .card { background: #fff !important; border: 0 !important; padding: 6px !important }
  .board, .card, .grid { box-shadow: none !important }
` })
await page.evaluate(() => document.fonts.ready)
const sections = await page.$$('section')
const shots = [
  ['key-art', '.hero svg'],
  ['pweeg', () => sections[2].$('.board svg')],
  ['enemies', () => sections[3].$('.board svg')],
  ['props', () => sections[4].$('.grid')],
  ['worlds', () => sections[5].$('.grid')]
]
for (const [name, sel] of shots) {
  const el = typeof sel === 'string' ? await page.$(sel) : await sel()
  await el.screenshot({ path: join(out, `${name}.png`) })
  console.log('wrote', name)
}
await browser.close()
