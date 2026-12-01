#!/usr/bin/env node
/**
 * pnpm download:recordings — fetch every Poki playtest recording, headless.
 *
 *   node tools/poki-deploy/download-recordings.mjs [--out <dir>] [--dry] [--no-archived] [--min <seconds>] [--no-report] [--report-only]
 *
 * Afterwards one analytics PDF per game version from 0.21.1 on (the first with game events) is written to
 * <out>/analytics/umbrella-analytics_<version>.pdf, rebuilt from the current numbers on every run
 * (lib/analytics-report.mjs). --no-report skips it, --report-only skips the videos.
 *
 * Recordings shorter than --min seconds of play (default 20) are skipped: a player who left at once shows nothing.
 *
 * Auth: opens app.poki.dev in a headless Chrome on the deploy tool's own
 * profile (~/.poki-deploy/chrome-profile, signed in once by `deploy:poki`),
 * lets the app refresh its session and reads the access token it keeps in
 * localStorage. Chrome is then closed; the rest is plain HTTP:
 *   devs-api.poki.io/games/<id>/playtest-recordings        (JSON:API list)
 *   storage.googleapis.com/poki-playtest-recordings/<id>.webm (public file)
 *
 * Files: <out>/<YYYY-MM-DD played>/<device>-<orientation>_<m-ss>_<Version>_<Mon-DD>.webm,
 * e.g. mobile-landscape_2-36_Umbrella-0-13-3_Oct-30.webm. Existing files are skipped,
 * so a rerun only downloads the new ones.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, mkdtempSync, rmSync, copyFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readToken } from './lib/session.mjs'
import { writeAnalyticsReports } from './lib/analytics-report.mjs'
import config from './poki.config.mjs'

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback }

const GAME_ID = config.gameId ?? 'a0e9e4d5-1f73-4b9b-bb6e-edd6905cd867'
const OUT = opt('--out', join(process.env.USERPROFILE ?? process.env.HOME, 'Dropbox', 'X-Else', 'Poki recordings'))
const API = `https://devs-api.poki.io/games/${GAME_ID}`
const VIDEO = (id) => `https://storage.googleapis.com/poki-playtest-recordings/${id}.webm`
const MIN_SECONDS = Number(opt('--min', 20))
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ── naming ───────────────────────────────────────────────────────────────────
/** Width/height from the WebM header (EBML PixelWidth 0xB0 / PixelHeight 0xBA). */
const webmSize = (buf) => {
  const read = (tag) => {
    for (let i = 0; i < buf.length - 4; i++) {
      if (buf[i] !== tag) continue
      const len = buf[i + 1]
      if (len === 0x82) return (buf[i + 2] << 8) | buf[i + 3]
      if (len === 0x81) return buf[i + 2]
    }
    return 0
  }
  return { w: read(0xb0), h: read(0xba) }
}

const versionLabel = (label) => (label ?? 'unknown').split('·')[0].trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')

const playedDate = (sec) => {
  const d = new Date(sec * 1000)
  const pad = (n) => String(n).padStart(2, '0')
  return { folder: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, short: `${MONTHS[d.getMonth()]}-${pad(d.getDate())}` }
}

const duration = (s) => `${Math.floor(s / 60)}-${String(Math.round(s % 60)).padStart(2, '0')}`

// ── main ─────────────────────────────────────────────────────────────────────
const token = await readToken({ team: config.team ?? 'hyperg8', gameId: GAME_ID })
const get = async (url) => {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.api+json' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

const versionList = (await get(`${API}/versions?sort=created_at&page[size]=1000`)).data
const versions = new Map(versionList.map(v => [v.id, v.attributes.label]))
const lists = [get(`${API}/playtest-recordings`)]
if (!flag('--no-archived')) lists.push(get(`${API}/playtest-recordings?filter[archived_at]=not:null`))
const seen = new Set()
const recordings = (await Promise.all(lists)).flatMap(l => l.data)
  .filter(r => r.attributes.state === 'done' && !seen.has(r.id) && seen.add(r.id))
  .sort((a, b) => a.attributes.created_at - b.attributes.created_at)

// Which recording ids are already on disk, so a rerun downloads only new ones.
const INDEX = join(OUT, '.downloaded.json')
const done = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : {}
const saveIndex = () => writeFileSync(INDEX, JSON.stringify(done, null, 1))

console.log(`${recordings.length} recordings → ${OUT}`)
let fetched = 0, skipped = 0, failed = 0, short = 0
const tmp = mkdtempSync(join(tmpdir(), 'poki-rec-'))

for (const r of flag('--report-only') ? [] : recordings) {
  const a = r.attributes
  if (done[r.id] && existsSync(join(OUT, done[r.id]))) { skipped++; continue }
  if ((a.duration ?? 0) < MIN_SECONDS) { short++; continue }
  const date = playedDate(a.created_at)
  const dir = join(OUT, date.folder)
  const tail = `${duration(a.duration ?? 0)}_${versionLabel(versions.get(a.version_id))}_${date.short}`
  try {
    const res = await fetch(VIDEO(r.id))
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    const device = a.device_category ?? 'unknown'
    let orient = a.requested_orientation === 'both' ? '' : a.requested_orientation
    if (device !== 'desktop') {
      const { w, h } = webmSize(buf.subarray(0, 65536))
      if (w && h) orient = w >= h ? 'landscape' : 'portrait'
    }
    const prefix = device === 'desktop' ? 'desktop' : `${device}-${orient || 'unknown'}`
    let name = `${prefix}_${tail}.webm`
    // Two players can share device, length, version and day: the short id splits them.
    if (existsSync(join(dir, name))) name = `${prefix}_${tail}_${r.id.slice(0, 8)}.webm`
    if (flag('--dry')) { console.log(`  would save ${date.folder}/${name}`); continue }
    mkdirSync(dir, { recursive: true })
    const part = join(tmp, `${r.id}.webm`)
    writeFileSync(part, buf)
    try { renameSync(part, join(dir, name)) } catch { copyFileSync(part, join(dir, name)); unlinkSync(part) }
    done[r.id] = `${date.folder}/${name}`
    saveIndex()
    fetched++
    console.log(`  ✓ ${date.folder}/${name} (${(buf.length / 1048576).toFixed(1)} MB)`)
  } catch (e) {
    failed++
    console.warn(`  ✗ ${r.id}: ${e.message}`)
  }
}
rmSync(tmp, { recursive: true, force: true })
console.log(`done: ${fetched} downloaded, ${skipped} already there, ${short} under ${MIN_SECONDS} s skipped, ${failed} failed`)
// ── analytics report ─────────────────────────────────────────────────────────
if (!flag('--no-report') && !flag('--dry')) {
  try {
    const teamId = (await get(`https://devs-api.poki.io/teams/${config.team ?? 'hyperg8'}`)).data.id
    await writeAnalyticsReports({ token, gameId: GAME_ID, teamId, versions: versionList, outDir: join(OUT, 'analytics') })
  } catch (e) {
    failed++
    console.warn(`  ✗ analytics report: ${e.message}`)
  }
}
process.exit(failed ? 1 : 0)
