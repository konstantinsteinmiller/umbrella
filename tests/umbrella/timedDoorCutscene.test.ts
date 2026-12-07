// The Timed Door cutscene (umbrella/doorCutscene.ts) and the countdown heard, not seen (umbrella/countdownAudio.ts).
import { describe, expect, it } from 'vitest'
import { createWorld, step, type World } from '@/umbrella/engine'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'
import { DOOR_CUTSCENE_DEFAULTS, type LevelDef } from '@/umbrella/levels'
import {
  beginDoorShow, CUT_FLASH, cutsceneTimes, doorShot, doorShutAt, moveTime, openStart, showDone, showLength, shutDoors, type DoorShow
} from '@/umbrella/doorCutscene'
import { countdownOffset, countdownSound, createCountdownAudio, doorCountdownLeft, DOOR_CLOSE_HIT, RUNNING_OUT_AT } from '@/umbrella/countdownAudio'
import { cameraCentre, cameraScreen, shotCentre } from '@/umbrella/renderer'

const DT = 1 / 120
const IDLE = { left: false, right: false, toggle: false }

/** Two screens wide: the button in the first, the door near (same screen) or far (the second screen's far end). */
const level = (doorX: number, over: Partial<LevelDef> = {}): LevelDef => ({
  id: 9300,
  world: { w: 2560, h: 720 },
  view: { w: 1280, h: 720 },
  spawn: { x: 200, y: 600 },
  platforms: [{ x: 0, y: 600, w: 2560, h: 40 }, { x: doorX, y: 400, w: 40, h: 200, channel: 2, closing: true, door: true }],
  winds: [],
  buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 2, duration: 8 }],
  ...over
}) as LevelDef

/** Walks right until the button is pressed; returns the countdown starts of that tick. */
const pressButton = (w: World) => {
  for (let i = 0; i < 600; i++) {
    step(w, { left: false, right: true, toggle: false }, DT, T)
    if (w.started?.length) return w.started
  }
  throw new Error('never pressed')
}
const begin = (w: World, start: NonNullable<World['started']>[number]) =>
  beginDoorShow(w, start, { centre: cameraCentre(w), screen: cameraScreen(w) }, (b) => shotCentre(w, b))

describe('the engine reports every countdown that starts', () => {
  it('a timed button: its channel and its index, on the tick it is pressed (and only then)', () => {
    const w = createWorld(level(600))
    expect(pressButton(w)).toEqual([{ channel: 2, button: 0 }])
    step(w, IDLE, DT, T)
    expect(w.started).toBeUndefined()
  })

  it('a timer started by a button, and a held (step-off) timer when it opens', () => {
    const w = createWorld(level(600, {
      buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 1 }],
      timers: [{ x: 1000, y: 100, w: 80, h: 80, channel: 2, duration: 6, trigger: 1 }]
    }))
    expect(pressButton(w)).toEqual([{ channel: 2, timer: 0 }])
    const held = createWorld(level(600, {
      buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 1 }],
      timers: [{ x: 1000, y: 100, w: 80, h: 80, channel: 2, duration: 6, trigger: 1, onRelease: true }]
    }))
    expect(pressButton(held)).toEqual(expect.arrayContaining([{ channel: 2, timer: 0 }]))
  })

  it('a toggle button starts no countdown', () => {
    const w = createWorld(level(600, { buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 2 }] }))
    for (let i = 0; i < 300; i++) { step(w, { left: false, right: true, toggle: false }, DT, T); expect(w.started).toBeUndefined() }
  })
})

describe('the cutscene', () => {
  it('pans to a door on the same screen, holds, comes back; the door opens inside the hold', () => {
    const w = createWorld(level(1100))
    const s = begin(w, pressButton(w)[0]!)!
    expect(s).not.toBeNull()
    expect(s.cut).toBe(false)
    expect(s.target).not.toBeNull()
    expect([s.pan, s.hold, s.open]).toEqual([DOOR_CUTSCENE_DEFAULTS.pan, DOOR_CUTSCENE_DEFAULTS.hold, DOOR_CUTSCENE_DEFAULTS.open])
    expect(DOOR_CUTSCENE_DEFAULTS.hold).toBe(1.5) // the designer's starting value
    const at = (t: number) => ({ ...s, t })
    expect(doorShot(at(0)).mix).toBe(0)
    expect(doorShot(at(s.pan / 2)).mix).toBeGreaterThan(0)
    expect(doorShot(at(s.pan / 2)).mix).toBeLessThan(1)
    expect(doorShot(at(s.pan + s.hold / 2)).mix).toBe(1)
    expect(doorShot(at(showLength(s) - 1e-6)).mix).toBeLessThan(0.01)
    expect(doorShot(at(s.pan)).flash).toBe(0)
    // Shut until it starts to open, open before the camera leaves.
    expect(doorShutAt(at(openStart(s) - 0.01))).toBe(1)
    expect(doorShutAt(at(s.pan + s.hold))).toBe(0)
    expect(showLength(s)).toBeCloseTo(s.pan * 2 + s.hold)
    expect(showDone(at(showLength(s)))).toBe(true)
  })

  it('cuts behind a white flash when the door is a full screen away or more', () => {
    const w = createWorld(level(2500))
    const s = begin(w, pressButton(w)[0]!)!
    expect(s.cut).toBe(true)
    expect(moveTime(s)).toBeCloseTo(CUT_FLASH * 2)
    const at = (t: number) => doorShot({ ...s, t })
    expect(at(CUT_FLASH - 0.01).mix).toBe(0) // still on the player while the white builds
    expect(at(CUT_FLASH - 0.01).flash).toBeGreaterThan(0.9)
    expect(at(CUT_FLASH + 0.01).mix).toBe(1) // on the door once it is white
    expect(at(CUT_FLASH * 2).flash).toBeCloseTo(0)
    // And back the same way.
    const back = moveTime(s) + s.hold
    expect(at(back + CUT_FLASH - 0.01).mix).toBe(1)
    expect(at(back + CUT_FLASH + 0.01).mix).toBe(0)
  })

  it('takes its times from the inspector, and can be switched off', () => {
    expect(cutsceneTimes({ hold: 3, pan: 0.2 })).toEqual({ pan: 0.2, hold: 3, open: DOOR_CUTSCENE_DEFAULTS.open })
    expect(cutsceneTimes({ off: true })).toBeNull()
    const off = createWorld(level(1100, { buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 2, duration: 8, cutscene: { off: true } }] }))
    expect(begin(off, pressButton(off)[0]!)).toBeNull()
    const long = createWorld(level(1100, { buttons: [{ x: 250, y: 586, w: 60, h: 14, channel: 2, duration: 8, cutscene: { hold: 2.5 } }] }))
    expect(begin(long, pressButton(long)[0]!)!.hold).toBe(2.5)
  })

  it('plays only for a shut door: pressing again while it is open shows nothing', () => {
    const w = createWorld(level(1100))
    const st = pressButton(w)[0]!
    expect(shutDoors(w, 2)).toEqual([1])
    for (let i = 0; i < 10; i++) step(w, IDLE, DT, T)
    expect(shutDoors(w, 2)).toEqual([])
    expect(begin(w, st)).toBeNull()
  })

  it('the countdown starts after it: the frozen world keeps the full time', () => {
    const w = createWorld(level(1100))
    pressButton(w)
    const s = begin(w, w.started![0]!) as DoorShow
    // The scene holds the world still (no step) for the whole cutscene; then the door is open and the full time is left.
    while (!showDone(s)) s.t += DT
    expect(doorCountdownLeft(w)).toBeCloseTo(8, 5)
    step(w, IDLE, DT, T)
    expect(w.platforms[1]!.h).toBeLessThan(1) // open
    expect(doorCountdownLeft(w)).toBeCloseTo(8 - DT, 5)
  })
})

describe('the countdown is heard', () => {
  it('ticks until the 2 s mark, then the running-out sound, then nothing', () => {
    expect(RUNNING_OUT_AT).toBe(2)
    expect(countdownSound(null)).toBeNull()
    expect(countdownSound(7.3)).toBe('tick')
    expect(countdownSound(2.01)).toBe('tick')
    expect(countdownSound(2)).toBe('out')
    expect(countdownSound(0.4)).toBe('out')
    expect(countdownSound(0)).toBeNull()
  })

  it('lands the ticks on the whole seconds left, and ends the running-out file with the countdown', () => {
    expect(countdownOffset('tick', 20)).toBeCloseTo(0)
    expect(countdownOffset('tick', 19.7)).toBeCloseTo(0.3)
    expect(countdownOffset('out', 2)).toBeCloseTo(0)
    expect(countdownOffset('out', 0.5)).toBeCloseTo(1.5)
  })

  it('streams one sound at a time, switches at the mark, stops when frozen or over', () => {
    const log: string[] = []
    const audio = createCountdownAudio((kind, offset) => { log.push(`start ${kind} ${offset.toFixed(2)}`); return { stop: () => log.push(`stop ${kind}`) } })
    audio.update(8, true)
    audio.update(7.5, true)
    expect(audio.playing).toBe('tick')
    audio.update(1.9, true)
    expect(audio.playing).toBe('out')
    audio.update(1.5, false) // a pause, an ad, a cutscene
    expect(audio.playing).toBeNull()
    audio.update(1.5, true)
    audio.update(null, true) // the door shut
    expect(log).toEqual(['start tick 0.00', 'stop tick', 'start out 0.10', 'stop out', 'start out 0.50', 'stop out'])
  })

  it('a restarted countdown realigns the ticks', () => {
    const log: string[] = []
    const audio = createCountdownAudio((kind, offset) => { log.push(`${kind} ${offset.toFixed(2)}`); return { stop: () => {} } })
    audio.update(5.5, true)
    audio.update(10, true)
    expect(log).toEqual(['tick 0.50', 'tick 0.00'])
  })

  it('the door-close slam lands as the door shuts, once per countdown, and rings on after it', () => {
    const log: string[] = []
    const audio = createCountdownAudio((kind, offset) => { log.push(`start ${kind} ${offset.toFixed(2)}`); return { stop: () => log.push(`stop ${kind}`) } })
    for (let left = 3; left > 0; left -= 1 / 30) audio.update(left, true)
    audio.update(null, true) // shut
    audio.update(null, true)
    const close = log.filter((l) => l.startsWith('start close'))
    expect(close).toHaveLength(1)
    expect(+close[0]!.split(' ')[2]!).toBeLessThan(1 / 30 + 1e-9) // started within a frame of DOOR_CLOSE_HIT before the shut
    expect(log).not.toContain('stop close') // not cut when the countdown's own sound stops
    expect(DOOR_CLOSE_HIT).toBeCloseTo(0.2)
    // A frame step that jumps straight past the hit still slams, at the hit.
    const jump: string[] = []
    const b = createCountdownAudio((kind, offset) => { jump.push(`${kind} ${offset.toFixed(2)}`); return { stop: () => {} } })
    b.update(0.25, true)
    b.update(null, true)
    expect(jump).toContain(`close ${DOOR_CLOSE_HIT.toFixed(2)}`)
    // Pressed again before the shut: a new countdown, a new slam at its end; a paused game never slams.
    const again: string[] = []
    const c = createCountdownAudio((kind) => { again.push(kind); return { stop: () => {} } })
    c.update(0.1, true)
    c.update(5, true)
    c.update(0.1, false)
    c.update(0.05, true)
    expect(again.filter((k) => k === 'close')).toHaveLength(2)
  })

  it('only countdowns that hold a door open count', () => {
    const w = createWorld(level(1100, { platforms: [{ x: 0, y: 600, w: 2560, h: 40 }, { x: 1100, y: 400, w: 40, h: 200, channel: 3 }] }))
    pressButton(w)
    expect(doorCountdownLeft(w)).toBeNull()
  })
})
