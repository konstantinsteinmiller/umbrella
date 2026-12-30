// ─── Umbrella simulation ────────────────────────────────────────────────────
//
// Pure, renderer-free: `step(world, input, dt)` advances one fixed tick and
// returns the events it produced (for audio / UI). Tests drive it headless.

import { boxHitsSpikes } from './spikeGeometry'
import { parseLives, stompsOf } from './levels'
import { freshChests, freshKeys, stepTreasures, type ChestRun, type KeyRun, type KeyState, type Payout } from './treasures'
import { gustLevel } from './windGust'
import { LADDER_AUTO_MAX, LADDER_AUTO_MIN, LADDER_FADE_IN, LADDER_FADE_OUT, arrivalClear, ladderLink, ladderWarpTrigger, placeOnLadder, wholeInView, type LadderWarpRun } from './ladderWarp'
import type { CheckpointDef, DeathZoneDef, GateDef, HazardDef, LadderDef, LevelDef, Motion, PlatformDef, WalldorfContact, WindDef } from './levels'
import { cloudSide } from './cloudShape'
import { puffLayout, puffTouched } from './puffs'
import type { Tuning } from './tuning'
import { boxHitsPlatform, isTurned, pushOutOfTurned } from './turnedBox'

/** Default hitbox; the live size comes from Tuning (player.w / player.h). */
export const PLAYER_W = 24
export const PLAYER_H = 36

export interface Input {
  left: boolean
  right: boolean
  /** Space pressed this tick (edge, not held). */
  toggle: boolean
  /** Up / Down held (W / S, the arrows): climbing a ladder. Absent: not held. */
  up?: boolean
  down?: boolean
}

export type Phase = 'play' | 'win' | 'splat' | 'out'

export interface Platform extends PlatformDef {
  /** Movement this tick, carried onto a player standing on it. */
  dx: number
  dy: number
  /** A motion-switched platform's own movement clock: it only runs while the platform moves. */
  mt?: number
  /** A countdown door's full height (its `h` shrinks while it is open and lowering). */
  fullH?: number
  /** A locked door: when a key opened it (world time); absent: still locked. */
  unlockedAt?: number
}

export interface Hazard extends HazardDef {
  dx: number
  dy: number
  /** A mine that blew up against another mine (world time, and where): gone for the rest of the run, only its blast shows. */
  /** A mine a Walldorf shoved: how far it has been moved off its path (kx, ky), and the knock still carrying it (kvx, kvy, px/s). */
  kx?: number
  ky?: number
  kvx?: number
  kvy?: number
  blownAt?: number
  blastX?: number
  blastY?: number
  /** Proximity-triggered lunge: enemy time of the current attack. */
  lungeAt?: number
  /** A bouncy Walldorf touched the player last tick (one bump sound per touch). */
  bumping?: boolean
  /** Stomps it has taken this run, and the world time of the last one (it squashes for a moment). */
  stomped?: number
  stompAt?: number
  /** Stomped to defeat (world time): it is gone for the rest of the run, only its squash plays out. */
  defeatedAt?: number
}

/** What touching an enemy does. Only Walldorfs choose; mines and spikes are deadly. */
export const contactOf = (h: HazardDef): WalldorfContact =>
  h.kind !== 'pillar' ? 'deadly' : h.contact ?? (h.harmless ? 'solid' : 'deadly')

/** A triggered lunge's default reach when the level gives none. */
export const DEFAULT_TRIGGER_RADIUS = 300
/** A rectangular trigger zone's default length, and how far its sides reach outside the enemy's own box. */
export const DEFAULT_TRIGGER_REACH = 300
export const TRIGGER_MARGIN = 20

/** The Thwomp zone of a triggered lunge at its rest point: in front of the enemy, toward `b`. */
export const triggerZone = (m: Extract<Motion, { kind: 'lunge' }>, w: number, h: number) => {
  const horizontal = Math.abs(m.b.x - m.a.x) >= Math.abs(m.b.y - m.a.y)
  const reach = m.reach ?? DEFAULT_TRIGGER_REACH
  const across = m.zoneWidth ?? (horizontal ? h : w) + TRIGGER_MARGIN * 2
  const sign = Math.sign(horizontal ? m.b.x - m.a.x : m.b.y - m.a.y) || -1
  const along = (horizontal ? w : h) / 2
  const near = sign > 0 ? along : -(along + reach)
  return horizontal
    ? { x: m.a.x + near, y: m.a.y - across / 2, w: reach, h: across }
    : { x: m.a.x - across / 2, y: m.a.y + near, w: across, h: reach }
}

export interface Player {
  x: number
  y: number
  vx: number
  vy: number
  grounded: boolean
  open: boolean
  broken: boolean
  facing: 1 | -1
  /** Hitbox size (follows Tuning.playerWidth / playerHeight). */
  w: number
  h: number
  /** Platform index the player stands on, or -1. */
  standing: number
  /** Seconds of free fall so far (umbrella closed or broken; floating resets it). */
  fallTime: number
  /** Seconds since the umbrella opened by itself on stepping off a platform, while that is not yet
   *  shown or heard (-1: none). Landing within AUTO_OPEN_SHOW of it — a hop over a small gap —
   *  never draws or sounds the open/close at all; the physics is unchanged. */
  autoShow: number
  /** He is in the air on a fall bounce (Tuning.fallBounce): the next landing never bounces again. */
  bounced?: boolean
  /** The ladder he is climbing (index into level.ladders); absent: not on one. */
  climb?: number
  /** He let go of a ladder with the umbrella key while Up / Down was held: no grab again until both are let go. */
  noGrab?: boolean
}
/** How long after an automatic open the umbrella is shown and heard opening (s). */
export const AUTO_OPEN_SHOW = 0.12

export interface World {
  level: LevelDef
  time: number
  /** Movement clocks, advanced at Tuning.platformSpeedScale / enemySpeedScale. */
  platformTime: number
  enemyTime: number
  platforms: Platform[]
  hazards: Hazard[]
  player: Player
  phase: Phase
  /** Seconds spent in the current phase. */
  phaseTime: number
  /** Per button channel: world time it stays on until (Infinity: toggled on; 0: off). */
  channels: Record<number, number>
  /** Buttons the player touched last tick: a press is the first touch. */
  buttonsDown: boolean[]
  /** Per channel: how long its current timed run lasts (s), so a countdown door knows how far along it is. */
  channelSpan: Record<number, number>
  /** Per timer: its trigger channel was on last tick, and the player was inside last tick (a start is the first touch). */
  timers: { prevIn: boolean; down: boolean; held?: boolean; blocked?: boolean }[]
  /** Per button: a one-time button has been pressed already (later presses do nothing). */
  buttonsUsed?: boolean[]
  /** The last checkpoint touched (index into level.checkpoints), or -1. */
  checkpoint: number
  /** Life points left (level.lives, 1 without it); every new world starts full. */
  lives: number
  /** Seconds left in which a deadly enemy cannot touch him, after one took a life point. */
  invincible: number
  /** Which of level.stars are collected. */
  starsGot: boolean[]
  /** Which of level.coins are taken this run. */
  coinsGot: boolean[]
  /** The level's medallion has been picked up this run. */
  medallionGot: boolean
  /** Removable clouds: per platform index, the world time each puff was touched (Infinity: still there, -Infinity: gone
   *  before this world began). A puff never comes back. */
  puffs: Record<number, number[]>
  /** Removable clouds that come back (`returnAfter`): per platform index, the world time the cloud last returned, so it can fade in. */
  puffBack: Record<number, number>
  /** Removable clouds that come back: per platform index, the last world time the player touched the cloud. */
  puffContact: Record<number, number>
  /** The drop-through ledge (index into platforms) he is sinking through, ignored until he has cleared it; -1: none. */
  dropIgnore: number
  /** Per gate: the player is inside it with the umbrella open (the warp fires on becoming true, not while it stays true). */
  gateInside: boolean[]
  /** The gate entered this run (index into level.gates), or -1. */
  gate: number
  /** Per gate: its channel was on last tick (a channel-fired Player Warp fires as the channel turns on). */
  gateChannel: boolean[]
  /** Keys and treasure chests as they are now (treasures.ts), and the coins they paid out this tick (emptied every tick). */
  keys: KeyRun[]
  chests: ChestRun[]
  paid?: Payout[]
  /** A ladder warp under way (ladderWarp.ts): the fade, then his climb on the other ladder. Absent: none. */
  ladderWarp?: LadderWarpRun
  /** What the camera shows (world units), set by the scene each frame: a ladder warp gives the controls back once he is
   *  wholly inside it. Absent (headless): treated as showing everything. */
  viewBox?: { x: number; y: number; w: number; h: number }
  /** The player has walked or toggled the umbrella since this world began (the input that starts a
   *  timed level's clock): a following mine waits until then, so a slow start is never blown up. */
  moved: boolean
  /** Countdowns that began this tick (a timed button pressed, a timer started or held open): which channel, and what started
   *  it. The scene plays a Timed Door cutscene for one that opens a shut door (doorCutscene.ts). Emptied every tick. */
  started?: CountdownStart[]
  /** Countdown doors the player has rushed past (per platform index): which side he was on when its countdown began, and
   *  once he is wholly through, when (and from how shut) it started to close early. Kept for one countdown (`until`). */
  doorRush?: Record<number, DoorRush>
}

/** A countdown door's race: the countdown it belongs to (the channel's `until`), the side of the door the player was on
 *  (-1 / 1, 0 while he stood in the doorway), and once he got through, the time it began closing early and its shut share then. */
export interface DoorRush { until: number; side: number; at?: number; from?: number }
/** How long a door the player has rushed past takes to close (s). */
export const DOOR_RUSH_CLOSE = 0.35

/** A countdown that began this tick: its channel, and the button or timer (index into the level's list) that started it. */
export interface CountdownStart { channel: number; button?: number; timer?: number }

export type GameEvent = 'open' | 'close' | 'break' | 'land' | 'win' | 'splat' | 'hit' | 'out' | 'button' | 'checkpoint' | 'bump' | 'charge-bump' | 'star' | 'coin' | 'medallion' | 'puff' | 'gate' | 'mine-clash' | 'hurt' | 'obscured' | 'bounce' | 'death-zone'
  /** Ladders: a grab, and letting go in the air. */
  | 'grab' | 'let-go'
  /** A stomp: on an enemy that takes it, on the last one it could take, and off a plated one (no harm done). */
  | 'stomp' | 'stomp-defeat' | 'stomp-plated'
  /** The player got through a countdown door: it closes early (the countdown's sound stops). */
  | 'door-rush'
  /** A ladder warp: set off (the fade begins), and the moment he is put on the other ladder (the camera jumps). */
  | 'ladder-warp' | 'ladder-arrive'
  /** Treasures: a key picked up, a locked door opened by one, a chest touched (its payouts are in World.paid). */
  | 'key' | 'unlock' | 'chest'

/** Is this button channel on right now? */
export const channelOn = (w: World, channel: number | undefined): boolean =>
  channel !== undefined && (w.channels[channel] ?? 0) > w.time

/** A removable cloud blocks nothing: it is only puffs the player wipes away. */
/** The turn of a removable cloud about its centre (radians, clockwise) with that centre, or null when it stands upright. */
const cloudFrame = (p: PlatformDef): { cx: number; cy: number; a: number } | null =>
  isTurned(p) ? { cx: p.x + p.w / 2, cy: p.y + p.h / 2, a: ((p.angle ?? 0) * Math.PI) / 180 } : null
/** An upright box as seen from a turned cloud's own frame (the cloud upright at the origin): its centre carried back by the turn,
 *  and its bounds widened to what the turned box covers. */
const inCloudFrame = (b: { x: number; y: number; w: number; h: number }, f: { cx: number; cy: number; a: number }, pw: number, ph: number) => {
  const c = Math.cos(f.a)
  const s = Math.sin(f.a)
  const dx = b.x + b.w / 2 - f.cx
  const dy = b.y + b.h / 2 - f.cy
  const lx = dx * c + dy * s
  const ly = -dx * s + dy * c
  const w = Math.abs(b.w * c) + Math.abs(b.h * s)
  const h = Math.abs(b.w * s) + Math.abs(b.h * c)
  return { x: lx + pw / 2 - w / 2, y: ly + ph / 2 - h / 2, w, h }
}
export const isVanishCloud = (p: PlatformDef): boolean => !!p.vanish && !!p.cloud && !p.finish

/** What a timer shows: seconds left, its full length, and whether it is still held (not yet counting). */
export interface TimerReadout { left: number; span: number; held: boolean }
export const timerReadout = (w: World, i: number): TimerReadout | null => {
  const tm = w.level.timers?.[i]
  if (!tm || !channelOn(w, tm.channel)) return null
  const until = w.channels[tm.channel] ?? 0
  if (!Number.isFinite(until)) return w.timers[i]?.held ? { left: tm.duration, span: tm.duration, held: true } : null
  return { left: Math.max(0, until - w.time), span: tm.duration, held: false }
}
/** The one timer the HUD shows: the held ones at full time, else the one that runs out first. */
export const hudTimer = (w: World): TimerReadout | null => {
  let best: TimerReadout | null = null
  for (let i = 0; i < (w.level.timers?.length ?? 0); i++) {
    if (channelRushed(w, w.level.timers![i]!.channel)) continue
    const r = timerReadout(w, i)
    if (r && (!best || (r.held && !best.held) || (r.held === best.held && r.left < best.left))) best = r
  }
  return best
}

/** How shut a countdown door is: 1 when its channel is off, 0 when it just opened, back to 1 as the countdown runs out. */
export const doorShut = (w: World, p: PlatformDef, i?: number): number => {
  if (!channelOn(w, p.channel)) return 1
  const until = w.channels[p.channel!] ?? 0
  const left = until - w.time
  const span = w.channelSpan[p.channel!]
  const shut = span && Number.isFinite(left) ? Math.max(0, Math.min(1, 1 - left / span)) : 0
  // Rushed past: it closes from where it was, all the way, in DOOR_RUSH_CLOSE.
  const r = i === undefined ? undefined : w.doorRush?.[i]
  if (r?.at !== undefined && r.until === until) {
    const k = Math.min(1, (w.time - r.at) / DOOR_RUSH_CLOSE)
    return Math.max(shut, (r.from ?? 0) + (1 - (r.from ?? 0)) * k)
  }
  return shut
}

/** Which side of countdown door `i` the player is on: -1 / 1 when he is wholly beside it (measured across the door, in its own
 *  turned frame), 0 while any part of him is in the doorway. */
const doorSide = (w: World, i: number): number => {
  const o = w.level.platforms[i]
  const p = w.platforms[i]
  if (!o || !p || p.fullH === undefined) return 0
  const pl = w.player
  const a = isTurned(o) ? ((o.angle ?? 0) * Math.PI) / 180 : 0
  const dx = pl.x + pl.w / 2 - (o.x + o.w / 2)
  const dy = pl.y + pl.h / 2 - (o.y + p.fullH / 2)
  const across = dx * Math.cos(a) + dy * Math.sin(a)
  const reach = o.w / 2 + (Math.abs(pl.w * Math.cos(a)) + Math.abs(pl.h * Math.sin(a))) / 2
  return across > reach ? 1 : across < -reach ? -1 : 0
}

/** Watches the countdown doors: a door whose countdown runs notes the side the player is on, and when he is wholly through
 *  to the other side it closes early (DOOR_RUSH_CLOSE). True on the tick he got through one. */
export const watchDoorRush = (w: World): boolean => {
  let rushed = false
  w.platforms.forEach((p, i) => {
    if (p.fullH === undefined || p.channel === undefined) return
    const until = w.channels[p.channel] ?? 0
    const rush = (w.doorRush ??= {})
    // Only a running countdown (not a door held open by a button he stands on, not a shut one).
    if (!(until > w.time && Number.isFinite(until))) { delete rush[i]; return }
    let r = rush[i]
    if (!r || r.until !== until) r = rush[i] = { until, side: doorSide(w, i) }
    if (r.at !== undefined) return
    const side = doorSide(w, i)
    if (!r.side) { r.side = side; return }
    if (!side || side === r.side) return
    r.from = doorShut(w, p)
    r.at = w.time
    rushed = true
  })
  return rushed
}

/** Every countdown door on this channel has been rushed past (its countdown is no longer heard or shown). False when the
 *  channel has no countdown door. */
export const channelRushed = (w: World, channel: number): boolean => {
  let any = false
  for (let i = 0; i < w.platforms.length; i++) {
    const p = w.platforms[i]!
    if (p.fullH === undefined || p.channel !== channel) continue
    const r = w.doorRush?.[i]
    if (r?.at === undefined || r.until !== w.channels[channel]) return false
    any = true
  }
  return any
}

/** Seconds until the soonest door that was rushed past is shut, or null when none is closing early. */
export const doorRushLeft = (w: World): number | null => {
  let best: number | null = null
  for (const [k, r] of Object.entries(w.doorRush ?? {})) {
    const p = w.platforms[Number(k)]
    if (r.at === undefined || !p || p.channel === undefined || r.until !== w.channels[p.channel]) continue
    const left = r.at + DOOR_RUSH_CLOSE - w.time
    if (left > 0 && (best === null || left < best)) best = left
  }
  return best
}

/** Sets countdown door `i` (index into w.platforms, a door with `fullH`) to this shut share (0 open, 1 shut): its height, and
 *  its box kept hanging from its top edge (a turned door keeps that edge in place too). */
export const placeDoor = (w: World, i: number, shut: number): void => {
  const p = w.platforms[i]
  const o = w.level.platforms[i]
  if (!p || !o || p.fullH === undefined) return
  const h = p.fullH * Math.max(0, Math.min(1, shut))
  const a = isTurned(o) ? ((o.angle ?? 0) * Math.PI) / 180 : 0
  const drop = (p.fullH - h) / 2
  p.h = h
  p.x = o.x + o.w / 2 + drop * Math.sin(a) - p.w / 2
  p.y = o.y + p.fullH / 2 - drop * Math.cos(a) - h / 2
}

/** Is the player touching a Death Zone? */
export const inDeathZone = (pl: { x: number; y: number; w: number; h: number }, zones: DeathZoneDef[] | undefined): boolean =>
  !!zones && zones.some((z) => overlaps(pl.x, pl.y, pl.w, pl.h, z))

/** A switched platform is solid (and drawn) only while its channel says so. */
export const platformActive = (w: World, p: PlatformDef): boolean =>
  p.lock && (p as Platform).unlockedAt !== undefined
    ? false
    : p.closing && p.channel !== undefined
    ? p.h > 0.5
    : !isVanishCloud(p) && (p.channel === undefined || !!p.switchMotion || channelOn(w, p.channel) !== !!p.whenOff)

/** Is this platform moving right now? Only a motion-switched one ever stands still (its channel decides). */
export const platformMoving = (w: World, p: PlatformDef): boolean =>
  p.channel === undefined || !p.switchMotion || channelOn(w, p.channel) !== !!p.whenOff

/** The current as it blows right now: a switched one takes its other direction / speed, a gusting one blows only in
 *  its gusts (windGust.ts). */
export const liveWind = (w: World, wind: WindDef): WindDef => {
  const sw = wind.switched && channelOn(w, wind.channel)
    ? { ...wind, dir: wind.switched.dir ?? wind.dir, speed: wind.switched.speed ?? wind.speed }
    : wind
  return wind.gust ? { ...sw, speed: sw.speed * gustLevel(wind.gust, w.time) } : sw
}

/** Every current that blows right now (a switched-off one, speed 0, is left out). */
export const liveWinds = (w: World): WindDef[] => w.level.winds.map((x) => colOf(liveWind(w, x))).filter((x) => x.speed > 0)

/** A checkpoint flag's touch box, standing on its point. */
export const CHECKPOINT_W = 30
export const CHECKPOINT_H = 64
export const checkpointBox = (c: CheckpointDef) => ({ x: c.x - CHECKPOINT_W / 2, y: c.y - CHECKPOINT_H, w: CHECKPOINT_W, h: CHECKPOINT_H })

/** A star's touch box, centred on its point. */
export const STAR_R = 16
export const starBox = (s: { x: number; y: number }) => ({ x: s.x - STAR_R, y: s.y - STAR_R, w: STAR_R * 2, h: STAR_R * 2 })
/** A common coin: drawn this big, and touched within this box (centred on its point). */
export const COIN_R = 11
export const coinBox = (c: { x: number; y: number }) => ({ x: c.x - COIN_R, y: c.y - COIN_R, w: COIN_R * 2, h: COIN_R * 2 })
/** Where the player stands when returned out of a gate: its bottom middle. */
export const gateExit = (g: GateDef) => ({ x: g.x + g.w / 2, y: g.y + g.h })

/** Attacking-pillar cycle fractions (Tuning.lungeRest/Strike/Hold). */
export interface LungeShape { rest: number; strike: number; hold: number }
const DEFAULT_LUNGE: LungeShape = { rest: 0.45, strike: 0.15, hold: 0.12 }

/** An optional degrees field of a motion (a swing's `angle`, any cycle's `phase`) in
 *  radians; missing or not a number counts as 0, so older levels move as they did. */
export const motionRad = (deg: unknown): number => (typeof deg === 'number' && Number.isFinite(deg) ? (deg * Math.PI) / 180 : 0)

const platformCenter = (m: Motion, t: number, lunge: LungeShape) => {
  switch (m.kind) {
    case 'static':
      return null
    case 'line': {
      const k = 0.5 - 0.5 * Math.cos((t / m.period) * Math.PI * 2 + motionRad(m.phase))
      return { x: m.a.x + (m.b.x - m.a.x) * k, y: m.a.y + (m.b.y - m.a.y) * k }
    }
    case 'circle': {
      const a = (t / m.period) * Math.PI * 2 + motionRad(m.phase)
      return { x: m.center.x + Math.cos(a) * m.radius, y: m.center.y + Math.sin(a) * m.radius }
    }
    case 'swing': {
      // Turning the arc clockwise by `angle` is the same as swinging back by it.
      const a = Math.sin((t / m.period) * Math.PI * 2 + motionRad(m.phase)) * m.amplitude - motionRad(m.angle)
      return { x: m.pivot.x + Math.sin(a) * m.radius, y: m.pivot.y + Math.cos(a) * m.radius }
    }
    case 'lunge': {
      // Rest, strike, hold, then pull back for the rest of the period.
      // `phase` starts the cycle part-way through (a triggered lunge waits at rest and has none).
      const f = ((t / m.period + (m.trigger ? 0 : motionRad(m.phase) / (Math.PI * 2))) % 1 + 1) % 1
      const ease = (x: number) => x * x * (3 - 2 * x)
      const a = lunge.rest
      const b = Math.min(1, a + lunge.strike / Math.max(0.05, m.speed ?? 1))
      const c = Math.min(1, b + lunge.hold)
      const k = f < a ? 0 : f < b ? ease((f - a) / (b - a)) : f < c ? 1 : 1 - ease((f - c) / Math.max(1e-6, 1 - c))
      return { x: m.a.x + (m.b.x - m.a.x) * k, y: m.a.y + (m.b.y - m.a.y) * k }
    }
    case 'follow':
      // Steered each tick by step(), from where it is: no position of its own over time.
      return null
    case 'arrive': {
      const f = Math.min(1, Math.max(0, (t - m.delay) / m.duration))
      const k = 1 - (1 - f) * (1 - f) * (1 - f)
      return { x: m.a.x + (m.b.x - m.a.x) * k, y: m.a.y + (m.b.y - m.a.y) * k }
    }
  }
}

/** Moves a follower's centre up to `maxStep` toward the player (or toward the
 *  point of its path nearest the player). */
const follow = (h: Hazard, m: Extract<Motion, { kind: 'follow' }>, pl: Player, maxStep: number) => {
  const cx = h.x + h.w / 2
  const cy = h.y + h.h / 2
  let tx = pl.x + pl.w / 2
  let ty = pl.y + pl.h / 2
  if (m.a && m.b) {
    const vx = m.b.x - m.a.x
    const vy = m.b.y - m.a.y
    const len2 = vx * vx + vy * vy || 1
    const k = Math.max(0, Math.min(1, ((tx - m.a.x) * vx + (ty - m.a.y) * vy) / len2))
    tx = m.a.x + vx * k
    ty = m.a.y + vy * k
  } else if (m.axis === 'x') ty = cy
  else if (m.axis === 'y') tx = cx
  const d = Math.hypot(tx - cx, ty - cy)
  if (d < 1e-6) return
  const k = Math.min(1, maxStep / d)
  h.x += (tx - cx) * k
  h.y += (ty - cy) * k
}

const placeMover = (p: { x: number; y: number; w: number; h: number; motion?: Motion }, t: number, lunge = DEFAULT_LUNGE): void => {
  if (!p.motion) return
  const c = platformCenter(p.motion, t, lunge)
  if (!c) return
  p.x = c.x - p.w / 2
  p.y = c.y - p.h / 2
}

/** Places every mover where it is at time `t` (the level editor's preview). */
export const poseMovers = (w: World, t: number, tuning?: Tuning): void => {
  const lunge = tuning ? { rest: tuning.lungeRest, strike: tuning.lungeStrike, hold: tuning.lungeHold } : DEFAULT_LUNGE
  for (const p of w.platforms) placeMover(p, t * (tuning?.platformSpeedScale ?? 1))
  for (const h of w.hazards) placeMover(h, t * (tuning?.enemySpeedScale ?? 1), lunge)
}

/** `checkpoint`: respawn at that checkpoint instead of the spawn (a checkpoint revive). */
export interface WorldOptions {
  /** Stars already collected (kept across a checkpoint revive). */
  starsGot?: boolean[]
  /** Coins already taken (kept across a checkpoint revive; a restart brings them all back). */
  coinsGot?: boolean[]
  /** Medallion already collected / puffs already gone (kept across a revive or restart of the same level). */
  medallionGot?: boolean
  puffs?: Record<number, number[]>
  /** Start with the feet here instead of the spawn (coming back out of a gate). */
  at?: { x: number; y: number }
  /** Treasures kept across a checkpoint revive: each key's state, the doors keys opened, each chest's gold. A chest's gold
   *  is also how a campaign level remembers a looted chest (once per save). */
  keys?: KeyState[]
  doors?: number[]
  chests?: { left: number; open: boolean }[]
}
/** The highest the player's top can go (world px): below the top bar, which covers the first ~50 px of the view. */
export const CEILING_Y = 56
/** How long a hit that took a life point leaves him blinking and untouchable (s). */
export const INVINCIBLE_TIME = 0.5
/** Where the top of the player stops against the ceiling: the level's own `ceiling`, else the default. */
export const ceilingOf = (level: { ceiling?: number; fixedScreen?: boolean; verticalCamera?: boolean }): number =>
  (level.fixedScreen || level.verticalCamera ? -Infinity : level.ceiling ?? CEILING_Y)
/** The puff clocks of every removable cloud; puffs that were gone in an earlier world of this level stay gone. */
const freshPuffs = (level: LevelDef, kept?: Record<number, number[]>): Record<number, number[]> => {
  const out: Record<number, number[]> = {}
  level.platforms.forEach((p, i) => {
    if (!isVanishCloud(p)) return
    const n = puffLayout(p.w, p.h).length
    // A cloud that comes back (`returnAfter`) starts whole again on every revive; the others stay carved.
    out[i] = Array.from({ length: n }, (_, k) => (!p.returnAfter && kept?.[i]?.[k] !== undefined && kept[i]![k] !== Infinity ? -Infinity : Infinity))
  })
  return out
}
export const createWorld = (level: LevelDef, size = { w: PLAYER_W, h: PLAYER_H }, checkpoint = -1, opts: WorldOptions = {}): World => {
  const platforms: Platform[] = level.platforms.map((p) => ({ ...p, dx: 0, dy: 0, ...(p.closing && p.channel !== undefined && !p.motion ? { fullH: p.h } : {}) }))
  for (const p of platforms) placeMover(p, 0)
  // Doors a key opened before a checkpoint revive stay open (long since slid away).
  for (const i of opts.doors ?? []) if (platforms[i]?.lock) platforms[i]!.unlockedAt = -1e9
  const hazards = (level.hazards ?? []).map((h) => ({ ...h, dx: 0, dy: 0 }))
  for (const h of hazards) placeMover(h, 0)
  const cp = level.checkpoints?.[checkpoint]
  const start = opts.at ?? cp ?? level.spawn
  // Starting open on a platform: begin standing on it, or the first landing would close the umbrella.
  const open = !cp && !opts.at && !!level.spawnOpen
  const standing = open
    ? platforms.findIndex((p) => start.x + size.w / 2 > p.x && start.x - size.w / 2 < p.x + p.w && Math.abs(p.y - start.y) <= 2)
    : -1
  return {
    channels: {},
    channelSpan: {},
    timers: (level.timers ?? []).map(() => ({ prevIn: false, down: false })),
    buttonsDown: (level.buttons ?? []).map(() => false),
    buttonsUsed: (level.buttons ?? []).map(() => false),
    checkpoint: cp ? checkpoint : -1,
    lives: parseLives(level.lives) ?? 1,
    invincible: 0,
    starsGot: (level.stars ?? []).map((_, i) => !!opts.starsGot?.[i]),
    coinsGot: (level.coins ?? []).map((_, i) => !!opts.coinsGot?.[i]),
    medallionGot: !!opts.medallionGot,
    puffs: freshPuffs(level, opts.puffs),
    puffBack: {},
    puffContact: {},
    dropIgnore: -1,
    gateInside: (level.gates ?? []).map(() => open),
    gate: -1,
    gateChannel: (level.gates ?? []).map(() => false),
    keys: freshKeys(level.keys, opts.keys, start),
    chests: freshChests(level.chests, opts.chests),
    moved: false,
    level,
    time: 0,
    platformTime: 0,
    enemyTime: 0,
    platforms,
    hazards,
    player: {
      x: start.x - size.w / 2,
      y: start.y - size.h,
      vx: 0,
      vy: 0,
      grounded: standing >= 0,
      open,
      broken: false,
      facing: 1,
      w: size.w,
      h: size.h,
      standing,
      fallTime: 0,
      autoShow: -1
    },
    phase: 'play',
    phaseTime: 0
  }
}

const approach = (v: number, target: number, maxDelta: number): number =>
  v < target ? Math.min(target, v + maxDelta) : Math.max(target, v - maxDelta)

/** An item's collision box: its drawn box pulled in by its `inset` on every side (negative: pushed out).
 *  An item without an inset is its own box, so nothing is copied for it. */
const colOf = <T extends { x: number; y: number; w: number; h: number; inset?: number }>(e: T): T => {
  const k = e.inset
  return k ? { ...e, x: e.x + k, y: e.y + k, w: Math.max(2, e.w - 2 * k), h: Math.max(2, e.h - 2 * k) } : e
}

/** The steepest floor he can stand on: its normal's up-component (cos 60°). */
const SLOPE_WALKABLE = 0.5
/** How far down he follows a slope's surface when it falls away under his feet (px). */
const SLOPE_SNAP = 10

const overlaps = (ax: number, ay: number, aw: number, ah: number, b: { x: number; y: number; w: number; h: number }) =>
  ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y

/** More than this share of a trigger's box under something solid and the trigger is obscured. */
export const OBSCURED_SHARE = 0.5
/** Is this trigger box (a button, a touch timer, a Player Warp) obscured, i.e. mostly covered by something solid right
 *  now: a platform that is there (not a removable cloud or a one-way ledge, a shut door included) or a solid / bouncy
 *  Walldorf? An obscured trigger does not work. A button standing on a floor is not covered by it (they only touch). */
export const obscured = (w: World, r: { x: number; y: number; w: number; h: number }): boolean => {
  const area = r.w * r.h
  if (area <= 0) return false
  let covered = 0
  const add = (b: { x: number; y: number; w: number; h: number }) => {
    const ox = Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x)
    const oy = Math.min(r.y + r.h, b.y + b.h) - Math.max(r.y, b.y)
    if (ox > 0 && oy > 0) covered += ox * oy
  }
  // Their collision boxes (the inset applied), not the drawings: a cloud whose drawn puffs overhang its hitbox does not
  // bury a button set on the surface the player actually stands on.
  for (const p of w.platforms) if (!p.oneWay && platformActive(w, p)) add(colOf(p))
  for (const h of w.hazards) if (h.kind === 'pillar' && contactOf(h) !== 'deadly' && h.defeatedAt === undefined) add(colOf(h))
  return covered > area * OBSCURED_SHARE
}

/** Wind strength 0..1 at the player: fades in over the top `edge` px of an
 *  updraft (and the matching leading edge of the others), so an open umbrella
 *  settles and bobs gently at the boundary instead of snapping. */
/** An updraft whose lift is slower than the float pull (a designer's gentle current): the pull
 *  must not fight it, or the opened umbrella never leaves the ground and shuts on "landing". */
const inWeakUpdraft = (w: World, pl: Player, t: Tuning): boolean =>
  liveWinds(w).some(
    (x) =>
      x.dir === 'up' &&
      !x.super &&
      (x.speed * t.windScale) / (t.windTurnTime / 2) < t.floatSpeed / t.floatEaseTime &&
      windInfluence(pl, x, t.windEdge) > 0
  )

export const windInfluence = (pl: Player, w: WindDef, edge: number): number => {
  const body = pointInfluence(pl.x + pl.w / 2, pl.y + pl.h / 2, w, edge)
  if (!pl.open) return body
  // An open umbrella catches the wind with its own hitbox: any part of the
  // canopy inside the current counts, measured at its deepest point.
  return Math.max(body, boxInfluence(umbrellaBox(pl), w, edge))
}

/** The open canopy as drawn (renderer drawUmbrella): 60 px wide, 26–66 px above the
 *  head. Used for air currents only — platforms and hazards still hit the body. */
export const UMBRELLA_W = 60
export const UMBRELLA_TOP = 66
export const UMBRELLA_BOTTOM = 26
/** The canopy as a row of narrow boxes that follow the dome (round in the middle, low at the rim),
 *  so it fills the drawn canopy far better than the one rectangle does. Used where the exact shape
 *  matters (clouds); air currents and pickups keep the generous `umbrellaBox`. */
export const UMBRELLA_STRIPS = 10
export const umbrellaStrips = (pl: Player): { x: number; y: number; w: number; h: number }[] => {
  const half = UMBRELLA_W / 2
  const sw = UMBRELLA_W / UMBRELLA_STRIPS
  const dome = UMBRELLA_TOP - UMBRELLA_BOTTOM
  const out: { x: number; y: number; w: number; h: number }[] = []
  for (let i = 0; i < UMBRELLA_STRIPS; i++) {
    const dx = -half + sw * (i + 0.5)
    // An ellipse dome: full height on the centre line, none at the rim's very edge.
    const rise = dome * Math.sqrt(Math.max(0, 1 - (dx / half) ** 2))
    const h = Math.max(3, rise)
    out.push({ x: pl.x + pl.w / 2 + dx - sw / 2, y: pl.y - UMBRELLA_BOTTOM - h, w: sw, h })
  }
  return out
}
/** What picks up a collectible: the body, and with the umbrella open the whole column from the canopy's
 *  rim down to his feet (the shaft and grip too), a little wider than his body. */
export const ITEM_W = 46
export const itemBox = (pl: Player) => {
  if (!pl.open) return { x: pl.x, y: pl.y, w: pl.w, h: pl.h }
  const w = Math.max(ITEM_W, pl.w)
  return { x: pl.x + pl.w / 2 - w / 2, y: pl.y - UMBRELLA_BOTTOM, w, h: pl.h + UMBRELLA_BOTTOM }
}
export const umbrellaBox = (pl: Player) => ({
  x: pl.x + pl.w / 2 - UMBRELLA_W / 2,
  y: pl.y - UMBRELLA_TOP,
  w: UMBRELLA_W,
  h: UMBRELLA_TOP - UMBRELLA_BOTTOM
})
/** Like pointInfluence for a box: the part of the box furthest into the current
 *  past its leading edge sets the strength. */
const boxInfluence = (b: { x: number; y: number; w: number; h: number }, w: WindDef, edge: number): number => {
  const x1 = Math.max(b.x, w.x)
  const x2 = Math.min(b.x + b.w, w.x + w.w)
  const y1 = Math.max(b.y, w.y)
  const y2 = Math.min(b.y + b.h, w.y + w.h)
  if (x1 > x2 || y1 > y2) return 0
  switch (w.dir) {
    case 'up': return Math.min(1, (y2 - w.y) / edge)
    case 'down': return Math.min(1, (w.y + w.h - y1) / edge)
    case 'left': return Math.min(1, (x2 - w.x) / edge)
    case 'right': return Math.min(1, (w.x + w.w - x1) / edge)
  }
}
const pointInfluence = (cx: number, cy: number, w: WindDef, edge: number): number => {
  if (cx < w.x || cx > w.x + w.w || cy < w.y || cy > w.y + w.h) return 0
  switch (w.dir) {
    case 'up': return Math.min(1, (cy - w.y) / edge)
    case 'down': return Math.min(1, (w.y + w.h - cy) / edge)
    case 'left': return Math.min(1, (cx - w.x) / edge)
    case 'right': return Math.min(1, (w.x + w.w - cx) / edge)
  }
}

/** Does this mine move (or lunge) on its own, or is a shove still carrying it? */
const mineMoves = (h: Hazard) => (!!h.motion && h.motion.kind !== 'static') || Math.abs(h.kvx ?? 0) + Math.abs(h.kvy ?? 0) > 1
/** A shoved mine's knock fades at this rate (1/s), and a Walldorf's shove starts at this speed (px/s) before its own charge adds in. */
const MINE_KNOCK_DECAY = 3.2
const MINE_KNOCK_SPEED = 170
/** Walldorfs push mines out of themselves, whatever they do to Pweeg: the mine leaves by the side it hit and is thrown off it
 *  (harder when the Walldorf or the mine was coming at the other), so a mine cannot sit inside or drive through one. */
export const bumpMines = (w: World, dt: number): void => {
  for (const m of w.hazards) {
    if (m.kind !== 'mine' || m.blownAt !== undefined) continue
    const r = m.w / 2
    const cx = m.x + r, cy = m.y + r
    for (const p of w.hazards) {
      if (p.kind !== 'pillar' || p.defeatedAt !== undefined) continue
      const nx0 = Math.max(p.x, Math.min(cx, p.x + p.w))
      const ny0 = Math.max(p.y, Math.min(cy, p.y + p.h))
      let dx = cx - nx0, dy = cy - ny0
      let d = Math.hypot(dx, dy)
      if (d >= r) continue
      let depth = r - d
      if (d < 1e-6) {
        // The centre is inside the box: leave by the nearest side.
        const l = cx - p.x, rt = p.x + p.w - cx, u = cy - p.y, dn = p.y + p.h - cy
        const min = Math.min(l, rt, u, dn)
        ;[dx, dy] = min === l ? [-1, 0] : min === rt ? [1, 0] : min === u ? [0, -1] : [0, 1]
        d = 1
        depth = min + r
      }
      const nx = dx / d, ny = dy / d
      const own = m.motion?.kind !== 'follow'
      if (own) { m.kx = (m.kx ?? 0) + nx * depth; m.ky = (m.ky ?? 0) + ny * depth }
      m.x += nx * depth
      m.y += ny * depth
      // Closing speed: how fast the Walldorf and the mine were coming together along that line.
      const closing = (((p.dx - m.dx) * nx + (p.dy - m.dy) * ny) / Math.max(dt, 1e-4))
      const speed = MINE_KNOCK_SPEED + Math.max(0, closing) * 0.8
      if ((m.kvx ?? 0) * nx + (m.kvy ?? 0) * ny < speed) { m.kvx = nx * speed; m.kvy = ny * speed }
    }
  }
}
/** Pairs of live mines that overlap with at least one of them moving blow up together. True when any did. */
export const clashMines = (w: World): boolean => {
  let any = false
  const hz = w.hazards
  for (let i = 0; i < hz.length; i++) {
    const a = hz[i]!
    if (a.kind !== 'mine' || a.blownAt !== undefined) continue
    for (let j = i + 1; j < hz.length; j++) {
      const b = hz[j]!
      if (b.kind !== 'mine' || b.blownAt !== undefined || (!mineMoves(a) && !mineMoves(b))) continue
      const ra = a.w / 2, rb = b.w / 2
      const dx = a.x + ra - (b.x + rb), dy = a.y + ra - (b.y + rb)
      if (dx * dx + dy * dy >= (ra + rb) ** 2) continue
      for (const m of [a, b]) { m.blownAt = w.time; m.blastX = m.x + m.w / 2; m.blastY = m.y + m.h / 2 }
      any = true
      break
    }
  }
  return any
}

/** Player box touches a hazard (slightly forgiving: 3 px inset). */
const touches = (pl: Player, h: Hazard, inset: number): boolean => {
  const px = pl.x + inset
  const py = pl.y + inset
  const pw = Math.max(1, pl.w - inset * 2)
  const ph = Math.max(1, pl.h - inset * 2)
  if (h.kind === 'mine') {
    const r = h.w / 2
    const cx = h.x + r
    const cy = h.y + r
    const nx = Math.max(px, Math.min(cx, px + pw))
    const ny = Math.max(py, Math.min(cy, py + ph))
    return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r
  }
  if (h.kind === 'spikes') return boxHitsSpikes(px, py, pw, ph, h)
  return overlaps(px, py, pw, ph, h)
}

/** How far into a platform the player may sink before he counts as crushed (world units). */
export const CRUSH_DEPTH = 5
/** How deep an upright box sits inside a solid (its shallowest way out), 0 when they only touch or do not meet. */
export const embedDepth = (a: { x: number; y: number; w: number; h: number }, p: { x: number; y: number; w: number; h: number; angle?: number }, turned: boolean): number => {
  if (turned) return pushOutOfTurned(a, p)?.depth ?? 0
  const ox = Math.min(a.x + a.w, p.x + p.w) - Math.max(a.x, p.x)
  const oy = Math.min(a.y + a.h, p.y + p.h) - Math.max(a.y, p.y)
  return ox > 0 && oy > 0 ? Math.min(ox, oy) : 0
}

const setPhase = (w: World, phase: Phase) => {
  w.phase = phase
  w.phaseTime = 0
}

const inTrigger = (m: Extract<Motion, { kind: 'lunge' }>, h: { w: number; h: number }, pl: { x: number; y: number; w: number; h: number }): boolean => {
  if (m.reach === undefined) return Math.hypot(pl.x + pl.w / 2 - m.a.x, pl.y + pl.h / 2 - m.a.y) <= (m.radius ?? DEFAULT_TRIGGER_RADIUS)
  const z = triggerZone(m, h.w, h.h)
  return pl.x < z.x + z.w && pl.x + pl.w > z.x && pl.y < z.y + z.h && pl.y + pl.h > z.y
}

/** How thick a ladder's top is as a ledge to stand on (world units). */
export const LADDER_TOP = 10
/** A ladder's grab reach past its sides: his middle may be this far outside the rails (world units). */
export const LADDER_REACH = 4
/** The ladder he can grab here (index into `ladders`), or -1: his middle within its rails, his body overlapping it. */
export const ladderAt = (ladders: LadderDef[], pl: { x: number; y: number; w: number; h: number }): number => {
  const cx = pl.x + pl.w / 2
  for (let i = ladders.length - 1; i >= 0; i--) {
    const l = ladders[i]!
    if (cx >= l.x - LADDER_REACH && cx <= l.x + l.w + LADDER_REACH && pl.y < l.y + l.h && pl.y + pl.h > l.y) return i
  }
  return -1
}
/** Is he still on the ladder he climbs: his middle within its rails and inside its height. */
const onLadder = (l: LadderDef, pl: Player): boolean => {
  const cx = pl.x + pl.w / 2
  const cy = pl.y + pl.h / 2
  return cx >= l.x - LADDER_REACH && cx <= l.x + l.w + LADDER_REACH && cy <= l.y + l.h && pl.y + pl.h > l.y
}
/** How far below his feet a stomp may still start (world units): the top of the enemy last tick, give or take this. */
const STOMP_SLACK = 6

export const step = (w: World, input: Input, dt: number, t: Tuning): GameEvent[] => {
  const events: GameEvent[] = []
  // A fresh list per tick (never emptied in place: a headless fork of this world shares the array).
  if (w.started) w.started = undefined
  if (w.paid) w.paid = undefined
  // ── A ladder warp: the world holds still through the fade (he is moved at its darkest); then he climbs on by himself
  //    until he is wholly on screen, and the controls are his again. ──
  const lw = w.ladderWarp
  if (lw) {
    lw.t += dt
    if (lw.stage === 'fade') {
      const out = lw.cut ? 0 : LADDER_FADE_OUT
      if (!lw.moved && lw.t >= out) {
        lw.moved = true
        const pl = w.player
        lw.dir = placeOnLadder(w.level, pl, lw.to, lw.dir)
        lw.startY = pl.y
        pl.climb = lw.to.ladder
        pl.open = false
        pl.grounded = false
        pl.standing = -1
        pl.fallTime = 0
        pl.noGrab = false
        pl.bounced = false
        pl.autoShow = -1
        events.push('ladder-arrive')
      }
      if (lw.moved && lw.t >= out + (lw.cut ? 0 : LADDER_FADE_IN)) { lw.stage = 'climb'; lw.t = 0 }
      return events
    }
    const pl = w.player
    const settled = lw.t >= LADDER_AUTO_MIN && arrivalClear(pl, lw.startY) && wholeInView(pl, w.viewBox)
    if (pl.climb !== lw.to.ladder || settled || lw.t >= LADDER_AUTO_MAX) w.ladderWarp = undefined
    else input = { left: false, right: false, toggle: false, up: lw.dir < 0, down: lw.dir > 0 }
  }
  if (input.left || input.right || input.toggle || input.up || input.down) w.moved = true
  w.time += dt
  w.phaseTime += dt
  w.platformTime += dt * t.platformSpeedScale
  w.enemyTime += dt * t.enemySpeedScale
  const lunge = { rest: t.lungeRest, strike: t.lungeStrike, hold: t.lungeHold }

  for (const p of w.platforms) {
    const ox = p.x
    const oy = p.y
    if (p.switchMotion && p.channel !== undefined) {
      // Its own clock, stopped while the switch says stand still: it holds its place and carries on from there.
      if (platformMoving(w, p)) p.mt = (p.mt ?? 0) + dt * t.platformSpeedScale
      placeMover(p, p.mt ?? 0)
    } else placeMover(p, w.platformTime)
    p.dx = p.x - ox
    p.dy = p.y - oy
  }
  for (const h of w.hazards) {
    const ox = h.x
    const oy = h.y
    const m = h.motion
    // A mine that blew up stays where it went off; a stomped-out enemy where it was defeated.
    if (h.blownAt !== undefined || h.defeatedAt !== undefined) { h.dx = h.dy = 0; continue }
    if (m?.kind === 'lunge' && m.trigger) {
      // Thwomp: wait at rest; an airborne player in range sets off one attack.
      const attack = m.period * (1 - lunge.rest)
      if (h.lungeAt !== undefined && w.enemyTime - h.lungeAt >= attack) h.lungeAt = undefined
      const pl = w.player
      if (h.lungeAt === undefined && w.phase === 'play' && !pl.grounded && inTrigger(m, h, pl)) h.lungeAt = w.enemyTime
      placeMover(h, h.lungeAt === undefined ? 0 : m.period * lunge.rest + (w.enemyTime - h.lungeAt), lunge)
    } else if (m?.kind === 'follow') {
      // It waits for the player's first move (the clock's start), then gives chase.
      if (w.phase === 'play' && w.moved) follow(h, m, w.player, m.speed * t.enemySpeedScale * dt)
    } else placeMover(h, w.enemyTime, lunge)
    if (h.kind === 'mine') {
      // A knocked mine slides on the shove it got and keeps the ground it was pushed over. A scripted path is placed
      // from the clock every tick, so its shift is carried as an offset; a chasing mine just moves from where it is.
      const own = m?.kind !== 'follow'
      const sx = (h.kvx ?? 0) * dt, sy = (h.kvy ?? 0) * dt
      if (sx || sy) {
        if (own) { h.kx = (h.kx ?? 0) + sx; h.ky = (h.ky ?? 0) + sy } else { h.x += sx; h.y += sy }
        const f = Math.exp(-MINE_KNOCK_DECAY * dt)
        h.kvx = (h.kvx ?? 0) * f
        h.kvy = (h.kvy ?? 0) * f
        if (Math.hypot(h.kvx, h.kvy) < 4) h.kvx = h.kvy = 0
      }
      if (own) { h.x += h.kx ?? 0; h.y += h.ky ?? 0 }
    }
    h.dx = h.x - ox
    h.dy = h.y - oy
  }
  // Mines are not safe from each other: a moving one that runs into another mine sets both off, so a mine
  // hidden for a jump scare can be taken out by one that sweeps past it.
  if (w.phase === 'play') bumpMines(w, dt)
  if (w.phase === 'play' && clashMines(w)) events.push('mine-clash')
  // Timed channels run out.
  for (const [c, until] of Object.entries(w.channels)) if (until <= w.time && until > 0) w.channels[Number(c)] = 0
  // Countdown doors: open when their channel turns on, lowering from the top edge until it runs out.
  // The door hangs from its top edge, so a turned door keeps that edge in place while it lowers (its box turns about
  // its centre, and the centre moves as the height shrinks).
  // A door he has rushed past closes early (its countdown's sound stops with it).
  if (w.phase === 'play' && watchDoorRush(w)) events.push('door-rush')
  w.platforms.forEach((p, i) => { if (p.fullH !== undefined) placeDoor(w, i, doorShut(w, p, i)) })
  // Harmless enemies are solid: you bump into and stand on them like platforms.
  // A switched-off platform stays in the list (indices stay stable) but is skipped.
  // Ladder tops come last: one-way ledges to stand on (the ladders themselves block nothing).
  const ladders = w.level.ladders ?? []
  const solids: (Platform | Hazard | (LadderDef & { dx: number; dy: number; angle?: number }))[] = [
    ...[...w.platforms, ...w.hazards.filter((h) => contactOf(h) === 'solid' && h.defeatedAt === undefined)].map(colOf),
    ...ladders.map((l) => ({ x: l.x, y: l.y, w: l.w, h: LADDER_TOP, dx: 0, dy: 0 }))
  ]
  const ladderBase = solids.length - ladders.length
  const isLadderTop = (i: number) => i >= ladderBase
  const solid = (i: number) => i >= w.platforms.length || platformActive(w, w.platforms[i]!)
  // Turned platforms collide by their slanted faces (below), not as the upright box the loops use.
  const flat = (i: number) => solid(i) && i !== w.dropIgnore && !(i < w.platforms.length && isTurned(w.platforms[i]!))
  // A one-way ledge has no sides and no underside: only the vertical pass below lets it stop a fall from above.
  const oneWay = (i: number) => isLadderTop(i) || (i < w.platforms.length && !!w.platforms[i]!.oneWay && !w.platforms[i]!.finish)
  const flatSide = (i: number) => flat(i) && !oneWay(i)
  /** Is there room for the player's box with its top-left at (x, y): no solid side, slope or ceiling in the way (`skip`: the ledge he steps onto)? */
  const roomAt = (x: number, y: number, skip: number): boolean => {
    if (y < ceilingOf(w.level)) return false
    const box = { x, y, w: w.player.w, h: w.player.h }
    for (let j = 0; j < solids.length; j++) {
      if (j === skip || !solid(j) || j === w.dropIgnore || oneWay(j)) continue
      const q = solids[j]!
      if (j < w.platforms.length && isTurned(w.platforms[j]!) ? boxHitsPlatform(box, q) : overlaps(box.x, box.y, box.w, box.h, q)) return false
    }
    return true
  }

  const pl = w.player
  // Live hitbox resize from the tuning panel: keep the feet and centre in place.
  if (pl.w !== t.playerWidth || pl.h !== t.playerHeight) {
    pl.x += (pl.w - t.playerWidth) / 2
    pl.y += pl.h - t.playerHeight
    pl.w = t.playerWidth
    pl.h = t.playerHeight
  }
  if (w.phase !== 'play') {
    // The dancer rides their moving finish.
    if (w.phase === 'win' && pl.standing >= 0) {
      pl.x += solids[pl.standing]!.dx
      pl.y += solids[pl.standing]!.dy
    }
    return events
  }

  // A platform switched off under your feet drops you.
  if (pl.grounded && pl.standing >= 0 && !solid(pl.standing)) {
    pl.grounded = false
    pl.standing = -1
  }
  // Ride the platform we stood on last tick.
  if (pl.grounded && pl.standing >= 0) {
    const p = solids[pl.standing]!
    pl.x += p.dx
    pl.y += p.dy
  }

  // ── Ladders: Up / Down grabs one (on the ground at its foot, standing on its top, or in mid-air) ──
  const wantUp = !!input.up && !input.down
  const wantDown = !!input.down && !input.up
  if (!input.up && !input.down) pl.noGrab = false
  const wasClimbing = pl.climb !== undefined
  // The umbrella key lets go: he opens it (below) and floats off; no grab again until Up / Down are let go.
  if (input.toggle && pl.climb !== undefined) {
    pl.climb = undefined
    pl.noGrab = true
    events.push('let-go')
  }
  if (pl.climb === undefined && !pl.noGrab && (wantUp || wantDown) && ladders.length) {
    let k = ladderAt(ladders, pl)
    const onTopOf = pl.grounded && pl.standing >= ladderBase ? pl.standing - ladderBase : -1
    // Standing on a ladder's top, Down climbs down into it and Up does nothing.
    if (onTopOf >= 0) k = wantDown ? onTopOf : -1
    // On the ground at its foot, only Up climbs.
    else if (pl.grounded && !wantUp) k = -1
    if (k >= 0) {
      pl.climb = k
      pl.grounded = false
      pl.standing = -1
      pl.vx = 0
      pl.vy = 0
      pl.fallTime = 0
      pl.bounced = false
      pl.autoShow = -1
      // Both hands on the rungs: the umbrella shuts.
      if (pl.open) { pl.open = false; events.push('close') }
      events.push('grab')
    }
  }
  const climbing = pl.climb !== undefined ? ladders[pl.climb] : undefined
  if (pl.climb !== undefined && !climbing) pl.climb = undefined

  // ── Umbrella toggle ──
  if (input.toggle) {
    pl.autoShow = -1
    if (pl.open) {
      pl.open = false
      events.push('close')
    } else if (!pl.broken) {
      // Opening the umbrella on a drop-through ledge sinks him through it.
      const under = pl.grounded && pl.standing >= 0 ? w.platforms[pl.standing] : undefined
      if (under?.dropThrough && !under.finish && !isTurned(under)) {
        w.dropIgnore = pl.standing
        pl.grounded = false
        pl.standing = -1
      }
      if (!pl.grounded && pl.vy >= t.terminalVelocity * t.breakFraction) {
        pl.broken = true
        events.push('break')
      } else {
        pl.open = true
        events.push('open')
      }
    }
  }

  // ── Horizontal ──
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  if (dir) pl.facing = dir as 1 | -1
  if (climbing) {
    // On a ladder: no gravity, no wind. Up climbs slowly, Down slides quickly, left / right shuffle along the rungs.
    // Left alone, he settles onto the middle of the rungs (he may have grabbed it off to one side).
    const off = climbing.x + climbing.w / 2 - (pl.x + pl.w / 2)
    pl.vx = dir ? dir * t.climbSideSpeed : Math.sign(off) * Math.min(Math.abs(off) / dt, t.climbSideSpeed)
    pl.vy = wantUp ? -t.climbUpSpeed : wantDown ? t.climbDownSpeed : 0
  } else if (pl.grounded) {
    // Letting go or reversing brakes at the deceleration time, speeding up at the acceleration time.
    const braking = !dir || dir * pl.vx < 0
    pl.vx = approach(pl.vx, dir * t.walkSpeed, (t.walkSpeed / (braking ? t.walkDecelTime : t.walkAccelTime)) * dt)
  } else if (dir) {
    // Water-like: reversing from full speed one way to full the other takes airTurnTime.
    const accel = (2 * t.airSpeed) / t.airTurnTime
    const cap = Math.max(t.airSpeed, Math.abs(pl.vx))
    pl.vx = approach(pl.vx, dir * cap, accel * dt)
    // Ground momentum carries over, then bleeds back down to air speed.
    if (Math.abs(pl.vx) > t.airSpeed) pl.vx = approach(pl.vx, dir * t.airSpeed, t.airDrag * dt)
  } else {
    pl.vx = approach(pl.vx, 0, t.airDrag * dt)
  }

  // ── Up boost: Up / W held in the air with the umbrella open adds a flat upBoost (at most upBoostCap) to his upward
  //    speed: a float down slows by that much, a rise in an updraft gets that much faster. It never builds up, and
  //    letting go returns to the normal speed. ──
  const boost = !!input.up && !input.down && pl.open && !pl.grounded && !climbing ? Math.max(0, Math.min(t.upBoost, t.upBoostCap)) : 0

  // ── Vertical ──
  if (!pl.grounded && !climbing) {
    if (pl.open) {
      // Braking snap: any fall faster than float speed is caught within brakingSnap.
      if (pl.vy > t.floatSpeed) {
        pl.vy = approach(pl.vy, t.floatSpeed, (t.terminalVelocity / t.brakingSnap) * dt)
      } else if (!inWeakUpdraft(w, pl, t)) {
        pl.vy = approach(pl.vy, t.floatSpeed - boost, (t.floatSpeed / t.floatEaseTime) * dt)
      }
    } else {
      pl.vy = Math.min(t.terminalVelocity, pl.vy + t.gravity * dt)
    }
  }

  // ── Wind: an open umbrella rides it (even standing on a platform, so a current
  //    behind a platform can lift it off); a closed one drops through with a
  //    little resistance from updrafts. ──
  if ((!pl.grounded || pl.open) && !climbing) {
    const k = Math.min(1, dt / (t.windTurnTime / 3))
    for (const wind of liveWinds(w)) {
      const s = windInfluence(pl, wind, t.windEdge)
      if (!s) continue
      const speed = wind.speed * t.windScale * (wind.super ? t.superStreamScale : 1)
      if (!pl.open) {
        if (wind.dir === 'up') pl.vy -= t.gravity * (wind.super ? t.superClosedResistance : t.closedWindResistance) * s * dt
        continue
      }
      const target = speed * s
      // Updrafts are a buoyant force, not a velocity snap: the rider carries
      // momentum past the top edge, the umbrella's pull draws them back in, and
      // they bob (like holding jump on Minecraft water) until bobDamping settles it.
      // A Super Stream builds up slowly so there is time to close the umbrella.
      if (wind.dir === 'up') {
        const lift = wind.super ? speed / t.superStreamBuildTime : speed / (t.windTurnTime / 2)
        // Up boost: the rise may be `boost` faster than the current alone.
        pl.vy = Math.max(-target / s - boost, pl.vy - lift * s * dt)
        if (s < 1) pl.vy *= Math.max(0, 1 - t.bobDamping * dt)
      } else if (wind.dir === 'down') pl.vy += (target - boost - pl.vy) * k
      else pl.vx += ((wind.dir === 'right' ? target : -target) - pl.vx) * k
    }
  }

  // ── Move + collide (axis-separated AABB) ──
  const yBeforeMove = pl.y
  const wasGrounded = pl.grounded
  const standingBefore = pl.standing
  const impactSpeed = pl.vy
  let slam = false
  const prevX = pl.x
  pl.x += pl.vx * dt
  for (let i = 0; i < solids.length; i++) {
    const p = solids[i]!
    if (!flatSide(i) || !overlaps(pl.x, pl.y, pl.w, pl.h, p)) continue
    // Already in the platform's columns last tick: it met us from above or
    // below (a rising finish under a lander) — the vertical pass resolves it.
    if (prevX + pl.w > p.x - p.dx && prevX < p.x - p.dx + p.w) continue
    // A ledge a little above his feet (a step, or the next platform set a few px higher): walking into it steps him up
    // onto it instead of stopping him, when there is room for him up there.
    const rise = pl.y + pl.h - p.y
    if (pl.grounded && !climbing && rise > 0 && rise <= t.stepHeight && roomAt(pl.x, p.y - pl.h, i)) {
      pl.y = p.y - pl.h
      pl.standing = i
      continue
    }
    // A mover's own rush (a lunging Walldorf, a fast platform) is not a slam: only the player's speed is.
    if (Math.abs(pl.vx) >= t.wallSplatSpeed) slam = true
    // Out on the side he is on (the shallower way out), never across the platform to its far side.
    if (pl.x + pl.w / 2 < p.x + p.w / 2) pl.x = p.x - pl.w
    else pl.x = p.x + p.w
    pl.vx = 0
  }
  // A mover faster than its width per tick (a lunge or its reset) never overlaps the player in
  // either frame and would pass straight through: sweep it, and carry the player ahead of it.
  for (let i = 0; i < solids.length; i++) {
    const p = solids[i]!
    if (!flatSide(i) || Math.abs(p.dx) < 1) continue
    if (pl.y + pl.h <= p.y || pl.y >= p.y + p.h) continue
    const from = p.x - p.dx
    const lo = Math.min(p.x, from)
    const hi = Math.max(p.x, from) + p.w
    if (pl.x + pl.w <= lo || pl.x >= hi || overlaps(pl.x, pl.y, pl.w, pl.h, p)) continue
    // Only a player AHEAD of it last tick was in its path: one behind it (where it just left, e.g.
    // falling past its trailing edge) is not carried across to its front.
    const ahead = p.dx > 0 ? prevX + pl.w / 2 > from + p.w / 2 : prevX + pl.w / 2 < from + p.w / 2
    if (!ahead) continue
    // The player was inside the path: shove them out along the direction it travelled.
    if (p.dx > 0) pl.x = p.x + p.w
    else pl.x = p.x - pl.w
    if (Math.sign(pl.vx) !== Math.sign(p.dx)) pl.vx = 0
  }

  pl.y += pl.vy * dt
  // A current cannot carry him above the top of the level, up under the top bar: he stops at the
  // ceiling and the column's lift is spent there (he floats against it until he leaves the column).
  const ceiling = ceilingOf(w.level)
  if (pl.y < ceiling) {
    pl.y = ceiling
    if (pl.vy < 0) pl.vy = 0
  }
  pl.grounded = false
  let standing = -1
  for (let i = 0; i < solids.length; i++) {
    const p = solids[i]!
    if (!flat(i) || !overlaps(pl.x, pl.y, pl.w, pl.h, p)) continue
    // Climbing, he passes every ladder's top (he leaves at the top by climbing past it, below).
    if (climbing && isLadderTop(i)) continue
    const fromAbove = pl.y + pl.h - p.y <= Math.max(8, pl.vy * dt + Math.abs(p.dy) + 2)
    // A one-way ledge only catches a fall: rising through it, or inside it from the side, he passes.
    if (oneWay(i) && (!fromAbove || pl.vy < 0)) continue
    // Not a landing: he is inside it some other way. A slope's push or its downhill snap (both blind to upright
    // platforms) can leave him a few px into a floor or a wall where a slope meets it, which this pass used to read as a
    // bump from below and answer by moving him under the whole platform (through the floor and out of the level). Take
    // the shallowest way out instead: sideways when he is only just inside its columns, up onto it when he is not rising
    // and nearer its top; only a real rise into a ceiling goes under it.
    if (!fromAbove) {
      const up = pl.y + pl.h - p.y
      const down = p.y + p.h - pl.y
      const left = pl.x + pl.w - p.x
      const right = p.x + p.w - pl.x
      const side = Math.min(left, right)
      if (side < down && (pl.vy < 0 || side < up)) {
        if (left < right) {
          pl.x = p.x - pl.w
          if (pl.vx > 0) pl.vx = 0
        } else {
          pl.x = p.x + p.w
          if (pl.vx < 0) pl.vx = 0
        }
        continue
      }
      if (pl.vy >= 0 && up <= down) {
        pl.y = p.y - pl.h
        pl.vy = 0
        pl.grounded = true
        standing = i
        continue
      }
    }
    if (fromAbove) {
      pl.y = p.y - pl.h
      pl.vy = 0
      pl.grounded = true
      standing = i
    } else {
      pl.y = p.y + p.h
      if (-pl.vy >= t.wallSplatSpeed) slam = true
      if (pl.vy < 0) pl.vy = 0
    }
  }
  // Still standing on a platform that moved down/away this tick? Snap onto it.
  if (!pl.grounded && wasGrounded && pl.vy >= 0 && pl.standing >= 0 && flat(pl.standing)) {
    const p = solids[pl.standing]!
    const onTop = pl.x + pl.w > p.x && pl.x < p.x + p.w && Math.abs(pl.y + pl.h - p.y) <= Math.abs(p.dy) + 4
    if (onTop) {
      pl.y = p.y - pl.h
      pl.vy = 0
      pl.grounded = true
      standing = pl.standing
    }
  }
  // Walking off onto a ledge a little lower (a step down, or the next platform set a few px lower): he steps down onto it
  // instead of dropping (no umbrella opening for a moment, no landing).
  if (!pl.grounded && wasGrounded && !climbing && pl.vy >= 0 && t.stepHeight > 0) {
    const feet = pl.y + pl.h
    let best = -1
    for (let i = 0; i < solids.length; i++) {
      const p = solids[i]!
      if (!flat(i) || p.y < feet - 0.01 || p.y > feet + t.stepHeight || pl.x + pl.w <= p.x || pl.x >= p.x + p.w) continue
      if (best < 0 || p.y < solids[best]!.y) best = i
    }
    if (best >= 0 && roomAt(pl.x, solids[best]!.y - pl.h, best)) {
      pl.y = solids[best]!.y - pl.h
      pl.vy = 0
      pl.grounded = true
      standing = best
    }
  }
  // Climbing: past the top he stands on it; off its side or its foot he lets go; on the ground at its foot he gets off.
  let letGo = false
  // A ladder warp point passed this tick (out of a linked top, down to a linked foot, past a linked middle): the warp
  // begins, and he stays on this ladder, still, until the fade has moved him.
  const warpAt = climbing && !w.ladderWarp && pl.climb !== undefined ? ladderWarpTrigger(w.level, pl.climb, pl, yBeforeMove) : undefined
  if (warpAt && pl.climb !== undefined) {
    const to = ladderLink(w.level, pl.climb, warpAt.point)!
    w.ladderWarp = { from: { ladder: pl.climb, point: warpAt.point }, to, stage: 'fade', t: 0, moved: false, dir: warpAt.dir, cut: !!climbing!.warpCut }
    pl.vx = pl.vy = 0
    pl.grounded = false
    events.push('ladder-warp')
  } else if (climbing) {
    if (pl.grounded) pl.climb = undefined
    else if (pl.y + pl.h <= climbing.y + 0.5 && pl.vy <= 0) {
      pl.climb = undefined
      pl.y = climbing.y - pl.h
      pl.vy = 0
      pl.grounded = true
      standing = ladderBase + ladders.indexOf(climbing)
    } else if (!onLadder(climbing, pl)) {
      pl.climb = undefined
      letGo = true
      events.push('let-go')
    }
  }
    // ── Turned platforms: pushed out along their slanted faces; a walkable slope is stood on ──
  for (let i = 0; i < w.platforms.length; i++) {
    const p = solids[i] as Platform
    if (!isTurned(p) || !solid(i) || p.finish) continue
    let push = pushOutOfTurned(pl, p)
    // Walking down a slope (or resting on one): the surface fell away from his feet this tick, so follow it.
    if (!push && wasGrounded && pl.standing === i && pl.vy >= 0) {
      const probe = pushOutOfTurned({ x: pl.x, y: pl.y + SLOPE_SNAP, w: pl.w, h: pl.h }, p)
      if (probe && probe.ny < -SLOPE_WALKABLE && !p.slippery) {
        pl.y += SLOPE_SNAP
        push = probe
      }
    }
    if (!push) continue
    // A slippery slope is never stood on: he slides down its face like a steep one (and counts as in the air).
    if (push.ny < -SLOPE_WALKABLE && !p.slippery) {
      // A floor he can stand on: lift him straight up out of it (not along the face), so standing still never creeps downhill.
      pl.y -= push.depth / -push.ny
      if (pl.vy > 0) pl.vy = 0
      pl.grounded = true
      standing = i
    } else {
      // A steep face, a wall or a ceiling: out along its normal, and the speed into it is lost.
      pl.x += push.nx * push.depth
      pl.y += push.ny * push.depth
      const into = pl.vx * push.nx + pl.vy * push.ny
      if (into < 0) {
        if (-into >= t.wallSplatSpeed) slam = true
        pl.vx -= into * push.nx
        pl.vy -= into * push.ny
      }
    }
  }
pl.standing = standing
  // The ledge he sank through is solid again once he has cleared it.
  if (w.dropIgnore >= 0) {
    const dp = solids[w.dropIgnore]
    if (!dp || !overlaps(pl.x, pl.y, pl.w, pl.h, dp)) w.dropIgnore = -1
  }

  // A cloud platform is soft to the eye, so the open canopy never clips into it: the canopy stops
  // against a cloud's underside (or side) like the body does. Airborne only, and clouds only —
  // every other platform still ignores the canopy.
  if (pl.open && !pl.grounded) {
    for (let i = 0; i < w.platforms.length; i++) {
      const p = solids[i] as Platform
      if (!p.cloud || p.finish || !solid(i) || p.oneWay || i === w.dropIgnore) continue
      if (isTurned(p)) {
        // A turned cloud: each canopy strip is pushed out along the cloud's own faces.
        for (let k = 0; k < UMBRELLA_STRIPS; k++) {
          const push = pushOutOfTurned(umbrellaStrips(pl)[k]!, p)
          if (!push) continue
          pl.x += push.nx * push.depth
          pl.y += push.ny * push.depth
          const into = pl.vx * push.nx + pl.vy * push.ny
          if (into < 0) { pl.vx -= into * push.nx; pl.vy -= into * push.ny }
        }
        continue
      }
      // The drawn cloud's ends overhang its box and curve in: the canopy is held at half that overhang,
      // so it touches the drawn cloud instead of stopping short of its rounded ends.
      const side = cloudSide(p.h) * 0.5
      const cx = p.x - side
      const cw = p.w + 2 * side
      const cloud = { x: cx, y: p.y, w: cw, h: p.h }
      for (let k = 0; k < UMBRELLA_STRIPS; k++) {
        // Each strip is measured from where the player is NOW (an earlier strip may have pushed him).
        const ub = umbrellaStrips(pl)[k]!
        if (!overlaps(ub.x, ub.y, ub.w, ub.h, cloud)) continue
        const down = p.y + p.h - ub.y
        const left = ub.x + ub.w - cx
        const right = cx + cw - ub.x
        if (down <= Math.min(left, right)) {
          pl.y += down
          if (pl.vy < 0) pl.vy = 0
        } else if (left < right) {
          pl.x -= left
          if (pl.vx > 0) pl.vx = 0
        } else {
          pl.x += right
          if (pl.vx < 0) pl.vx = 0
        }
      }
    }
  }

  // Caught between two platforms closing in on each other (or one and a wall): the pushes out of each cancel, so he
  // stays sunk into one of them, deeper every tick. Standing against a ledge never sinks him in.
  // Only something closing in crushes: a solid at him that moved this tick. In still geometry (a sloped platform's
  // corner over a floor, two slopes meeting) he can be wedged a few px deep without anything squeezing him.
  let crushed = false
  const around = { x: pl.x - 2, y: pl.y - 2, w: pl.w + 4, h: pl.h + 4 }
  const closingIn = solids.some((s, i) => (s.dx !== 0 || s.dy !== 0) && solid(i) && i !== w.dropIgnore && !oneWay(i) &&
    embedDepth(around, s, i < w.platforms.length && isTurned(s)) > 0)
  for (let i = 0; i < solids.length && !crushed && closingIn; i++) {
    if (!solid(i) || i === w.dropIgnore || oneWay(i)) continue
    crushed = embedDepth(pl, solids[i]!, i < w.platforms.length && isTurned(solids[i]!)) > CRUSH_DEPTH
  }
  // Blown into a ceiling or wall too fast (Super Stream): splat.
  if (slam || crushed) {
    setPhase(w, 'splat')
    events.push('splat')
    return events
  }
  // Bouncy Walldorfs: a pinball bumper. Touching one throws Pweeg off it along the
  // side he touched; a charging one hits harder (its own speed toward him adds in).
  for (let i = 0; i < w.hazards.length; i++) {
    const h = w.hazards[i]!
    const hb = colOf(h)
    if (contactOf(h) !== 'bounce' || !overlaps(pl.x, pl.y, pl.w, pl.h, hb)) { h.bumping = false; continue }
    // Shallowest way out: that side is the one he touched.
    const outL = pl.x + pl.w - hb.x
    const outR = hb.x + hb.w - pl.x
    const outU = pl.y + pl.h - hb.y
    const outD = hb.y + hb.h - pl.y
    const m = Math.min(outL, outR, outU, outD)
    const [nx, ny] = m === outU ? [0, -1] : m === outD ? [0, 1] : m === outL ? [-1, 0] : [1, 0]
    pl.x += nx * (nx < 0 ? outL : outR) * Math.abs(nx)
    pl.y += ny * (ny < 0 ? outU : outD) * Math.abs(ny)
    // Pushed into a solid platform: there is nowhere to go, so he is crushed between the two (never
    // shoved through it). Probe a little further the way he is pushed — any push into a platform he
    // is standing on or against counts, however small — with the box trimmed on the other axis so a
    // platform he only grazes along that side does not.
    const probe = 2
    const [px, py, pw, ph] = nx
      ? [pl.x + nx * probe, pl.y + probe, pl.w, pl.h - probe * 2]
      : [pl.x + probe, pl.y + ny * probe, pl.w - probe * 2, pl.h]
    if (w.platforms.some((p) => platformActive(w, p) && boxHitsPlatform({ x: px, y: py, w: pw, h: ph }, colOf(p)))) {
      setPhase(w, 'splat')
      events.push('splat')
      return events
    }
    const charge = Math.max(0, ((h.dx * nx + h.dy * ny) / dt) * t.walldorfChargeKnock)
    const speed = (h.bounce ?? t.walldorfBounce) + charge
    if (nx) pl.vx = nx * speed
    else pl.vy = ny * speed
    pl.grounded = false
    pl.standing = -1
    pl.climb = undefined
    if (!h.bumping) events.push(charge > 0 ? 'charge-bump' : 'bump')
    h.bumping = true
  }
  // Stomps: coming down onto a deadly Walldorf's top (from above it last tick) hurts it instead of him, and he bounces
  // off. Spiked ones cannot be stomped (the touch below is deadly as ever); a plated one throws him off unharmed.
  for (const h of w.hazards) {
    if (h.kind !== 'pillar' || contactOf(h) !== 'deadly' || h.defeatedAt !== undefined || h.armor === 'spiked') continue
    const hb = colOf(h)
    if (!overlaps(pl.x, pl.y, pl.w, pl.h, hb)) continue
    // Coming down onto it (or it rising into his feet), his feet above its top as it was a tick ago.
    if (pl.vy * dt - h.dy < 0 || yBeforeMove + pl.h > hb.y - h.dy + STOMP_SLACK) continue
    pl.y = hb.y - pl.h
    pl.vy = -t.stompBounce + Math.min(0, h.dy / dt)
    pl.grounded = false
    pl.standing = -1
    pl.climb = undefined
    pl.bounced = false
    pl.fallTime = 0
    h.stompAt = w.time
    if (h.armor === 'plated') { events.push('stomp-plated'); continue }
    h.stomped = (h.stomped ?? 0) + 1
    if (h.stomped >= stompsOf(h)) {
      h.defeatedAt = w.time
      events.push('stomp-defeat')
    } else events.push('stomp')
  }
  w.invincible = Math.max(0, w.invincible - dt)
  for (const h of w.hazards) {
    if (w.invincible > 0) break
    if (contactOf(h) !== 'deadly' || h.blownAt !== undefined || h.defeatedAt !== undefined || h.stompAt === w.time || !touches(pl, colOf(h), t.hitboxInset)) continue
    if (w.lives > 1) {
      // A life point instead of the run: he blinks, untouchable, and plays on.
      w.lives -= 1
      w.invincible = INVINCIBLE_TIME
      events.push('hurt')
      // The mine that hit him goes off, or a chasing one would stay on him and take every point.
      if (h.kind === 'mine') {
        h.blownAt = w.time
        h.blastX = h.x + h.w / 2
        h.blastY = h.y + h.h / 2
        events.push('mine-clash')
      }
      break
    }
    setPhase(w, 'splat')
    events.push('hit')
    return events
  }

  // Buttons: the first touch presses. Toggle flips the channel; timed turns it on.
  const buttons = w.level.buttons ?? []
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i]!
    const down = overlaps(pl.x, pl.y, pl.w, pl.h, colOf(b))
    // An obscured button does not work (the press is reported, so the designer's log can say why).
    if (down && !w.buttonsDown[i] && !(b.once && w.buttonsUsed?.[i]) && obscured(w, colOf(b))) events.push('obscured')
    else if (down && !w.buttonsDown[i] && !(b.once && w.buttonsUsed?.[i])) {
      ;(w.buttonsUsed ??= [])[i] = true
      if (b.duration) {
        w.channels[b.channel] = w.time + b.duration
        w.channelSpan[b.channel] = b.duration
        ;(w.started ??= []).push({ channel: b.channel, button: i })
      }
      else w.channels[b.channel] = channelOn(w, b.channel) ? 0 : Infinity
      events.push('button')
    }
    w.buttonsDown[i] = down
  }
  // Timers: a button channel turning on, or (if set) the player touching the box, starts the countdown on its channel.
  const timers = w.level.timers ?? []
  for (let i = 0; i < timers.length; i++) {
    const tm = timers[i]!
    const st = (w.timers[i] ??= { prevIn: false, down: false })
    const own = tm.trigger !== undefined && tm.trigger !== tm.channel
    const fed = own && channelOn(w, tm.trigger)
    const touching = !!tm.onCollision && overlaps(pl.x, pl.y, pl.w, pl.h, colOf(tm))
    // A touch timer whose box is obscured is not started by touch.
    const blocked = touching && obscured(w, colOf(tm))
    if (blocked && !st.blocked) events.push('obscured')
    st.blocked = blocked
    const down = touching && !blocked
    if (tm.onRelease) {
      // Held open while a trigger button is stood on (or the box is touched); the countdown starts on stepping off.
      const held = down || (own && buttons.some((b, k) => b.channel === tm.trigger && w.buttonsDown[k]))
      if (held) {
        if (!st.held) { events.push('button'); (w.started ??= []).push({ channel: tm.channel, timer: i }) }
        w.channels[tm.channel] = Infinity
        w.channelSpan[tm.channel] = 0
      } else if (st.held) {
        w.channels[tm.channel] = w.time + tm.duration
        w.channelSpan[tm.channel] = tm.duration
      }
      st.held = held
    } else if ((fed && !st.prevIn) || (down && !st.down)) {
      w.channels[tm.channel] = w.time + tm.duration
      w.channelSpan[tm.channel] = tm.duration
      events.push('button')
      ;(w.started ??= []).push({ channel: tm.channel, timer: i })
    }
    st.prevIn = fed
    st.down = down
  }
  // Checkpoints: the last one touched is where a death brings you back.
  const cps = w.level.checkpoints ?? []
  for (let i = 0; i < cps.length; i++) {
    if (i === w.checkpoint || !overlaps(pl.x, pl.y, pl.w, pl.h, checkpointBox(cps[i]!))) continue
    w.checkpoint = i
    events.push('checkpoint')
  }

  // Stars: touch to collect. Gates: open the umbrella at one and a hyper current takes you through.
  const stars = w.level.stars ?? []
  for (let i = 0; i < stars.length; i++) {
    if (w.starsGot[i]) continue
    // The item box (body, and with the umbrella open the column up to its rim) picks one up, and so does the open canopy above it.
    const box = starBox(stars[i]!)
    const ib = itemBox(pl)
    const ub = pl.open ? umbrellaBox(pl) : null
    if (!overlaps(ib.x, ib.y, ib.w, ib.h, box) && !(ub && overlaps(ub.x, ub.y, ub.w, ub.h, box))) continue
    w.starsGot[i] = true
    events.push('star')
  }
  // Common coins: taken like a star, one 'coin' event each (several can go in one tick).
  const coins = w.level.coins ?? []
  if (coins.length) {
    const ib = itemBox(pl)
    const ub = pl.open ? umbrellaBox(pl) : null
    for (let i = 0; i < coins.length; i++) {
      if (w.coinsGot[i]) continue
      const box = coinBox(coins[i]!)
      if (!overlaps(ib.x, ib.y, ib.w, ib.h, box) && !(ub && overlaps(ub.x, ub.y, ub.w, ub.h, box))) continue
      w.coinsGot[i] = true
      events.push('coin')
    }
  }
  // The medallion: one coin per level, taken like a star.
  const md = w.level.medallion
  if (md && !w.medallionGot) {
    const box = starBox(md)
    const ib = itemBox(pl)
    const ub = pl.open ? umbrellaBox(pl) : null
    if (overlaps(ib.x, ib.y, ib.w, ib.h, box) || (ub && overlaps(ub.x, ub.y, ub.w, ub.h, box))) {
      w.medallionGot = true
      events.push('medallion')
    }
  }
  // Keys, locked doors and treasure chests (treasures.ts).
  if (w.keys.length || w.chests.length) stepTreasures(w, dt, events as string[])
  // Removable clouds: every puff the body or the open canopy touches is wiped away (nothing is blocked), for good or,
  // with `returnAfter`, until the player has been away from the cloud that many seconds. A turned cloud is tested in its own frame.
  {
    const ib = itemBox(pl)
    const ub = pl.open ? umbrellaBox(pl) : null
    let wiped = false
    for (const [key, clocks] of Object.entries(w.puffs)) {
      const idx = Number(key)
      const p = w.platforms[idx]
      if (!p) continue
      const layout = puffLayout(p.w, p.h)
      const a = cloudFrame(p)
      const bi = a ? inCloudFrame(ib, a, p.w, p.h) : ib
      const bu = ub ? (a ? inCloudFrame(ub, a, p.w, p.h) : ub) : null
      const ox = a ? 0 : p.x
      const oy = a ? 0 : p.y
      let touching = false
      for (let k = 0; k < layout.length; k++) {
        const hit = puffTouched(layout[k]!, ox, oy, bi) || (bu && puffTouched(layout[k]!, ox, oy, bu))
        if (!hit) continue
        touching = true
        if (clocks[k] !== Infinity) continue
        clocks[k] = w.time
        wiped = true
      }
      if (!p.returnAfter) continue
      if (touching) { w.puffContact[idx] = w.time; continue }
      // Left the cloud: once it has been away long enough, everything that melted fades back in.
      const last = w.puffContact[idx]
      if (last !== undefined && w.time - last >= p.returnAfter && clocks.some((c) => c !== Infinity)) {
        for (let k = 0; k < clocks.length; k++) clocks[k] = Infinity
        w.puffBack[idx] = w.time
      }
    }
    if (wiped) events.push('puff')
  }
  const gates = w.level.gates ?? []
  for (let i = 0; i < gates.length; i++) {
    // A Player Warp (`instant`) works by touch, or by its channel turning on, and only when it leads somewhere;
    // the umbrella opens the others (Bonus Room pipes). An obscured warp does not work.
    const g = gates[i]!
    const warp = !!g.instant && g.link !== undefined
    if (warp && g.channel !== undefined) {
      const on = channelOn(w, g.channel)
      if (on && !w.gateChannel[i] && w.gate < 0) {
        if (obscured(w, colOf(g))) events.push('obscured')
        else { w.gate = i; events.push('gate') }
      }
      w.gateChannel[i] = on
      w.gateInside[i] = false
      continue
    }
    // On a ladder the umbrella is shut, so climbing into a Bonus Room pipe counts as opening it there.
    const inside = (g.instant ? warp : pl.open || pl.climb !== undefined) && overlaps(pl.x, pl.y, pl.w, pl.h, colOf(g))
    if (inside && !w.gateInside[i] && w.gate < 0) {
      if (warp && obscured(w, colOf(g))) events.push('obscured')
      else { w.gate = i; events.push('gate') }
    }
    w.gateInside[i] = inside
  }

  if (pl.grounded && !wasGrounded) {
    // Off a ladder (at its top, or slid down onto the ground) he steps off it: never a splat or a bounce.
    if (!wasClimbing && impactSpeed >= t.terminalVelocity * t.splatFraction) {
      setPhase(w, 'splat')
      events.push('splat')
      return events
    }
    // Kirby's fall bounce: a fall fast enough to have turned him sideways (the fall pose), but short of the splat, throws him
    // back up once at a share of his landing speed. Never on the finish (that landing wins), never twice in a row.
    const onFinish = standing < w.platforms.length && !!w.platforms[standing]!.finish
    // A broken umbrella never bounces: the landing it earned is the hard one.
    const bounce = t.fallBounce > 0 && !pl.open && !pl.broken && !pl.bounced && !wasClimbing && !onFinish && impactSpeed >= t.terminalVelocity * t.fallPoseSideways
    if (bounce) {
      const p = solids[standing]
      pl.vy = -impactSpeed * t.fallBounce + Math.min(0, p?.dy ?? 0) / dt
      pl.grounded = false
      pl.standing = -1
      pl.bounced = true
      events.push('bounce')
      return events
    }
    pl.bounced = false
    events.push('land')
    if (pl.open) {
      pl.open = false
      // An umbrella that opened and shut again inside AUTO_OPEN_SHOW was never shown: no close either.
      if (pl.autoShow < 0) events.push('close')
    }
    pl.autoShow = -1
    if (standing < w.platforms.length && w.platforms[standing]!.finish) {
      setPhase(w, 'win')
      events.push('win')
      return events
    }
  }
  // Walking onto the finish wins as landing on it does: a step down or up onto it (the step snap keeps him grounded,
  // so there is no landing) or straight across from a platform beside it. Only a change of footing counts, so a
  // player who starts on a finish does not win at once.
  if (pl.grounded && wasGrounded && !climbing && pl.standing !== standingBefore && pl.standing >= 0 &&
    pl.standing < w.platforms.length && w.platforms[pl.standing]!.finish) {
    setPhase(w, 'win')
    events.push('win')
    return events
  }

  // Stepping off a platform opens the umbrella automatically (unless the level turns Auto Open off).
  // Letting go of a ladder in the air (off its side or its foot) counts as stepping off.
  if (((wasGrounded && !pl.grounded && pl.climb === undefined) || letGo) && !pl.open && !pl.broken && !w.level.noAutoOpen) {
    pl.open = true
    pl.autoShow = 0
  } else if (pl.autoShow >= 0) {
    pl.autoShow += dt
    if (pl.autoShow >= AUTO_OPEN_SHOW) {
      pl.autoShow = -1
      if (pl.open) events.push('open')
    }
  }

  // Falling for too long in the play field (design doc) counts as out of bounds too. Only a tick he really went down
  // counts: wedged in a V between a slope's steep face and a wall he is held up (not grounded, gravity still pulling).
  pl.fallTime = !pl.grounded && !pl.open && pl.climb === undefined && pl.vy > 0 && pl.y > yBeforeMove + 0.5 ? pl.fallTime + dt : 0
  const fellTooLong = t.maxFallTime > 0 && pl.fallTime >= t.maxFallTime

  // Out of bounds: past the bottom (or far off a side) of the play field.
  const { w: ww, h: wh } = w.level.world
  if (fellTooLong || pl.y > wh + 40 || pl.x + pl.w < -t.outOfBoundsMargin || pl.x > ww + t.outOfBoundsMargin) {
    setPhase(w, 'out')
    events.push('out')
  } else if (inDeathZone(pl, w.level.deathZones)) {
    // A Death Zone ends the run like the fall it stands in for: the same reset, to the start or the last checkpoint.
    setPhase(w, 'out')
    events.push('out', 'death-zone')
  }
  return events
}
