/**
 * Moving a whole level's contents, for the editor's world size: adding a screen row ADDS IT ON TOP (everything moves
 * down one screen, so the layout stays where it was and the new room appears above it), and removing a row takes the
 * top one away (everything moves up). The player start, every element, motion paths and camera bounds move along;
 * the ceiling is measured from the world's top edge, so it stays.
 */
import type { LevelDef, Motion } from './levels'
import { translateMotion } from './prefabs'

const LISTS = ['platforms', 'winds', 'hazards', 'buttons', 'timers', 'ladders', 'checkpoints', 'stars', 'coins', 'gates', 'signs', 'arrows', 'pictures', 'lessons', 'deathZones', 'keys', 'chests'] as const

/** Moves everything in the level by (dx, dy) world units. */
export const shiftLevel = (L: LevelDef, dx: number, dy: number): void => {
  if (!dx && !dy) return
  L.spawn = { x: L.spawn.x + dx, y: L.spawn.y + dy }
  if (L.medallion) L.medallion = { ...L.medallion, x: L.medallion.x + dx, y: L.medallion.y + dy }
  for (const key of LISTS) {
    const list = (L as unknown as Record<string, { x: number; y: number; motion?: Motion }[] | undefined>)[key]
    for (const e of list ?? []) {
      e.x += dx
      e.y += dy
      if (e.motion && e.motion.kind !== 'static') translateMotion(e.motion, dx, dy)
    }
  }
}

/** Sets the world's height, growing or shrinking at the TOP; `screenH` is the height of one room (camera bounds move by whole
 *  rooms, and only when the change is whole rooms). Returns the shift applied to the contents. */
export const setWorldHeightFromTop = (L: LevelDef, h: number, screenH: number): number => {
  const dy = Math.round(h) - L.world.h
  if (!dy) return 0
  L.world = { ...L.world, h: Math.round(h) }
  shiftLevel(L, 0, dy)
  // Camera bounds are room edges counted from the top: they move down (or up) by the rows added (or removed).
  const dRows = dy / screenH
  if (L.cameraWalls && Number.isInteger(dRows)) {
    L.cameraWalls = L.cameraWalls.map((w) => ({ ...w, row: w.row + dRows })).filter((w) => w.row >= 0)
    if (!L.cameraWalls.length) delete L.cameraWalls
  }
  return dy
}

/** Sets the world's height to `rows` screens of `screenH`, adding or taking away rows at the TOP. */
export const setScreenRowsFromTop = (L: LevelDef, rows: number, screenH: number): number =>
  setWorldHeightFromTop(L, Math.max(1, Math.round(rows)) * screenH, screenH)

/** How many elements (and the player start) lie wholly outside the world: after a row is taken off the top. */
export const countOutside = (L: LevelDef): number => {
  const out = (x: number, y: number, w = 0, h = 0) => x + w < 0 || y + h < 0 || x > L.world.w || y > L.world.h
  let n = out(L.spawn.x, L.spawn.y) ? 1 : 0
  if (L.medallion && out(L.medallion.x, L.medallion.y)) n++
  for (const key of LISTS) {
    const list = (L as unknown as Record<string, { x: number; y: number; w?: number; h?: number }[] | undefined>)[key]
    for (const e of list ?? []) if (out(e.x, e.y, e.w, e.h)) n++
  }
  return n
}
