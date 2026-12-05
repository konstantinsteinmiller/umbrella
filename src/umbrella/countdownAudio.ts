// ─── The Timed Door countdown, heard and not seen ──────────────────────────────────────────────
//
// A timed door's countdown has no clock on screen (a timer's own LCD only shows where the designer asks for it): the player
// hears it. While a countdown that holds a door open runs, timer_tick.ogg streams as a loop, its ticks landing on the whole
// seconds left; at the 2 second mark (every Timed Door event has it) it gives way to timer_running_out.ogg, which ends with
// the countdown. Nothing sounds while the game is frozen (a cutscene, a pause, an ad) or over: the scene says when it may.

import { channelOn, type World } from './engine'
import { streamCountdown } from './audio'

/** Seconds before the door shuts when the running-out sound takes over (the file is this long). */
export const RUNNING_OUT_AT = 2

/** Seconds left on the soonest-ending countdown that holds a countdown door open, or null while none runs (a door held open
 *  by a button the player stands on is not counting yet). */
export const doorCountdownLeft = (w: World): number | null => {
  let best: number | null = null
  const seen = new Set<number>()
  for (const p of w.platforms) {
    if (!p.closing || p.channel === undefined || seen.has(p.channel)) continue
    seen.add(p.channel)
    if (!channelOn(w, p.channel)) continue
    const until = w.channels[p.channel] ?? 0
    if (!Number.isFinite(until)) continue
    const left = until - w.time
    if (left > 0 && (best === null || left < best)) best = left
  }
  return best
}

export type CountdownSound = 'tick' | 'out'
/** What should sound for this much time left. */
export const countdownSound = (left: number | null): CountdownSound | null =>
  left === null || left <= 0 ? null : left > RUNNING_OUT_AT ? 'tick' : 'out'

/** Where in its file a sound starts for this much time left: the tick loop on the whole seconds, the running-out file so it ends at 0. */
export const countdownOffset = (kind: CountdownSound, left: number): number =>
  kind === 'out' ? Math.max(0, RUNNING_OUT_AT - left) : (((Math.ceil(left - 1e-6) - left) % 1) + 1) % 1

type Stream = (kind: CountdownSound, offset: number) => { stop: () => void } | null

/** The countdown's sound, driven by the scene every frame. `stream` is the audio module's (a test passes its own). */
export const createCountdownAudio = (stream: Stream = streamCountdown) => {
  let cur: { kind: CountdownSound; handle: { stop: () => void } } | null = null
  let lastLeft: number | null = null
  const stop = (): void => {
    cur?.handle.stop()
    cur = null
  }
  return {
    /** `left`: doorCountdownLeft of the live world; `live`: the game is running (not frozen, paused, muted or over). */
    update(left: number | null, live: boolean): void {
      const want = live ? countdownSound(left) : null
      // A countdown started again (a button pressed anew): realign from the new time.
      const restarted = left !== null && lastLeft !== null && left > lastLeft + 0.05
      lastLeft = live ? left : null
      if (!want) { stop(); return }
      if (cur && cur.kind === want && !restarted) return
      stop()
      const handle = stream(want, countdownOffset(want, left!))
      if (handle) cur = { kind: want, handle }
    },
    stop(): void {
      stop()
      lastLeft = null
    },
    /** What is sounding (for the tests). */
    get playing(): CountdownSound | null { return cur?.kind ?? null }
  }
}
