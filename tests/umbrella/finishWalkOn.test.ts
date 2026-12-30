import { describe, expect, it } from 'vitest'
import { createWorld, step, type Input, type World } from '@/umbrella/engine'
import type { LevelDef, PlatformDef } from '@/umbrella/levels'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'

const DT = 1 / 60
const NONE: Input = { left: false, right: false, toggle: false }
const RIGHT: Input = { ...NONE, right: true }
const size = { w: T.playerWidth, h: T.playerHeight }

const world = (platforms: PlatformDef[]): LevelDef => ({ id: 0, world: { w: 9000, h: 2400 }, spawn: { x: 0, y: 0 }, platforms, winds: [], hazards: [] })
/** He stands on platform `i` at x. */
const standOn = (L: LevelDef, i: number, x: number): World => {
  const w = createWorld(L, size)
  const p = L.platforms[i]!
  Object.assign(w.player, { x, y: p.y - w.player.h, vx: 0, vy: 0, open: false, grounded: true, standing: i, autoShow: -1 })
  return w
}
const walk = (w: World, s: number, input = RIGHT): boolean => {
  for (let i = 0; i < s / DT; i++) if (step(w, input, DT, T).includes('win')) return true
  return false
}

describe('walking onto the finish wins', () => {
  it('Level 4 (The Castle Door): off the cloud column a step down onto the finish beside it', () => {
    // The level's own numbers: the cloud's top 20 px above the finish, the two overlapping by 30 px.
    const L = world([
      { x: 7640, y: 1160, w: 180, h: 510, cloud: true, inset: 15 },
      { x: 7790, y: 1180, w: 200, h: 20, finish: true }
    ])
    expect(1180 - 1160).toBeLessThanOrEqual(T.stepHeight) // a step: he stays grounded, there is no landing
    const w = standOn(L, 0, 7680)
    expect(walk(w, 3)).toBe(true)
    expect(w.phase).toBe('win')
  })
  it('a step up onto it, and straight across from a platform at the same height', () => {
    const up = standOn(world([{ x: 0, y: 1000, w: 400, h: 20 }, { x: 400, y: 990, w: 200, h: 20, finish: true }]), 0, 300)
    expect(walk(up, 2)).toBe(true)
    const flat = standOn(world([{ x: 0, y: 1000, w: 400, h: 20 }, { x: 400, y: 1000, w: 200, h: 20, finish: true }]), 0, 300)
    expect(walk(flat, 2)).toBe(true)
  })
  it('still wins on a landing, and a player who starts on the finish does not win at once', () => {
    const L = world([{ x: 0, y: 1000, w: 400, h: 20, finish: true }])
    const drop = createWorld(L, size)
    Object.assign(drop.player, { x: 100, y: 800, vx: 0, vy: 0, open: true, grounded: false, standing: -1 })
    expect(walk(drop, 4, NONE)).toBe(true)
    const already = standOn(L, 0, 100)
    expect(walk(already, 1, NONE)).toBe(false)
  })
})
