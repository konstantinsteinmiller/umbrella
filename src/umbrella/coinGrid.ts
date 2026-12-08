// ─── Coin layouts for the level editor's Coin tool ──────────────────────
//
// A click places one coin; a drag fills the dragged box with a grid of coins COIN_GAP apart (a thin box gives one row
// or column), centred in the box. The coins of one drag share a group number, so the editor selects them as one.

import type { CoinDef, Vec } from './levels'

/** Distance between neighbouring coins of a dragged grid (world px). */
export const COIN_GAP = 40

/** The coins a drag from `a` to `b` places: a grid filling the box, centred in it, at most `max` (row by row).
 *  `snap` rounds the grid's first point (the others keep the exact gap from it). */
export const coinGrid = (a: Vec, b: Vec, max = Infinity, snap: (v: number) => number = Math.round, gap = COIN_GAP): Vec[] => {
  const w = Math.abs(b.x - a.x)
  const h = Math.abs(b.y - a.y)
  const cols = Math.floor(w / gap) + 1
  const rows = Math.floor(h / gap) + 1
  const x0 = snap(Math.min(a.x, b.x) + (w - (cols - 1) * gap) / 2)
  const y0 = snap(Math.min(a.y, b.y) + (h - (rows - 1) * gap) / 2)
  const out: Vec[] = []
  for (let r = 0; r < rows && out.length < max; r++) {
    for (let c = 0; c < cols && out.length < max; c++) out.push({ x: x0 + c * gap, y: y0 + r * gap })
  }
  return out
}

/** A group number no coin of the level uses yet. */
export const nextCoinGroup = (coins: readonly CoinDef[] | undefined): number =>
  (coins ?? []).reduce((m, c) => (c.group !== undefined && c.group >= m ? c.group + 1 : m), 1)

/** The bounding box of some coins, padded by `pad` (null for none). */
export const coinsBounds = (coins: readonly Vec[], r: number, pad = 0): { x: number; y: number; w: number; h: number } | null => {
  if (!coins.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const c of coins) {
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y)
    x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y)
  }
  return { x: x0 - r - pad, y: y0 - r - pad, w: x1 - x0 + 2 * (r + pad), h: y1 - y0 + 2 * (r + pad) }
}

/** A coin group's grid as its resize knob sees it: the top-left coin is the anchor, and the group spans
 *  `cols` × `rows` cells `gap` apart (a coin moved off the grid counts in the cell nearest it). */
export const coinGridOf = (coins: readonly Vec[], gap = COIN_GAP): { anchor: Vec; cols: number; rows: number } | null => {
  if (!coins.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const c of coins) {
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y)
    x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y)
  }
  return { anchor: { x: x0, y: y0 }, cols: Math.round((x1 - x0) / gap) + 1, rows: Math.round((y1 - y0) / gap) + 1 }
}

/** The cols × rows a knob dragged to `p` asks for: the cell the pointer is nearest, at least one of each. */
export const coinGridSizeAt = (anchor: Vec, p: Vec, r: number, gap = COIN_GAP): { cols: number; rows: number } => ({
  // The knob sits a coin radius past the last coin, so the pointer's distance is measured back to that coin.
  cols: Math.max(1, Math.round((p.x - r - anchor.x) / gap) + 1),
  rows: Math.max(1, Math.round((p.y - r - anchor.y) / gap) + 1)
})

/** A coin group resized to `cols` × `rows` from its top-left anchor: the coins inside the new extent stay where they
 *  are (holes picked out of the group stay holes, a moved coin stays moved), the cells it newly covers get a coin,
 *  and the coins outside it go. At most `max` coins; row by row. */
export const resizeCoinGrid = (coins: readonly Vec[], cols: number, rows: number, max = Infinity, gap = COIN_GAP): Vec[] => {
  const g = coinGridOf(coins, gap)
  if (!g) return []
  const { anchor } = g
  const cellOf = (c: Vec) => ({ c: Math.round((c.x - anchor.x) / gap), r: Math.round((c.y - anchor.y) / gap) })
  const kept = coins.filter((c) => { const k = cellOf(c); return k.c < cols && k.r < rows })
  const added: Vec[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) if (c >= g.cols || r >= g.rows) added.push({ x: anchor.x + c * gap, y: anchor.y + r * gap })
  }
  const out = [...kept.map((c) => ({ x: c.x, y: c.y })), ...added.slice(0, Math.max(0, max - kept.length))]
  return out.sort((a, b) => cellOf(a).r - cellOf(b).r || cellOf(a).c - cellOf(b).c)
}
