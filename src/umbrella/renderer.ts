// ─── Canvas renderer (prototype look: white blocks on a dark field) ─────────
//
// The kite and lantern builds (/umbrella/kite/, /umbrella/lantern/) can draw
// painted sheets instead of these shapes: each drawable first offers itself to
// `kiteArt` (art/hooks.ts), and draws its vector self when the slot is empty
// or declines. `artLayer` is a build-time constant, so outside those builds
// every such line folds away
// (tests/umbrella/vectorGolden.test.ts pins the vector path call for call).

import { channelOn, channelRushed, timerReadout, checkpointBox, contactOf, isVanishCloud, liveWind, COIN_R, STAR_R, platformActive, platformMoving, type Hazard, type Platform, type World } from './engine'
import { drawChest, drawKeyRun, drawLockedDoor } from './treasureArt'
import { drawLayers } from './parallax'
import { ladderWarpMarks } from './ladderWarp'
import { drawLadderWarpMark } from './ladderWarpArt'
import { chestFrame } from './treasures'
import { drawPrickbait, drawPweeg, drawUmbrella, drawWalldorf, heldAt, type PweegLook, type PweegPose } from './characters'
import type { Tuning } from './tuning'
import { spikeAngle } from './spikeGeometry'
import { DEFAULT_COLLECT_SHAPE, MEDALLION_PAINT, type MedallionColor, type ButtonDef, type TimerDef, type CheckpointDef, type CollectShape, type WindDef } from './levels'
import { artLayer, isLantern, paintedGame } from './kite'
import { kiteArt } from './art/hooks'
import { drawSignVector } from './signArt'
import { drawArrow, drawPicture, pictureImage } from './pictureArt'
import { drawLesson } from './lessonArt'
import { frameFocus } from './cameraFocus'
import { clampToRegion, inRegion, regionOfView, roomAt, roomGrid, wallRegion } from './cameraWalls'
import { cloudPath } from './cloudShape'
import { PUFF_FADE, puffLayout, puffRand, type Puff } from './puffs'
import { isTurned } from './turnedBox'
import { prependBaseUrl } from '@/utils/function'
import { beamFigure, beamProgress, drawBeamColumn, drawBeamSparkles } from './beam'

/** One colour per button channel: a button and everything it switches share it. */
export const CHANNEL_COLORS = ['#f59e0b', '#22d3ee', '#a78bfa', '#4ade80', '#f472b6', '#f87171']
export const channelColor = (c: number) => CHANNEL_COLORS[((c % CHANNEL_COLORS.length) + CHANNEL_COLORS.length) % CHANNEL_COLORS.length]!

const BG = '#1b2130'
const FG = '#ffffff'
const WIND = 'rgba(140, 200, 255, 0.10)'
const WIND_ARROW = 'rgba(170, 215, 255, 0.55)'
const SUPER_WIND = 'rgba(255, 170, 90, 0.13)'
const SUPER_ARROW = 'rgba(255, 190, 120, 0.75)'
const HAZARD = '#ff5a5f'

export interface Labels {
  finish: string
}

export interface Camera {
  /** Device px per world unit. */
  s: number
  ox: number
  oy: number
  /** The room / default camera: the one screen it shows (world units); only that is drawn. */
  view?: { x: number; y: number; w: number; h: number }
}

/** Where each world's camera looks (smoothed); a new world (restart) snaps. */
const followed = new WeakMap<World, { x: number; y: number }>()
/** Each world's look-ahead lean (world px, + = right), eased toward the player's motion. */
const leans = new WeakMap<World, number>()
/** Landscape: the camera's own state (Super Mario World style): where it is and how fast it moves,
 *  where it is heading (`goal`), and which way it leads (+1 right, -1 left). */
const sideCam = new WeakMap<World, { x: number; v: number; goal: number; side: 1 | -1 }>()
/** At this sideways speed (px/s, a little under walking and floating) the camera leans fully… */
const LEAN_SPEED = 190
/** …this share of the view's width ahead of the player (portrait: little of the level is on screen,
 *  so it looks far ahead): walking right he stays in the screen's left quarter. */
const LOOK_AHEAD = 0.32
/** Landscape, Super Mario World style: the camera leads this share of the view ahead of the player
 *  (he sits a little behind the middle, facing the way he goes); it turns only when he walks back
 *  past a trigger line this share of the view behind his lead spot; and it glides with a critically
 *  damped spring of this stiffness (1/s): no overshoot, no lurch. */
const CAM_LEAD = 0.14
const CAM_TRIGGER = 0.05
const CAM_SPRING = 6
/** The camera's top speed while it turns (world px/s), or a little over the player's own speed. */
const CAM_TURN_SPEED = 320

/** Portrait: a world entered from another level first shows its finish (if the start view does not),
 *  then swings to the player. Seconds since it began, and whether the start view was checked. */
const finishPreviews = new WeakMap<World, { t: number; checked: boolean }>()
/** How long the camera rests on the finish, and how long it then swings to the player (s). */
const PREVIEW_HOLD = 2
const PREVIEW_SWING = 0.75
/** Show this world's finish first (portrait only, and only where the start view does not show it). */
export const previewFinish = (w: World): void => { finishPreviews.set(w, { t: 0, checked: false }) }

/** True while the portrait finish preview is on screen (the start spot may not be). */
export const previewingFinish = (w: World): boolean => !!finishPreviews.get(w)?.checked

/** The camera's current look-ahead lean for a world (world px, + = right): for the tests. */
export const leanOf = (w: World): number => leans.get(w) ?? 0

/** A portrait screen zooms in at least this much past "the whole width fits", so Pweeg and the level read at phone size.
 *  (1.69 until 2026-10-30, then zoomed out by 1.3, 1.2 and 1.4 to see what comes next: about 2.2x the
 *  level on screen of at first. Below 1 a level narrower than the screen's width stays centred.) */
export const PORTRAIT_ZOOM = 0.774
/** …and far enough that the level's height fills this share of the screen's height: the band between
 *  the HUD at the top and the touch controls at the bottom, instead of a strip with empty sky above
 *  and below. The camera follows the player sideways through the width this leaves off screen. */
export const PORTRAIT_FILL = 0.33

/** Taller than wide: the levels are laid out for landscape, so this screen gets the portrait camera and backdrop. */
export const isPortrait = (cw: number, ch: number): boolean => ch > cw

/**
 * The camera. A level without `view` shows its whole world, letterboxed.
 * With `view` (one screen, in world units) it fits that screen into the
 * canvas and scrolls with the player, clamped to the world's edges; an axis
 * where the world is smaller than what the canvas shows stays centred.
 * A portrait screen zooms in (PORTRAIT_ZOOM / PORTRAIT_FILL) on either kind and follows the
 * player sideways through the part of the width it no longer shows.
 * `padBottom` (canvas px, landscape only): a band at the bottom kept for the touch controls; the
 * level is fitted into the height above it, so the stick and the umbrella button cover sky, not play.
 */
/** How much closer than fitting the whole level a wide landscape phone looks (the width fills first). */
export const LANDSCAPE_ZOOM_MAX = 1.6
/** Open-top levels with a following camera: the world slides down once the player climbs within this many world units of its top. */
const OPEN_TOP_MARGIN = 170
const topFollow = new WeakMap<World, number>()
/** How far above the level's top edge the camera looks (world units): follows the player's height smoothly. */
const verticalLift = (w: World, dt: number): number => {
  if (!w.level.verticalCamera || w.level.fixedScreen) return 0
  const target = w.player.y + w.player.h / 2
  let y = topFollow.get(w)
  if (y === undefined) y = target
  else if (dt > 0) y += (target - y) * (1 - Math.exp(-dt * 7))
  topFollow.set(w, y)
  return Math.max(0, OPEN_TOP_MARGIN - y)
}

/**
 * Screen transitions on a level bigger than one screen (Celeste style, without the slide): the world is a grid of rooms,
 * each one `view` big. The camera is bound to the player's room: it shows that room and nothing of the next one, and cuts
 * to the next room the moment the player's centre crosses into it.
 */
export const ROOM_ADVANCE = 0 // world units before the room's edge at which the camera moves on
export const ROOM_HYSTERESIS = 6 // the line is crossed this far before the camera turns back, so standing on it does not flicker
export const ROOM_SLIDE = 0 // seconds a slide takes: none, the camera cuts (the game never holds still for it)
const roomCams = new WeakMap<World, { col: number; row: number; fx: number; fy: number; t: number }>()

/** Whether a level plays as rooms: Screen transitions on, with a `view` smaller than the world on at least one axis. */
export const hasRooms = (l: { world: { w: number; h: number }; view?: { w: number; h: number }; screenTransitions?: boolean }): boolean =>
  !!l.screenTransitions && !!l.view && (l.view.w < l.world.w || l.view.h < l.world.h)

/** The room index along one axis for a player centre `c`, given the room `cur` it is in now. */
export const roomIndex = (c: number, cur: number, size: number, count: number): number => {
  let i = cur
  while (i < count - 1 && c + ROOM_ADVANCE - ROOM_HYSTERESIS > (i + 1) * size) i++
  while (i > 0 && c + ROOM_ADVANCE + ROOM_HYSTERESIS < i * size) i--
  return i
}

/** Where the room's top-left sits in the world (the last room of an axis is pulled back so the view stays inside the world). */
const roomOrigin = (col: number, row: number, vw: number, vh: number, ww: number, wh: number) =>
  ({ x: Math.max(0, Math.min(col * vw, ww - vw)), y: Math.max(0, Math.min(row * vh, wh - vh)) })

/** True while the room camera slides to a new room: the game holds still (player, hazards, clock), like Celeste. */
export const roomSliding = (w: World): boolean => {
  const st = roomCams.get(w)
  return !!st && hasRooms(w.level) && st.t < ROOM_SLIDE
}

/** The room camera's position (world units, top-left of what is shown) for this frame; `dt` 0 reads it without advancing. */
export const roomCameraAt = (w: World, dt: number): { x: number; y: number } => {
  const { w: ww, h: wh } = w.level.world
  const { w: vw, h: vh } = w.level.view!
  const cols = Math.max(1, Math.ceil(ww / vw - 1e-6))
  const rows = Math.max(1, Math.ceil(wh / vh - 1e-6))
  const pl = w.player
  const px = pl.x + pl.w / 2
  const py = pl.y + pl.h / 2
  let st = roomCams.get(w)
  if (!st) {
    const col = Math.max(0, Math.min(cols - 1, Math.floor(px / vw)))
    const row = Math.max(0, Math.min(rows - 1, Math.floor(py / vh)))
    const o = roomOrigin(col, row, vw, vh, ww, wh)
    st = { col, row, fx: o.x, fy: o.y, t: ROOM_SLIDE }
    roomCams.set(w, st)
  }
  const pos = () => {
    const to = roomOrigin(st!.col, st!.row, vw, vh, ww, wh)
    const u = ROOM_SLIDE > 0 ? Math.min(1, st!.t / ROOM_SLIDE) : 1
    const k = u * u * (3 - 2 * u)
    return { x: st!.fx + (to.x - st!.fx) * k, y: st!.fy + (to.y - st!.fy) * k }
  }
  const col = roomIndex(px, st.col, vw, cols)
  const row = roomIndex(py, st.row, vh, rows)
  if (col !== st.col || row !== st.row) {
    // A new room: slide from wherever the camera is now (also mid-slide).
    const from = pos()
    st.fx = from.x
    st.fy = from.y
    st.col = col
    st.row = row
    st.t = 0
  } else if (dt > 0) st.t = Math.min(ROOM_SLIDE, st.t + Math.min(dt, 0.1))
  return pos()
}

/**
 * The default camera (every level without Screen transitions, Fixed Screen or Vertical Camera): the room camera without
 * the rooms. One screen (`view`, or the whole world when it has none) is fitted and centred, whatever the device, and
 * only that screen is drawn (the bars beside it stay dark). Instead of cutting from room to room it follows the player
 * continuously, kept inside the world's edges.
 */
export const usesDefaultCamera = (l: { world: { w: number; h: number }; view?: { w: number; h: number }; screenTransitions?: boolean; fixedScreen?: boolean; verticalCamera?: boolean }): boolean =>
  !hasRooms(l) && !l.fixedScreen && !l.verticalCamera
/** How quickly the default camera catches up with the player (1/s): quick, so he never leaves the screen. */
export const DEFAULT_CAM_FOLLOW = 9
const defaultCams = new WeakMap<World, { x: number; y: number; cutAt?: number }>()
/** The default camera's screen: its size in world units (never bigger than the world). */
export const defaultScreen = (l: { world: { w: number; h: number }; view?: { w: number; h: number } }): { w: number; h: number } =>
  ({ w: Math.min(l.view?.w ?? l.world.w, l.world.w), h: Math.min(l.view?.h ?? l.world.h, l.world.h) })
/** Where the default camera's screen sits (world units, top-left) this frame; `dt` 0 reads it without advancing. */
/** After the camera cut to a player gone from the screen beyond a camera wall, this long (s) must pass before it may cut so
 *  again: a player bobbing on the line (an updraft reaching up to it) never flips the camera back and forth. */
export const CAMERA_WALL_CUT_HOLD = 0.75
export const defaultCameraAt = (w: World, dt: number): { x: number; y: number } => {
  const { w: ww, h: wh } = w.level.world
  const v = defaultScreen(w.level)
  const pl = w.player
  let goal = {
    x: Math.max(0, Math.min(ww - v.w, pl.x + pl.w / 2 - v.w / 2)),
    y: Math.max(0, Math.min(wh - v.h, pl.y + pl.h / 2 - v.h / 2))
  }
  let c = defaultCams.get(w)
  // Camera walls (cameraWalls.ts): the camera keeps to the region of rooms it is in. The player may leave it (dropping past a
  // doorway into the room below): the camera holds while he is still in sight, and cuts to his room once he is gone from the
  // screen or stands on ground outside it (floating on under the umbrella must never leave him off-screen).
  const g = w.level.cameraWalls?.length ? roomGrid(w.level) : null
  if (g) {
    const px = pl.x + pl.w / 2
    const py = pl.y + pl.h / 2
    const r = roomAt(g, px, py)
    const own = wallRegion(w.level, g, r.col, r.row)
    let region = c ? regionOfView(w.level, g, c.x, c.y) : own
    const same = own.x0 === region.x0 && own.y0 === region.y0 && own.x1 === region.x1 && own.y1 === region.y1
    // Gone: wholly off the screen. Cutting back needs him wholly off the new screen (a body height across the line) and,
    // for a gone cut, CAMERA_WALL_CUT_HOLD s since the last one.
    const gone = !!c && (pl.y >= c.y + v.h || pl.y + pl.h <= c.y || pl.x >= c.x + v.w || pl.x + pl.w <= c.x) &&
      w.time - (c.cutAt ?? -Infinity) >= CAMERA_WALL_CUT_HOLD
    if (c && !same && (pl.grounded || gone) && !inRegion(region, px, py)) {
      region = own
      goal = clampToRegion(goal, v.w, v.h, region, w.level.world)
      defaultCams.set(w, (c = { ...goal, cutAt: w.time }))
      return { x: c.x, y: c.y }
    }
    goal = clampToRegion(goal, v.w, v.h, region, w.level.world)
  }
  if (!c) defaultCams.set(w, (c = { ...goal }))
  else if (dt > 0) {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * DEFAULT_CAM_FOLLOW)
    c.x += (goal.x - c.x) * k
    c.y += (goal.y - c.y) * k
  }
  return { x: c.x, y: c.y }
}

// ── Camera shots: a cutscene (doorCutscene.ts) looks somewhere else for a while ──
/** Where a cutscene points the camera: the world point to centre on, mixed over the camera's own view by `mix` (0: the
 *  camera as it is, 1: centred on the point). */
export interface CameraShot { x: number; y: number; mix: number }
const shots = new WeakMap<World, CameraShot>()
export const setCameraShot = (w: World, shot: CameraShot | null): void => { if (shot) shots.set(w, shot); else shots.delete(w) }

/** The centre of what the camera shows right now (world units), or null where it never moves (a fixed screen, a whole-world view). */
export const cameraCentre = (w: World): { x: number; y: number } | null => {
  if (hasRooms(w.level)) {
    const at = roomCameraAt(w, 0)
    return { x: at.x + w.level.view!.w / 2, y: at.y + w.level.view!.h / 2 }
  }
  if (w.level.fixedScreen) return null
  if (usesDefaultCamera(w.level)) {
    const v = defaultScreen(w.level)
    if (v.w >= w.level.world.w && v.h >= w.level.world.h) return null
    const at = defaultCameraAt(w, 0)
    return { x: at.x + v.w / 2, y: at.y + v.h / 2 }
  }
  return { x: w.player.x + w.player.w / 2, y: w.player.y + w.player.h / 2 }
}

/** One screen of the camera, in world units (what a cut-or-pan decision measures against). */
export const cameraScreen = (w: World): { w: number; h: number } => (hasRooms(w.level) ? w.level.view! : defaultScreen(w.level))

/** Where the camera centres to show this box: the room it is in (rooms), or the box's centre kept inside the world and inside
 *  the camera walls' region around it (the default camera). Null where the camera never moves. */
export const shotCentre = (w: World, box: { x: number; y: number; w: number; h: number }): { x: number; y: number } | null => {
  const l = w.level
  const bx = box.x + box.w / 2
  const by = box.y + box.h / 2
  if (hasRooms(l)) {
    const v = l.view!
    const col = Math.max(0, Math.min(Math.ceil(l.world.w / v.w - 1e-6) - 1, Math.floor(bx / v.w)))
    const row = Math.max(0, Math.min(Math.ceil(l.world.h / v.h - 1e-6) - 1, Math.floor(by / v.h)))
    const o = roomOrigin(col, row, v.w, v.h, l.world.w, l.world.h)
    return { x: o.x + v.w / 2, y: o.y + v.h / 2 }
  }
  if (cameraCentre(w) === null) return null
  if (!usesDefaultCamera(l)) return { x: bx, y: by }
  const v = defaultScreen(l)
  let at = { x: Math.max(0, Math.min(l.world.w - v.w, bx - v.w / 2)), y: Math.max(0, Math.min(l.world.h - v.h, by - v.h / 2)) }
  const g = l.cameraWalls?.length ? roomGrid(l) : null
  if (g) {
    const r = roomAt(g, bx, by)
    at = clampToRegion(at, v.w, v.h, wallRegion(l, g, r.col, r.row), l.world)
  }
  return { x: at.x + v.w / 2, y: at.y + v.h / 2 }
}

/** What a frame shows, for the parallax layers: the visible world box, where the camera's screen starts, one screen's height. */
/** In the editor (and other previews with their own camera, zoomed out over the whole world) the layers sit as for a
 *  camera held inside the world, stay inside the world's box, and the foreground shows at half strength. */
const parallaxView = (camera: Camera, cw: number, ch: number, w: World, preview: boolean) => {
  const vis = { x: -camera.ox / camera.s, y: -camera.oy / camera.s, w: cw / camera.s, h: ch / camera.s }
  const screen = cameraScreen(w)
  const { w: ww, h: wh } = w.level.world
  let cam = camera.view ? { x: camera.view.x, y: camera.view.y } : { x: vis.x, y: vis.y }
  if (preview) cam = { x: Math.max(0, Math.min(ww - screen.w, cam.x)), y: Math.max(0, Math.min(wh - screen.h, cam.y)) }
  return { vis, cam, viewH: screen.h, preview }
}
const drawLayerSide = (ctx: CanvasRenderingContext2D, w: World, v: ReturnType<typeof parallaxView>, side: 'back' | 'front') => {
  if (!v.preview) { drawLayers(ctx, w.level, side, v.vis, v.cam, v.viewH, w.time, pictureImage); return }
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w.level.world.w, w.level.world.h)
  ctx.clip()
  if (side === 'front') ctx.globalAlpha = 0.5
  drawLayers(ctx, w.level, side, v.vis, v.cam, v.viewH, w.time, pictureImage)
  ctx.restore()
}

/** Forget where the follow camera was: the next frame looks straight at the player (after he was moved across the level). */
export const snapCamera = (w: World): void => {
  defaultCams.delete(w)
  followed.delete(w)
  leans.delete(w)
  topFollow.delete(w)
}

export const cameraFor = (w: World, cw: number, ch: number, dt = 0, padBottom = 0): Camera => {
  const cam = ownCamera(w, cw, ch, dt, padBottom)
  const shot = shots.get(w)
  if (!shot || shot.mix <= 0) return cam
  // A cutscene's shot: the view slides from its own centre toward the shot's point.
  const fh = isPortrait(cw, ch) ? ch : Math.max(ch * 0.5, ch - Math.max(0, padBottom))
  const dx = (shot.x - (cw / 2 - cam.ox) / cam.s) * Math.min(1, shot.mix)
  const dy = (shot.y - (fh / 2 - cam.oy) / cam.s) * Math.min(1, shot.mix)
  return {
    s: cam.s,
    ox: cam.ox - dx * cam.s,
    oy: cam.oy - dy * cam.s,
    ...(cam.view ? { view: { ...cam.view, x: cam.view.x + dx, y: cam.view.y + dy } } : {})
  }
}

const ownCamera = (w: World, cw: number, ch: number, dt: number, padBottom: number): Camera => {
  const { w: ww, h: wh } = w.level.world
  const view = w.level.view
  const whole = !view || (view.w >= ww && view.h >= wh)
  const portrait = isPortrait(cw, ch)
  // The height the level is fitted into: above the controls' band (landscape only).
  const fh = portrait ? ch : Math.max(ch * 0.5, ch - Math.max(0, padBottom))
  // A wide landscape phone (the screen is wider than the level, and its controls' band takes height) would
  // letterbox the level small. It zooms in towards filling the width instead, at most LANDSCAPE_ZOOM_MAX
  // times the fit, and the camera then follows the player up and down.
  // Fixed screen: the camera never moves. The whole level is fitted and centred, on any device.
  if (hasRooms(w.level)) {
    // Rooms: one view-sized screen fitted and centred, whatever the device; the camera holds the player's room.
    const v = w.level.view!
    const s = Math.min(cw / v.w, fh / v.h)
    const at = roomCameraAt(w, dt)
    return { s, ox: (cw - v.w * s) / 2 - at.x * s, oy: (fh - v.h * s) / 2 - at.y * s, view: { x: at.x, y: at.y, w: v.w, h: v.h } }
  }
  if (w.level.fixedScreen) {
    const s = Math.min(cw / ww, fh / wh)
    return { s, ox: (cw - ww * s) / 2, oy: (fh - wh * s) / 2 }
  }
  if (usesDefaultCamera(w.level)) {
    const v = defaultScreen(w.level)
    const s = Math.min(cw / v.w, fh / v.h)
    const at = defaultCameraAt(w, dt)
    return { s, ox: (cw - v.w * s) / 2 - at.x * s, oy: (fh - v.h * s) / 2 - at.y * s, view: { x: at.x, y: at.y, w: v.w, h: v.h } }
  }
  // Vertical Camera levels keep the follow camera below (open to the sky above the level's top).
  // A whole-world level on a landscape screen: a static view zoomed on what is in it (cameraFocus.ts), so the start
  // and the finish are in view from the first frame, with little empty space at the sides and none below the
  // out-of-bounds line. (An open-top level keeps its sliding view below.)
  if (whole && !portrait && !w.level.verticalCamera) {
    const f = frameFocus(w.level, cw, fh)
    return { s: f.s, ox: -f.left * f.s, oy: -f.top * f.s }
  }
  const fitWhole = Math.min(cw / (whole ? ww : view!.w), fh / (whole ? wh : view!.h))
  const landscapeZoom = !portrait && Math.min(cw / (whole ? ww : view!.w), fitWhole * LANDSCAPE_ZOOM_MAX) > fitWhole * 1.001
  if (whole && !portrait && !landscapeZoom) {
    const s = fitWhole
    return { s, ox: (cw - ww * s) / 2, oy: (fh - wh * s) / 2 + verticalLift(w, dt) * s }
  }
  const screen = whole ? { w: ww, h: wh } : view!
  const fit = fitWhole
  const s = portrait ? Math.max(fit * PORTRAIT_ZOOM, (ch * PORTRAIT_FILL) / screen.h)
    : landscapeZoom ? Math.min(cw / screen.w, fit * LANDSCAPE_ZOOM_MAX) : fit
  const vw = cw / s
  const vh = fh / s
  const pl = w.player
  // Look ahead: the camera leans the way the player moves (walking, floating or blown), up to
  // LOOK_AHEAD of the view's width, so what lies ahead is on screen. The lean eases in and out more
  // slowly than the follow itself, so a quick turn does not whip the view across.
  let lean = leans.get(w) ?? 0
  const heading = Math.max(-1, Math.min(1, pl.vx / LEAN_SPEED))
  if (portrait) {
    // Portrait: quick, far look-ahead (little of the level is on screen), eased straight to the target.
    const leanTarget = heading * vw * LOOK_AHEAD
    if (dt > 0) lean += (leanTarget - lean) * (1 - Math.exp(-dt * 3.3))
  }
  leans.set(w, lean)
  const target = { x: pl.x + pl.w / 2 + lean, y: pl.y + pl.h / 2 }
  let c = followed.get(w)
  if (!c) followed.set(w, (c = { ...target }))
  else if (dt > 0) {
    const k = 1 - Math.exp(-dt * 7)
    c.x += (target.x - c.x) * k
    c.y += (target.y - c.y) * k
  }
  if (!portrait) {
    // Landscape, Super Mario World style. Two lines either side of the player: walking on in the
    // direction it leads pushes the camera along (he stays at his lead spot); walking back moves
    // nothing until he crosses the line behind that spot, and only then does the camera turn, gliding
    // over to lead the other way. A quick back-and-forth between the lines leaves the view still.
    const px = pl.x + pl.w / 2
    const lead = vw * CAM_LEAD
    const trigger = vw * CAM_TRIGGER
    let sc = sideCam.get(w)
    if (!sc) {
      const side: 1 | -1 = pl.vx < 0 ? -1 : 1
      sc = { x: px + side * lead, v: 0, goal: px + side * lead, side }
      sideCam.set(w, sc)
    }
    if (sc.side > 0) {
      if (px < sc.goal - lead - trigger) { sc.side = -1; sc.goal = px - lead }
      else sc.goal = Math.max(sc.goal, px + lead)
    } else {
      if (px > sc.goal + lead + trigger) { sc.side = 1; sc.goal = px + lead }
      else sc.goal = Math.min(sc.goal, px - lead)
    }
    // In steps of at most 1/60 s, so a slow frame (a weak phone) moves it as far as several quick ones.
    const steps = dt > 0 ? Math.min(12, Math.ceil(dt * 60)) : 0
    for (let i = 0; i < steps; i++) {
      const h = Math.min(dt, 0.2) / steps
      sc.v += (CAM_SPRING * CAM_SPRING * (sc.goal - sc.x) - 2 * CAM_SPRING * sc.v) * h
      // A turn glides across at a capped speed (never much faster than the player), instead of
      // whipping the view over by two leads at once.
      const cap = Math.max(CAM_TURN_SPEED, Math.abs(pl.vx) * 1.15)
      sc.v = Math.max(-cap, Math.min(cap, sc.v))
      sc.x += sc.v * h
    }
    c.x = sc.x
    leans.set(w, sc.x - px)
  }
  const axis = (centre: number, seen: number, size: number) =>
    seen >= size ? (seen - size) / 2 : -Math.min(size - seen, Math.max(0, centre - seen / 2))
  let at = { x: c.x, y: c.y }
  const pv = portrait ? finishPreviews.get(w) : undefined
  if (pv) {
    const fin = w.platforms.find((p) => p.finish)
    if (!pv.checked) {
      pv.checked = true
      // Already on screen from the start (the whole finish in view): no preview.
      const left = -axis(c.x, vw, ww)
      const top = -axis(c.y, vh, wh)
      if (!fin || (fin.x >= left && fin.x + fin.w <= left + vw && fin.y - 40 >= top && fin.y + fin.h <= top + vh)) finishPreviews.delete(w)
    }
    if (fin && finishPreviews.has(w)) {
      // The player's first move cuts the rest short: straight to the swing back.
      if (w.moved && pv.t < PREVIEW_HOLD) pv.t = PREVIEW_HOLD
      pv.t += dt
      const goal = { x: fin.x + fin.w / 2, y: fin.y }
      if (pv.t < PREVIEW_HOLD) at = goal
      else {
        const u = Math.min(1, (pv.t - PREVIEW_HOLD) / PREVIEW_SWING)
        const k = u * u * (3 - 2 * u)
        at = { x: goal.x + (c.x - goal.x) * k, y: goal.y + (c.y - goal.y) * k }
        if (u >= 1) finishPreviews.delete(w)
      }
    }
  }
  // A landscape view taller than the world sits on the world's bottom: nothing below the out-of-bounds line shows.
  let oy = (!portrait && vh >= wh ? vh - wh : axis(at.y, vh, wh)) * s
  // Open to the sky: above the level's top the view keeps following him up instead of stopping at the edge.
  if (w.level.verticalCamera && !w.level.fixedScreen && at.y < vh / 2) oy = Math.max(oy, (vh / 2 - at.y) * s)
  return { s, ox: axis(at.x, vw, ww) * s, oy }
}

/** The doc's sketch of a current: wavy lines drifting along the flow. */
const drawSquiggles = (ctx: CanvasRenderingContext2D, wind: WindDef, time: number) => {
  ctx.fillStyle = wind.super ? SUPER_WIND : WIND
  ctx.fillRect(wind.x, wind.y, wind.w, wind.h)
  const vertical = wind.dir === 'up' || wind.dir === 'down'
  const sign = wind.dir === 'up' || wind.dir === 'left' ? -1 : 1
  const along = vertical ? wind.h : wind.w
  const across = vertical ? wind.w : wind.h
  const gap = 46
  const len = 70
  const period = along + len
  ctx.save()
  ctx.beginPath()
  ctx.rect(wind.x, wind.y, wind.w, wind.h)
  ctx.clip()
  ctx.strokeStyle = wind.super ? SUPER_ARROW : WIND_ARROW
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  for (let c = gap / 2, col = 0; c < across; c += gap, col++) {
    // Each line drifts at its own pace and wiggles as it goes.
    const speed = wind.speed * (0.35 + ((col * 37) % 10) / 30)
    const head = (((time * speed + col * 97) % period) + period) % period
    ctx.beginPath()
    for (let a = 0; a <= len; a += 4) {
      const p = sign < 0 ? along - (head - a) : head - a
      const wob = Math.sin((head - a) * 0.09 + col) * 6
      const x = vertical ? wind.x + c + wob : wind.x + p
      const y = vertical ? wind.y + p : wind.y + c + wob
      if (a === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.restore()
}

const drawWind = (ctx: CanvasRenderingContext2D, wind: WindDef, time: number) => {
  ctx.fillStyle = wind.super ? SUPER_WIND : WIND
  ctx.fillRect(wind.x, wind.y, wind.w, wind.h)
  const vertical = wind.dir === 'up' || wind.dir === 'down'
  const sign = wind.dir === 'up' || wind.dir === 'left' ? -1 : 1
  const gap = 60
  const along = vertical ? wind.h : wind.w
  const across = vertical ? wind.w : wind.h
  const flow = ((time * wind.speed * 0.5) % gap + gap) % gap
  ctx.save()
  ctx.beginPath()
  ctx.rect(wind.x, wind.y, wind.w, wind.h)
  ctx.clip()
  ctx.strokeStyle = wind.super ? SUPER_ARROW : WIND_ARROW
  ctx.lineWidth = wind.super ? 4 : 3
  ctx.lineCap = 'round'
  for (let c = gap / 2, col = 0; c < across; c += gap, col++) {
    const stagger = col % 2 ? gap / 2 : 0
    for (let a = -gap; a < along + gap; a += gap) {
      // Position along the flow, moving in the wind's direction.
      const p = sign < 0 ? along - (a + flow + stagger) : a + flow + stagger
      const x = vertical ? wind.x + c : wind.x + p
      const y = vertical ? wind.y + p : wind.y + c
      const dx = vertical ? 0 : sign * 9
      const dy = vertical ? sign * 9 : 0
      ctx.beginPath()
      ctx.moveTo(x - dx, y - dy)
      ctx.lineTo(x + dx, y + dy)
      ctx.moveTo(x + dx, y + dy)
      ctx.lineTo(x + dx * 0.2 - dy * 0.6, y + dy * 0.2 - dx * 0.6)
      ctx.moveTo(x + dx, y + dy)
      ctx.lineTo(x + dx * 0.2 + dy * 0.6, y + dy * 0.2 + dx * 0.6)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** A floor button in its channel's colour: raised when off, pressed flat when on.
 *  A timed one shows the seconds left above it. */
export const drawButton = (ctx: CanvasRenderingContext2D, b: ButtonDef, on: boolean, left: number, col = channelColor(b.channel), base = 'rgba(255, 255, 255, 0.25)') => {
  const capH = on ? b.h * 0.35 : b.h
  ctx.fillStyle = base
  ctx.fillRect(b.x - 4, b.y + b.h - 4, b.w + 8, 4)
  ctx.fillStyle = col
  ctx.beginPath()
  ctx.roundRect(b.x, b.y + b.h - capH - 2, b.w, capH, 4)
  ctx.fill()
  if (on && b.duration && Number.isFinite(left) && left > 0) {
    ctx.fillStyle = col
    ctx.font = '700 14px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(Math.ceil(left).toString(), b.x + b.w / 2, b.y - 4)
  } else if (!b.duration) {
    // A toggle shows its state as a small dot.
    ctx.fillStyle = on ? FG : BG
    ctx.beginPath()
    ctx.arc(b.x + b.w / 2, b.y + b.h - capH / 2 - 2, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** A door: a lintel across the top and, hanging from it, a door of cross-rungs that is as tall as `p.h` now (it lowers from
 *  the top as the countdown runs); the gap still to close is a dashed outline down to its floor slot. */
export const drawDoor = (ctx: CanvasRenderingContext2D, p: { x: number; y: number; w: number; h: number }, full: number, col: string) => {
  ctx.save()
  // The slot in the floor it closes into.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'
  ctx.fillRect(p.x - 6, p.y + full - 2, p.w + 12, 4)
  if (p.h < full - 0.5) {
    ctx.globalAlpha = 0.5
    ctx.strokeStyle = col
    ctx.lineWidth = 2
    ctx.setLineDash([8, 6])
    ctx.strokeRect(p.x + 1, p.y + p.h + 1, p.w - 2, full - p.h - 2)
    ctx.setLineDash([])
    ctx.globalAlpha = 1
  }
  if (p.h > 1) {
    ctx.fillStyle = col
    ctx.fillRect(p.x, p.y, p.w, p.h)
    // Cross-rungs, like the sketch's ladder-like door.
    ctx.fillStyle = BG
    for (let y = p.y + 14; y < p.y + p.h - 4; y += 22) ctx.fillRect(p.x + 5, y, p.w - 10, 5)
    ctx.fillStyle = FG
    ctx.fillRect(p.x, p.y + p.h - 5, p.w, 5)
  }
  // The lintel the door slides out of.
  ctx.fillStyle = FG
  ctx.fillRect(p.x - 12, p.y - 10, p.w + 24, 10)
  ctx.restore()
}

/** A timer: a dashed box in its channel's colour (the player's trigger zone) with a small clock and the time it counts.
 *  `read`: the seconds left while it runs (`held`: waiting for the player to step off); absent: idle, showing its full time. */
export const drawTimer = (ctx: CanvasRenderingContext2D, tm: TimerDef, read: { left: number; span: number; held: boolean } | null, time: number) => {
  const col = channelColor(tm.channel)
  ctx.save()
  ctx.fillStyle = col
  ctx.globalAlpha = read ? 0.2 : 0.1
  ctx.fillRect(tm.x, tm.y, tm.w, tm.h)
  ctx.globalAlpha = tm.onCollision || tm.onRelease ? 0.8 : 0.4
  ctx.strokeStyle = col
  ctx.lineWidth = 2
  ctx.setLineDash([8, 6])
  ctx.strokeRect(tm.x + 1, tm.y + 1, tm.w - 2, tm.h - 2)
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  // The clock face in the middle, its hand showing how much of the time is gone.
  const cx = tm.x + tm.w / 2
  const cy = tm.y + tm.h / 2
  const r = Math.max(8, Math.min(tm.w, tm.h) * 0.3)
  const frac = read ? Math.max(0, Math.min(1, read.left / read.span)) : 1
  ctx.fillStyle = FG
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = col
  ctx.lineWidth = Math.max(2, r * 0.22)
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke()
  ctx.strokeStyle = BG
  ctx.lineWidth = 2
  const a = -Math.PI / 2 + Math.PI * 2 * (1 - frac)
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7); ctx.stroke()
  const shown = read ? read.left : tm.duration
  if (read?.held && Math.floor(time * 3) % 2 === 0) ctx.globalAlpha = 0.6
  ctx.fillStyle = col
  ctx.font = '700 14px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.fillText(`${Math.ceil(shown)}s`, cx, tm.y - 3)
  ctx.restore()
}

/** A checkpoint flag: grey until touched, green and waving once it is yours. */
export const drawCheckpoint = (ctx: CanvasRenderingContext2D, c: CheckpointDef, reached: boolean, time: number, waiting = 'rgba(255, 255, 255, 0.45)') => {
  if (artLayer && kiteArt.checkpoint?.(ctx, c, reached, time)) return
  const box = checkpointBox(c)
  const poleX = box.x + 6
  ctx.fillStyle = FG
  ctx.fillRect(poleX - 2, box.y, 4, box.h)
  const wave = reached ? Math.sin(time * 6) * 3 : 0
  ctx.fillStyle = reached ? '#4ade80' : waiting
  ctx.beginPath()
  ctx.moveTo(poleX + 2, box.y + 2)
  ctx.lineTo(poleX + 30, box.y + 12 + wave)
  ctx.lineTo(poleX + 2, box.y + 24)
  ctx.closePath()
  ctx.fill()
}

/** One touched puff dispersing like cloud vapour (u: 0 just touched … 1 gone): it swells and thins out while a few smaller wisps
 *  break off and drift away, rising a little, each fading softly. `body` false draws only the wisps (the camouflaged cloud's own
 *  body is erased in the scratch canvas instead). */
const drawDispersal = (ctx: CanvasRenderingContext2D, pf: Puff, ox: number, oy: number, u: number, k: number, tint: string, shade: string, body: boolean) => {
  const fade = 1 - u
  const cx = ox + pf.cx
  const cy = oy + pf.cy
  ctx.save()
  if (body) {
    const r = pf.r * (1 + 0.3 * u)
    ctx.globalAlpha = fade * fade
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4 - u * 6, r * 0.1, cx, cy - u * 6, r)
    g.addColorStop(0, tint)
    g.addColorStop(0.55, tint)
    g.addColorStop(1, shade)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy - u * 6, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = tint
  for (let i = 0; i < 3; i++) {
    const ang = puffRand(k + 3, i + 11) * Math.PI * 2
    const dist = u * pf.r * (0.9 + puffRand(k, i + 5) * 1.1)
    const rad = pf.r * (0.55 - i * 0.1) * (1 - u * 0.45)
    ctx.globalAlpha = Math.pow(fade, 1.4) * 0.9
    ctx.beginPath()
    ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist * 0.7 - u * (10 + i * 6), Math.max(0.5, rad), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** A removable cloud: a lumpy mass of round, softly shaded puffs. A touched puff shrinks and drifts away (PUFF_FADE s);
 *  a gone one is not drawn, so the cloud is carved out round where the player went through. */
export const drawPuffCloud = (ctx: CanvasRenderingContext2D, p: { x: number; y: number; w: number; h: number; outline?: boolean }, clocks: number[] | undefined, time: number, tint = '#ffffff', shade = '#cfdcea', back = -Infinity) => {
  const layout = puffLayout(p.w, p.h)
  const live: { cx: number; cy: number; r: number; a: number }[] = []
  const going: { pf: Puff; u: number; k: number }[] = []
  for (let k = 0; k < layout.length; k++) {
    const pf = layout[k]!
    const c = clocks?.[k] ?? Infinity
    const el = time - c
    // Melted before the cloud last came back: it grows back in.
    if (c < back) { const u = (time - back) / PUFF_FADE; if (u < 1) live.push({ cx: p.x + pf.cx, cy: p.y + pf.cy, r: pf.r, a: u }); else live.push({ cx: p.x + pf.cx, cy: p.y + pf.cy, r: pf.r, a: 1 }); continue }
    if (el >= PUFF_FADE) continue
    if (el > 0) { going.push({ pf, u: el / PUFF_FADE, k }); continue }
    live.push({ cx: p.x + pf.cx, cy: p.y + pf.cy, r: pf.r, a: 1 })
  }
  ctx.save()
  if (p.outline) {
    ctx.fillStyle = '#000'
    for (const q of live) { ctx.globalAlpha = q.a; ctx.beginPath(); ctx.arc(q.cx, q.cy, q.r + 1.1, 0, Math.PI * 2); ctx.fill() }
  }
  for (const q of live) {
    ctx.globalAlpha = q.a
    const g = ctx.createRadialGradient(q.cx - q.r * 0.3, q.cy - q.r * 0.4, q.r * 0.1, q.cx, q.cy, q.r)
    g.addColorStop(0, tint)
    g.addColorStop(0.62, tint)
    g.addColorStop(1, shade)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(q.cx, q.cy, q.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  for (const d of going) drawDispersal(ctx, d.pf, p.x, p.y, d.u, d.k, tint, shade, true)
}

let scratch: HTMLCanvasElement | null = null
let holeMask: HTMLCanvasElement | null = null
interface CloudHole { cx: number; cy: number; r: number; e: number; edge: { l: boolean; r: boolean; t: boolean; b: boolean } }
/** The cloud as it stands once every finished puff is gone, baked once per cloud. When another puff finishes only its hole is
 *  cut from the image (`gone` says which are cut); anything else (a new size, scale or place, a cloud coming back) repaints it. */
const settledBake = new WeakMap<object, { key: string; gone: string; canvas: HTMLCanvasElement }>()
/** A cloud coming back (`returnAfter`): how it looked, holes and all, at the moment it started to return. */
const returnBake = new WeakMap<object, { key: string; canvas: HTMLCanvasElement }>()
const CLOUD_PAD = 40
const MAX_BAKE_PIXELS = 12_000_000

/** The soft blobs one hole is made of (cloud coords), the same at every strength: the puff's own, and for an edge cell a chain of
 *  them reaching out past the box, so the cloud's overhang goes with it (round and feathered, never a rectangle). */
const holeBlobs = (p: { x: number; y: number; w: number; h: number }, h: CloudHole): { x: number; y: number; R: number }[] => {
  const x = p.x + h.cx
  const y = p.y + h.cy
  const R = h.r * 1.35
  const out: { x: number; y: number; R: number }[] = [{ x, y, R }]
  const step = R * 0.6
  if (h.edge.t) for (let d = step; d <= h.cy + CLOUD_PAD; d += step) out.push({ x, y: y - d, R })
  if (h.edge.b) for (let d = step; d <= p.h - h.cy + CLOUD_PAD; d += step) out.push({ x, y: y + d, R })
  if (h.edge.l) for (let d = step; d <= h.cx + CLOUD_PAD; d += step) out.push({ x: x - d, y, R })
  if (h.edge.r) for (let d = step; d <= p.w - h.cx + CLOUD_PAD; d += step) out.push({ x: x + d, y, R })
  return out
}

/** Erase the holes from a canvas already holding the cloud (its origin at p.x, p.y, PAD margin). The cloud fades away in place
 *  (its alpha drops, nothing shrinks or drifts). A hole's whole shape is built at full strength on a mask, then taken out at the
 *  hole's own strength, so its overlapping blobs never stack into darker bands while it fades. Only the patch a hole covers is
 *  touched (never the whole cloud-sized mask), and every hole at full strength goes in one pass: erasing masks one after another
 *  leaves (1-a)(1-b), exactly what erasing their union once leaves, so the picture is the same.
 *  `fast` (the puffs melting right now, redrawn every frame): the holes go in `FADE_STEPS` strength groups, one pass each, and
 *  their soft masks are built at half resolution and scaled up (a feathered gradient looks the same); a big reveal has a
 *  hundred and more melting at once. The baked, finished holes always take the exact route. */
const FADE_STEPS = 12
const eraseCloudHoles = (g: CanvasRenderingContext2D, p: { x: number; y: number; w: number; h: number }, holes: CloudHole[], fast = false) => {
  if (!holes.length) return
  holeMask ??= document.createElement('canvas')
  if (holeMask.width < g.canvas.width || holeMask.height < g.canvas.height) {
    holeMask.width = Math.max(holeMask.width, g.canvas.width)
    holeMask.height = Math.max(holeMask.height, g.canvas.height)
  }
  const mg = holeMask.getContext('2d')
  if (!mg) return
  const t = g.getTransform()
  const W = g.canvas.width
  const H = g.canvas.height
  const ms = fast ? 0.5 : 1
  /** Builds these blobs on the mask (only their patch, at `ms` of device pixels) and takes the patch out of `g` at strength `a`. */
  const pass = (blobs: { x: number; y: number; R: number }[], a: number) => {
    if (!blobs.length || a <= 0.003) return
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const b of blobs) {
      x0 = Math.min(x0, b.x - b.R); x1 = Math.max(x1, b.x + b.R)
      y0 = Math.min(y0, b.y - b.R); y1 = Math.max(y1, b.y + b.R)
    }
    const dx0 = Math.max(0, Math.floor(x0 * t.a + t.e) - 1)
    const dy0 = Math.max(0, Math.floor(y0 * t.d + t.f) - 1)
    const dx1 = Math.min(W, Math.ceil(x1 * t.a + t.e) + 1)
    const dy1 = Math.min(H, Math.ceil(y1 * t.d + t.f) + 1)
    if (dx1 <= dx0 || dy1 <= dy0) return
    // The patch on the mask (whole mask pixels), and the device rect it maps back onto exactly.
    const mx0 = Math.floor(dx0 * ms)
    const my0 = Math.floor(dy0 * ms)
    const mw = Math.ceil(dx1 * ms) - mx0
    const mh = Math.ceil(dy1 * ms) - my0
    mg.setTransform(1, 0, 0, 1, 0, 0)
    mg.clearRect(mx0, my0, mw, mh)
    mg.setTransform(t.a * ms, t.b * ms, t.c * ms, t.d * ms, t.e * ms, t.f * ms)
    for (const b of blobs) {
      const eraser = mg.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.R)
      eraser.addColorStop(0, 'rgba(0,0,0,1)')
      eraser.addColorStop(0.45, 'rgba(0,0,0,0.92)')
      eraser.addColorStop(0.75, 'rgba(0,0,0,0.4)')
      eraser.addColorStop(1, 'rgba(0,0,0,0)')
      mg.fillStyle = eraser
      mg.fillRect(b.x - b.R, b.y - b.R, b.R * 2, b.R * 2)
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'destination-out'
    g.globalAlpha = Math.min(1, a)
    g.drawImage(holeMask!, mx0, my0, mw, mh, mx0 / ms, my0 / ms, mw / ms, mh / ms)
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    g.setTransform(t)
  }
  const full: { x: number; y: number; R: number }[] = []
  const steps = new Map<number, { x: number; y: number; R: number }[]>()
  for (const h of holes) {
    const a = Math.max(0, Math.min(1, h.e))
    if (a >= 0.999) full.push(...holeBlobs(p, h))
    else if (fast) {
      const k = Math.round(a * FADE_STEPS)
      if (k <= 0) continue
      if (k >= FADE_STEPS) { full.push(...holeBlobs(p, h)); continue }
      const list = steps.get(k) ?? []
      list.push(...holeBlobs(p, h))
      steps.set(k, list)
    } else pass(holeBlobs(p, h), a)
  }
  for (const [k, blobs] of steps) pass(blobs, k / FADE_STEPS)
  pass(full, 1)
}

/** A removable cloud that looks exactly like a normal one. `body` (the normal cloud's own drawing, returning false when it could
 *  not paint its final look yet) is drawn once into an offscreen image and every finished puff's spot is erased from it, so a
 *  settled cloud costs one drawImage per frame however big it is. Only the puffs fading right now (PUFF_FADE s) are erased per
 *  frame, from a copy of that image; the rest of the cloud stays as it was. Untouched: drawn directly. */
export const drawCamouflagedCloud = (ctx: CanvasRenderingContext2D, p: { x: number; y: number; w: number; h: number; outline?: boolean }, clocks: number[] | undefined, time: number, body: (c: CanvasRenderingContext2D) => boolean | void, back = -Infinity) => {
  const layout = puffLayout(p.w, p.h)
  const gone: CloudHole[] = []
  /** Each gone hole's puff index (into goneKey). */
  const goneIdx: number[] = []
  const fading: CloudHole[] = []
  /** Holes closing as the cloud comes back: they fade in as one layer (the whole cloud over its holed self), not hole by hole. */
  const returning: CloudHole[] = []
  let goneKey = ''
  let returnU = 1
  const edgeOf = (pf: Puff) => ({ l: pf.x < 1, r: pf.x + pf.w > p.w - 1, t: pf.y < 1, b: pf.y + pf.h > p.h - 1 })
  for (let k = 0; k < layout.length; k++) {
    const pf = layout[k]!
    const c = clocks?.[k] ?? Infinity
    if (c === Infinity) { goneKey += '0'; continue }
    // Melted before the cloud last came back: its hole closes again (the cloud fades back in).
    if (c < back) {
      const u = (time - back) / PUFF_FADE
      goneKey += '0'
      if (u < 1) { returning.push({ cx: pf.cx, cy: pf.cy, r: pf.r, e: 1, edge: edgeOf(pf) }); returnU = Math.max(0, u) }
      continue
    }
    const el = time - c
    if (el === Infinity || el >= PUFF_FADE) { gone.push({ cx: pf.cx, cy: pf.cy, r: pf.r, e: 1, edge: edgeOf(pf) }); goneIdx.push(k); goneKey += '1'; continue }
    goneKey += '0'
    if (el <= 0) continue
    fading.push({ cx: pf.cx, cy: pf.cy, r: pf.r, e: el / PUFF_FADE, edge: edgeOf(pf) })
  }
  // Touched again while it comes back (rare): those holes close hole by hole, as the touched ones open.
  if (returning.length && fading.length) { for (const h of returning) fading.push({ ...h, e: 1 - returnU }); returning.length = 0 }
  if ((!gone.length && !fading.length && !returning.length) || typeof document === 'undefined') { body(ctx); return }
  if (gone.length === layout.length) return // all gone
  const m = ctx.getTransform()
  const sc = Math.max(0.5, Math.hypot(m.a, m.b))
  const cw = Math.ceil((p.w + CLOUD_PAD * 2) * sc)
  const ch = Math.ceil((p.h + CLOUD_PAD * 2) * sc)
  const paintInto = (g: CanvasRenderingContext2D): boolean => {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, g.canvas.width, g.canvas.height)
    g.setTransform(sc, 0, 0, sc, (CLOUD_PAD - p.x) * sc, (CLOUD_PAD - p.y) * sc)
    return body(g) !== false
  }
  if (cw * ch > MAX_BAKE_PIXELS) {
    // Too big to keep an image of: the old per-frame route (rare).
    scratch ??= document.createElement('canvas')
    if (scratch.width < cw || scratch.height < ch) { scratch.width = Math.max(scratch.width, cw); scratch.height = Math.max(scratch.height, ch) }
    const g = scratch.getContext('2d')
    if (!g) { body(ctx); return }
    paintInto(g)
    eraseCloudHoles(g, p, gone.concat(fading, returning.map((h) => ({ ...h, e: 1 - returnU }))))
    ctx.drawImage(scratch, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc)
    return
  }
  const key = `${sc}|${p.x},${p.y},${p.w},${p.h},${p.outline ? 1 : 0}`
  let base = settledBake.get(p)
  if (!base || base.key !== key || base.gone !== goneKey) {
    // Only more holes than the image already has: cut just the new ones from it.
    const grows = !!base && base.key === key && base.gone.length === goneKey.length && [...base.gone].every((c, i) => c === '0' || goneKey[i] === '1')
    const canvas = base?.canvas ?? document.createElement('canvas')
    if (grows) {
      const g = canvas.getContext('2d')
      if (!g) { body(ctx); return }
      g.setTransform(sc, 0, 0, sc, (CLOUD_PAD - p.x) * sc, (CLOUD_PAD - p.y) * sc)
      const was = base!.gone
      eraseCloudHoles(g, p, gone.filter((_, j) => was[goneIdx[j]!] === '0'))
      base = { key, gone: goneKey, canvas }
    } else {
      canvas.width = cw
      canvas.height = ch
      const g = canvas.getContext('2d')
      if (!g) { body(ctx); return }
      const final = paintInto(g)
      eraseCloudHoles(g, p, gone)
      base = { key: final ? key : '', gone: goneKey, canvas }
    }
    settledBake.set(p, base)
  }
  if (returning.length) {
    // Coming back as one piece: the cloud as it was (with these holes) under the whole cloud fading in over it.
    const rkey = `${key}|${back}`
    let was = returnBake.get(p)
    if (!was || was.key !== rkey) {
      const canvas = was?.canvas ?? document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const g = canvas.getContext('2d')
      if (!g) { body(ctx); return }
      g.drawImage(base.canvas, 0, 0)
      g.setTransform(sc, 0, 0, sc, (CLOUD_PAD - p.x) * sc, (CLOUD_PAD - p.y) * sc)
      eraseCloudHoles(g, p, returning)
      was = { key: rkey, canvas }
      returnBake.set(p, was)
    }
    ctx.drawImage(was.canvas, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc)
    ctx.save()
    ctx.globalAlpha *= returnU
    ctx.drawImage(base.canvas, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc)
    ctx.restore()
    return
  }
  if (!fading.length) {
    ctx.drawImage(base.canvas, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc)
    return
  }
  scratch ??= document.createElement('canvas')
  if (scratch.width < cw || scratch.height < ch) { scratch.width = Math.max(scratch.width, cw); scratch.height = Math.max(scratch.height, ch) }
  const g = scratch.getContext('2d')
  if (!g) { ctx.drawImage(base.canvas, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc); return }
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, cw, ch)
  g.drawImage(base.canvas, 0, 0)
  g.setTransform(sc, 0, 0, sc, (CLOUD_PAD - p.x) * sc, (CLOUD_PAD - p.y) * sc)
  eraseCloudHoles(g, p, fading, true)
  ctx.drawImage(scratch, 0, 0, cw, ch, p.x - CLOUD_PAD, p.y - CLOUD_PAD, cw / sc, ch / sc)
}

/** The level's medallion coin: a rimmed disc in its colour with a lit facet and a little star, bobbing and glinting.
 *  A collected one is not drawn in play; `got` draws the dim inset ghost the editor keeps. */
export const drawMedallion = (ctx: CanvasRenderingContext2D, m: { x: number; y: number; color: MedallionColor }, got: boolean, time: number) => {
  if (artLayer && kiteArt.medallion?.(ctx, m, got, time)) return
  const pal = MEDALLION_PAINT[m.color] ?? MEDALLION_PAINT.orange
  const r = STAR_R
  const cx = m.x
  const cy = m.y + (got ? 0 : Math.sin(time * 3) * 3)
  ctx.save()
  if (got) ctx.globalAlpha = 0.3
  else {
    ctx.fillStyle = `${pal.lit}${'44'}`
    ctx.beginPath()
    ctx.arc(cx, cy, r * 1.5 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2)
    ctx.fill()
  }
  const rim = ctx.createLinearGradient(cx, cy - r, cx, cy + r)
  rim.addColorStop(0, pal.lit)
  rim.addColorStop(1, pal.deep)
  ctx.fillStyle = rim
  ctx.strokeStyle = '#1c1228'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  const face = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r * 0.78)
  face.addColorStop(0, pal.lit)
  face.addColorStop(0.45, pal.face)
  face.addColorStop(1, pal.deep)
  ctx.fillStyle = face
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.76, 0, Math.PI * 2)
  ctx.fill()
  // The embossed star in the middle.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const rr = k % 2 ? r * 0.17 : r * 0.38
    ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
  // A glint sweeping over it now and then.
  const sweep = (time * 0.6) % 3
  if (!got && sweep < 1) {
    ctx.globalAlpha = Math.sin(sweep * Math.PI) * 0.8
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.ellipse(cx - r * 0.45 + sweep * r * 0.9, cy - r * 0.35 + sweep * r * 0.3, r * 0.1, r * 0.3, 0.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** A collectible in gold: a star, an umbrella or a cloud. It bobs and glints; a collected one leaves a faint outline. */
export const drawStar = (ctx: CanvasRenderingContext2D, s: { x: number; y: number; shape?: CollectShape }, got: boolean, time: number, phase = 0) => {
  if (artLayer && kiteArt.collect?.(ctx, s, got, time, phase)) return
  const bob = got ? 0 : Math.sin(time * 3 + phase) * 3
  const r = STAR_R
  const cx = s.x
  const cy = s.y + bob
  const shape = s.shape ?? DEFAULT_COLLECT_SHAPE
  // The silhouette of each shape, as one path.
  const trace = () => {
    ctx.beginPath()
    if (shape === 'star') {
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5
        const rr = k % 2 ? r * 0.46 : r
        ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
      }
      ctx.closePath()
    } else if (shape === 'umbrella') {
      // A scalloped canopy over a shaft with a J-handle.
      const top = cy - r * 0.95
      const rim = cy + r * 0.05
      ctx.moveTo(cx - r, rim)
      ctx.bezierCurveTo(cx - r, top, cx + r, top, cx + r, rim)
      const scallops = 4
      const w = (r * 2) / scallops
      for (let k = scallops - 1; k >= 0; k--) ctx.quadraticCurveTo(cx - r + (k + 0.5) * w + w / 2 - w / 2, rim + r * 0.32, cx - r + k * w, rim)
      ctx.closePath()
      ctx.moveTo(cx - 1.5, rim)
      ctx.lineTo(cx - 1.5, cy + r * 0.75)
      ctx.arc(cx - r * 0.3, cy + r * 0.75, r * 0.3 - 1.5, 0, Math.PI)
      ctx.lineTo(cx - r * 0.6 + 1.5, cy + r * 0.75)
      ctx.arc(cx - r * 0.3, cy + r * 0.75, r * 0.3 + 1.5, Math.PI, 0, true)
      ctx.lineTo(cx + 1.5, rim)
      ctx.closePath()
    } else {
      // A puffy cloud: three bumps on a flat base.
      const base = cy + r * 0.55
      ctx.moveTo(cx - r * 0.85, base)
      ctx.arc(cx - r * 0.55, base - r * 0.42, r * 0.42, Math.PI * 0.5, Math.PI * 1.5)
      ctx.arc(cx - r * 0.1, base - r * 0.82, r * 0.52, Math.PI * 1.05, Math.PI * 1.95)
      ctx.arc(cx + r * 0.52, base - r * 0.45, r * 0.45, Math.PI * 1.5, Math.PI * 0.5)
      ctx.closePath()
    }
  }
  ctx.save()
  ctx.lineJoin = 'round'
  if (got) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)'
    ctx.lineWidth = 2
    trace()
    ctx.stroke()
  } else {
    ctx.fillStyle = `rgba(250, 204, 21, ${0.16 + 0.1 * Math.sin(time * 4 + phase)})`
    ctx.beginPath()
    ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2)
    ctx.fill()
    const gold = ctx.createLinearGradient(cx, cy - r, cx, cy + r)
    gold.addColorStop(0, '#fff3a8')
    gold.addColorStop(0.5, '#facc15')
    gold.addColorStop(1, '#d99a06')
    ctx.fillStyle = gold
    ctx.strokeStyle = FG
    ctx.lineWidth = 2.5
    trace()
    ctx.fill('nonzero')
    ctx.stroke()
    if (shape === 'umbrella') {
      // Ribs.
      ctx.strokeStyle = 'rgba(120, 70, 0, 0.55)'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      for (const f of [-0.5, 0, 0.5]) {
        ctx.moveTo(cx, cy - r * 0.9)
        ctx.lineTo(cx + f * r * 1.6, cy + r * 0.05)
      }
      ctx.stroke()
    }
    // A glint that sweeps across now and then.
    const sweep = (time * 0.6 + phase) % 3
    if (sweep < 1) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * Math.sin(sweep * Math.PI)})`
      ctx.beginPath()
      ctx.arc(cx - r * 0.55 + sweep * r * 1.1, cy - r * 0.35, r * 0.17, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

/** A common coin: a small gold disc spinning about its upright axis (a row ripples, its phase follows x), with a rim, an
 *  embossed bar and a glint. `ghost`: the faint outline the editor shows while a drag is placing coins. */
/** The common coin's picture for now: a black and white copy of the shop coin (loaded on first use; drawn as vector until then). */
export const COMMON_COIN_SRC = 'images/props/coin-bw_128x128.webp'
let coinImg: HTMLImageElement | null | undefined
const commonCoinImage = (): HTMLImageElement | null => {
  if (coinImg === undefined) {
    if (typeof Image === 'undefined') return (coinImg = null)
    coinImg = new Image()
    coinImg.decoding = 'async'
    coinImg.src = prependBaseUrl(COMMON_COIN_SRC)
  }
  return coinImg && coinImg.complete && coinImg.naturalWidth > 0 ? coinImg : null
}

export const drawCoin = (ctx: CanvasRenderingContext2D, c: { x: number; y: number }, time: number, ghost = false) => {
  const r = COIN_R
  const turn = Math.cos(time * 3.2 + c.x * 0.018 + c.y * 0.007)
  // Never thinner than its edge: a coin side-on still reads as a coin.
  const sx = Math.max(0.16, Math.abs(turn))
  const cx = c.x
  const cy = c.y + (ghost ? 0 : Math.sin(time * 3 + c.x * 0.02) * 1.5)
  ctx.save()
  if (ghost) {
    ctx.globalAlpha = 0.55
    ctx.strokeStyle = '#facc15'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    return
  }
  const img = commonCoinImage()
  if (img) {
    // The picture, squeezed sideways as it turns (a little bigger than the hit circle: its rim is drawn inside the image).
    const d = r * 2.3
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, cx - (d * sx) / 2, cy - d / 2, d * sx, d)
    ctx.restore()
    return
  }
  // The thickness: a darker disc a little to the side the coin turns from.
  const edge = Math.sign(turn || 1) * (1 - sx) * r * 0.35
  ctx.fillStyle = '#9a6400'
  ctx.beginPath()
  ctx.ellipse(cx + edge, cy, r * sx + 1, r, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f0b40c'
  ctx.strokeStyle = '#5b3a00'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.ellipse(cx, cy, r * sx, r, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  // The face: a lighter inset with a raised bar down the middle.
  ctx.fillStyle = '#ffe066'
  ctx.beginPath()
  ctx.ellipse(cx, cy, r * sx * 0.68, r * 0.68, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#d99a06'
  ctx.fillRect(cx - Math.max(0.8, r * sx * 0.14), cy - r * 0.42, Math.max(1.6, r * sx * 0.28), r * 0.84)
  // A glint on the lit side while it faces the player.
  if (sx > 0.55) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.beginPath()
    ctx.ellipse(cx - r * sx * 0.42, cy - r * 0.42, r * sx * 0.16, r * 0.2, 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** A warp pipe, as in Super Mario Bros.: a green tube with a rim and a swirling dark mouth. */
export const drawGate = (ctx: CanvasRenderingContext2D, g: { x: number; y: number; w: number; h: number }, time: number, hint = false) => {
  const rimH = Math.min(22, g.h * 0.35)
  if (artLayer && kiteArt.gate?.(ctx, g, time)) {
    if (hint) drawGateHint(ctx, g, time)
    return
  }
  ctx.save()
  ctx.lineWidth = 3
  ctx.strokeStyle = FG
  ctx.lineJoin = 'round'
  // The tube.
  ctx.fillStyle = '#22a35a'
  ctx.fillRect(g.x + 6, g.y + rimH, g.w - 12, g.h - rimH)
  ctx.strokeRect(g.x + 6, g.y + rimH, g.w - 12, g.h - rimH)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.fillRect(g.x + 12, g.y + rimH + 3, 6, g.h - rimH - 6)
  // The rim, a little wider than the tube.
  ctx.fillStyle = '#34d27b'
  ctx.fillRect(g.x, g.y, g.w, rimH)
  ctx.strokeRect(g.x, g.y, g.w, rimH)
  // The mouth: a dark opening with a spinning glint.
  ctx.fillStyle = '#0b3d22'
  ctx.fillRect(g.x + 7, g.y + 4, g.w - 14, rimH - 8)
  ctx.strokeStyle = `rgba(190, 255, 220, ${0.5 + 0.3 * Math.sin(time * 5)})`
  ctx.lineWidth = 2
  const mx = g.x + g.w / 2
  const my = g.y + rimH / 2
  ctx.beginPath()
  ctx.ellipse(mx, my, (g.w - 22) / 2, Math.max(2, rimH / 2 - 6), 0, time * 4, time * 4 + Math.PI * 1.4)
  ctx.stroke()
  // Standing at it with the umbrella shut: a bobbing umbrella says what to do.
  if (hint) {
    ctx.fillStyle = '#e8fff3'
    ctx.font = '700 30px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText('☂', mx, g.y - 8 + Math.sin(time * 6) * 4)
  }
  ctx.restore()
}

/** The hint board: lantern-held paper with the SPACE key and a down arrow (decoration). */
export const drawSign = (ctx: CanvasRenderingContext2D, s: { x: number; y: number; w: number; h: number; kind?: 'drop' | 'float' }, time: number): void => {
  if (artLayer && kiteArt.sign?.(ctx, s, time)) return
  drawSignVector(ctx, s, time, s.kind)
}

/** The bobbing umbrella over a painted gate. */
/** A Player Warp (the editor, and in play when made visible): a dashed box, solid and arrowed where it sends the player somewhere, hollow where he arrives. */
export const drawRoomTrigger = (ctx: CanvasRenderingContext2D, g: { x: number; y: number; w: number; h: number; channel?: number }, sends: boolean, time: number) => {
  ctx.save()
  // Player Warps are blue in the editor (the Bonus Room pipe is the green one).
  ctx.fillStyle = '#3b8cff'
  ctx.strokeStyle = '#3b8cff'
  ctx.globalAlpha = sends ? 0.22 : 0.1
  ctx.fillRect(g.x, g.y, g.w, g.h)
  ctx.globalAlpha = 0.9
  ctx.lineWidth = 2
  ctx.setLineDash([8, 6])
  ctx.lineDashOffset = -time * 10
  ctx.strokeRect(g.x + 1, g.y + 1, g.w - 2, g.h - 2)
  ctx.setLineDash([])
  ctx.font = `700 ${Math.max(14, Math.min(28, g.h * 0.4))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(sends ? '⇨' : '☺', g.x + g.w / 2, g.y + g.h / 2) // ☺: the room's second player start
  // Fired by a channel: a dot in the channel's colour in the top left corner.
  if (sends && g.channel !== undefined) {
    ctx.fillStyle = channelColor(g.channel)
    ctx.beginPath()
    ctx.arc(g.x + 12, g.y + 12, 7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** A Death Zone (the editor only; it is invisible in play): a Player Warp's dashed box in red, with a skull. */
/** Rung spacing of a drawn ladder (world units). */
export const LADDER_RUNG = 28
/** A ladder: two rails and evenly spaced rungs, in the level's foreground white with a dark edge so it reads on clouds,
 *  and a slightly heavier top rung (its top is a ledge to stand on). */
export const drawLadder = (ctx: CanvasRenderingContext2D, l: { x: number; y: number; w: number; h: number }) => {
  const rail = Math.max(3, Math.min(7, l.w * 0.14))
  const rung = Math.max(3, rail * 0.75)
  ctx.save()
  ctx.lineJoin = 'round'
  const path = () => {
    ctx.beginPath()
    ctx.rect(l.x, l.y, rail, l.h)
    ctx.rect(l.x + l.w - rail, l.y, rail, l.h)
    // The top rung sits on the top edge; the rest every LADDER_RUNG below it, none hanging under the rails' ends.
    for (let y = l.y; y <= l.y + l.h - rung; y += LADDER_RUNG) ctx.rect(l.x + rail, y, l.w - rail * 2, y === l.y ? rung * 1.4 : rung)
  }
  path()
  ctx.strokeStyle = 'rgba(13, 16, 24, 0.85)'
  ctx.lineWidth = 3
  ctx.stroke()
  path()
  ctx.fillStyle = FG
  ctx.fill()
  ctx.restore()
}

export const drawDeathZone = (ctx: CanvasRenderingContext2D, z: { x: number; y: number; w: number; h: number }, time: number) => {
  ctx.save()
  ctx.fillStyle = HAZARD
  ctx.strokeStyle = HAZARD
  ctx.globalAlpha = 0.18
  ctx.fillRect(z.x, z.y, z.w, z.h)
  ctx.globalAlpha = 0.9
  ctx.lineWidth = 2
  ctx.setLineDash([8, 6])
  ctx.lineDashOffset = -time * 10
  ctx.strokeRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2)
  ctx.setLineDash([])
  ctx.font = `700 ${Math.max(14, Math.min(40, Math.min(z.w, z.h) * 0.4))}px system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('☠', z.x + z.w / 2, z.y + z.h / 2)
  ctx.restore()
}

const drawGateHint = (ctx: CanvasRenderingContext2D, g: { x: number; y: number; w: number }, time: number): void => {
  ctx.save()
  ctx.fillStyle = '#e8fff3'
  ctx.font = '700 30px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.fillText('☂', g.x + g.w / 2, g.y - 8 + Math.sin(time * 6) * 4)
  ctx.restore()
}

export const drawSpikes = (ctx: CanvasRenderingContext2D, h: Pick<Hazard, 'x' | 'y' | 'w' | 'h' | 'facing' | 'angle'>) => {
  const a = spikeAngle(h)
  if (a !== 0 && a !== 180) {
    // Turned about the strip's centre, drawn as an upright strip.
    ctx.save()
    ctx.translate(h.x + h.w / 2, h.y + h.h / 2)
    ctx.rotate((a * Math.PI) / 180)
    drawSpikes(ctx, { x: -h.w / 2, y: -h.h / 2, w: h.w, h: h.h, facing: 'up' })
    ctx.restore()
    return
  }
  if (a === 180) h = { ...h, facing: 'down' }
  ctx.fillStyle = HAZARD
  const n = Math.max(1, Math.round(h.w / 26))
  const sw = h.w / n
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const x = h.x + i * sw
    if (h.facing === 'down') {
      ctx.moveTo(x, h.y)
      ctx.lineTo(x + sw / 2, h.y + h.h)
      ctx.lineTo(x + sw, h.y)
    } else {
      ctx.moveTo(x, h.y + h.h)
      ctx.lineTo(x + sw / 2, h.y)
      ctx.lineTo(x + sw, h.y + h.h)
    }
  }
  ctx.fill()
}

/** A ventilator's parts, back to front (the kite art bench bakes each on its
 *  own): the boxed housing, the whirring blades, the hub. */
export const fanHousing = (ctx: CanvasRenderingContext2D, h: Pick<Hazard, 'x' | 'y' | 'w' | 'h'>) => {
  const cx = h.x + h.w / 2
  const cy = h.y + h.h / 2
  const r = Math.min(h.w, h.h) / 2
  ctx.fillStyle = '#3a4256'
  ctx.strokeStyle = '#0d1018'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(h.x, h.y, h.w, h.h, r * 0.25)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#10141f'
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2)
  ctx.fill()
}
export const fanBlades = (ctx: CanvasRenderingContext2D, h: Pick<Hazard, 'x' | 'y' | 'w' | 'h'>, angle: number, blur = true) => {
  const cx = h.x + h.w / 2
  const cy = h.y + h.h / 2
  const r = Math.min(h.w, h.h) / 2
  // Blades: four, spinning fast, with a faint blur disc behind them.
  if (blur) {
    ctx.fillStyle = 'rgba(255, 90, 95, 0.18)'
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.fillStyle = HAZARD
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2)
    ctx.beginPath()
    ctx.ellipse(r * 0.4, 0, r * 0.38, r * 0.13, 0.35, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
export const fanHub = (ctx: CanvasRenderingContext2D, h: Pick<Hazard, 'x' | 'y' | 'w' | 'h'>) => {
  const r = Math.min(h.w, h.h) / 2
  ctx.fillStyle = '#e8ecf5'
  ctx.beginPath()
  ctx.arc(h.x + h.w / 2, h.y + h.h / 2, r * 0.12, 0, Math.PI * 2)
  ctx.fill()
}

/** A ventilator: a boxed grille with blades whirring at a speed that says "do not land here". */
const drawFan = (ctx: CanvasRenderingContext2D, h: Hazard, time: number) => {
  fanHousing(ctx, h)
  fanBlades(ctx, h, time * 18)
  fanHub(ctx, h)
}

/** How long a mine's blast plays (s). */
export const MINE_BLAST_TIME = 0.85
/** Where each mine Pweeg ran into went off (pinned there for the rest of the death, even if the mine keeps drifting). */
const ripBlasts = new WeakMap<Hazard, { x: number; y: number }>()
const ripOf = (h: Hazard, w: World): { x: number; y: number } | undefined => {
  if (w.phase !== 'splat') {
    ripBlasts.delete(h)
    return undefined
  }
  const pl = w.player
  if (!ripBlasts.has(h) && pl.x < h.x + h.w + 2 && pl.x + pl.w > h.x - 2 && pl.y < h.y + h.h + 2 && pl.y + pl.h > h.y - 2) {
    ripBlasts.set(h, { x: h.x + h.w / 2, y: h.y + h.h / 2 })
  }
  return ripBlasts.get(h)
}
/** The skinless mine's blast, on the marker-on-paper look: a flash, a torn-paper starburst with ragged edges and a heavy marker
 *  outline, ripped scraps flung out spinning and falling, comic action lines and a shock ring. `t` is seconds since the hit
 *  (the whole thing is over by MINE_DEATH_HOLD). Flat white and ink only, like everything else in this look. */
const drawMineRip = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed: number): void => {
  const rnd = (n: number) => { const s = Math.sin((n + seed * 97) * 12.9898) * 43758.5453; return s - Math.floor(s) }
  const ease = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3)
  const ink = (w: number) => { ctx.strokeStyle = BG; ctx.lineWidth = Math.max(1.5, w); ctx.lineJoin = 'round'; ctx.lineCap = 'round' }
  ctx.save()
  ctx.translate(x, y)
  // The flash.
  if (t < 0.1) {
    ctx.globalAlpha = 1 - t / 0.1
    ctx.fillStyle = FG
    ctx.beginPath()
    ctx.arc(0, 0, r * (1.3 + 3 * t), 0, Math.PI * 2)
    ctx.fill()
  }
  // The torn starburst: a big ragged sheet over a smaller one, bursting out and folding away.
  const grow = ease(t / 0.16)
  const fold = Math.max(0, 1 - Math.max(0, t - 0.2) / 0.3)
  if (fold > 0) {
    ;[[2.0, FG], [1.15, '#d9dde8']].forEach(([k, col], layer) => {
      const R = r * (k as number) * grow * fold
      const n = 11
      ctx.globalAlpha = 1
      ctx.fillStyle = col as string
      ink(r * 0.1)
      ctx.beginPath()
      for (let i = 0; i < n * 2; i++) {
        const a = (i / (n * 2)) * Math.PI * 2 + layer * 0.37 + seed
        const rr = i % 2 ? R * (0.42 + 0.14 * rnd(i + layer * 31)) : R * (0.8 + 0.4 * rnd(i * 3 + layer * 17))
        // A torn edge is never straight: each tip gets a little kink before it.
        const kink = i % 2 ? 0 : (rnd(i + 5) - 0.5) * R * 0.1
        const px = Math.cos(a) * rr + Math.cos(a + Math.PI / 2) * kink
        const py = Math.sin(a) * rr + Math.sin(a + Math.PI / 2) * kink
        if (i) ctx.lineTo(px, py)
        else ctx.moveTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    })
  }
  // The shock ring.
  if (t < 0.36) {
    const u = t / 0.36
    ctx.globalAlpha = 0.9 * (1 - u)
    ctx.strokeStyle = FG
    ctx.lineWidth = Math.max(1.5, r * 0.2 * (1 - u))
    ctx.beginPath()
    ctx.arc(0, 0, r * (1 + 2.6 * ease(u)), 0, Math.PI * 2)
    ctx.stroke()
  }
  // Ripped scraps: ragged paper bits flung out, spinning, falling, with a marker outline.
  for (let i = 0; i < 14; i++) {
    const u = t / 0.8
    if (u >= 1) break
    const a = (i / 14) * Math.PI * 2 + rnd(i) * 0.5
    const v = r * (3.2 + 2.4 * rnd(i * 5 + 1))
    const size = r * (0.22 + 0.2 * rnd(i * 7 + 2))
    ctx.save()
    ctx.translate(Math.cos(a) * v * t, Math.sin(a) * v * t + r * 5 * t * t)
    ctx.rotate(a + t * (6 + 6 * rnd(i + 3)) * (rnd(i) < 0.5 ? -1 : 1))
    ctx.globalAlpha = Math.min(1, (1 - u) * 1.8)
    ctx.fillStyle = i % 3 ? FG : '#d9dde8'
    ink(r * 0.07)
    ctx.beginPath()
    const pts = 5 + (i % 2)
    for (let j = 0; j < pts; j++) {
      const b = (j / pts) * Math.PI * 2
      const rr = size * (0.55 + 0.6 * rnd(i * 11 + j))
      if (j) ctx.lineTo(Math.cos(b) * rr, Math.sin(b) * rr)
      else ctx.moveTo(Math.cos(b) * rr, Math.sin(b) * rr)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  // Action lines: short marker dashes racing out.
  if (t < 0.34) {
    const u = t / 0.34
    ctx.globalAlpha = 1 - u
    ctx.strokeStyle = FG
    ctx.lineWidth = Math.max(1.5, r * 0.09)
    ctx.lineCap = 'round'
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rnd(i + 40) * 0.4
      const d = r * (1.3 + 3.6 * ease(u))
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d)
      ctx.lineTo(Math.cos(a) * (d + r * 0.7 * (1 - u)), Math.sin(a) * (d + r * 0.7 * (1 - u)))
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** How long a stomped-out enemy takes to squash flat and fade (s), and how long a stomp it survives squashes it (s). */
export const DEFEAT_TIME = 0.45
export const STOMP_SQUASH = 0.18
const drawHazard = (ctx: CanvasRenderingContext2D, h: Hazard, w: World) => {
  const pl = w.player
  const px = pl.x + pl.w / 2
  const py = pl.y + pl.h / 2
  // Stomped: squashed down onto its foot (and, defeated, flattened and faded out for good).
  const since = h.defeatedAt !== undefined ? w.time - h.defeatedAt : h.stompAt !== undefined ? w.time - h.stompAt : Infinity
  if (h.defeatedAt !== undefined && since >= DEFEAT_TIME) return
  const squash = h.defeatedAt !== undefined ? 1 - 0.85 * Math.min(1, since / (DEFEAT_TIME * 0.4)) : since < STOMP_SQUASH ? 1 - 0.3 * Math.sin((since / STOMP_SQUASH) * Math.PI) : 1
  if (squash < 1) {
    ctx.save()
    if (h.defeatedAt !== undefined) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, since - DEFEAT_TIME * 0.4) / (DEFEAT_TIME * 0.6))
    const foot = h.y + h.h
    ctx.translate(h.x + h.w / 2, foot)
    ctx.scale(1 + (1 - squash) * 0.5, squash)
    ctx.translate(-(h.x + h.w / 2), -foot)
    drawLiveHazard(ctx, h, w, px, py)
    ctx.restore()
    return
  }
  drawLiveHazard(ctx, h, w, px, py)
}
/** A Spiked Walldorf (armour 'spiked': landing on it kills, it cannot be stomped) wears a crown of spikes along its top,
 *  rooted a little inside its rounded head so they grow out of it. Drawn over the vector pillar and over any painted one. */
export const drawSpikeCrown = (ctx: CanvasRenderingContext2D, h: Pick<Hazard, 'x' | 'y' | 'w' | 'h'>) => {
  const n = Math.max(2, Math.round(h.w / 16))
  const sw = h.w / n
  const tall = Math.min(22, Math.max(10, sw * 1.25))
  const root = h.y + Math.min(6, h.h * 0.1)
  ctx.save()
  ctx.fillStyle = HAZARD
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const x = h.x + i * sw
    ctx.moveTo(x, root)
    ctx.lineTo(x + sw / 2, root - tall)
    ctx.lineTo(x + sw, root)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}
const spikedWalldorf = (h: Hazard): boolean => h.kind === 'pillar' && h.armor === 'spiked' && contactOf(h) === 'deadly'
const drawLiveHazard = (ctx: CanvasRenderingContext2D, h: Hazard, w: World, px: number, py: number) => {
  if (artLayer && kiteArt.hazard?.(ctx, h, w)) {
    if (spikedWalldorf(h)) drawSpikeCrown(ctx, h)
    return
  }
  // A mine that blew up against another mine: its blast plays where it was, then nothing is left.
  if (h.kind === 'mine' && h.blownAt !== undefined) {
    const t = w.time - h.blownAt
    const bx = h.blastX ?? h.x + h.w / 2, by = h.blastY ?? h.y + h.h / 2
    if (t < MINE_BLAST_TIME) drawMineRip(ctx, bx, by, h.w / 2, t, (bx * 0.013 + by * 0.007) % 1)
    return
  }
  if (h.kind === 'spikes') drawSpikes(ctx, h)
  else if (h.kind === 'fan') drawFan(ctx, h, w.time)
  else if (h.kind === 'mine') {
    // Touched, the skinless mine goes off: it is gone and only its torn-paper blast is left (the painted looks have their own).
    const rip = ripOf(h, w)
    if (rip) drawMineRip(ctx, rip.x, rip.y, h.w / 2, w.phaseTime, (rip.x * 0.013 + rip.y * 0.007) % 1)
    else drawPrickbait(ctx, h.x + h.w / 2, h.y + h.h / 2, h.w / 2, px, py, w.time)
  }
  else {
    // A charging Walldorf faces its charge and looks angry; a calm one watches Pweeg.
    const m = h.motion
    const charge = m?.kind === 'lunge' ? Math.sign(m.b.x - m.a.x) : 0
    const facing = (charge || Math.sign(px - (h.x + h.w / 2)) || 1) as 1 | -1
    // Skinless: red tells him it is hostile — anything that bumps him, and anything that moves (even a harmless-looking one
    // can push him into a wall). Only a still, harmless one keeps its calm grey.
    const hostile = contactOf(h) === 'bounce' || (!!m && m.kind !== 'static')
    drawWalldorf(ctx, h, { contact: contactOf(h), facing, angry: m?.kind === 'lunge', hostile })
    if (spikedWalldorf(h)) drawSpikeCrown(ctx, h)
  }
}

/** Free-fall pose (GDD "Fall States"): upright when safe, sideways when the
 *  umbrella can still save you, upside-down at break speed. Eased, not snapped. */
let poseAngle = 0
/** Walk cycle, advanced by distance walked. */
let stepPhase = 0
/** The umbrella swivel (Tuning.swivelAngle / swivelTime): world time it began (-1: none), and last frame's umbrella and fall speed. */
let swivelAt = -1
let prevOpen = false
let prevVy = 0
/** Side-to-side swings per second of the swivel. */
const SWIVEL_HZ = 2
/** A restart starts the figure from scratch: the fall pose and walk cycle of the run before (a splat
 *  leaves the pose sideways or upside-down) must not ease out on the new start platform. */
export const resetPlayerPose = (): void => {
  poseAngle = 0
  stepPhase = 0
  swivelAt = -1
  prevOpen = false
  prevVy = 0
}
/** The swivel's angle now (radians, 0 when none): a damped side-to-side swing that settles at 0 after swivelTime. */
export const swivelAngleAt = (since: number, t: Tuning): number => {
  if (since < 0 || since >= t.swivelTime || t.swivelTime <= 0) return 0
  const k = 1 - since / t.swivelTime
  return ((t.swivelAngle * Math.PI) / 180) * k * k * Math.sin(since * Math.PI * 2 * SWIVEL_HZ)
}
const fallPoseTarget = (w: World, t: Tuning): number => {
  const pl = w.player
  if (pl.open || pl.grounded || w.phase !== 'play') return 0
  const f = pl.vy / t.terminalVelocity
  if (f >= t.breakFraction) return Math.PI
  if (f >= t.fallPoseSideways) return Math.PI / 2
  return 0
}

/** Did an enemy (or a fan, or spikes) end this run, rather than the ground?
 *  The kite art pops Pweeg into a puff for the first, flattens him for the second. */
const hitByEnemy = (w: World): boolean => {
  const pl = w.player
  return w.hazards.some((h) => contactOf(h) === 'deadly' && h.blownAt === undefined && h.defeatedAt === undefined
    && pl.x < h.x + h.w + 2 && pl.x + pl.w > h.x - 2 && pl.y < h.y + h.h + 2 && pl.y + pl.h > h.y - 2)
}

/** A slippery slope's look: an icy sheen of bright slanted streaks along its top face (drawn in its own upright frame). */
export const drawSlipSheen = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  // An icy blue wash over the whole slab, a brighter rim on top, and darker slanted glints: readable on white and painted slabs.
  ctx.fillStyle = 'rgba(110, 190, 255, 0.38)'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = 'rgba(225, 245, 255, 0.85)'
  ctx.fillRect(x, y, w, Math.min(h, 4))
  ctx.strokeStyle = 'rgba(40, 110, 200, 0.8)'
  ctx.lineCap = 'round'
  ctx.lineWidth = 2.5
  const band = Math.min(h, 14)
  for (let sx = x + 10; sx < x + w; sx += 34) {
    ctx.beginPath()
    ctx.moveTo(sx, y + band)
    ctx.lineTo(sx + band * 0.8, y + 2)
    ctx.stroke()
  }
  ctx.restore()
}

const drawPlayer = (ctx: CanvasRenderingContext2D, w: World, t: Tuning, dt: number, beaming = false) => {
  const pl = w.player
  // Beaming in, the world has not stepped yet: he arrives standing, not falling.
  const grounded = pl.grounded || beaming
  const fx = pl.x + pl.w / 2
  const fy = pl.y + pl.h
  // An umbrella that just opened by itself stays furled for a beat (see Player.autoShow).
  const shownOpen = pl.open && pl.autoShow < 0
  const look = (pose: PweegPose): PweegLook => ({ pose, facing: pl.facing, w: pl.w, h: pl.h, time: w.time, step: stepPhase, broken: pl.broken, open: shownOpen })
  const umbrellaState = pl.broken ? 'broken' : shownOpen ? 'open' : 'furled'
  ctx.save()
  if (w.phase === 'splat') {
    if (artLayer && kiteArt.splat?.(ctx, fx, fy, look('stand'), w.phaseTime, hitByEnemy(w))) {
      ctx.restore()
      return
    }
    // Cartoony splat: squashed flat and wide.
    const k = Math.min(1, w.phaseTime / 0.08)
    ctx.translate(fx, fy)
    ctx.scale(1 + 1.6 * k, 1 - 0.8 * k)
    drawPweeg(ctx, 0, 0, look('stand'))
    ctx.restore()
    return
  }
  if (w.phase === 'win') {
    // Dance: hop and wiggle, arms up.
    const hop = Math.abs(Math.sin(w.phaseTime * 9)) * 14
    ctx.translate(fx, fy - hop)
    ctx.rotate(Math.sin(w.phaseTime * 9) * 0.25)
    drawPweeg(ctx, 0, 0, look('cheer'))
    // The lantern cheer raises the furled umbrella in his front fist, wherever the painted frame puts
    // that fist (art/paint.ts measures it per frame); the vector cheer holds it up beside him.
    const hand = paintedGame && artLayer ? kiteArt.cheerHand?.() ?? null : null
    const [ux, uy, ut] = hand ? [hand.x, hand.y, 0.18] : [pl.facing * pl.w * 0.95, -pl.h - 2, pl.facing * 0.3]
    drawUmbrella(ctx, ux, uy, { state: umbrellaState === 'open' ? 'furled' : umbrellaState, tilt: ut, time: w.time })
    ctx.restore()
    return
  }
  if (pl.climb !== undefined && !beaming) {
    // On a ladder: arms up on the rungs, swapping sides as he climbs (a step per rung), the furled umbrella at his side.
    stepPhase += (Math.abs(pl.vy) + Math.abs(pl.vx)) * dt * 0.09
    poseAngle = 0
    const swap = (Math.floor(stepPhase / Math.PI) % 2 === 0 ? 1 : -1) as 1 | -1
    const sway = Math.sin(stepPhase) * 1.5
    const at = heldAt(fx - swap * pl.w * 0.55, fy - pl.h * 0.4)
    drawUmbrella(ctx, at.x, at.y, { state: umbrellaState === 'open' ? 'furled' : umbrellaState, tilt: -swap * 0.12, time: w.time })
    drawPweeg(ctx, fx + sway, fy, { ...look('hold'), facing: swap, open: false })
    ctx.restore()
    return
  }
  if (grounded && Math.abs(pl.vx) > 20) stepPhase += Math.abs(pl.vx) * dt * 0.09
  // The umbrella opened in a fast fall: instead of easing back from the sideways pose, he swings side to side under it
  // and settles upright. Landing (or shutting the umbrella) ends it.
  if (pl.open && !prevOpen && !grounded && !beaming && prevVy >= t.swivelFallSpeed && t.swivelTime > 0) {
    swivelAt = w.time
    poseAngle = 0
  }
  if (grounded || !pl.open || beaming || w.phase !== 'play') swivelAt = -1
  prevOpen = pl.open
  prevVy = pl.vy
  poseAngle += ((beaming ? 0 : fallPoseTarget(w, t)) - poseAngle) * Math.min(1, dt * t.fallPoseEase)
  const swivel = swivelAt >= 0 ? swivelAngleAt(w.time - swivelAt, t) : 0
  if (swivel) {
    // A pendulum under the canopy: it turns about his hands, just above his head.
    ctx.translate(fx, pl.y)
    ctx.rotate(swivel)
    ctx.translate(-fx, -pl.y)
  }
  if (Math.abs(poseAngle) > 0.01) {
    // Rotate around the body centre; sideways leans the way he faces.
    ctx.translate(fx, pl.y + pl.h / 2)
    ctx.rotate(poseAngle * -pl.facing)
    ctx.translate(-fx, -(pl.y + pl.h / 2))
  }
  const pose: PweegPose = grounded ? (Math.abs(pl.vx) > 20 ? 'walk' : 'stand') : shownOpen ? 'hold' : poseAngle > 2.4 ? 'terminal' : 'flail'
  // Open: held overhead (the canopy is the wind hitbox, engine umbrellaBox), leaning
  // into the drift. Otherwise carried furled (or broken) in one hand.
  const drawHeldUmbrella = (): void => {
  if (pose === 'hold') {
    drawUmbrella(ctx, fx, pl.y - 4, { state: umbrellaState, tilt: Math.max(-1, Math.min(1, pl.vx / t.airSpeed)) * 0.28, time: w.time })
  } else if (pose === 'flail') {
    // In the painted fall the grip goes in his flung-out front hand (art/paint.ts finds it per frame).
    const at = heldAt(fx + pl.facing * pl.w * 0.98, pl.y + pl.w * 0.15)
    drawUmbrella(ctx, at.x, at.y, { state: umbrellaState, tilt: pl.facing * 0.35, time: w.time })
  } else if (pose === 'terminal') {
    drawUmbrella(ctx, fx, pl.y - 4, { state: umbrellaState, tilt: 0, time: w.time })
  } else {
    const at = heldAt(fx + pl.facing * pl.w * 0.8, fy - pl.h * 0.35)
    drawUmbrella(ctx, at.x, at.y, { state: umbrellaState, tilt: pl.facing * 0.22, time: w.time })
  }
  }
  // The drawn Pweeg's hands wrap the grip, so the umbrella goes BEHIND him. The painted builds read
  // the fist's spot from the figure just drawn (heldAt), so they draw the figure first.
  if (artLayer) {
    drawPweeg(ctx, fx, fy, look(pose))
    drawHeldUmbrella()
  } else {
    drawHeldUmbrella()
    drawPweeg(ctx, fx, fy, look(pose))
  }
  ctx.restore()
}

/** The spawn animation (beam.ts): the column, the player stretched down it, the sparkles. */
const drawBeamIn = (ctx: CanvasRenderingContext2D, w: World, t: Tuning, u: number, top: number) => {
  const pl = w.player
  drawBeamColumn(ctx, w, u, top)
  const fig = beamFigure(u, pl.y + pl.h - Math.min(top, pl.y - 320))
  if (fig) {
    const fx = pl.x + pl.w / 2
    const fy = pl.y + pl.h
    ctx.save()
    ctx.translate(fx, fy - fig.lift)
    ctx.scale(fig.sx, fig.sy)
    ctx.translate(-fx, -fy)
    drawPlayer(ctx, w, t, 0, true)
    ctx.restore()
  }
  drawBeamSparkles(ctx, w, u)
}

/** Blinking after a lost life point: the frames on which he is not drawn. */
export const blinkedOut = (w: World): boolean => w.phase === 'play' && w.invincible > 0 && Math.floor(w.invincible / 0.07) % 2 === 1

/** What a painted button still needs drawn live (kite): a timed one's seconds,
 *  a toggle's state dot. */
const drawButtonMarks = (ctx: CanvasRenderingContext2D, b: ButtonDef, on: boolean, left: number) => {
  const col = channelColor(b.channel)
  const capH = on ? b.h * 0.35 : b.h
  if (on && b.duration && Number.isFinite(left) && left > 0) {
    ctx.fillStyle = col
    ctx.font = '700 14px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.fillText(Math.ceil(left).toString(), b.x + b.w / 2, b.y - 4)
  } else if (!b.duration) {
    ctx.fillStyle = on ? FG : BG
    ctx.beginPath()
    ctx.arc(b.x + b.w / 2, b.y + b.h - capH / 2 - 2, 3, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** `cam` overrides the game camera (the editor's own zoom and pan). */
/** Extra drawing choices (the intro cutscene uses them). */
export interface RenderOptions {
  /** Leave the player out (cutscene actors are drawn by their owner). */
  hidePlayer?: boolean
  /** The design doc's wavy rising lines instead of the gameplay arrows. */
  windStyle?: 'arrows' | 'squiggles'
  /** Canvas px at the bottom kept clear of the level for the touch controls (landscape; see cameraFor). */
  padBottom?: number
  /** The editor: draw things that are invisible in play (a timer without `visible`). */
  showHidden?: boolean
}

/** Draws a frame and returns the camera it used (to draw more on top in world space). */
export const render = (ctx: CanvasRenderingContext2D, w: World, labels: Labels, t: Tuning, dt: number, cam?: Camera, opts: RenderOptions = {}): Camera => {
  const { width: cw, height: ch } = ctx.canvas
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const camera = cam ?? cameraFor(w, cw, ch, dt, opts.padBottom ?? 0)
  const { s, ox, oy } = camera
  // Portrait (the levels are landscape): the level's ground runs the whole screen instead of a strip.
  const fullBleed = !cam && isPortrait(cw, ch)
  // Weak phones: the sky sits still on a background canvas behind this one (never repainted per frame).
  const still = artLayer && !cam && !!kiteArt.stillBackdrop?.(ctx.canvas, fullBleed)
  if (still) {
    ctx.clearRect(0, 0, cw, ch)
  } else {
    ctx.fillStyle = '#0d1018'
    ctx.fillRect(0, 0, cw, ch)
  }
  // A painted backdrop (the lantern build's night sky) fills the screen behind the level.
  const backdrop = still || (artLayer && !!kiteArt.backdrop?.(ctx, cw, ch, camera, w))
  if (fullBleed && !backdrop) {
    ctx.fillStyle = BG
    ctx.fillRect(0, 0, cw, ch)
  }
  ctx.setTransform(s, 0, 0, s, ox, oy)
  // Room camera in play: only the player's room (or the slide between two) shows; the bars beside it stay dark, not the next room.
  // The default camera likewise shows only its screen.
  const clipRoom = !cam && !!camera.view
  if (clipRoom) {
    const v = camera.view!
    ctx.save()
    ctx.beginPath()
    ctx.rect(v.x, v.y, v.w, v.h)
    ctx.clip()
  }
  // A painted sky is shown as painted, untinted inside and outside the level: a veil outside the
  // level's box and a night tint inside it drew a dark rectangle with a lighter strip beside it
  // wherever the box did not fill the screen, which read as a rendering bug.
  if (!backdrop && !fullBleed) {
    ctx.fillStyle = BG
    // An open-top level's sky goes on above the world's top edge.
    const sky = w.level.fixedScreen || w.level.verticalCamera ? 4000 : 0
    ctx.fillRect(0, -sky, w.level.world.w, w.level.world.h + sky)
  }
  // Parallax layers behind the level (parallax.ts), farthest first, over the sky (a painted night sky stays behind them).
  const layerView = w.level.layers ? parallaxView(camera, cw, ch, w, !!cam) : null
  if (layerView) drawLayerSide(ctx, w, layerView, 'back')

  for (const def of w.level.winds) {
    const wind = liveWind(w, def)
    if (artLayer && kiteArt.wind?.(ctx, wind, def, w, opts.windStyle === 'squiggles')) continue
    if (wind.speed > 0) (opts.windStyle === 'squiggles' ? drawSquiggles : drawWind)(ctx, wind, w.time)
    if (def.channel !== undefined && def.switched) {
      // A switchable current wears its channel's colour as a dashed frame.
      ctx.save()
      ctx.strokeStyle = channelColor(def.channel)
      ctx.globalAlpha = wind.speed > 0 ? 0.7 : 0.35
      ctx.lineWidth = 3
      ctx.setLineDash([12, 8])
      ctx.strokeRect(def.x + 1.5, def.y + 1.5, def.w - 3, def.h - 3)
      ctx.restore()
    }
  }
  for (const sg of w.level.signs ?? []) drawSign(ctx, sg, w.time)
  for (const pc of w.level.pictures ?? []) drawPicture(ctx, pc, w.time)
  for (const ls of w.level.lessons ?? []) drawLesson(ctx, ls, w.time)
  for (const ar of w.level.arrows ?? []) drawArrow(ctx, ar, w.time)
  for (const c of w.level.checkpoints ?? []) drawCheckpoint(ctx, c, (w.level.checkpoints ?? []).indexOf(c) === w.checkpoint, w.time)
  for (const g of w.level.gates ?? []) {
    // A room trigger is not seen in play; the editor shows its box.
    // Player Warps show in play only when the designer made them visible (the editor always shows them).
    if (g.instant) { if (opts.showHidden || (g.visible && g.link !== undefined)) drawRoomTrigger(ctx, g, g.link !== undefined, w.time); continue }
    const pl = w.player
    const at = pl.x < g.x + g.w && pl.x + pl.w > g.x && pl.y < g.y + g.h && pl.y + pl.h > g.y
    drawGate(ctx, g, w.time, at && !pl.open && w.phase === 'play')
  }
  if (opts.showHidden) for (const z of w.level.deathZones ?? []) drawDeathZone(ctx, z, w.time)
  // A picked-up collectible is gone: no greyed-out copy stays behind to distract (the HUD badge counts it).
  ;(w.level.stars ?? []).forEach((st, i) => { if (!w.starsGot[i]) drawStar(ctx, st, false, w.time, i * 1.7) })
  ;(w.level.coins ?? []).forEach((c, i) => { if (!w.coinsGot[i]) drawCoin(ctx, c, w.time) })
  if (w.level.medallion && !w.medallionGot) drawMedallion(ctx, w.level.medallion, false, w.time)
  // Treasures: chests (their heap sinks as the gold streams out), then keys (lying, following, flying into a lock).
  ;(w.level.chests ?? []).forEach((c, i) => drawChest(ctx, c, chestFrame(w.chests[i], c), w.time))
  w.keys.forEach((k, i) => drawKeyRun(ctx, k, w.level.keys?.[i]?.angle ?? 0, w.time))

  // Zoomed-out levels scale the labels back up so they stay readable.
  const zoomOut = (w.level.view?.w ?? w.level.world.w) / 1280
  /** A cloud: its fill, then a very thin black outline when `outline` is set (the style's stroke colour and width are put back). */
  const fillCloud = (p: Platform): void => {
    cloudPath(ctx, p.x, p.y, p.w, p.h)
    ctx.fill()
    if (!p.outline) return
    ctx.save()
    ctx.strokeStyle = '#000'
    ctx.lineWidth = 1
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.restore()
  }
  const drawPlatform = (p: Platform): void => {
    // A locked door (treasures.ts): its own slab and lock plate, sliding away once a key opens it.
    if (p.lock && !p.finish) { drawLockedDoor(ctx, p, w.time); return }
    // A removable cloud is always the puffs (the painted platform sheets never draw it).
    if (isVanishCloud(p) && p.camouflage) {
      // Looks like the normal cloud, painted build included; only touching it shows it melts.
      const pi = w.platforms.indexOf(p)
      drawCamouflagedCloud(ctx, p, w.puffs[pi], w.time, (c) => {
        if (artLayer && kiteArt.platform?.(c, p, true, null)) return true
        c.fillStyle = FG
        c.strokeStyle = '#000'
        c.lineJoin = 'round'
        cloudPath(c, p.x, p.y, p.w, p.h)
        c.fill()
        if (p.outline) { c.lineWidth = 1; c.stroke() }
        return !artLayer // a painted build's art not loaded yet: this is only the stand-in, so it is not kept
      }, w.puffBack?.[pi])
      return
    }
    if (isVanishCloud(p)) {
      const i = w.platforms.indexOf(p)
      drawPuffCloud(ctx, p, w.puffs[i], w.time, paintedGame ? '#fff8e8' : '#ffffff', paintedGame ? '#e8d9b8' : '#cfdcea', w.puffBack?.[i])
      return
    }
    if (p.door && p.fullH !== undefined) { drawDoor(ctx, p, p.fullH, channelColor(p.channel!)); return }
    const drawn = artLayer ? kiteArt.platform?.(ctx, p, platformActive(w, p), p.channel === undefined ? null : channelColor(p.channel)) : false
    const painted = !!drawn
    // The kite build dresses its painted finish instead of labelling it, and so does the lantern
    // build's festival dais; a plain painted lantern finish pad keeps the word.
    if (painted && (drawn === 'dressed' || !(paintedGame && p.finish))) return
    if (painted) {
      // Painted: only the label below.
    } else if (p.channel !== undefined) {
      const on = platformActive(w, p)
      ctx.save()
      ctx.strokeStyle = channelColor(p.channel)
      ctx.fillStyle = channelColor(p.channel)
      if (on) {
        // A motion-switched platform is always there; it dims while it stands still.
        if (!platformMoving(w, p)) ctx.globalAlpha = 0.6
        if (p.cloud && !p.finish) fillCloud(p); else ctx.fillRect(p.x, p.y, p.w, p.h)
        // A countdown door that is open and lowering: a dashed ghost of the gap still to close.
        if (p.fullH !== undefined && p.h < p.fullH - 0.5) {
          ctx.globalAlpha = 0.55
          ctx.lineWidth = 2
          ctx.setLineDash([8, 6])
          ctx.strokeRect(p.x + 1, p.y + p.h + 1, p.w - 2, p.fullH - p.h - 2)
        }
      } else {
        // Switched off: a dashed ghost of where it will appear.
        ctx.globalAlpha = 0.55
        ctx.lineWidth = 2
        ctx.setLineDash([8, 6])
        if (p.cloud && !p.finish) { cloudPath(ctx, p.x + 1, p.y + 1, p.w - 2, p.h - 2); ctx.stroke() } else ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2)
      }
      ctx.restore()
      if (!on || !p.finish) return
    } else {
      ctx.fillStyle = FG
      if (p.cloud && !p.finish) fillCloud(p); else ctx.fillRect(p.x, p.y, p.w, p.h)
    }
    if (p.finish) {
      ctx.textAlign = 'center'
      if (zoomOut <= 1) {
        ctx.fillStyle = BG
        ctx.font = `700 ${Math.round(Math.min(p.h - 4, 14))}px system-ui, sans-serif`
        ctx.textBaseline = 'middle'
        ctx.fillText(labels.finish, p.x + p.w / 2, p.y + p.h / 2 + 1)
      } else {
        ctx.fillStyle = FG
        ctx.font = `700 ${Math.round(16 * zoomOut)}px system-ui, sans-serif`
        ctx.textBaseline = 'bottom'
        ctx.fillText(labels.finish, p.x + p.w / 2, p.y - 8)
      }
    }
  }
  // The finish is drawn last of the level, in front of every other platform, enemy and prop — only
  // the player goes over it (the lantern dais is wider than its platform and was overlapped).
  // A turned platform is drawn upright about its own centre under a turn of the canvas.
  const drawTurnedPlatform = (p: Platform): void => {
    if (!isTurned(p) || p.finish) return drawPlatform(p)
    // A removable cloud keeps its own identity (its puffs and image are kept per platform): the canvas is turned about its centre instead.
    if (isVanishCloud(p)) {
      ctx.save()
      ctx.translate(p.x + p.w / 2, p.y + p.h / 2)
      ctx.rotate(((p.angle ?? 0) * Math.PI) / 180)
      ctx.translate(-(p.x + p.w / 2), -(p.y + p.h / 2))
      drawPlatform(p)
      ctx.restore()
      return
    }
    ctx.save()
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2)
    ctx.rotate(((p.angle ?? 0) * Math.PI) / 180)
    drawPlatform({ ...p, x: -p.w / 2, y: -p.h / 2 })
    if (p.slippery) drawSlipSheen(ctx, -p.w / 2, -p.h / 2, p.w, p.h)
    ctx.restore()
  }
  for (const p of w.platforms) if (!p.finish) drawTurnedPlatform(p)
  for (const l of w.level.ladders ?? []) drawLadder(ctx, l)
  // Ladder warp points: turning green arcs with the way to climb into them (ladderWarpArt.ts).
  for (const m of ladderWarpMarks(w.level)) drawLadderWarpMark(ctx, m, w.time)

  const buttons = w.level.buttons ?? []
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i]!
    // A spent one-time button stays pressed flat and dimmed: it has done its job.
    const spent = !!b.once && !!w.buttonsUsed?.[i]
    const on = channelOn(w, b.channel) || spent
    // A countdown the player has rushed past (its doors closing early) shows no seconds any more.
    const left = channelRushed(w, b.channel) ? 0 : (w.channels[b.channel] ?? 0) - w.time
    if (spent) ctx.globalAlpha = 0.5
    if (artLayer && kiteArt.button?.(ctx, b, on, channelColor(b.channel))) drawButtonMarks(ctx, b, on, left)
    else drawButton(ctx, b, on, left)
    ctx.globalAlpha = 1
  }
  ;(w.level.timers ?? []).forEach((tm, i) => { if (tm.visible || opts.showHidden) drawTimer(ctx, tm, channelRushed(w, tm.channel) ? null : timerReadout(w, i), w.time) })
  for (const h of w.hazards) drawHazard(ctx, h, w)
  for (const p of w.platforms) if (p.finish) drawPlatform(p)

  const beam = opts.hidePlayer ? null : beamProgress(w)
  if (beam !== null) drawBeamIn(ctx, w, t, beam, -oy / s)
  else if (!opts.hidePlayer && !blinkedOut(w)) drawPlayer(ctx, w, t, dt)
  // The foreground layer, in front of everything.
  if (layerView) drawLayerSide(ctx, w, layerView, 'front')
  if (clipRoom) ctx.restore()
  return camera
}
