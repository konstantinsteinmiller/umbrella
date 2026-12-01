// ─── Poki game events → one PDF dashboard per game version ───────────────────
//
// The rows are the ones src/umbrella/playtestStats.ts sends (docs/poki-analytics.md),
// read from the query endpoint behind P4D's Game Events page. Per (category, what):
//   players            gameplays that sent it            (`gameplays`)
//   playersDone/Failed gameplays that completed / failed (`completes`, `fails`)
//   started/done/failed number of events                 (`total_starts`, …)
// A "it happened" event is a start + complete pair, so its count is `started`.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

/** The first version that sends game events. */
export const FIRST_VERSION = '0.21.1'
const MEASURES = ['gameplays', 'completes', 'fails', 'total_starts', 'total_completes', 'total_fails']
const SMALL = 30

const semver = (label) => /(\d+)\.(\d+)\.(\d+)/.exec(label ?? '')?.[0] ?? null
const compare = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}
const day = (ms) => new Date(ms).toISOString().slice(0, 10)

// ── data ────────────────────────────────────────────────────────────────────
const query = async (token, body) => {
  const res = await fetch('https://devs-api.poki.io/_data', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`game events query failed: ${res.status} ${(await res.text()).slice(0, 300)}`)
  return (await res.json()).rows
}

const fetchRows = async ({ token, teamId, gameId, ids, from, group }) => query(token, {
  from: 'dbt_p4d_game_events_v2',
  select: [...group.map(field => ({ field })), ...MEASURES.map(field => ({ field, aggregate: 'sum', alias: field }))],
  where: { expressions: [['team_id', '==', teamId], ['p4d_game_id', '==', gameId], ['date', '>=', from], ['date', '<=', day(Date.now() + 86400000)], ['p4d_version_id', 'in', ids]] },
  group,
})

const toRow = (r) => ({
  category: r.category, what: r.action, device: r.device_category,
  players: +r.gameplays || 0, playersDone: +r.completes || 0, playersFailed: +r.fails || 0,
  started: +r.total_starts || 0, done: +r.total_completes || 0, failed: +r.total_fails || 0,
})

// ── charts (inline SVG / HTML, printed: every value is labelled) ────────────
const C = { blue: '#2a78d6', aqua: '#1baf7a', yellow: '#eda100', green: '#008300', violet: '#4a3aa7', red: '#e34948', gray: '#c9c8c2' }
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const num = (n) => Math.round(n).toLocaleString('en-US')
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)
const one = (n) => (Math.round(n * 10) / 10).toFixed(1)

/** Horizontal bars. items: { label, value, note? } */
const bars = (items, { color = C.blue, max, unit = '', format = num } = {}) => {
  const top = max ?? Math.max(1, ...items.map(i => i.value))
  return `<div class="bars">${items.map(i => `<div class="row"><span class="lab">${esc(i.label)}</span><span class="track"><span class="fill" style="width:${Math.max(0, Math.min(100, (i.value / top) * 100))}%;background:${color}"></span></span><span class="val">${format(i.value)}${unit}${i.note ? ` <em>${esc(i.note)}</em>` : ''}</span></div>`).join('')}</div>`
}

const legend = (series) => `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`

/** 100 % stacked bars. rows: { label, parts: number[], note } */
const stacked = (rows, series) => `${legend(series)}<div class="bars">${rows.map(r => {
  const sum = r.parts.reduce((a, b) => a + b, 0) || 1
  return `<div class="row"><span class="lab">${esc(r.label)}</span><span class="track stack">${r.parts.map((v, k) => v > 0 ? `<span class="seg" style="flex:${v};background:${series[k].color}">${pct(v, sum) >= 8 ? `<b>${pct(v, sum)}%</b>` : ''}</span>` : '').join('')}</span><span class="val">${esc(r.note ?? '')}</span></div>`
}).join('')}</div>`

/** Donut with its legend. items: { label, value } (6 at most; the rest folds into "other"). */
const donut = (items) => {
  const hues = [C.blue, C.aqua, C.yellow, C.green, C.violet, C.red]
  let list = items.filter(i => i.value > 0)
  if (list.length > 6) list = [...list.slice(0, 5), { label: 'other', value: list.slice(5).reduce((a, i) => a + i.value, 0) }]
  const sum = list.reduce((a, i) => a + i.value, 0)
  if (!sum) return '<p class="none">No data.</p>'
  let at = 0
  const arcs = list.map((i, k) => {
    const share = (i.value / sum) * 100
    const arc = `<circle r="15.915" cx="21" cy="21" fill="none" stroke="${hues[k]}" stroke-width="8" stroke-dasharray="${Math.max(0, share - 0.6)} ${100 - Math.max(0, share - 0.6)}" stroke-dashoffset="${25 - at}"/>`
    at += share
    return arc
  }).join('')
  return `<div class="donut"><svg viewBox="0 0 42 42">${arcs}<text x="21" y="22.8" text-anchor="middle">${num(sum)}</text></svg><ul>${list.map((i, k) => `<li><i style="background:${hues[k]}"></i>${esc(i.label)} <b>${pct(i.value, sum)}%</b> <em>(${num(i.value)})</em></li>`).join('')}</ul></div>`
}

const table = (head, rows) => `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`

// ── the report ──────────────────────────────────────────────────────────────
export const buildHtml = ({ version, labels, rows, deviceRows, from, to }) => {
  const of = (category) => rows.filter(r => r.category === category)
  const find = (category, what) => rows.find(r => r.category === category && r.what === what)
  const levelNo = (key) => Number(/^l(\d+)/.exec(key)?.[1] ?? 0)
  const levelName = (key) => `Level ${levelNo(key)} (id ${/_id(\d+)/.exec(key)?.[1] ?? '?'})`
  const keys = [...new Set(of('level').map(r => r.what))].sort((a, b) => levelNo(a) - levelNo(b))
  /** `<level>_<suffix>` rows of a category, per level key. */
  const suffixed = (category) => of(category).map(r => {
    const m = /^(l\d+_id\d+)_(.+)$/.exec(r.what)
    return m ? { ...r, key: m[1], suffix: m[2] } : null
  }).filter(Boolean)
  const total = (list, f = 'started') => list.reduce((a, r) => a + r[f], 0)

  const loaded = find('game', 'loading')?.players ?? Math.max(0, ...rows.map(r => r.players))
  const actions = []
  const act = (weight, text) => actions.push({ weight, text })
  const sections = []
  const section = (title, chart, analysis, sample) => sections.push(`<section><h2>${esc(title)}</h2>${chart}<p class="analysis">${analysis}${sample !== undefined && sample < SMALL ? ` <span class="warn">⚠ Only ${sample} players: treat as a hint, not a finding.</span>` : ''}</p></section>`)
  const missing = (title, why) => section(title, '<p class="none">No events of this kind reached Poki for this version.</p>', why)

  // Devices
  const devices = deviceRows.filter(r => r.category === 'game' && r.what === 'loading').sort((a, b) => b.players - a.players)
  if (devices.length) section('Who played', donut(devices.map(d => ({ label: d.device || 'unknown', value: d.players }))), `${esc(devices[0].device)} is the main device (${pct(devices[0].players, total(devices, 'players'))}% of gameplays). Test changes there first.`, loaded)

  // Reach
  const reached = of('reached').sort((a, b) => levelNo(a.what) - levelNo(b.what))
  if (reached.length) {
    const drops = reached.slice(1).map((r, i) => ({ from: reached[i], to: r, lost: reached[i].players ? 1 - r.players / reached[i].players : 0 })).sort((a, b) => b.lost - a.lost)
    const d = drops[0]
    const first = reached[0].players
    section('How far players get', bars(reached.map(r => ({ label: `Level ${levelNo(r.what)}`, value: r.players, note: `${pct(r.players, loaded)}%` }))),
      `${pct(first, loaded)}% of the ${num(loaded)} gameplays that loaded reach the first level.${d && d.lost > 0 ? ` The biggest loss is between level ${levelNo(d.from.what)} and level ${levelNo(d.to.what)}: ${Math.round(d.lost * 100)}% do not go on.` : ''}${reached.some((r, i) => i && r.players > reached[i - 1].players) ? ' A later level with more players than the one before it was entered directly (level selector), so that step is not a funnel step.' : ''}`, loaded)
    if (d && d.lost > 0.2) act(d.lost * d.from.players, `Level ${levelNo(d.from.what)} → ${levelNo(d.to.what)} loses ${Math.round(d.lost * 100)}% of ${num(d.from.players)} players. Watch recordings that end there.`)
    if (loaded && first / loaded < 0.8) act((loaded - first), `${100 - pct(first, loaded)}% of loaded gameplays never start level 1. Shorten what stands between loading and the first move.`)
  }

  // Session time
  const times = of('session_time').sort((a, b) => a.what.localeCompare(b.what))
  const secs = (w) => Number(w.slice(1))
  const clock = (s) => (s < 60 ? `${s} s` : `${s / 60} min`)
  if (times.length) {
    const at = (s) => times.find(r => secs(r.what) === s)?.players ?? 0
    const exclusive = [
      { label: 'under 30 s', value: Math.max(0, loaded - at(30)) },
      { label: '30–60 s', value: Math.max(0, at(30) - at(60)) },
      { label: '1–2 min', value: Math.max(0, at(60) - at(120)) },
      { label: '2–3 min', value: Math.max(0, at(120) - at(180)) },
      { label: '3–5 min', value: Math.max(0, at(180) - at(300)) },
      { label: 'over 5 min', value: at(300) },
    ]
    section('Session length (active play)', `${bars(times.map(r => ({ label: `at least ${clock(secs(r.what))}`, value: r.players, note: `${pct(r.players, loaded)}%` })), { max: loaded })}${donut(exclusive)}`,
      `${pct(at(60), loaded)}% play at least a minute and ${pct(at(180), loaded)}% at least three. Poki's Player Fit Test asks for 25% of sessions over 3 minutes, so this version is ${pct(at(180), loaded) >= 25 ? 'above' : 'below'} that line (counting simulated play only; menus and ads are not in these seconds).`, loaded)
    if (pct(at(180), loaded) < 25) act(loaded * (0.25 - at(180) / loaded) + 50, `Only ${pct(at(180), loaded)}% of sessions reach 3 minutes (target 25%). Work on the drop-off levels first.`)
  }

  // Level outcomes
  if (keys.length) {
    const outcome = keys.map(k => {
      const r = find('level', k)
      const won = r.playersDone, gone = Math.min(r.playersFailed, r.players - won)
      return { k, r, won, gone, quit: Math.max(0, r.players - won - gone) }
    })
    const worst = outcome.filter(o => o.r.players >= 10).sort((a, b) => a.won / a.r.players - b.won / b.r.players)[0]
    section('Level outcomes (players)', stacked(outcome.map(o => ({ label: levelName(o.k), parts: [o.won, o.gone, o.quit], note: `${num(o.r.players)} players` })), [{ name: 'won', color: C.blue }, { name: 'left for another level', color: C.yellow }, { name: 'quit while on it', color: C.red }]),
      worst ? `${levelName(worst.k)} is won by the smallest share: ${pct(worst.won, worst.r.players)}% of ${num(worst.r.players)} players. “Quit” means neither a win nor a switch to another level was reported.` : 'Too few players to compare levels.', worst?.r.players)
    for (const o of outcome) if (o.r.players >= 10 && o.won / o.r.players < 0.6) act((o.r.players - o.won) * 1.2, `${levelName(o.k)}: only ${pct(o.won, o.r.players)}% of ${num(o.r.players)} players win it.`)
  }

  // Attempts
  const attempts = keys.map(k => find('attempt', k)).filter(Boolean)
  if (attempts.length) {
    const rate = attempts.map(r => ({ label: levelName(r.what), value: pct(r.failed, r.started), note: `${num(r.failed)} of ${num(r.started)}` }))
    const hard = [...attempts].filter(r => r.started >= 20).sort((a, b) => b.failed / b.started - a.failed / a.started)[0]
    section('Attempts lost', bars(rate, { color: C.red, max: 100, unit: '%' }), hard ? `${levelName(hard.what)} is the hardest: ${pct(hard.failed, hard.started)}% of its attempts are lost. A first-chapter level above about 50% usually needs a gentler section or a checkpoint.` : 'Too few attempts to compare.', hard?.players)
  }

  // Deaths
  const deaths = keys.map(k => ({ k, level: find('level', k), all: find('death_all', k)?.started ?? 0, dead: find('death_all', k)?.players ?? 0, fall: find('death_fall', k)?.started ?? 0, enemy: find('death_enemy', k)?.started ?? 0, splat: find('death_splat', k)?.started ?? 0 }))
  if (deaths.some(d => d.all)) {
    const worst = [...deaths].sort((a, b) => b.all / b.level.players - a.all / a.level.players)[0]
    const sums = ['fall', 'enemy', 'splat'].map(f => total(deaths, f))
    const names = ['falling out of the world', 'enemies and hazards', 'hard landing / crush']
    const lead = sums.indexOf(Math.max(...sums))
    section('Deaths per level (per player on the level)', bars(deaths.map(d => ({ label: levelName(d.k), value: +one(d.all / Math.max(1, d.level.players)), note: `${num(d.all)} deaths, ${pct(d.dead, d.level.players)}% died` })), { color: C.red, format: one }),
      `${levelName(worst.k)} kills most often: ${one(worst.all / Math.max(1, worst.level.players))} deaths per player, and ${pct(worst.dead, worst.level.players)}% die there at least once.`, worst.level.players)
    section('What kills', `${donut(sums.map((v, i) => ({ label: names[i], value: v })))}${stacked(deaths.filter(d => d.all).map(d => ({ label: levelName(d.k), parts: [d.fall, d.enemy, d.splat], note: `${num(d.all)} deaths` })), [{ name: 'fall', color: C.blue }, { name: 'enemy', color: C.red }, { name: 'splat', color: C.yellow }])}`,
      `Most deaths come from ${names[lead]} (${pct(sums[lead], total(deaths, 'all'))}%). ${lead === 0 ? 'Look at gap widths, current strength and how visible the next landing spot is.' : lead === 1 ? 'Look at hazard placement and the warning time before contact.' : 'Check whether players understand that the umbrella must open before landing.'}`)
    for (const d of deaths) if (d.level.players >= 10 && d.all / d.level.players >= 1) {
      const cause = ['fall', 'enemy', 'splat'].sort((a, b) => d[b] - d[a])[0]
      act(d.all, `${levelName(d.k)}: ${one(d.all / d.level.players)} deaths per player, mostly ${cause} (${pct(d[cause], d.all)}%).`)
    }
  } else missing('Deaths per level', 'Either nobody died or the events were not recorded.')

  const hazards = suffixed('death_by')
  if (hazards.length) {
    const kinds = {}
    for (const h of hazards) kinds[h.suffix] = (kinds[h.suffix] ?? 0) + h.started
    const list = Object.entries(kinds).sort((a, b) => b[1] - a[1])
    section('Which hazard kills', `${donut(list.map(([label, value]) => ({ label, value })))}${table(['Level', 'Hazard', 'Deaths', 'Players'], [...hazards].sort((a, b) => b.started - a.started).map(h => [levelName(h.key), h.suffix, num(h.started), num(h.players)]))}`,
      `“${esc(list[0][0])}” causes ${pct(list[0][1], total(hazards))}% of hazard deaths.`, Math.max(...hazards.map(h => h.players)))
  }

  const sd = of('session_deaths').sort((a, b) => a.what.localeCompare(b.what))
  if (sd.length) section('Deaths per session', bars(sd.map(r => ({ label: `at least ${Number(r.what.slice(1))}`, value: r.players, note: `${pct(r.players, loaded)}%` })), { color: C.red, max: loaded }),
    `${pct(sd[0].players, loaded)}% of sessions see at least one death; ${pct(sd.find(r => r.what === 'n005')?.players ?? 0, loaded)}% die five times or more. On average ${one(total(of('death_all')) / Math.max(1, loaded))} deaths per gameplay.`, loaded)

  // Collectibles
  for (const [category, title, noun] of [['umbrellas', 'Golden umbrellas collected', 'golden umbrellas'], ['medallion', 'Medallions collected', 'medallions']]) {
    const list = keys.map(k => find(category, k)).filter(Boolean)
    if (!list.length) { missing(title, `No ${noun} were reported: the levels played may not have any.`); continue }
    const low = [...list].filter(r => r.players >= 10).sort((a, b) => a.done / a.started - b.done / b.started)[0]
    section(title, bars(list.map(r => ({ label: levelName(r.what), value: pct(r.done, r.started), note: `${num(r.done)} of ${num(r.started)}` })), { color: C.yellow, max: 100, unit: '%' }),
      `${pct(total(list, 'done'), total(list))}% of all offered ${noun} were picked up.${low ? ` Lowest on ${levelName(low.what)} (${pct(low.done, low.started)}%): check they are visible and reachable without a detour that costs the attempt.` : ''} Offers still open when a player quit count as not collected.`, low?.players)
    if (low && low.done / low.started < 0.35) act(low.players * (1 - low.done / low.started) * 0.5, `${levelName(low.what)}: only ${pct(low.done, low.started)}% of ${noun} are collected.`)
  }

  const retry = keys.map(k => ({ k, hurt: find('hurt', k)?.started ?? 0, restart: find('restart', k)?.started ?? 0, players: find('level', k).players }))
  if (retry.some(r => r.hurt || r.restart)) section('Restarts and lost life points', table(['Level', 'Players', 'Restarts', 'Life points lost'], retry.map(r => [levelName(r.k), num(r.players), num(r.restart), num(r.hurt)])),
    'Many restarts with few deaths mean players notice early that the attempt has gone wrong, for example after missing a collectible.')

  // Time on level / first input
  const timeRows = (category, title, label, why) => {
    const list = suffixed(category)
    if (!list.length) { missing(title, why); return }
    section(title, table(['Level', label, 'Players', 'Events'], list.sort((a, b) => levelNo(a.key) - levelNo(b.key) || a.suffix.localeCompare(b.suffix)).map(r => [levelName(r.key), r.suffix, num(r.players), num(r.started)])), why)
  }
  const dropped = 'Poki appears to drop event names ending in a number after a second underscore (an inference from what is missing), so this stays empty until the game renames these events.'
  timeRows('level_time', 'Time spent per level', 'At least', `Players who played the level at least that long. ${suffixed('level_time').length ? '' : dropped}`)
  timeRows('clear_time', 'Time to clear a level', 'Time', `Time on won levels, all attempts. ${suffixed('clear_time').length ? '' : dropped}`)
  const input = suffixed('first_input')
  if (input.length) {
    const only = input.every(r => r.suffix === 'never')
    section('Time to first input', bars(keys.map(k => {
      const never = input.find(r => r.key === k && r.suffix === 'never')?.players ?? 0
      return { label: levelName(k), value: pct(never, find('level', k).players), note: `${num(never)} players` }
    }), { color: C.violet, max: 100, unit: '%' }) + (only ? '' : table(['Level', 'Seconds', 'Players'], input.filter(r => r.suffix !== 'never').sort((a, b) => levelNo(a.key) - levelNo(b.key) || a.suffix.localeCompare(b.suffix)).map(r => [levelName(r.key), r.suffix, num(r.players)]))),
    `The bars show players who left a level without ever pressing anything.${only ? ` The seconds until the first input are missing: ${dropped}` : ''}`)
  } else missing('Time to first input', dropped)

  // Quits
  const quitLevel = of('quit_level').sort((a, b) => levelNo(a.what) - levelNo(b.what))
  if (quitLevel.length) {
    const top = [...quitLevel].sort((a, b) => b.players - a.players)[0]
    const returned = find('quit_returned', 'all')?.players ?? 0
    section('Where the page was hidden or closed', bars(quitLevel.map(r => ({ label: r.what === 'other' ? 'other' : levelName(r.what), value: r.players, note: `${pct(r.players, find('level', r.what)?.players ?? loaded)}% of its players` })), { color: C.violet }),
      `Most often on ${esc(top.what === 'other' ? 'other screens' : levelName(top.what))}. ${num(returned)} gameplays came back after hiding the page. Poki receives only some of these teardown events (${num(total(quitLevel, 'players'))} against ${num(loaded)} gameplays), so use “Level outcomes” for how many quit.`, total(quitLevel, 'players'))
  } else missing('Where players quit', 'Teardown events may not reach Poki.')
  const states = {}
  for (const r of suffixed('quit_state')) states[r.suffix] = (states[r.suffix] ?? 0) + r.started
  if (Object.keys(states).length) section('What was on screen when they left', donut(Object.entries(states).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))),
    'A large “dead” share means a death pushes players out; a large “play” share points at confusion or boredom during the level.')
  const after = of('quit_after').sort((a, b) => a.what.localeCompare(b.what))
  if (after.length) section('Play time passed when they left', bars(after.map(r => ({ label: secs(r.what) ? `after ${clock(secs(r.what))}` : 'before 30 s', value: r.players })), { color: C.violet }),
    'The last session-time mark passed before the page was hidden.')
  const at = suffixed('quit_at')
  if (at.length) section('Quit positions', table(['Level', 'Cell (320 × 320 units)', 'Times'], at.sort((a, b) => b.started - a.started).slice(0, 15).map(r => [levelName(r.key), r.suffix, num(r.started)])), 'The most frequent spots: look at what the player sees there.')
  else missing('Quit positions', dropped)

  actions.sort((a, b) => b.weight - a.weight)
  const tile = (label, value) => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`
  const at180 = find('session_time', 's0180')?.players ?? 0
  return `<!doctype html><html><head><meta charset="utf-8"><title>Umbrella ${esc(version)} analytics</title><style>
  @page { size: A4; margin: 12mm }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact }
  body { font: 10.5px/1.45 system-ui, "Segoe UI", sans-serif; color: #0b0b0b; margin: 0; background: #fff }
  h1 { font-size: 22px; margin: 0 0 2px } h2 { font-size: 13.5px; margin: 0 0 8px }
  .sub, em, .none { color: #52514e; font-style: normal }
  section { break-inside: avoid; border: 1px solid #e4e3de; border-radius: 8px; padding: 12px; margin: 0 0 10px }
  .tiles { display: flex; gap: 8px; margin: 12px 0 }
  .tile { flex: 1; border: 1px solid #e4e3de; border-radius: 8px; padding: 10px }
  .tile b { display: block; font-size: 20px } .tile span { color: #52514e }
  .row { display: flex; align-items: center; gap: 8px; margin: 3px 0 }
  .lab { width: 118px; flex: none } .val { width: 170px; flex: none }
  .track { flex: 1; height: 12px; display: flex } .fill { border-radius: 0 4px 4px 0 }
  .stack { gap: 2px; height: 15px } .seg { display: flex; align-items: center; justify-content: center; overflow: hidden }
  .seg b { background: #fff; border-radius: 3px; padding: 0 3px; font-size: 9px; line-height: 12px }
  .legend { display: flex; gap: 14px; margin: 0 0 6px } i { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px }
  .donut { display: flex; align-items: center; gap: 18px; margin: 8px 0 } .donut svg { width: 110px; height: 110px; flex: none }
  .donut text { font-size: 6px; font-weight: 600 } .donut ul { list-style: none; padding: 0; margin: 0 }
  table { border-collapse: collapse; width: 100%; margin-top: 6px } th, td { text-align: left; padding: 3px 6px; border-bottom: 1px solid #e4e3de }
  .analysis { margin: 8px 0 0 } .warn { color: #8a5a00 }
  ol { padding-left: 18px; margin: 0 }
  </style></head><body>
  <h1>Umbrella ${esc(version)} — player analytics</h1>
  <div class="sub">${esc(labels.join(', '))} · Poki game events ${esc(from)} to ${esc(to)} · generated ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC · all devices</div>
  <div class="tiles">${tile('gameplays loaded', num(loaded))}${tile('reached level 1', `${pct(find('reached', 'l01')?.players ?? 0, loaded)}%`)}${tile('played 3 min or more', `${pct(at180, loaded)}%`)}${tile('highest level reached', reached.length ? String(levelNo(reached.at(-1).what)) : '–')}${tile('deaths per gameplay', one(total(of('death_all')) / Math.max(1, loaded)))}</div>
  <section><h2>Action points (largest effect first)</h2>${actions.length ? `<ol>${actions.slice(0, 8).map(a => `<li>${esc(a.text)}</li>`).join('')}</ol>` : '<p class="none">Nothing crosses a threshold.</p>'}<p class="analysis sub">Picked by fixed rules from this data. “Players” are gameplays with at least one such event.${loaded < 100 ? ' The sample is small.' : ''}</p></section>
  ${sections.join('\n')}
  </body></html>`
}

/** One PDF per game version from FIRST_VERSION on, into `outDir`. Returns the files written. */
export const writeAnalyticsReports = async ({ token, gameId, teamId, versions, outDir, log = console.log }) => {
  const groups = new Map()
  for (const v of versions) {
    const s = semver(v.attributes.label)
    if (!s || compare(s, FIRST_VERSION) < 0) continue
    groups.set(s, [...(groups.get(s) ?? []), v])
  }
  if (!groups.size) { log(`analytics: no version ${FIRST_VERSION} or later`); return [] }
  const browser = await chromium.launch({ channel: 'chrome' })
  const written = []
  try {
    const page = await browser.newPage()
    for (const [version, list] of [...groups].sort((a, b) => compare(a[0], b[0]))) {
      const q = { token, teamId, gameId, ids: list.map(v => v.id), from: day(Math.min(...list.map(v => v.attributes.created_at)) * 1000 - 86400000) }
      const rows = (await fetchRows({ ...q, group: ['category', 'action'] })).map(toRow)
      if (!rows.some(r => r.category !== 'game' && r.category !== 'diag')) { log(`analytics ${version}: no game events yet, no report`); continue }
      const deviceRows = (await fetchRows({ ...q, group: ['category', 'action', 'device_category'] })).map(toRow)
      const html = buildHtml({ version, labels: list.map(v => v.attributes.label), rows, deviceRows, from: q.from, to: day(Date.now()) })
      mkdirSync(outDir, { recursive: true })
      const base = join(outDir, `umbrella-analytics_${version}`)
      await page.setContent(html, { waitUntil: 'load' })
      const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })
      writeFileSync(`${base}.pdf`, pdf)
      written.push(`${base}.pdf`)
      log(`  ✓ ${base}.pdf`)
    }
  } finally {
    await browser.close()
  }
  return written
}
