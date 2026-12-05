// ─── Camera constraints: room edges the camera never shows past ─────────────────────────────
//
// A scrolling level (a `view` smaller than its world) is a grid of rooms, each one `view` big (the level editor draws the
// grid as dotted lines). The designer can switch any single edge of any room into a camera wall (`level.cameraWalls`). The
// default camera then keeps to the region of rooms it is in: it scrolls freely between rooms that no wall divides, and stops
// at a wall, so nothing beyond it shows (Level 6: the trap room under the timed door stays dark while the player drops into
// it). The player is not held: he crosses a wall freely, and the camera stays where it is, until he stands on ground beyond
// it (then it cuts to his room) or dies or warps (a snap starts it from his room again).
//
// Pure geometry: the renderer applies it, the editor draws and toggles the walls, the tests pin it.

import type { CameraWall, LevelDef } from './levels'

export interface RoomGrid {
  /** One room, in world units (the level's `view`). */
  vw: number
  vh: number
  cols: number
  rows: number
}

/** A box in world units. */
export interface Region { x0: number; y0: number; x1: number; y1: number }

type GridLevel = Pick<LevelDef, 'world' | 'view'>

/** The level's room grid, or null when it does not scroll (no `view`, or one that covers the whole world). */
export const roomGrid = (l: GridLevel): RoomGrid | null => {
  const v = l.view
  if (!v || v.w <= 0 || v.h <= 0 || (v.w >= l.world.w && v.h >= l.world.h)) return null
  return { vw: v.w, vh: v.h, cols: Math.max(1, Math.ceil(l.world.w / v.w - 1e-6)), rows: Math.max(1, Math.ceil(l.world.h / v.h - 1e-6)) }
}

export const wallKey = (w: CameraWall): string => `${w.dir}:${w.col}:${w.row}`

const keyCache = new WeakMap<CameraWall[], Set<string>>()
const wallSet = (walls: CameraWall[]): Set<string> => {
  let s = keyCache.get(walls)
  // The editor edits the list in place: a size change rebuilds it.
  if (!s || s.size !== walls.length) {
    s = new Set(walls.map(wallKey))
    keyCache.set(walls, s)
  }
  return s
}

/** Is this room edge a camera wall? `v` (col, row): the edge on the left of that room; `h`: the edge on its top. */
export const hasWall = (walls: CameraWall[] | undefined, dir: 'v' | 'h', col: number, row: number): boolean =>
  !!walls?.length && wallSet(walls).has(`${dir}:${col}:${row}`)

/** Turns one room edge into a wall, or back (the outer edges of the world are never walls: the world stops the camera there). */
export const toggleWall = (l: Pick<LevelDef, 'world' | 'view' | 'cameraWalls'>, dir: 'v' | 'h', col: number, row: number): boolean => {
  const g = roomGrid(l)
  if (!g) return false
  if (dir === 'v' ? col <= 0 || col >= g.cols || row < 0 || row >= g.rows : row <= 0 || row >= g.rows || col < 0 || col >= g.cols) return false
  const list = (l.cameraWalls ??= [])
  const i = list.findIndex((w) => w.dir === dir && w.col === col && w.row === row)
  if (i >= 0) list.splice(i, 1)
  else list.push({ dir, col, row })
  if (!list.length) delete l.cameraWalls
  return true
}

/** Drops walls that no longer sit on an inner edge of the grid (the world or the screen was resized). */
export const pruneWalls = (l: Pick<LevelDef, 'world' | 'view' | 'cameraWalls'>): void => {
  if (!l.cameraWalls) return
  const g = roomGrid(l)
  l.cameraWalls = g
    ? l.cameraWalls.filter((w) => (w.dir === 'v' ? w.col > 0 && w.col < g.cols && w.row >= 0 && w.row < g.rows : w.row > 0 && w.row < g.rows && w.col >= 0 && w.col < g.cols))
    : []
  if (!l.cameraWalls.length) delete l.cameraWalls
}

const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** The room (col, row) a world point is in, kept inside the grid. */
export const roomAt = (g: RoomGrid, x: number, y: number): { col: number; row: number } =>
  ({ col: clampI(Math.floor(x / g.vw), 0, g.cols - 1), row: clampI(Math.floor(y / g.vh), 0, g.rows - 1) })

/**
 * The region the camera may show, grown from room (col, row) until a wall stops it on each side. Sideways it looks at the
 * walls in the rows `rows` (the rows the view covers right now), up and down at those in the columns `cols`, so a view
 * straddling two rows stops at a wall in either of them.
 */
export const wallRegion = (l: Pick<LevelDef, 'world' | 'cameraWalls'>, g: RoomGrid, col: number, row: number,
  rows: [number, number] = [row, row], cols: [number, number] = [col, col]): Region => {
  const walls = l.cameraWalls
  const anyRow = (c: number) => { for (let r = rows[0]; r <= rows[1]; r++) if (hasWall(walls, 'v', c, r)) return true; return false }
  const anyCol = (r: number) => { for (let c = cols[0]; c <= cols[1]; c++) if (hasWall(walls, 'h', c, r)) return true; return false }
  let c0 = col
  while (c0 > 0 && !anyRow(c0)) c0--
  let c1 = col
  while (c1 < g.cols - 1 && !anyRow(c1 + 1)) c1++
  let r0 = row
  while (r0 > 0 && !anyCol(r0)) r0--
  let r1 = row
  while (r1 < g.rows - 1 && !anyCol(r1 + 1)) r1++
  return { x0: c0 * g.vw, y0: r0 * g.vh, x1: Math.min(l.world.w, (c1 + 1) * g.vw), y1: Math.min(l.world.h, (r1 + 1) * g.vh) }
}

/** The region around a view whose top-left is (x, y): grown from the room under its centre, across the rows and columns it covers. */
export const regionOfView = (l: Pick<LevelDef, 'world' | 'cameraWalls'>, g: RoomGrid, x: number, y: number): Region => {
  const { col, row } = roomAt(g, x + g.vw / 2, y + g.vh / 2)
  const a = roomAt(g, x + 1, y + 1)
  const b = roomAt(g, x + g.vw - 1, y + g.vh - 1)
  return wallRegion(l, g, col, row, [a.row, b.row], [a.col, b.col])
}

/** A view's top-left (size vw × vh) kept inside the region (then inside the world). A region smaller than the view keeps its top-left edge. */
export const clampToRegion = (at: { x: number; y: number }, vw: number, vh: number, r: Region, world: { w: number; h: number }): { x: number; y: number } => {
  const x = Math.max(r.x0, Math.min(at.x, r.x1 - vw))
  const y = Math.max(r.y0, Math.min(at.y, r.y1 - vh))
  return { x: Math.max(0, Math.min(world.w - vw, x)), y: Math.max(0, Math.min(world.h - vh, y)) }
}

/** Is the point inside the region (with a margin)? */
export const inRegion = (r: Region, x: number, y: number, margin = 0): boolean =>
  x >= r.x0 - margin && x <= r.x1 + margin && y >= r.y0 - margin && y <= r.y1 + margin
