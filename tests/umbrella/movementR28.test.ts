import { describe, expect, it } from 'vitest'
import { createWorld, step, type Input, type World } from '@/umbrella/engine'
import type { LevelDef, PlatformDef, WindDef } from '@/umbrella/levels'
import { swivelAngleAt } from '@/umbrella/renderer'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'

const DT = 1 / 60
const NONE: Input = { left: false, right: false, toggle: false }
const UP: Input = { ...NONE, up: true }
const size = { w: T.playerWidth, h: T.playerHeight }
const level = (platforms: PlatformDef[], winds: WindDef[] = []): LevelDef => ({
  id: 0, world: { w: 2000, h: 1400 }, spawn: { x: 100, y: 1300 }, platforms, winds, hazards: []
})
const run = (w: World, s: number, input = NONE, each?: (w: World) => void) => {
  for (let i = 0; i < Math.round(s / DT); i++) { step(w, input, DT, T); each?.(w) }
}
/** A world with the player floating, umbrella open, at (x, y). */
const floating = (l: LevelDef, x: number, y: number, vy = T.floatSpeed): World => {
  const w = createWorld(l, size)
  Object.assign(w.player, { x, y, vx: 0, vy, open: true, grounded: false, standing: -1, autoShow: -1 })
  return w
}

describe('Up boost (Up / W held in the air, umbrella open)', () => {
  const updraft: WindDef = { x: 0, y: 0, w: 800, h: 1400, dir: 'up', speed: 300 }
  it('slows a float down by exactly +5 px/s while held, and letting go floats down normally again', () => {
    expect(T.upBoost).toBe(5)
    const w = floating(level([]), 400, 300)
    run(w, 1.5, UP)
    expect(w.player.vy).toBeCloseTo(T.floatSpeed - 5, 3)
    run(w, 1)
    expect(w.player.vy).toBeCloseTo(T.floatSpeed, 3)
  })
  it('never builds up past the +5 cap, however long it is held', () => {
    expect(T.upBoostCap).toBe(5)
    const w = floating(level([]), 400, 300)
    let slowest = Infinity
    run(w, 3, UP, (x) => { slowest = Math.min(slowest, x.player.vy) })
    expect(slowest).toBeGreaterThanOrEqual(T.floatSpeed - T.upBoostCap - 1e-6)
    // A bigger upBoost is still held to the cap.
    const big = floating(level([]), 400, 300)
    for (let i = 0; i < 180; i++) step(big, UP, DT, { ...T, upBoost: 50 })
    expect(big.player.vy).toBeCloseTo(T.floatSpeed - T.upBoostCap, 3)
  })
  it('rises in an updraft 5 px/s faster than the current alone', () => {
    const updraft: WindDef = { x: 0, y: 0, w: 800, h: 1400, dir: 'up', speed: 300 }
    const plain = floating(level([], [updraft]), 400, 1000)
    const boosted = floating(level([], [updraft]), 400, 1000)
    run(plain, 1)
    run(boosted, 1, UP)
    expect(-boosted.player.vy).toBeCloseTo(-plain.player.vy + 5, 1)
  })
  it('in a sideways current it only slows the float by +5, never lifts him', () => {
    const side: WindDef = { x: 0, y: 0, w: 2000, h: 1400, dir: 'right', speed: 200 }
    const w = floating(level([], [side]), 400, 700)
    run(w, 1.5, UP)
    expect(w.player.vy).toBeCloseTo(T.floatSpeed - 5, 3)
  })
  it('upBoost 0 turns it off', () => {
    const w = floating(level([]), 400, 300)
    for (let i = 0; i < 90; i++) step(w, UP, DT, { ...T, upBoost: 0 })
    expect(w.player.vy).toBeCloseTo(T.floatSpeed, 5)
  })
  it('does nothing with the umbrella shut', () => {
    const a = floating(level([]), 400, 300, 0)
    const b = floating(level([]), 400, 300, 0)
    a.player.open = b.player.open = false
    run(a, 0.4)
    run(b, 0.4, UP)
    expect(b.player.vy).toBeCloseTo(a.player.vy, 5)
  })
})

describe('slippery slopes', () => {
  const slope = (slippery: boolean): PlatformDef => ({ x: 300, y: 600, w: 500, h: 30, angle: 20, ...(slippery ? { slippery: true } : {}) })
  const onSlope = (slippery: boolean) => {
    const w = createWorld(level([slope(slippery), { x: 0, y: 1300, w: 2000, h: 40 }]), size)
    Object.assign(w.player, { x: 540, y: 520, vx: 0, vy: 0, open: false, grounded: false, standing: -1 })
    return w
  }
  it('a normal slope holds him standing still', () => {
    const w = onSlope(false)
    run(w, 0.5)
    const x0 = w.player.x
    run(w, 0.5)
    expect(w.player.grounded).toBe(true)
    expect(Math.abs(w.player.x - x0)).toBeLessThan(2)
  })
  it('a slippery one is never stood on: he slides down it, counted as in the air', () => {
    const w = onSlope(true)
    let stood = false
    const x0 = w.player.x
    run(w, 0.6, NONE, (x) => { if (x.player.grounded) stood = true })
    expect(stood).toBe(false)
    expect(Math.abs(w.player.x - x0)).toBeGreaterThan(30)
  })
  it('he cannot walk up a slippery slope either', () => {
    const w = onSlope(true)
    const y0 = w.player.y
    run(w, 0.6, { ...NONE, left: true })
    expect(w.player.y).toBeGreaterThan(y0)
  })
})

describe('step-ups over stray collision boxes', () => {
  const walkAcross = (rise: number) => {
    const w = createWorld(level([{ x: 0, y: 500, w: 400, h: 20 }, { x: 400, y: 500 - rise, w: 400, h: 20 }]), size)
    Object.assign(w.player, { x: 300, y: 500 - T.playerHeight, vx: 0, vy: 0, grounded: true, standing: 0 })
    let lostGround = 0
    run(w, 1, { ...NONE, right: true }, (x) => { if (!x.player.grounded) lostGround++ })
    return { w, lostGround }
  }
  for (const rise of [1, 6, 12, 18, T.stepHeight]) {
    it(`walks up onto a box ${rise} px higher without stopping or leaving the ground`, () => {
      const { w, lostGround } = walkAcross(rise)
      expect(w.player.x).toBeGreaterThan(470)
      expect(w.player.y + w.player.h).toBeCloseTo(500 - rise, 0)
      expect(lostGround).toBe(0)
    })
    it(`walks down onto a box ${rise} px lower without a fall`, () => {
      const { w, lostGround } = walkAcross(-rise)
      expect(w.player.x).toBeGreaterThan(470)
      expect(lostGround).toBe(0)
    })
  }
  it('stops at a ledge higher than stepHeight', () => {
    const { w } = walkAcross(T.stepHeight + 6)
    expect(w.player.x + w.player.w).toBeLessThanOrEqual(400.5)
  })
  it('walks over a small stray box lying on the floor', () => {
    const w = createWorld(level([{ x: 0, y: 500, w: 900, h: 20 }, { x: 420, y: 494, w: 20, h: 6 }]), size)
    Object.assign(w.player, { x: 300, y: 500 - T.playerHeight, vx: 0, vy: 0, grounded: true, standing: 0 })
    run(w, 1, { ...NONE, right: true })
    expect(w.player.x).toBeGreaterThan(500)
  })
})

describe('umbrella swivel', () => {
  it('swings side to side no wider than swivelAngle and settles at 0 after swivelTime', () => {
    const max = (T.swivelAngle * Math.PI) / 180
    let peak = 0
    let signs = new Set<number>()
    for (let s = 0; s < T.swivelTime; s += 0.01) {
      const a = swivelAngleAt(s, T)
      peak = Math.max(peak, Math.abs(a))
      if (Math.abs(a) > 0.01) signs.add(Math.sign(a))
    }
    expect(peak).toBeLessThanOrEqual(max + 1e-9)
    expect(peak).toBeGreaterThan(max * 0.5)
    expect([...signs].sort()).toEqual([-1, 1])
    expect(swivelAngleAt(T.swivelTime, T)).toBe(0)
    expect(swivelAngleAt(-1, T)).toBe(0)
    expect(swivelAngleAt(0.2, { ...T, swivelTime: 0 })).toBe(0)
  })
})
