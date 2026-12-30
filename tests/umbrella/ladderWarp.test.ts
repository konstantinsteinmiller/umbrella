import { describe, expect, it } from 'vitest'
import { parseLevel } from '@/umbrella/customLevels'
import { createWorld, step, type GameEvent, type Input, type World } from '@/umbrella/engine'
import { LADDER_AUTO_MAX, LADDER_AUTO_MIN, LADDER_FADE_IN, LADDER_FADE_OUT, ladderLinkPairs, ladderRemoved, ladderWarpAlpha, ladderWarpMarks, ladderWarpPoint, linkLadderPoints, WARP_MARK_MAX_R, WARP_MARK_MIN_R, oneWarpPerLadder, oppositePoint, unlinkLadderPoint } from '@/umbrella/ladderWarp'
import { drawLadderWarpMark, WARP_MARK_COLOR, warpMarkArrows } from '@/umbrella/ladderWarpArt'
import type { LadderDef, LevelDef } from '@/umbrella/levels'
import { makePrefab, pastePrefab } from '@/umbrella/prefabs'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'

const DT = 1 / 60
const NONE: Input = { left: false, right: false, toggle: false }
const UP: Input = { ...NONE, up: true }
const DOWN: Input = { ...NONE, down: true }
const size = { w: T.playerWidth, h: T.playerHeight }

/** Two rooms: ladder 0 stands on the floor of the left one, ladder 1 hangs in the right one. */
const twoRooms = (warps0: LadderDef['warps'] = {}, extra: Partial<LadderDef> = {}): LevelDef => {
  const level: LevelDef = {
    id: 0, world: { w: 2560, h: 1440 }, spawn: { x: 100, y: 1300 },
    platforms: [{ x: 0, y: 1300, w: 2560, h: 40 }],
    winds: [], hazards: [],
    ladders: [{ x: 200, y: 900, w: 44, h: 400, ...extra }, { x: 1800, y: 300, w: 44, h: 400 }]
  }
  for (const [p, link] of Object.entries(warps0 ?? {})) linkLadderPoints(level, 0, p as 'top', link!.ladder, link!.point)
  return level
}
const onFootOf = (w: World, i: number) => {
  const l = w.level.ladders![i]!
  Object.assign(w.player, { x: l.x + l.w / 2 - w.player.w / 2, y: l.y + l.h - w.player.h, vx: 0, vy: 0, grounded: true, standing: 0 })
}
/** Steps until `ev` fires (or `max` seconds); returns the seconds it took, or -1. */
const until = (w: World, input: Input, ev: GameEvent, max = 5): number => {
  for (let i = 0; i < max / DT; i++) if (step(w, input, DT, T).includes(ev)) return (i + 1) * DT
  return -1
}

describe('ladder links', () => {
  it('are two-way; linking a point again unlinks what it led to; unlinking clears both ends', () => {
    const L = twoRooms()
    L.ladders!.push({ x: 1000, y: 300, w: 44, h: 300 })
    expect(linkLadderPoints(L, 0, 'top', 1, 'bottom')).toBe(true)
    expect(L.ladders![1]!.warps).toEqual({ bottom: { ladder: 0, point: 'top' } })
    linkLadderPoints(L, 0, 'top', 2, 'middle')
    expect(L.ladders![1]!.warps).toBeUndefined()
    expect(L.ladders![2]!.warps).toEqual({ middle: { ladder: 0, point: 'top' } })
    expect(ladderLinkPairs(L)).toEqual([{ a: { ladder: 0, point: 'top' }, b: { ladder: 2, point: 'middle' } }])
    unlinkLadderPoint(L, 2, 'middle')
    expect(L.ladders!.every((l) => !l.warps)).toBe(true)
    expect(linkLadderPoints(L, 0, 'top', 0, 'top')).toBe(false)
  })
  it('one warp point per ladder at a time: linking another point of a ladder moves it there and drops the old link', () => {
    const L = twoRooms()
    L.ladders!.push({ x: 1000, y: 300, w: 44, h: 300 })
    linkLadderPoints(L, 0, 'top', 1, 'bottom')
    linkLadderPoints(L, 0, 'middle', 2, 'middle')
    expect(L.ladders![0]!.warps).toEqual({ middle: { ladder: 2, point: 'middle' } })
    expect(L.ladders![1]!.warps).toBeUndefined()
    expect(ladderWarpPoint(L, 0)).toBe('middle')
    // The far end moves too: ladder 2 linked again at its top keeps only that.
    linkLadderPoints(L, 1, 'bottom', 2, 'top')
    expect(L.ladders![2]!.warps).toEqual({ top: { ladder: 1, point: 'bottom' } })
    expect(L.ladders![0]!.warps).toBeUndefined()
    // Never a ladder to itself.
    expect(linkLadderPoints(L, 0, 'top', 0, 'bottom')).toBe(false)
    expect(oppositePoint('top')).toBe('bottom')
    expect(oppositePoint('bottom')).toBe('top')
    expect(oppositePoint('middle')).toBe('middle')
  })
  it('a level saved with several warp points on one ladder keeps only its first, and links that lead back', () => {
    const old = twoRooms()
    old.ladders!.push({ x: 1000, y: 300, w: 44, h: 300 })
    old.ladders![0]!.warps = { top: { ladder: 1, point: 'bottom' }, bottom: { ladder: 2, point: 'top' } }
    old.ladders![1]!.warps = { bottom: { ladder: 0, point: 'top' } }
    old.ladders![2]!.warps = { top: { ladder: 0, point: 'bottom' } }
    const L = parseLevel(JSON.parse(JSON.stringify(old)))!
    expect(L.ladders![0]!.warps).toEqual({ top: { ladder: 1, point: 'bottom' } })
    expect(L.ladders![1]!.warps).toEqual({ bottom: { ladder: 0, point: 'top' } })
    expect(L.ladders![2]!.warps).toBeUndefined()
    oneWarpPerLadder(L)
    expect(ladderLinkPairs(L)).toHaveLength(1)
  })
  it('follow a deleted ladder: links to it go, later ones shift down', () => {
    const L = twoRooms()
    L.ladders!.push({ x: 1000, y: 300, w: 44, h: 300 }, { x: 1400, y: 300, w: 44, h: 300 })
    linkLadderPoints(L, 0, 'top', 3, 'bottom')
    linkLadderPoints(L, 1, 'top', 2, 'top')
    L.ladders!.splice(1, 1)
    ladderRemoved(L, 1)
    expect(L.ladders![0]!.warps).toEqual({ top: { ladder: 2, point: 'bottom' } })
    expect(L.ladders![1]!.warps).toBeUndefined()
    expect(L.ladders![2]!.warps).toEqual({ bottom: { ladder: 0, point: 'top' } })
  })
  it('are checked by the level importer', () => {
    const good = twoRooms({ top: { ladder: 1, point: 'bottom' } })
    expect(parseLevel(JSON.parse(JSON.stringify(good)))?.ladders?.[0]?.warps).toEqual({ top: { ladder: 1, point: 'bottom' } })
    const far = JSON.parse(JSON.stringify(good))
    far.ladders[0].warps.top.ladder = 5
    expect(parseLevel(far)).toBeNull()
    const badPoint = JSON.parse(JSON.stringify(good))
    badPoint.ladders[0].warps.side = { ladder: 1, point: 'top' }
    expect(parseLevel(badPoint)).toBeNull()
  })
})

describe('a ladder warp in play', () => {
  it('top → foot: climbing out of the top fades out, holds the world still, puts him on the other ladder, climbs on by himself, then hands back control', () => {
    const w = createWorld(twoRooms({ top: { ladder: 1, point: 'bottom' } }), size)
    onFootOf(w, 0)
    expect(until(w, UP, 'ladder-warp')).toBeGreaterThan(0)
    const t0 = w.time
    const B = w.level.ladders![1]!
    let arrivedAt = -1
    let peak = 0
    let fadeTicks = 0
    while (w.ladderWarp?.stage === 'fade' && fadeTicks < 120) {
      peak = Math.max(peak, ladderWarpAlpha(w.ladderWarp))
      if (step(w, UP, DT, T).includes('ladder-arrive')) arrivedAt = fadeTicks
      fadeTicks++
    }
    expect(fadeTicks * DT).toBeCloseTo(LADDER_FADE_OUT + LADDER_FADE_IN, 1)
    expect(arrivedAt).toBeGreaterThan(0)
    expect(peak).toBeGreaterThan(0.95)
    // The world's clock stood still through the fade.
    expect(w.time).toBeCloseTo(t0, 6)
    expect(w.player.climb).toBe(1)
    expect(w.player.y + w.player.h).toBeCloseTo(B.y + B.h - 2, 0)
    // With no key held he climbs up by himself until a full body length clear of the warp point, then control is back.
    const y0 = w.player.y
    let autoTicks = 0
    while (w.ladderWarp && autoTicks < LADDER_AUTO_MAX / DT) { step(w, NONE, DT, T); autoTicks++ }
    expect(w.ladderWarp).toBeUndefined()
    expect(autoTicks * DT).toBeGreaterThanOrEqual(LADDER_AUTO_MIN)
    expect(w.player.y).toBeLessThanOrEqual(y0 - w.player.h + 0.5)
    const y1 = w.player.y
    for (let i = 0; i < 20; i++) step(w, NONE, DT, T)
    expect(w.player.y).toBeCloseTo(y1, 3)
    expect(w.player.climb).toBe(1)
  })
  it('foot → top: sliding down to the foot arrives at the other top and climbs down until his head is below it', () => {
    const w = createWorld(twoRooms({ bottom: { ladder: 1, point: 'top' } }), size)
    const A = w.level.ladders![0]!
    Object.assign(w.player, { x: A.x + A.w / 2 - w.player.w / 2, y: A.y + 40, vx: 0, vy: 0, grounded: false, standing: -1, climb: 0 })
    expect(until(w, DOWN, 'ladder-warp')).toBeGreaterThan(0)
    expect(until(w, NONE, 'ladder-arrive')).toBeGreaterThan(0)
    const B = w.level.ladders![1]!
    for (let i = 0; i < 4 / DT && w.ladderWarp; i++) step(w, NONE, DT, T)
    expect(w.ladderWarp).toBeUndefined()
    expect(w.player.climb).toBe(1)
    expect(w.player.y).toBeGreaterThanOrEqual(B.y)
  })
  it('middle: fires climbing past it either way, and he goes on the way he was going', () => {
    for (const [input, dir] of [[UP, -1], [DOWN, 1]] as const) {
      const w = createWorld(twoRooms({ middle: { ladder: 1, point: 'middle' } }), size)
      const A = w.level.ladders![0]!
      const startY = dir < 0 ? A.y + A.h * 0.75 : A.y + A.h * 0.25
      Object.assign(w.player, { x: A.x + A.w / 2 - w.player.w / 2, y: startY - w.player.h / 2, vx: 0, vy: 0, grounded: false, standing: -1, climb: 0 })
      expect(until(w, input, 'ladder-warp')).toBeGreaterThan(0)
      expect(w.ladderWarp!.from).toEqual({ ladder: 0, point: 'middle' })
      until(w, NONE, 'ladder-arrive')
      while (w.ladderWarp?.stage === 'fade') step(w, NONE, DT, T)
      const B = w.level.ladders![1]!
      const mid = B.y + B.h / 2
      const cy0 = w.player.y + w.player.h / 2
      expect(Math.abs(cy0 - mid)).toBeLessThan(4)
      for (let i = 0; i < 10; i++) step(w, NONE, DT, T)
      expect(Math.sign(w.player.y + w.player.h / 2 - cy0)).toBe(dir)
    }
  })
  it('a ladder set to cut skips the fade: no black, moved on the next tick', () => {
    const w = createWorld(twoRooms({ top: { ladder: 1, point: 'bottom' } }, { warpCut: true }), size)
    onFootOf(w, 0)
    until(w, UP, 'ladder-warp')
    expect(ladderWarpAlpha(w.ladderWarp)).toBe(0)
    expect(step(w, NONE, DT, T)).toContain('ladder-arrive')
    expect(w.ladderWarp?.stage).toBe('climb')
  })
  it('keeps climbing by itself while the camera does not show him whole, up to LADDER_AUTO_MAX', () => {
    const w = createWorld(twoRooms({ top: { ladder: 1, point: 'bottom' } }), size)
    onFootOf(w, 0)
    until(w, UP, 'ladder-warp')
    until(w, NONE, 'ladder-arrive')
    w.viewBox = { x: 0, y: 0, w: 100, h: 100 }
    let steps = 0
    while (w.ladderWarp && steps < 10 / DT) { step(w, NONE, DT, T); steps++ }
    // He may reach the top of the short ladder first; either way it never outlasts the cap.
    expect(steps * DT).toBeGreaterThan(LADDER_AUTO_MIN + LADDER_FADE_IN)
    expect(steps * DT).toBeLessThanOrEqual(LADDER_FADE_IN + LADDER_AUTO_MAX + 0.1)
  })
  it('an ordinary ladder top is still stood on', () => {
    const w = createWorld(twoRooms(), size)
    onFootOf(w, 0)
    expect(until(w, UP, 'ladder-warp', 3.5)).toBe(-1)
    expect(w.player.grounded).toBe(true)
    expect(w.player.y + w.player.h).toBeCloseTo(w.level.ladders![0]!.y, 0)
  })
})

describe('ladder links in prefabs', () => {
  it('a link between two copied ladders is kept and renumbered; a link out of the set is dropped', () => {
    const L = twoRooms({ top: { ladder: 1, point: 'bottom' } })
    L.ladders!.push({ x: 900, y: 300, w: 44, h: 300 }, { x: 1300, y: 300, w: 44, h: 300 })
    linkLadderPoints(L, 2, 'middle', 3, 'bottom')
    const both = makePrefab('pair', L, [{ group: 'ladders', i: 0 }, { group: 'ladders', i: 1 }])!
    const target: LevelDef = { id: 1, world: { w: 2560, h: 1440 }, spawn: { x: 0, y: 0 }, platforms: [], winds: [], ladders: [{ x: 10, y: 10, w: 44, h: 100 }] }
    pastePrefab(target, both, { x: 1200, y: 700 }, (v) => v)
    expect(target.ladders![1]!.warps).toEqual({ top: { ladder: 2, point: 'bottom' } })
    expect(target.ladders![2]!.warps).toEqual({ bottom: { ladder: 1, point: 'top' } })
    const one = makePrefab('one', L, [{ group: 'ladders', i: 2 }])!
    expect((one.items.ladders![0] as unknown as LadderDef).warps).toBeUndefined()
  })
})

describe('ladder warp markers in the game', () => {
  it('mark every linked warp point once, on the line that sets it off, and nothing on ordinary ladders', () => {
    const L = twoRooms({ top: { ladder: 1, point: 'bottom' } })
    L.ladders!.push({ x: 900, y: 300, w: 44, h: 300 })
    const marks = ladderWarpMarks(L)
    expect(marks.map((m) => [m.ladder, m.point])).toEqual([[0, 'top'], [1, 'bottom']])
    const A = L.ladders![0]!
    const B = L.ladders![1]!
    expect(marks[0]!.y).toBe(A.y)
    expect(marks[0]!.x).toBe(A.x + A.w / 2)
    // The foot's mark sits where his feet are when it fires: touching the foot, not sunk below it.
    expect(marks[1]!.y + marks[1]!.r).toBeGreaterThanOrEqual(B.y + B.h - 1)
    expect(marks[1]!.y).toBeLessThan(B.y + B.h)
    linkLadderPoints(L, 2, 'middle', 0, 'middle')
    const mid = ladderWarpMarks(L).find((m) => m.ladder === 2)!
    expect(mid.y).toBe(300 + 150)
  })
  it('grow with the ladder within their range, and point the way to climb in', () => {
    const L = twoRooms({ top: { ladder: 1, point: 'bottom' } })
    L.ladders![0]!.w = 10
    L.ladders![1]!.w = 200
    const [a, b] = ladderWarpMarks(L)
    expect(a!.r).toBe(WARP_MARK_MIN_R)
    expect(b!.r).toBe(WARP_MARK_MAX_R)
    expect(warpMarkArrows('top')).toEqual([-1])
    expect(warpMarkArrows('bottom')).toEqual([1])
    expect(warpMarkArrows('middle')).toEqual([-1, 1])
  })
  it('draw with a dark ink line and flat green only: no glow, no blur', () => {
    const used = new Set<string>()
    let blur = false
    const noop = () => {}
    const ctx = new Proxy({}, {
      get: (_t, k) => (k === 'fill' || k === 'stroke' ? () => {} : noop),
      set: (_t, k, v) => {
        if (k === 'fillStyle' || k === 'strokeStyle') used.add(String(v))
        if (k === 'shadowBlur' || k === 'filter') blur = true
        return true
      }
    }) as unknown as CanvasRenderingContext2D
    for (const point of ['top', 'middle', 'bottom'] as const) drawLadderWarpMark(ctx, { ladder: 0, point, x: 0, y: 0, r: 30 }, 1.2)
    expect([...used].sort()).toEqual(['#0d1018', WARP_MARK_COLOR].sort())
    expect(blur).toBe(false)
  })
})
