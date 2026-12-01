import { describe, expect, it } from 'vitest'
import { createWorld, step, embedDepth, type World } from '@/umbrella/engine'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'
import { LEVELS, type LevelDef } from '@/umbrella/levels'
import { turnedCorners } from '@/umbrella/turnedBox'

const IDLE = { left: false, right: false, toggle: false }
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, IDLE, 1 / 120, T) }
const lvl = (over: Partial<LevelDef>): LevelDef => ({ id: 9100, world: { w: 1280, h: 720 }, spawn: { x: 300, y: 500 }, platforms: [], winds: [], ...over }) as LevelDef

describe('a countdown door that is turned', () => {
  const door = (angle: number) => lvl({
    platforms: [{ x: 100, y: 300, w: 40, h: 250, channel: 5, closing: true, door: true, angle }, { x: 0, y: 600, w: 600, h: 40 }],
    buttons: [{ x: 300, y: 586, w: 60, h: 14, channel: 5, duration: 4 }]
  })
  // The door's top edge: the middle of the side the box has on top before it turns.
  const top = (w: World) => {
    const c = turnedCorners({ ...w.platforms[0]!, h: w.platforms[0]!.h })
    return { x: (c[0]!.x + c[1]!.x) / 2, y: (c[0]!.y + c[1]!.y) / 2 }
  }

  for (const angle of [0, 90, -90, 45, 180]) {
    it(`keeps its top edge where it is while it opens and lowers (angle ${angle})`, () => {
      const w = createWorld(door(angle))
      const before = top(w)
      run(w, 5)
      for (const ticks of [0, 100, 240, 200]) {
        if (ticks) w.channels[5] = w.time + 3 // switched on, counting down
        w.channelSpan[5] = 3
        run(w, ticks)
        const now = top(w)
        expect(now.x).toBeCloseTo(before.x, 4)
        expect(now.y).toBeCloseTo(before.y, 4)
      }
      expect(w.platforms[0]!.h).toBeLessThan(250)
    })
  }

  it('the bug: nothing moves by itself while the door stays shut', () => {
    const w = createWorld(door(90))
    const { x, y } = w.platforms[0]!
    run(w, 600)
    expect(w.platforms[0]!.x).toBe(x)
    expect(w.platforms[0]!.y).toBe(y)
  })
})

describe('crushing between platforms', () => {
  const squeeze = () => lvl({
    spawn: { x: 400, y: 600 },
    platforms: [
      { x: 200, y: 600, w: 400, h: 40 },
      { x: 250, y: 300, w: 300, h: 40, motion: { kind: 'line', a: { x: 400, y: 320 }, b: { x: 400, y: 575 }, period: 8 } }
    ]
  })

  it('a platform coming down on a player standing on the floor kills him', () => {
    const w = createWorld(squeeze())
    let phase = w.phase
    for (let i = 0; i < 120 * 8 && w.phase === 'play'; i++) { step(w, IDLE, 1 / 120, T); phase = w.phase }
    expect(phase).toBe('splat')
  })

  it('standing against a ledge or on the floor never counts', () => {
    const w = createWorld(lvl({ platforms: [{ x: 200, y: 600, w: 400, h: 40 }, { x: 430, y: 520, w: 100, h: 80 }], spawn: { x: 400, y: 560 } }))
    run(w, 600)
    expect(w.phase).toBe('play')
  })

  it('measures how deep one box sits in another', () => {
    expect(embedDepth({ x: 0, y: 0, w: 10, h: 10 }, { x: 8, y: 0, w: 10, h: 10 }, false)).toBe(2)
    expect(embedDepth({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }, false)).toBe(0)
  })

  it('no campaign level crushes the player at its start', () => {
    for (const level of LEVELS) {
      const w = createWorld(level)
      run(w, 3)
      expect(w.phase, `level ${level.id}`).toBe('play')
    }
  })
})

describe('room triggers (gates with instant)', () => {
  const rooms = (instant: boolean) => lvl({
    spawn: { x: 100, y: 600 },
    platforms: [{ x: 0, y: 600, w: 800, h: 40 }],
    gates: [{ x: 60, y: 520, w: 80, h: 80, to: 1, link: 1, instant }, { x: 600, y: 520, w: 80, h: 80, to: 1, instant }]
  })

  it('touching one raises the gate event without opening the umbrella', () => {
    const w = createWorld(rooms(true))
    const events = Array.from({ length: 30 }, () => step(w, IDLE, 1 / 120, T)).flat()
    expect(events).toContain('gate')
    expect(w.gate).toBe(0)
  })

  it('an ordinary gate still needs the umbrella open', () => {
    const w = createWorld(rooms(false))
    const events = Array.from({ length: 30 }, () => step(w, IDLE, 1 / 120, T)).flat()
    expect(events).not.toContain('gate')
  })

  it('the arrival gate (no link) never fires', () => {
    const w = createWorld(rooms(true))
    w.player.x = 620
    w.player.y = 560
    const events = Array.from({ length: 30 }, () => step(w, IDLE, 1 / 120, T)).flat()
    expect(events).not.toContain('gate')
  })
})

describe('the arrival of a room trigger', () => {
  it('keeps arriveOpen through level validation', async () => {
    const { parseLevel } = await import('@/umbrella/customLevels')
    const l = parseLevel({ id: 9200, world: { w: 1280, h: 720 }, spawn: { x: 100, y: 600 }, platforms: [{ x: 0, y: 600, w: 800, h: 40, finish: true }], winds: [], gates: [{ x: 60, y: 520, w: 80, h: 80, to: 1, link: 1, instant: true, arriveOpen: true }, { x: 600, y: 520, w: 80, h: 80, to: 1, instant: true }] })
    expect(l?.gates?.[0]?.arriveOpen).toBe(true)
  })
})
