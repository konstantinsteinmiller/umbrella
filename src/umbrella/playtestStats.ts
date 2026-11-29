// ─── Playtest statistics: where players die, collect, linger and quit ─────────
//
// Sent through Poki's `measure(category, what, action)` on every Poki build; a
// no-op elsewhere. How to read each row: docs/poki-analytics.md.
//
// The Player Fit Events table has one row per (category, what) and shows only
// start / complete / fail (integrate-poki SDK-REFERENCE §4). So there are no
// numeric values: a number is a bucket in `what`, a count is a `start` +
// `complete` pair, a rate is `start` followed by `complete` or `fail`.
//
// Everything is sent the moment it happens: whether a `measure` made during
// page teardown still reaches Poki is not guaranteed, so only the quit position
// depends on it.

import type { GameEvent, Input, World } from './engine'
import { pokiMeasure } from '@/utils/pokiPlugin'

export type StatsSink = (category: string, what: string, action: string) => void

/** The campaign level on screen: its "Level N" number and its stable id. */
export interface StatsLevel { n: number; id: number }

/** What the player was looking at when the page went away. */
export type QuitState = 'play' | 'dead' | 'win' | 'menu' | 'intro'

/** Seconds of play on one level / in the session, each reported once as it is passed. */
export const LEVEL_TIME_MARKS = [10, 30, 60, 120, 300, 600] as const
export const SESSION_TIME_MARKS = [30, 60, 120, 180, 300, 480, 600, 900, 1200, 1800] as const
/** Deaths in one session, each reported once as it is reached. */
export const DEATH_MARKS = [1, 3, 5, 10, 20, 40, 80] as const
/** Upper bounds (seconds) of the exclusive time buckets. */
const INPUT_BUCKETS = [1, 2, 3, 5, 10, 20] as const
const CLEAR_BUCKETS = [10, 20, 30, 60, 120, 300, 600] as const
/** World units per cell of the quit position grid. */
export const QUIT_CELL = 320

const pad = (n: number, width: number) => String(n).padStart(width, '0')
/** `under005` … or `over020`: padded, so the table sorts them in order. */
export const bucket = (seconds: number, bounds: readonly number[]): string => {
  const b = bounds.find((x) => seconds < x)
  return b === undefined ? `over${pad(bounds[bounds.length - 1]!, 3)}` : `under${pad(b, 3)}`
}
export const levelKey = (l: StatsLevel): string => `l${pad(l.n, 2)}_id${l.id}`

interface Visit {
  key: string
  world: World
  /** Active play on this level, over all its attempts. */
  time: number
  timeMark: number
  /** Simulated seconds before the first input after the level's first spawn; null once it was made. */
  idle: number | null
  starsGot: boolean[]
  medal: boolean
  medalGot: boolean
  attemptOpen: boolean
}

export const createPlaytestStats = (sink: StatsSink | null) => {
  let visit: Visit | null = null
  /** Worlds already won: their win dance still steps and must not open a new visit. */
  const finished = new WeakSet<World>()
  let played = 0
  let playedMark = 0
  let deaths = 0
  let maxReached = 0
  let hidden = false

  const send = (category: string, what: string, action: 'start' | 'complete' | 'fail') => {
    try { sink?.(category, what, action) } catch { /* statistics never break a run */ }
  }
  /** "It happened": one count. */
  const count = (category: string, what: string) => { send(category, what, 'start'); send(category, what, 'complete') }

  /** The level is over: won, or left for another one. */
  const endVisit = (won: boolean) => {
    const v = visit
    if (!v) return
    visit = null
    if (v.attemptOpen) send('attempt', v.key, 'fail')
    v.starsGot.forEach((got) => { if (!got) send('umbrellas', v.key, 'fail') })
    if (v.medal && !v.medalGot) send('medallion', v.key, 'fail')
    if (v.idle !== null) count('first_input', `${v.key}_never`)
    send('level', v.key, won ? 'complete' : 'fail')
    if (won) count('clear_time', `${v.key}_${bucket(v.time, CLEAR_BUCKETS)}`)
  }

  const startVisit = (level: StatsLevel, world: World) => {
    const key = levelKey(level)
    const starsGot = (world.level.stars ?? []).map(() => false)
    const medal = !!world.level.medallion
    visit = { key, world, time: 0, timeMark: 0, idle: 0, starsGot, medal, medalGot: false, attemptOpen: true }
    send('level', key, 'start')
    send('attempt', key, 'start')
    // Offered now, collected or not later: Completed / Started is the share picked up.
    starsGot.forEach(() => send('umbrellas', key, 'start'))
    if (medal) send('medallion', key, 'start')
    if (level.n > maxReached) {
      maxReached = level.n
      count('reached', `l${pad(level.n, 2)}`)
    }
  }

  const death = (v: Visit, cause: 'enemy' | 'fall' | 'splat', hazard?: string) => {
    if (!v.attemptOpen) return
    v.attemptOpen = false
    send('attempt', v.key, 'fail')
    count(`death_${cause}`, v.key)
    if (cause === 'enemy' && hazard) count('death_by', `${v.key}_${hazard}`)
    count('death_all', v.key)
    deaths++
    if ((DEATH_MARKS as readonly number[]).includes(deaths)) count('session_deaths', `n${pad(deaths, 3)}`)
  }

  const collect = (v: Visit, world: World) => {
    v.starsGot.forEach((got, i) => {
      if (got || !world.starsGot[i]) return
      v.starsGot[i] = true
      send('umbrellas', v.key, 'complete')
    })
    if (v.medal && !v.medalGot && world.medallionGot) {
      v.medalGot = true
      send('medallion', v.key, 'complete')
    }
  }

  return {
    /**
     * One simulated step. `level` is null off the campaign (editor test, a player's level);
     * `hazard` names what was touched, asked for only on a hit.
     */
    tick(level: StatsLevel | null, world: World, input: Input, events: readonly GameEvent[], dt: number, hazard: () => string | undefined): void {
      if (!sink) return
      if (!level) { endVisit(false); return }
      if (finished.has(world)) return
      if (visit && visit.key !== levelKey(level)) endVisit(false)
      if (!visit) startVisit(level, world)
      const v = visit!
      if (v.world !== world) {
        // A fresh world of the same level: after a death, or a restart the player asked for.
        if (v.attemptOpen) {
          send('attempt', v.key, 'fail')
          count('restart', v.key)
        }
        v.world = world
        v.attemptOpen = true
        send('attempt', v.key, 'start')
      }
      if (v.idle !== null) {
        if (input.left || input.right || input.toggle) {
          count('first_input', `${v.key}_${bucket(v.idle, INPUT_BUCKETS)}`)
          v.idle = null
        } else v.idle += dt
      }
      v.time += dt
      played += dt
      while (v.timeMark < LEVEL_TIME_MARKS.length && v.time >= LEVEL_TIME_MARKS[v.timeMark]!) {
        count('level_time', `${v.key}_s${pad(LEVEL_TIME_MARKS[v.timeMark++]!, 4)}`)
      }
      while (playedMark < SESSION_TIME_MARKS.length && played >= SESSION_TIME_MARKS[playedMark]!) {
        count('session_time', `s${pad(SESSION_TIME_MARKS[playedMark++]!, 4)}`)
      }
      collect(v, world)
      if (events.includes('hurt')) count('hurt', v.key)
      if (events.includes('hit')) death(v, 'enemy', hazard())
      else if (events.includes('splat')) death(v, 'splat')
      else if (events.includes('out')) death(v, 'fall')
      if (events.includes('win') && v.attemptOpen) {
        v.attemptOpen = false
        send('attempt', v.key, 'complete')
        finished.add(world)
        endVisit(true)
      }
    },

    /** The page is being hidden or torn down: where the player is. Once until `shown`. */
    hidden(level: StatsLevel | null, world: World, state: QuitState): void {
      if (!sink || hidden) return
      hidden = true
      const key = level ? levelKey(level) : 'other'
      const pl = world.player
      const cell = (v: number, size: number) => pad(Math.floor(Math.max(0, Math.min(size - 1, v)) / QUIT_CELL), 2)
      count('quit_level', key)
      count('quit_at', `${key}_x${cell(pl.x + pl.w / 2, world.level.world.w)}_y${cell(pl.y + pl.h / 2, world.level.world.h)}`)
      count('quit_state', `${key}_${state}`)
      const mark = SESSION_TIME_MARKS[playedMark - 1] ?? 0
      count('quit_after', `s${pad(mark, 4)}`)
    },

    /** Back on screen: the last `hidden` was not a quit. */
    shown(): void {
      if (!sink || !hidden) return
      hidden = false
      count('quit_returned', 'all')
    }
  }
}

/** The session's recorder. The literal folds per build, and `pokiPlugin` is stub-aliased off Poki. */
export const playtestStats = createPlaytestStats(import.meta.env.VITE_APP_POKI === 'true' ? pokiMeasure : null)
