/**
 * Periodic wind gusts: a current with `gust` set blows for `blow` seconds, then is calm for `calm` seconds, over and over
 * (on the world's clock, so it stands still under a cutscene or a pause). `delay` holds the first gust back, so two
 * currents can take turns. A gust ramps up and down over GUST_RAMP instead of snapping, and in the last GUST_WARN
 * seconds of a calm the current shows itself coming (the renderer fades its arrows in).
 */
import type { WindGust } from './levels'

export const GUST_RAMP = 0.25
export const GUST_WARN = 0.8
/** What the editor's toggle starts a current with. */
export const GUST_DEFAULT: WindGust = { blow: 2, calm: 3 }
export const GUST_MAX_BLOW = 60
export const GUST_MAX_CALM = 60
export const GUST_MAX_DELAY = 600

/** Where `t` falls in the gust's cycle: seconds into it, or -1 while the first gust is still held back. */
const phaseOf = (g: WindGust, t: number): number => {
  const delay = g.delay ?? 0
  if (t < delay) return -1
  const period = g.blow + g.calm
  return period > 0 ? (t - delay) % period : 0
}

/** How hard the current blows at world time `t`: 0 (calm) … 1 (the full gust), ramped at both ends. */
export const gustLevel = (g: WindGust, t: number): number => {
  if (g.blow <= 0) return 0
  if (g.calm <= 0) return 1
  const p = phaseOf(g, t)
  if (p < 0 || p >= g.blow) return 0
  return Math.max(0, Math.min(1, p / GUST_RAMP, (g.blow - p) / GUST_RAMP))
}

/** The warning before a gust: 0 until GUST_WARN seconds before it blows, rising to 1 as it starts; 0 while it blows. */
export const gustWarn = (g: WindGust, t: number): number => {
  if (g.blow <= 0 || g.calm <= 0) return 0
  const p = phaseOf(g, t)
  const until = p < 0 ? (g.delay ?? 0) - t : p >= g.blow ? g.blow + g.calm - p : Infinity
  return until <= GUST_WARN ? Math.max(0, 1 - until / GUST_WARN) : 0
}
