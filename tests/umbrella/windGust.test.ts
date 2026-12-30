import { describe, expect, it } from 'vitest'
import { parseLevel } from '@/umbrella/customLevels'
import { createWorld, liveWind, liveWinds, step, type Input } from '@/umbrella/engine'
import type { LevelDef, WindDef } from '@/umbrella/levels'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'
import { GUST_RAMP, GUST_WARN, gustLevel, gustWarn } from '@/umbrella/windGust'

const DT = 1 / 60
const NONE: Input = { left: false, right: false, toggle: false }

describe('the gust cycle', () => {
  const g = { blow: 2, calm: 3 }
  it('blows for `blow` seconds, ramped at both ends, then is calm for `calm`, over and over', () => {
    expect(gustLevel(g, 0)).toBe(0)
    expect(gustLevel(g, GUST_RAMP / 2)).toBeCloseTo(0.5)
    expect(gustLevel(g, 1)).toBe(1)
    expect(gustLevel(g, 2 - GUST_RAMP / 2)).toBeCloseTo(0.5)
    expect(gustLevel(g, 3)).toBe(0)
    expect(gustLevel(g, 4.99)).toBe(0)
    expect(gustLevel(g, 6)).toBe(1) // the next cycle
  })
  it('warns only in the last GUST_WARN seconds of a calm, rising to 1 as the gust comes', () => {
    expect(gustWarn(g, 3)).toBe(0)
    expect(gustWarn(g, 5 - GUST_WARN - 0.01)).toBe(0)
    expect(gustWarn(g, 5 - GUST_WARN / 2)).toBeCloseTo(0.5)
    expect(gustWarn(g, 1)).toBe(0) // blowing: no warning
  })
  it('a start delay holds the first gust back, and warns before it too', () => {
    const late = { blow: 1, calm: 1, delay: 4 }
    expect(gustLevel(late, 1)).toBe(0)
    expect(gustWarn(late, 4 - GUST_WARN / 2)).toBeCloseTo(0.5)
    expect(gustLevel(late, 4.5)).toBe(1)
  })
  it('no calm means it always blows; no blow means it never does', () => {
    expect(gustLevel({ blow: 1, calm: 0 }, 7.3)).toBe(1)
    expect(gustLevel({ blow: 0, calm: 2 }, 0.5)).toBe(0)
  })
})

describe('gusts in play', () => {
  const updraft: WindDef = { x: 0, y: 0, w: 600, h: 1400, dir: 'up', speed: 400, gust: { blow: 1.5, calm: 1.5 } }
  const level = (winds: WindDef[]): LevelDef => ({ id: 0, world: { w: 2000, h: 1400 }, spawn: { x: 100, y: 1300 }, platforms: [], winds, hazards: [] })
  it('a current blows only in its gusts (and a switched speed is gusted too)', () => {
    const w = createWorld(level([updraft]), { w: T.playerWidth, h: T.playerHeight })
    w.time = 0.8
    expect(liveWind(w, updraft).speed).toBe(400)
    expect(liveWinds(w)).toHaveLength(1)
    w.time = 2.2
    expect(liveWind(w, updraft).speed).toBe(0)
    expect(liveWinds(w)).toHaveLength(0)
  })
  it('an open umbrella in a gusting updraft rises in the gust and floats down in the calm', () => {
    const w = createWorld(level([updraft]), { w: T.playerWidth, h: T.playerHeight })
    Object.assign(w.player, { x: 300, y: 900, vx: 0, vy: 0, open: true, grounded: false, standing: -1, autoShow: -1 })
    const y0 = w.player.y
    for (let i = 0; i < 1.4 / DT; i++) step(w, NONE, DT, T)
    expect(w.player.y).toBeLessThan(y0 - 100)
    // Into the calm: once the gust has died away he floats down again.
    for (let i = 0; i < 0.9 / DT; i++) step(w, NONE, DT, T)
    expect(w.player.vy).toBeGreaterThan(0)
  })
  it('the importer keeps good gusts and refuses bad ones', () => {
    const base = { id: 0, world: { w: 1280, h: 720 }, spawn: { x: 10, y: 10 }, platforms: [], hazards: [] }
    const wind = (gust: unknown) => ({ ...base, winds: [{ x: 0, y: 0, w: 100, h: 100, dir: 'up', speed: 200, gust }] })
    expect(parseLevel(wind({ blow: 2, calm: 3, delay: 1 }))?.winds[0]?.gust).toEqual({ blow: 2, calm: 3, delay: 1 })
    expect(parseLevel(wind({ blow: 0, calm: 3 }))).toBeNull()
    expect(parseLevel(wind({ blow: 2, calm: -1 }))).toBeNull()
    expect(parseLevel(wind({ blow: 2, calm: 3, delay: 'soon' }))).toBeNull()
    expect(parseLevel(wind('yes'))).toBeNull()
  })
})
