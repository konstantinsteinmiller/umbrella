// Ladders, stepping up / down small ledges, stomps, the broken umbrella's landing, and countdown doors rushed past.
import { describe, expect, it } from 'vitest'
import { channelRushed, createWorld, doorRushLeft, hudTimer, step, DOOR_RUSH_CLOSE, type GameEvent, type Input, type World } from '@/umbrella/engine'
import { doorCountdownLeft } from '@/umbrella/countdownAudio'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'
import type { LevelDef } from '@/umbrella/levels'
import { parseLevel } from '@/umbrella/customLevels'

const DT = 1 / 120
const NONE: Input = { left: false, right: false, toggle: false }
const lvl = (over: Partial<LevelDef>): LevelDef => ({ id: 9500, world: { w: 2560, h: 1440 }, spawn: { x: 300, y: 600 }, platforms: [], winds: [], ...over }) as LevelDef
const run = (w: World, input: Input, seconds: number, until?: (w: World) => boolean): GameEvent[] => {
  const out: GameEvent[] = []
  for (let i = 0; i < Math.round(seconds / DT) && w.phase === 'play'; i++) {
    out.push(...step(w, input, DT, T))
    if (until?.(w)) break
  }
  return out
}
const feet = (w: World) => w.player.y + w.player.h

describe('ladders', () => {
  // Ground at 600, a ladder from 300 down to the ground, beside a ledge at 300.
  const ladderLevel = () => lvl({
    platforms: [{ x: 0, y: 600, w: 2000, h: 40 }, { x: 444, y: 300, w: 300, h: 20 }],
    ladders: [{ x: 400, y: 300, w: 44, h: 300 }]
  })

  it('Up at its foot climbs it, slower than Down slides down', () => {
    const w = createWorld(ladderLevel(), undefined, -1, { at: { x: 422, y: 600 } })
    run(w, NONE, 0.1)
    expect(w.player.grounded).toBe(true)
    const e = run(w, { ...NONE, up: true }, 0.5)
    expect(e).toContain('grab')
    expect(w.player.climb).toBe(0)
    const climbed = 600 - feet(w)
    expect(climbed).toBeGreaterThan(T.climbUpSpeed * 0.5 * 0.8)
    expect(climbed).toBeLessThan(T.climbUpSpeed * 0.5 * 1.1)
    // Hanging still: no gravity on a ladder.
    const y = w.player.y
    run(w, NONE, 0.5)
    expect(w.player.y).toBeCloseTo(y, 5)
    // Down slides, much faster than the climb.
    const y2 = w.player.y
    run(w, { ...NONE, down: true }, 0.05)
    expect((w.player.y - y2) / 0.05).toBeGreaterThan(T.climbUpSpeed * 2)
    expect(T.climbDownSpeed).toBeGreaterThan(T.climbUpSpeed * 2)
    // He reaches the ground and simply stands there (no splat, no bounce).
    const e2 = run(w, { ...NONE, down: true }, 2, (x) => x.player.grounded)
    expect(e2).not.toContain('splat')
    expect(e2).not.toContain('bounce')
    expect(w.player.grounded).toBe(true)
    expect(w.player.climb).toBeUndefined()
  })

  it('climbed to the top he stands on it, and walks off onto the ledge beside it', () => {
    const w = createWorld(ladderLevel(), undefined, -1, { at: { x: 422, y: 600 } })
    run(w, { ...NONE, up: true }, 4, (x) => x.player.grounded && feet(x) < 400)
    expect(w.player.grounded).toBe(true)
    expect(feet(w)).toBeCloseTo(300, 3)
    expect(w.player.climb).toBeUndefined()
    // Holding Up on the top does nothing more.
    run(w, { ...NONE, up: true }, 0.5)
    expect(feet(w)).toBeCloseTo(300, 3)
    run(w, { ...NONE, right: true }, 0.6)
    expect(w.player.grounded).toBe(true)
    expect(feet(w)).toBeCloseTo(300, 3)
    expect(w.player.x).toBeGreaterThan(450)
  })

  it('the top is a ledge to land on from above; Down there climbs back down into it', () => {
    const w = createWorld(lvl({ platforms: [{ x: 0, y: 600, w: 2000, h: 40 }], ladders: [{ x: 400, y: 300, w: 44, h: 300 }] }), undefined, -1, { at: { x: 422, y: 200 } })
    run(w, NONE, 2, (x) => x.player.grounded)
    expect(feet(w)).toBeCloseTo(300, 3)
    const e = run(w, { ...NONE, down: true }, 0.2)
    expect(e).toContain('grab')
    expect(feet(w)).toBeGreaterThan(320)
  })

  it('he passes through a ladder, and grabs it in mid-air (the umbrella shuts)', () => {
    // Walking past: nothing stops him.
    const w = createWorld(ladderLevel(), undefined, -1, { at: { x: 300, y: 600 } })
    run(w, { ...NONE, right: true }, 1)
    expect(w.player.x).toBeGreaterThan(500)
    // Floating down beside the rungs with the umbrella open, Up grabs it.
    const a = createWorld(lvl({ platforms: [{ x: 0, y: 1400, w: 2000, h: 40 }], ladders: [{ x: 400, y: 300, w: 44, h: 600 }] }), undefined, -1, { at: { x: 422, y: 450 } })
    a.player.open = true
    run(a, NONE, 0.4)
    expect(a.player.grounded).toBe(false)
    const e = run(a, { ...NONE, up: true }, 0.1)
    expect(e).toContain('grab')
    expect(a.player.open).toBe(false)
    expect(a.player.climb).toBe(0)
  })

  it('stepping off its side lets go (the umbrella opens by itself); the umbrella key lets go too', () => {
    const w = createWorld(lvl({ platforms: [{ x: 0, y: 1400, w: 2000, h: 40 }], ladders: [{ x: 400, y: 300, w: 44, h: 600 }] }), undefined, -1, { at: { x: 422, y: 600 } })
    run(w, { ...NONE, up: true }, 0.1)
    expect(w.player.climb).toBe(0)
    const e = run(w, { ...NONE, right: true }, 1.5, (x) => x.player.climb === undefined)
    expect(e).toContain('let-go')
    run(w, NONE, 0.2)
    expect(w.player.open).toBe(true)

    const b = createWorld(lvl({ platforms: [{ x: 0, y: 1400, w: 2000, h: 40 }], ladders: [{ x: 400, y: 300, w: 44, h: 600 }] }), undefined, -1, { at: { x: 422, y: 600 } })
    run(b, { ...NONE, up: true }, 0.1)
    // Up still held: he does not grab again at once.
    const e2 = run(b, { ...NONE, up: true, toggle: true }, DT)
    expect(e2).toContain('let-go')
    expect(b.player.open).toBe(true)
    run(b, { ...NONE, up: true }, 0.2)
    expect(b.player.climb).toBeUndefined()
  })

  it('survives a shared level: ladders are kept by the level parser', () => {
    const parsed = parseLevel(ladderLevel())
    expect(parsed?.ladders).toEqual([{ x: 400, y: 300, w: 44, h: 300 }])
  })
})

describe('steps', () => {
  it('walking into a ledge a few px higher steps him up onto it (he never stops)', () => {
    const w = createWorld(lvl({ platforms: [{ x: 0, y: 600, w: 500, h: 40 }, { x: 500, y: 590, w: 600, h: 50 }] }), undefined, -1, { at: { x: 300, y: 600 } })
    const e = run(w, { ...NONE, right: true }, 1.2)
    expect(w.player.x).toBeGreaterThan(560)
    expect(w.player.grounded).toBe(true)
    expect(feet(w)).toBeCloseTo(590, 3)
    expect(e).not.toContain('open')
  })

  it('a ledge higher than the step is still a wall', () => {
    const w = createWorld(lvl({ platforms: [{ x: 0, y: 600, w: 500, h: 40 }, { x: 500, y: 560, w: 600, h: 80 }] }), undefined, -1, { at: { x: 300, y: 600 } })
    run(w, { ...NONE, right: true }, 1.2)
    expect(w.player.x + w.player.w).toBeLessThanOrEqual(500.01)
  })

  it('walking off onto a ledge a few px lower steps him down without opening the umbrella', () => {
    const w = createWorld(lvl({ platforms: [{ x: 0, y: 600, w: 500, h: 40 }, { x: 500, y: 610, w: 600, h: 40 }] }), undefined, -1, { at: { x: 300, y: 600 } })
    const e = run(w, { ...NONE, right: true }, 1.2)
    expect(w.player.x).toBeGreaterThan(560)
    expect(feet(w)).toBeCloseTo(610, 3)
    expect(e).not.toContain('open')
    expect(w.player.open).toBe(false)
  })
})

describe('stomps', () => {
  const stompLevel = (h: Partial<NonNullable<LevelDef['hazards']>[number]> = {}) => lvl({
    spawn: { x: 400, y: 300 },
    noAutoOpen: true,
    platforms: [{ x: 0, y: 900, w: 2000, h: 40 }],
    hazards: [{ kind: 'pillar', x: 380, y: 700, w: 40, h: 200, ...h }]
  })

  it('landing on a deadly Walldorf defeats it and bounces him off', () => {
    const w = createWorld(stompLevel())
    const e = run(w, NONE, 2, (x) => x.hazards[0]!.defeatedAt !== undefined)
    expect(e).toContain('stomp-defeat')
    expect(e).not.toContain('hit')
    expect(w.phase).toBe('play')
    expect(w.player.vy).toBeLessThan(0)
    // Defeated, it never hurts him again.
    run(w, NONE, 2)
    expect(w.phase).toBe('play')
  })

  it('Stomps to defeat: it withstands that many stomps', () => {
    const w = createWorld(stompLevel({ stomps: 3 }))
    const e = run(w, NONE, 6, (x) => x.hazards[0]!.defeatedAt !== undefined)
    expect(e.filter((x) => x === 'stomp')).toHaveLength(2)
    expect(e.filter((x) => x === 'stomp-defeat')).toHaveLength(1)
    expect(w.phase).toBe('play')
  })

  it('a spiked one kills, a plated one throws him off unharmed and takes no harm', () => {
    const spiked = createWorld(stompLevel({ armor: 'spiked' }))
    expect(run(spiked, NONE, 2)).toContain('hit')
    expect(spiked.phase).toBe('splat')

    const plated = createWorld(stompLevel({ armor: 'plated' }))
    const e = run(plated, NONE, 1, (x) => x.player.vy < 0)
    expect(e).toContain('stomp-plated')
    expect(plated.hazards[0]!.defeatedAt).toBeUndefined()
    expect(plated.phase).toBe('play')
  })

  it('touching it from the side is deadly as ever; mines cannot be stomped', () => {
    const side = createWorld(lvl({ platforms: [{ x: 0, y: 900, w: 2000, h: 40 }], spawn: { x: 300, y: 900 }, hazards: [{ kind: 'pillar', x: 400, y: 800, w: 40, h: 100 }] }))
    expect(run(side, { ...NONE, right: true }, 2)).toContain('hit')
    const mine = createWorld(lvl({ spawn: { x: 400, y: 300 }, noAutoOpen: true, platforms: [{ x: 0, y: 900, w: 2000, h: 40 }], hazards: [{ kind: 'mine', x: 374, y: 700, w: 52, h: 52 }] }))
    const e = run(mine, NONE, 2)
    expect(e).toContain('hit')
    expect(e).not.toContain('stomp-defeat')
  })
})

describe('the broken umbrella', () => {
  it('never takes the fall bounce: a broken-umbrella landing short of the splat is just a landing', () => {
    const floorY = 3900
    const v = T.terminalVelocity * T.breakFraction + 20
    const w = createWorld(lvl({ world: { w: 1280, h: 4000 }, noAutoOpen: true, spawn: { x: 300, y: floorY - (v * v) / (2 * T.gravity) - 2 }, platforms: [{ x: 0, y: floorY, w: 1280, h: 40 }] }))
    // Fall until fast enough to break, then press the umbrella.
    run(w, NONE, 5, (x) => x.player.vy >= T.terminalVelocity * T.breakFraction)
    const e = [...step(w, { ...NONE, toggle: true }, DT, T)]
    expect(e).toContain('break')
    e.push(...run(w, NONE, 2, (x) => x.player.grounded))
    expect(e).not.toContain('bounce')
  })
})

describe('a countdown door rushed past', () => {
  // A button at 200 starts an 8 s countdown on channel 0; the door stands at x 600.
  const doorLevel = () => lvl({
    spawn: { x: 150, y: 600 },
    platforms: [{ x: 0, y: 600, w: 2000, h: 40 }, { x: 600, y: 400, w: 30, h: 200, channel: 0, closing: true, door: true }],
    buttons: [{ x: 200, y: 590, w: 40, h: 10, channel: 0, duration: 8, cutscene: { off: true } }]
  })

  it('closes quickly once he is through, and its countdown is no longer heard or shown', () => {
    const w = createWorld(doorLevel())
    run(w, { ...NONE, right: true }, 0.5)
    expect(doorCountdownLeft(w)).not.toBeNull()
    expect(w.platforms[1]!.h).toBeLessThan(100)
    const e = run(w, { ...NONE, right: true }, 3, (x) => x.player.x > 640)
    e.push(...run(w, { ...NONE, right: true }, 0.1))
    expect(e).toContain('door-rush')
    expect(channelRushed(w, 0)).toBe(true)
    expect(doorCountdownLeft(w)).toBeNull()
    expect(doorRushLeft(w)).not.toBeNull()
    run(w, NONE, DOOR_RUSH_CLOSE + 0.05)
    expect(w.platforms[1]!.h).toBeCloseTo(200, 3)
    expect(doorRushLeft(w)).toBeNull()
    // The countdown still runs out on its own time; nothing is left of the rush after it.
    run(w, NONE, 8)
    expect(w.doorRush?.[1]).toBeUndefined()
    expect(hudTimer(w)).toBeNull()
  })

  it('a door he has not got through counts down as before', () => {
    const w = createWorld(doorLevel())
    run(w, { ...NONE, right: true }, 0.4)
    run(w, NONE, 1)
    expect(channelRushed(w, 0)).toBe(false)
    expect(doorCountdownLeft(w)).toBeGreaterThan(6)
  })
})

describe('the countdown sound of a door rushed past', () => {
  it('stops the tick at once and slams once, as the early close shuts it', async () => {
    const { createCountdownAudio, DOOR_CLOSE_HIT } = await import('@/umbrella/countdownAudio')
    const calls: { kind: string; offset: number; stopped: boolean }[] = []
    const audio = createCountdownAudio((kind, offset) => {
      const c = { kind, offset, stopped: false }
      calls.push(c)
      return { stop: () => { c.stopped = true } }
    })
    audio.update(5, true)
    expect(audio.playing).toBe('tick')
    // Rushed past: the countdown is gone for the ear, the door shuts in DOOR_RUSH_CLOSE.
    audio.update(null, true, DOOR_RUSH_CLOSE)
    expect(audio.playing).toBeNull()
    expect(calls.find((c) => c.kind === 'tick')!.stopped).toBe(true)
    expect(calls.filter((c) => c.kind === 'close')).toHaveLength(0)
    audio.update(null, true, DOOR_CLOSE_HIT - 0.01)
    audio.update(null, true, 0.01)
    audio.update(null, true, null)
    const slams = calls.filter((c) => c.kind === 'close')
    expect(slams).toHaveLength(1)
    expect(slams[0]!.offset).toBeCloseTo(0.01, 5)
  })
})

describe('warps from a ladder', () => {
  // A ladder from 100 down to the ground at 600; a gate across its middle (x 380–480, y 300–400).
  const warpLevel = (gate: Partial<NonNullable<LevelDef['gates']>[number]>) => lvl({
    platforms: [{ x: 0, y: 600, w: 2000, h: 40 }],
    ladders: [{ x: 400, y: 100, w: 44, h: 500 }],
    gates: [{ x: 380, y: 300, w: 100, h: 100, to: 1, ...gate }, { x: 1500, y: 500, w: 80, h: 80, to: 1, instant: true }]
  })
  const climbInto = (w: World) => run(w, { ...NONE, up: true }, 4, (x) => x.gate >= 0)

  it('climbing into a Player Warp fires it', () => {
    const w = createWorld(warpLevel({ instant: true, link: 1 }), undefined, -1, { at: { x: 422, y: 600 } })
    const e = climbInto(w)
    expect(w.player.climb).toBeDefined()
    expect(e).toContain('gate')
    expect(w.gate).toBe(0)
  })

  it('climbing into a Bonus Room pipe fires it, though the umbrella is shut on the ladder', () => {
    const w = createWorld(warpLevel({}), undefined, -1, { at: { x: 422, y: 600 } })
    const e = climbInto(w)
    expect(w.player.open).toBe(false)
    expect(e).toContain('gate')
    expect(w.gate).toBe(0)
  })

  it('sliding down into a Bonus Room pipe fires it too', () => {
    const w = createWorld(warpLevel({}), undefined, -1, { at: { x: 422, y: 600 } })
    // Up past the pipe, out of it (the warp fires on entering); clear it, then slide back down into it.
    run(w, { ...NONE, up: true }, 4, (x) => x.gate >= 0)
    w.gate = -1
    run(w, { ...NONE, up: true }, 4, (x) => x.player.y + x.player.h < 280)
    expect(w.gateInside[0]).toBe(false)
    const e = run(w, { ...NONE, down: true }, 2, (x) => x.gate >= 0)
    expect(e).toContain('gate')
  })
})
