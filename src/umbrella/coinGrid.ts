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
