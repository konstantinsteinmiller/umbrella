// ─── The Timed Door cutscene: press the button, see the door open, race to it ─────────────────
//
// Touching a timed door's button (a button with a countdown, or a timer) freezes the whole game. The camera then moves to
// the door: a quick pan, or a cut behind a white flash when the door is a full screen away or more (Kirby: Nightmare in
// Dreamland). It rests on the door while the door opens (Breath of the Wild), goes back the same way, and the game runs on:
// only then does the countdown begin. The times are the trigger's own (`cutscene` on a button or timer, set in the editor's
// inspector); DOOR_CUTSCENE_DEFAULTS fills the rest.
//
// Pure timeline: the scene (UmbrellaScene.vue) holds the world still, feeds `t`, points the camera with `doorShot` and
// draws the doors and the flash from it.

import { DOOR_CUTSCENE_DEFAULTS, DOOR_CUTSCENE_MAX, type DoorCutsceneDef, type LevelDef } from './levels'
import type { CountdownStart, World } from './engine'

/** Each half of a cut: the flash builds for this long, the camera jumps, and it clears again (s). */
export const CUT_FLASH = 0.16
/** How far into the rest on the door it starts to open (s), unless the hold is too short for it. */
export const OPEN_DELAY = 0.25

export interface DoorShow {
  /** The channel the countdown runs on. */
  channel: number
  /** The doors (indices into the world's platforms) that open: every shut countdown door on the channel. */
  doors: number[]
  /** The door the camera looks at (the nearest to the player), in world units, its full shut height. */
  focus: { x: number; y: number; w: number; h: number }
  /** Where the camera centres on the door; null: it stays (the door is already in view, or the camera never moves). */
  target: { x: number; y: number } | null
  /** Cut (a white flash) instead of a pan: the door is a full screen away or more. */
  cut: boolean
  pan: number
  hold: number
  open: number
  /** Seconds since it began. */
  t: number
}

const time = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(DOOR_CUTSCENE_MAX, v) : fallback

/** The trigger's cutscene times with the defaults filled in, or null when it has none (switched off). */
export const cutsceneTimes = (def: DoorCutsceneDef | undefined): { pan: number; hold: number; open: number } | null => {
  if (def?.off) return null
  return { pan: time(def?.pan, DOOR_CUTSCENE_DEFAULTS.pan), hold: time(def?.hold, DOOR_CUTSCENE_DEFAULTS.hold), open: time(def?.open, DOOR_CUTSCENE_DEFAULTS.open) }
}

/** The cutscene setting of whatever started a countdown. */
export const cutsceneOf = (l: LevelDef, s: CountdownStart): DoorCutsceneDef | undefined =>
  s.button !== undefined ? l.buttons?.[s.button]?.cutscene : s.timer !== undefined ? l.timers?.[s.timer]?.cutscene : undefined

/** The shut countdown doors on a channel (indices into the world's platforms): the ones a countdown starting now opens. */
export const shutDoors = (w: World, channel: number): number[] =>
  w.platforms.flatMap((p, i) => (p.closing && p.channel === channel && p.fullH !== undefined && p.h >= p.fullH - 0.5 ? [i] : []))

/** How long the camera takes to reach the door (and to come back). */
export const moveTime = (s: Pick<DoorShow, 'target' | 'cut' | 'pan'>): number => (!s.target ? 0 : s.cut ? CUT_FLASH * 2 : s.pan)
/** The whole cutscene's length (s). */
export const showLength = (s: Pick<DoorShow, 'target' | 'cut' | 'pan' | 'hold'>): number => moveTime(s) * 2 + s.hold
export const showDone = (s: DoorShow): boolean => s.t >= showLength(s)

const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x))
  return k * k * (3 - 2 * k)
}

/** Where the camera looks this moment: `mix` 0 is its own view, 1 is on the door; `flash` is the white of a cut (0..1). */
export const doorShot = (s: DoorShow): { mix: number; flash: number } => {
  const move = moveTime(s)
  if (!s.target || move <= 0) return { mix: 0, flash: 0 }
  const back = s.t - move - s.hold
  if (s.t < move) {
    if (!s.cut) return { mix: smooth(s.t / move), flash: 0 }
    return { mix: s.t < CUT_FLASH ? 0 : 1, flash: 1 - Math.abs(s.t - CUT_FLASH) / CUT_FLASH }
  }
  if (back < 0) return { mix: 1, flash: 0 }
  if (back >= move) return { mix: 0, flash: 0 }
  if (!s.cut) return { mix: 1 - smooth(back / move), flash: 0 }
  return { mix: back < CUT_FLASH ? 1 : 0, flash: Math.max(0, 1 - Math.abs(back - CUT_FLASH) / CUT_FLASH) }
}

/** When in the cutscene the door starts to open (s): a little into the rest, and always done before the rest ends. */
export const openStart = (s: Pick<DoorShow, 'target' | 'cut' | 'pan' | 'hold' | 'open'>): number =>
  moveTime(s) + Math.max(0, Math.min(OPEN_DELAY, s.hold - s.open))

/** How shut the doors are this moment: 1 until they start to open, 0 once they are open (an eased slide). */
export const doorShutAt = (s: DoorShow): number => {
  const from = openStart(s)
  if (s.open <= 0) return s.t >= from ? 0 : 1
  return 1 - smooth((s.t - from) / s.open)
}

/** Starts a cutscene for a countdown that opens shut doors, or null when it has none (switched off, or no shut door on its
 *  channel). `camera`: where the camera's centre is now and one screen's size; `shot`: where it would centre on the door. */
export const beginDoorShow = (
  w: World,
  start: CountdownStart,
  camera: { centre: { x: number; y: number } | null; screen: { w: number; h: number } },
  shotFor: (box: { x: number; y: number; w: number; h: number }) => { x: number; y: number } | null
): DoorShow | null => {
  const times = cutsceneTimes(cutsceneOf(w.level, start))
  if (!times) return null
  const doors = shutDoors(w, start.channel)
  if (!doors.length) return null
  // The door nearest the player is the one shown (they all open).
  const pl = w.player
  const px = pl.x + pl.w / 2
  const py = pl.y + pl.h / 2
  const boxOf = (i: number) => { const p = w.platforms[i]!; return { x: p.x, y: p.y, w: p.w, h: p.fullH ?? p.h } }
  const dist = (i: number) => { const b = boxOf(i); return Math.hypot(b.x + b.w / 2 - px, b.y + b.h / 2 - py) }
  const near = doors.reduce((a, b) => (dist(b) < dist(a) ? b : a))
  const focus = boxOf(near)
  // A turned door (a trapdoor) covers its turned box: the shot frames its centre, which the turn keeps.
  let target = camera.centre ? shotFor(focus) : null
  const c = camera.centre
  let cut = false
  if (target && c) {
    const dx = Math.abs(target.x - c.x)
    const dy = Math.abs(target.y - c.y)
    // Already on screen where it is: no move, the camera rests where it is while the door opens.
    if (dx < 1 && dy < 1) target = null
    else cut = dx >= camera.screen.w || dy >= camera.screen.h
  }
  return { channel: start.channel, doors, focus, target, cut, ...times, t: 0 }
}
