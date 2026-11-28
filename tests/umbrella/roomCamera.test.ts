import { describe, expect, it } from 'vitest'
import { createWorld } from '@/umbrella/engine'
import { cameraFor, hasRooms, roomSliding, roomCameraAt, roomIndex, ROOM_ADVANCE, ROOM_HYSTERESIS, ROOM_SLIDE } from '@/umbrella/renderer'
import { LEVELS, type LevelDef } from '@/umbrella/levels'

const base = LEVELS[0]!
const rooms = (over: Partial<LevelDef> = {}): LevelDef => ({
  ...base, world: { w: 2560, h: 1440 }, view: { w: 1280, h: 720 }, screenTransitions: true, spawn: { x: 160, y: 400 }, ...over
})
const put = (w: ReturnType<typeof createWorld>, x: number, y: number) => { w.player.x = x - w.player.w / 2; w.player.y = y - w.player.h / 2 }
const settle = (w: ReturnType<typeof createWorld>) => { for (let i = 0; i < 60; i++) roomCameraAt(w, 0.05) }

describe('room camera (Screen transitions on a level bigger than one screen)', () => {
  it('only a Screen transitions level with a view smaller than its world plays as rooms', () => {
    expect(hasRooms(rooms())).toBe(true)
    expect(hasRooms(rooms({ screenTransitions: false }))).toBe(false)
    expect(hasRooms(rooms({ screenTransitions: false, fixedScreen: true }))).toBe(false) // Fixed Screen alone keeps showing the whole level
    expect(hasRooms(rooms({ view: undefined }))).toBe(false)
    expect(hasRooms(rooms({ world: { w: 1280, h: 720 } }))).toBe(false)
  })

  it('holds still on the room while the player walks around inside it', () => {
    const w = createWorld(rooms())
    const first = { ...roomCameraAt(w, 0) }
    expect(first).toEqual({ x: 0, y: 0 })
    for (const x of [100, 500, 900, 1280 - ROOM_ADVANCE - 20, 1280 - ROOM_ADVANCE + ROOM_HYSTERESIS - 1]) {
      put(w, x, 400)
      settle(w)
      expect(roomCameraAt(w, 0)).toEqual(first)
    }
  })

  it('slides to the next room only when the player is about to cross into it', () => {
    const w = createWorld(rooms())
    roomCameraAt(w, 0)
    put(w, 1280 - ROOM_ADVANCE + ROOM_HYSTERESIS + 2, 400)
    roomCameraAt(w, 0.05)
    const mid = roomCameraAt(w, 0.05)
    expect(mid.x).toBeGreaterThan(0)
    expect(mid.x).toBeLessThan(1280)
    for (let t = 0; t < ROOM_SLIDE + 0.2; t += 0.05) roomCameraAt(w, 0.05)
    expect(roomCameraAt(w, 0)).toEqual({ x: 1280, y: 0 })
  })

  it('holds the game still for exactly the length of a slide', () => {
    const w = createWorld(rooms())
    roomCameraAt(w, 0)
    expect(roomSliding(w)).toBe(false)
    put(w, 1280 - ROOM_ADVANCE + ROOM_HYSTERESIS + 2, 400)
    roomCameraAt(w, 0.05)
    expect(roomSliding(w)).toBe(true)
    for (let t = 0; t < ROOM_SLIDE + 0.1; t += 0.05) roomCameraAt(w, 0.05)
    expect(roomSliding(w)).toBe(false)
    expect(roomSliding(createWorld(rooms({ screenTransitions: false })))).toBe(false)
  })

  it('moves down and back up the same way', () => {
    const w = createWorld(rooms())
    roomCameraAt(w, 0)
    put(w, 400, 720 - ROOM_ADVANCE + ROOM_HYSTERESIS + 4)
    settle(w)
    expect(roomCameraAt(w, 0)).toEqual({ x: 0, y: 720 })
    put(w, 400, 300)
    settle(w)
    expect(roomCameraAt(w, 0)).toEqual({ x: 0, y: 0 })
  })

  it('does not flicker between rooms for a player standing on the line', () => {
    const line = 1280 - ROOM_ADVANCE
    expect(roomIndex(line, 0, 1280, 2)).toBe(0)
    expect(roomIndex(line, 1, 1280, 2)).toBe(1)
    expect(roomIndex(line + ROOM_HYSTERESIS + 1, 0, 1280, 2)).toBe(1)
    expect(roomIndex(line - ROOM_HYSTERESIS - 1, 1, 1280, 2)).toBe(0)
    expect(roomIndex(1e6, 0, 1280, 2)).toBe(1)
  })

  it('keeps the last room inside the world when it is not a whole screen wide', () => {
    const w = createWorld(rooms({ world: { w: 2780, h: 720 } }))
    put(w, 2700, 400)
    settle(w)
    expect(roomCameraAt(w, 0).x).toBe(2780 - 1280)
  })

  it('fits one room into the canvas, centred, on any screen', () => {
    const w = createWorld(rooms())
    const cam = cameraFor(w, 1920, 1080, 0)
    expect(cam.s).toBeCloseTo(1.5)
    expect(cam.ox).toBeCloseTo(0)
    const wide = cameraFor(w, 2560, 1080, 0)
    expect(wide.s).toBeCloseTo(1.5)
    expect(wide.ox).toBeCloseTo((2560 - 1280 * 1.5) / 2)
  })
})
