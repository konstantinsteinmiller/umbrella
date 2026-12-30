// Downloads the last painted image of the Gemini window's open chat (no new generation).
//   node scripts/art/moodboard/recover.mjs <name>
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { loadConfig } from '../umbrella-desk/config.mjs'
import { Gemini } from '../umbrella-desk/gemini.mjs'
const root = resolve(import.meta.dirname, '../../..')
const cfg = loadConfig(root)
const g = new Gemini({ root, ...cfg.gemini, log: (l) => console.log('  ·', l) })
await g.connect()
const page = g.context.pages().find((p) => p.url().includes('gemini.google.com/app/'))
const src = await page.locator('model-response').last().locator('img').last().getAttribute('src')
const bytes = await g.download(page, { image: { src } })
const ext = bytes[0] === 0x89 ? 'png' : 'jpg'
writeFileSync(join(root, 'docs/design/puffy-pastel', `${process.argv[2]}.${ext}`), bytes)
console.log('saved', process.argv[2], ext, bytes.length)
await g.detach()
