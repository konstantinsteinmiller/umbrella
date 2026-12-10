// ─── The Timed Door countdown, heard and not seen ──────────────────────────────────────────────
//
// A timed door's countdown has no clock on screen (a timer's own LCD only shows where the designer asks for it): the player
// hears it. While a countdown that holds a door open runs, timer_tick.ogg streams as a loop, its ticks landing on the whole
// seconds left; at the 2 second mark (every Timed Door event has it) it gives way to timer_running_out.ogg, which ends with
// the countdown. As the door is about to shut, timed-door_close.ogg plays so that its slam lands the moment it is shut (and
// rings out after, even if the run ends there). A door the player has rushed past closes early (engine DOOR_RUSH_CLOSE): its
// countdown stops sounding at once and the slam lands as it shuts. Nothing sounds while the game is frozen (a cutscene, a pause, an ad) or over: the scene says when it may.

import { channelOn, channelRushed, type World } from './engine'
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
    // Rushed past: that countdown is over for the ear.
    if (!channelOn(w, p.channel) || channelRushed(w, p.channel)) continue
    const until = w.channels[p.channel] ?? 0
    if (!Number.isFinite(until)) continue
    const left = until - w.time
    if (left > 0 && (best === null || left < best)) best = left
  }
  return best
}

/** Seconds into timed-door_close.ogg where its slam hits: it starts this long before the door is shut. */
export const DOOR_CLOSE_HIT = 0.2

export type CountdownSound = 'tick' | 'out'
export type CountdownStreamKind = CountdownSound | 'close'
/** What should sound for this much time left. */
export const countdownSound = (left: number | null): CountdownSound | null =>
  left === null || left <= 0 ? null : left > RUNNING_OUT_AT ? 'tick' : 'out'

/** Where in its file a sound starts for this much time left: the tick loop on the whole seconds, the running-out file so it ends at 0. */
export const countdownOffset = (kind: CountdownSound, left: number): number =>
  kind === 'out' ? Math.max(0, RUNNING_OUT_AT - left) : (((Math.ceil(left - 1e-6) - left) % 1) + 1) % 1

type Stream = (kind: CountdownStreamKind, offset: number) => { stop: () => void } | null

/** The countdown's sound, driven by the scene every frame. `stream` is the audio module's (a test passes its own). */
export const createCountdownAudio = (stream: Stream = streamCountdown) => {
  let cur: { kind: CountdownSound; handle: { stop: () => void } } | null = null
  let lastLeft: number | null = null
  /** The door's slam for the countdown running now (once per countdown), and the one still ringing. */
  let slammed = false
  let slam: { stop: () => void } | null = null
  /** The slam of a door closing early (rushed past) has been played. */
  let rushSlammed = false
  const stop = (): void => {
    cur?.handle.stop()
    cur = null
  }
  const playSlam = (offset: number): void => {
    slammed = true
    slam = stream('close', Math.max(0, offset))
  }
  return {
    /** `left`: doorCountdownLeft of the live world; `live`: the game is running (not frozen, paused, muted or over);
     *  `rushLeft`: engine doorRushLeft, seconds until a door the player rushed past is shut (null: none closing early). */
    update(left: number | null, live: boolean, rushLeft: number | null = null): void {
      if (rushLeft === null) rushSlammed = false
      else {
        // The countdown that door belonged to ends here: its own slam must not come later too.
        if (lastLeft !== null && left === null) slammed = true
        if (live && !rushSlammed && rushLeft <= DOOR_CLOSE_HIT) { rushSlammed = true; slam = stream('close', DOOR_CLOSE_HIT - rushLeft) }
      }
      const want = live ? countdownSound(left) : null
      // A countdown started again (a button pressed anew): realign from the new time.
      const restarted = left !== null && lastLeft !== null && left > lastLeft + 0.05
      if (left === null || restarted || left > DOOR_CLOSE_HIT + 0.5) {
        // Shut between two frames before the slam was due (a frame step can jump past it): slam now.
        if (left === null && live && !slammed && lastLeft !== null && lastLeft <= DOOR_CLOSE_HIT + 0.1) playSlam(DOOR_CLOSE_HIT)
        if (left !== null) slammed = false
      } else if (live && !slammed && left <= DOOR_CLOSE_HIT) playSlam(DOOR_CLOSE_HIT - left)
      lastLeft = live ? left : null
      if (!want) { stop(); return }
      if (cur && cur.kind === want && !restarted) return
      stop()
      const handle = stream(want, countdownOffset(want, left!))
      if (handle) cur = { kind: want, handle }
    },
    stop(): void {
      stop()
      slam?.stop()
      slam = null
      slammed = false
      rushSlammed = false
      lastLeft = null
    },
    /** What is sounding (for the tests). */
    get playing(): CountdownSound | null { return cur?.kind ?? null }
  }
}
