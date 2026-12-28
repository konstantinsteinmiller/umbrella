/**
 * Treasures: keys, locked doors and treasure chests.
 *
 * - A KEY waits at its spot (placed turned 0/90/180/270°). Touched, it follows the player like a pet, a little behind
 *   and above him, hopping while he walks; several keys follow in a line. When the player comes near a locked door
 *   (LOCK_REACH), the first key flies to its keyhole, turns, and the door slides open. One key opens one door.
 *   A splat or a restart puts the keys back; a checkpoint revive keeps the carried ones (and the doors they opened).
 * - A LOCKED DOOR is a platform with `lock`: solid until a key opens it, then it slides up into its lintel.
 * - A TREASURE CHEST holds `gold` (CHEST_GOLD). Near it (CHEST_MAGNET), the gold streams out into the coin counter
 *   over CHEST_DRAIN seconds and the heap inside sinks (4 frames, full → empty). Touching it takes whatever is left
 *   plus the chest's own `bonus` (CHEST_BONUS) at once. Every payout is listed in `World.paid` for that tick (the scene
 *   banks it and shows the rising numbers).
 */
import type { ChestDef, KeyDef, PlatformDef } from './levels'

/** The key as drawn upright (unturned): bigger than the player (about 1.9 × his height long), as a carried key reads. */
export const KEY_W = 58
export const KEY_H = 28
/** A key flies to a locked door when the player is this close to the door (world px). */
export const LOCK_REACH = 160
/** The key's flight to the keyhole, its turn in it, and the door's slide open (s). */
export const KEY_FLY = 0.45
export const KEY_TURN = 0.4
export const DOOR_SLIDE = 0.6
/** How fast a following key catches up with the spot behind its leader (1/s). */
const KEY_FOLLOW = 7

/** The chest as drawn: standing on (x, y). */
export const CHEST_W = 64
export const CHEST_H = 52
export const CHEST_GOLD = 5000
export const CHEST_BONUS = 500
/** The chest pulls its gold out to a player this close (centre to centre, world px)… */
export const CHEST_MAGNET = 140
/** …over this long (s), for the whole heap. */
export const CHEST_DRAIN = 3

export type KeyState = 'idle' | 'follow' | 'fly' | 'turn' | 'used'
export interface KeyRun {
  state: KeyState
  /** Where the key's middle is now. */
  x: number
  y: number
  /** Time in its state (s). */
  t: number
  /** fly / turn: the door it opens (index into platforms), and where the flight began. */
  door?: number
  fromX?: number
  fromY?: number
  /** Walk cycle of its hop. */
  hop: number
}
export interface ChestRun {
  /** Gold still inside. */
  left: number
  /** Gold owed but not yet paid out (the drain pays whole coins). */
  acc: number
  /** Touched: paid out and empty. */
  open: boolean
}
export interface Payout {
  amount: number
  /** Where the number rises from (world). */
  x: number
  y: number
  /** 'drain': the stream near the chest; 'gold': the rest, taken by touch; 'bonus': the chest's own bonus. */
  kind: 'drain' | 'gold' | 'bonus'
  chest: number
}

/** A key's touch box, around its middle. */
export const keyBox = (k: { x: number; y: number }) => ({ x: k.x - KEY_W / 2, y: k.y - KEY_W / 2, w: KEY_W, h: KEY_W })
/** A chest's box, standing on (x, y). */
export const chestBox = (c: { x: number; y: number }) => ({ x: c.x - CHEST_W / 2, y: c.y - CHEST_H, w: CHEST_W, h: CHEST_H })
export const chestGold = (c: ChestDef): number => Math.max(0, Math.round(c.gold ?? CHEST_GOLD))
export const chestBonus = (c: ChestDef): number => Math.max(0, Math.round(c.bonus ?? CHEST_BONUS))
/** Which of the 4 frames a chest shows: 0 full … 3 empty. */
export const chestFrame = (run: ChestRun | undefined, def: ChestDef): 0 | 1 | 2 | 3 => {
  const gold = chestGold(def)
  if (!run) return 0
  if (run.open || run.left <= 0 || gold <= 0) return 3
  const f = run.left / gold
  return f > 2 / 3 ? 0 : f > 1 / 3 ? 1 : 2
}
/** Where a locked door's keyhole is: its middle. */
export const keyhole = (p: { x: number; y: number; w: number; h: number }) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 })
/** How far a point is from a box (0 inside it). */
const distToBox = (x: number, y: number, b: { x: number; y: number; w: number; h: number }) =>
  Math.hypot(Math.max(b.x - x, 0, x - (b.x + b.w)), Math.max(b.y - y, 0, y - (b.y + b.h)))
const ease = (u: number) => (u >= 1 ? 1 : u <= 0 ? 0 : u * u * (3 - 2 * u))

/** The keys and chests of a fresh world; `kept` (a checkpoint revive) brings back carried keys, opened doors and chest gold. */
export const freshKeys = (keys: KeyDef[] | undefined, kept?: KeyState[], at?: { x: number; y: number }): KeyRun[] =>
  (keys ?? []).map((k, i) => {
    const was = kept?.[i]
    // A key carried (or on its way into a lock) when he fell: carried again from the checkpoint; one in a lock is used.
    if (was === 'follow' && at) return { state: 'follow', x: at.x, y: at.y - 30, t: 0, hop: 0 }
    if (was === 'used' || was === 'fly' || was === 'turn') return { state: 'used', x: k.x, y: k.y, t: 0, hop: 0 }
    return { state: 'idle', x: k.x, y: k.y, t: 0, hop: 0 }
  })
export const freshChests = (chests: ChestDef[] | undefined, kept?: { left: number; open: boolean }[]): ChestRun[] =>
  (chests ?? []).map((c, i) => {
    const k = kept?.[i]
    const gold = chestGold(c)
    return k ? { left: Math.max(0, Math.min(gold, Math.round(k.left))), acc: 0, open: !!k.open } : { left: gold, acc: 0, open: false }
  })
/** The doors a revive keeps open: those a key had opened or was opening. */
export const keptDoors = (runs: KeyRun[]): number[] => runs.flatMap((k) => (k.state !== 'idle' && k.state !== 'follow' && k.door !== undefined ? [k.door] : []))

interface TreasureWorld {
  time: number
  player: { x: number; y: number; w: number; h: number; vx: number; grounded: boolean; facing: 1 | -1 }
  platforms: (PlatformDef & { unlockedAt?: number })[]
  level: { keys?: KeyDef[]; chests?: ChestDef[] }
  keys: KeyRun[]
  chests: ChestRun[]
  paid?: Payout[]
}

/** One tick of keys, locks and chests. Pushes 'key' (picked up), 'unlock' (a door opens) and 'chest' (touched) events. */
export const stepTreasures = (w: TreasureWorld, dt: number, events: string[]): void => {
  const pl = w.player
  const pcx = pl.x + pl.w / 2
  const pcy = pl.y + pl.h / 2
  const touches = (b: { x: number; y: number; w: number; h: number }) => pl.x < b.x + b.w && pl.x + pl.w > b.x && pl.y < b.y + b.h && pl.y + pl.h > b.y
  // ── Keys ──
  const claimed = new Set(w.keys.flatMap((k) => (k.door !== undefined ? [k.door] : [])))
  // The first carried key follows the player (a little above his head), each further one the key before it.
  let leader: { x: number; y: number } = { x: pcx, y: pl.y - 12 }
  for (const k of w.keys) {
    k.t += dt
    if (k.state === 'idle') {
      if (touches(keyBox(k))) { k.state = 'follow'; k.t = 0; events.push('key') }
      else continue
    }
    if (k.state === 'follow') {
      // A little behind and above the one it follows (the player, or the key before it).
      const tx = leader.x - pl.facing * (KEY_W * 0.9)
      const ty = leader.y
      const a = Math.min(1, dt * KEY_FOLLOW)
      k.x += (tx - k.x) * a
      k.y += (ty - k.y) * a
      if (pl.grounded && Math.abs(pl.vx) > 20) k.hop += dt * 11
      else k.hop = 0
      leader = { x: k.x, y: k.y }
      // A locked door near the player: this key flies into it (the first free key for the nearest free door).
      let best = -1
      let bestD = LOCK_REACH
      w.platforms.forEach((p, i) => {
        if (!p.lock || p.unlockedAt !== undefined || claimed.has(i)) return
        const d = distToBox(pcx, pcy, p)
        if (d <= bestD) { best = i; bestD = d }
      })
      if (best >= 0) {
        claimed.add(best)
        Object.assign(k, { state: 'fly', t: 0, door: best, fromX: k.x, fromY: k.y, hop: 0 })
      }
      continue
    }
    if (k.state === 'fly') {
      const p = w.platforms[k.door!]!
      const to = keyhole(p)
      const u = ease(k.t / KEY_FLY)
      // A little arc on the way.
      k.x = k.fromX! + (to.x - k.fromX!) * u
      k.y = k.fromY! + (to.y - k.fromY!) * u - Math.sin(u * Math.PI) * 30
      if (k.t >= KEY_FLY) { k.state = 'turn'; k.t = 0; k.x = to.x; k.y = to.y }
      continue
    }
    if (k.state === 'turn' && k.t >= KEY_TURN) {
      k.state = 'used'
      k.t = 0
      w.platforms[k.door!]!.unlockedAt = w.time
      events.push('unlock')
    }
  }
  // ── Chests ──
  const chests = w.level.chests ?? []
  for (let i = 0; i < chests.length; i++) {
    const def = chests[i]!
    const run = w.chests[i]
    if (!run || run.open) continue
    const box = chestBox(def)
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    if (touches(box)) {
      const rest = run.left
      run.left = 0
      run.acc = 0
      run.open = true
      events.push('chest')
      const paid = (w.paid ??= [])
      if (rest > 0) paid.push({ amount: rest, x: cx, y: box.y, kind: 'gold', chest: i })
      const bonus = chestBonus(def)
      if (bonus > 0) paid.push({ amount: bonus, x: cx, y: box.y - 44, kind: 'bonus', chest: i })
      continue
    }
    if (run.left <= 0 || Math.hypot(pcx - cx, pcy - cy) > CHEST_MAGNET) { run.acc = 0; continue }
    run.acc += (chestGold(def) / CHEST_DRAIN) * dt
    const n = Math.min(run.left, Math.floor(run.acc))
    if (n <= 0) continue
    run.acc -= n
    run.left -= n
    ;(w.paid ??= []).push({ amount: n, x: cx, y: box.y, kind: 'drain', chest: i })
  }
}
