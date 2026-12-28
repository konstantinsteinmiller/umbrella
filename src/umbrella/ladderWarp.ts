/**
 * Ladder warps: a ladder's top, middle or bottom can lead to a point on another ladder (another room of the level).
 * Links are two-way: A.top → B.bottom also makes B.bottom → A.top.
 *
 * In play: climbing out of a linked top, sliding down to a linked foot, or climbing past a linked middle (either way)
 * fades to black, puts him on the other ladder at its point, and he climbs on by himself (away from the point he came
 * out of, like a warp pipe) until he is wholly on screen; then the controls are his again.
 */
import type { LadderDef, LadderLink, LadderPoint, LevelDef } from './levels'
import { LADDER_POINTS } from './levels'

/** The black fade of a ladder warp (s), the same as a Player Warp's. */
export const LADDER_FADE_OUT = 0.28
export const LADDER_FADE_IN = 0.32
/** He climbs by himself for at least this long after arriving (s)… */
export const LADDER_AUTO_MIN = 0.35
/** …and never longer than this, if the camera somehow never shows him whole (s). */
export const LADDER_AUTO_MAX = 3

export interface LadderWarpRun {
  from: LadderLink
  to: LadderLink
  /** 'fade': going black, moving him, coming back; 'climb': on the new ladder, climbing by himself. */
  stage: 'fade' | 'climb'
  /** Time in this stage (s). */
  t: number
  /** He has been moved to the other ladder (at the darkest moment of the fade). */
  moved: boolean
  /** Which way he climbs on arrival: -1 up, 1 down. */
  dir: -1 | 1
  /** A straight cut, without the fade. */
  cut: boolean
}

/** The world y of a ladder's warp point. */
export const pointY = (l: LadderDef, p: LadderPoint): number => (p === 'top' ? l.y : p === 'middle' ? l.y + l.h / 2 : l.y + l.h)

/** Where a ladder point leads, if anywhere real (another ladder, or another point of the same one). */
export const ladderLink = (level: Pick<LevelDef, 'ladders'>, i: number, p: LadderPoint): LadderLink | undefined => {
  const link = level.ladders?.[i]?.warps?.[p]
  if (!link || !level.ladders?.[link.ladder] || (link.ladder === i && link.point === p)) return undefined
  return link
}

const setEnd = (l: LadderDef, p: LadderPoint, link: LadderLink | undefined) => {
  if (link) (l.warps ??= {})[p] = link
  else if (l.warps) {
    delete l.warps[p]
    if (!Object.keys(l.warps).length) delete l.warps
  }
}

/** Takes a ladder point's link away, on both ends. */
export const unlinkLadderPoint = (level: LevelDef, i: number, p: LadderPoint): void => {
  const ladders = level.ladders ?? []
  const l = ladders[i]
  const link = l?.warps?.[p]
  if (!l || !link) return
  const other = ladders[link.ladder]
  if (other?.warps?.[link.point]?.ladder === i && other.warps[link.point]!.point === p) setEnd(other, link.point, undefined)
  setEnd(l, p, undefined)
}

/** Links two ladder points both ways (whatever either led to before is unlinked first). False when it cannot be. */
export const linkLadderPoints = (level: LevelDef, a: number, pa: LadderPoint, b: number, pb: LadderPoint): boolean => {
  const ladders = level.ladders ?? []
  if (!ladders[a] || !ladders[b] || (a === b && pa === pb)) return false
  unlinkLadderPoint(level, a, pa)
  unlinkLadderPoint(level, b, pb)
  setEnd(ladders[a]!, pa, { ladder: b, point: pb })
  setEnd(ladders[b]!, pb, { ladder: a, point: pa })
  return true
}

/** After ladder `removed` was taken out of the list: links to it go, later indices shift down. */
export const ladderRemoved = (level: Pick<LevelDef, 'ladders'>, removed: number): void => {
  for (const l of level.ladders ?? []) {
    for (const p of LADDER_POINTS) {
      const link = l.warps?.[p]
      if (!link) continue
      if (link.ladder === removed) setEnd(l, p, undefined)
      else if (link.ladder > removed) l.warps![p] = { ...link, ladder: link.ladder - 1 }
    }
  }
}

/** Renumbers the links of copied ladders by `map` (old index → new); a link whose ladder is not in the map goes. */
export const remapLadderLinks = (ladders: LadderDef[], map: (i: number) => number | undefined): void => {
  for (const l of ladders) {
    for (const p of LADDER_POINTS) {
      const link = l.warps?.[p]
      if (!link) continue
      const to = map(link.ladder)
      if (to === undefined) setEnd(l, p, undefined)
      else l.warps![p] = { ...link, ladder: to }
    }
  }
}

/** Every ladder point that leads somewhere, once per pair. */
export const ladderLinkPairs = (level: Pick<LevelDef, 'ladders'>): { a: LadderLink; b: LadderLink }[] => {
  const out: { a: LadderLink; b: LadderLink }[] = []
  ;(level.ladders ?? []).forEach((_, i) => {
    for (const p of LADDER_POINTS) {
      const to = ladderLink(level, i, p)
      if (to && (to.ladder > i || (to.ladder === i && LADDER_POINTS.indexOf(to.point) > LADDER_POINTS.indexOf(p)))) out.push({ a: { ladder: i, point: p }, b: to })
    }
  })
  return out
}

/**
 * Did this tick's climb set off one of the ladder's warp points? `prevY` is his y before the move. Returns the point
 * and the way he was going (-1 up, 1 down).
 */
export const ladderWarpTrigger = (
  level: Pick<LevelDef, 'ladders'>, i: number, pl: { y: number; h: number; grounded: boolean }, prevY: number
): { point: LadderPoint; dir: -1 | 1 } | undefined => {
  const l = level.ladders?.[i]
  if (!l?.warps) return undefined
  const dy = pl.y - prevY
  if (!dy) return undefined
  const feet = pl.y + pl.h
  if (dy < 0 && feet <= l.y + 0.5 && ladderLink(level, i, 'top')) return { point: 'top', dir: -1 }
  if (dy > 0 && (feet >= l.y + l.h - 1 || pl.grounded) && ladderLink(level, i, 'bottom')) return { point: 'bottom', dir: 1 }
  const mid = l.y + l.h / 2
  if ((prevY + pl.h / 2 < mid) !== (pl.y + pl.h / 2 < mid) && ladderLink(level, i, 'middle')) return { point: 'middle', dir: dy < 0 ? -1 : 1 }
  return undefined
}

/** How black the screen is for a ladder warp now (0..1). */
export const ladderWarpAlpha = (run: LadderWarpRun | undefined): number => {
  if (!run || run.stage !== 'fade' || run.cut) return 0
  return run.t < LADDER_FADE_OUT ? run.t / LADDER_FADE_OUT : Math.max(0, 1 - (run.t - LADDER_FADE_OUT) / LADDER_FADE_IN)
}

/**
 * Puts him on the arrival ladder at its point, climbing away from it: at a top he climbs down out of it, at a foot up
 * from it, at a middle on the way he was going. Returns the way he will climb.
 */
export const placeOnLadder = (
  level: Pick<LevelDef, 'ladders'>,
  pl: { x: number; y: number; w: number; h: number; vx: number; vy: number },
  to: LadderLink, dir: -1 | 1
): -1 | 1 => {
  const l = level.ladders![to.ladder]!
  pl.x = l.x + l.w / 2 - pl.w / 2
  pl.vx = pl.vy = 0
  if (to.point === 'top') { pl.y = l.y + 2 - pl.h; return 1 }
  if (to.point === 'bottom') { pl.y = l.y + l.h - 2 - pl.h; return -1 }
  pl.y = l.y + l.h / 2 + dir * 2 - pl.h / 2
  return dir
}

/** Is the box wholly inside the view (no view known: yes)? */
export const wholeInView = (b: { x: number; y: number; w: number; h: number }, v: { x: number; y: number; w: number; h: number } | undefined): boolean =>
  !v || (b.x >= v.x - 0.5 && b.y >= v.y - 0.5 && b.x + b.w <= v.x + v.w + 0.5 && b.y + b.h <= v.y + v.h + 0.5)
