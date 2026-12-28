import { describe, expect, it } from 'vitest'
import type { LevelDef } from '@/umbrella/levels'
import { countOutside, setScreenRowsFromTop, setWorldHeightFromTop, shiftLevel } from '@/umbrella/levelShift'

const H = 720
const make = (): LevelDef => ({
  id: 0, world: { w: 2560, h: 2 * H }, view: { w: 1280, h: H }, spawn: { x: 100, y: 1300 },
  platforms: [
    { x: 60, y: 1340, w: 200, h: 20 },
    { x: 400, y: 900, w: 200, h: 20, motion: { kind: 'line', a: { x: 400, y: 900 }, b: { x: 700, y: 600 }, period: 4 } }
  ],
  winds: [{ x: 300, y: 1000, w: 100, h: 300, dir: 'up', speed: 200 }],
  hazards: [],
  coins: [{ x: 500, y: 500, group: 1 } as never],
  medallion: { x: 900, y: 200, color: 'red' } as never,
  cameraWalls: [{ dir: 'h', col: 0, row: 1 }, { dir: 'v', col: 1, row: 0 }],
  ceiling: 40
})

describe('world height grows and shrinks at the top', () => {
  it('adding a screen row moves everything down one screen: start, elements, paths, medallion, camera bounds', () => {
    const L = make()
    const dy = setScreenRowsFromTop(L, 3, H)
    expect(dy).toBe(H)
    expect(L.world.h).toBe(3 * H)
    expect(L.spawn).toEqual({ x: 100, y: 1300 + H })
    expect(L.platforms[0]!.y).toBe(1340 + H)
    const m = L.platforms[1]!.motion as { a: { y: number }; b: { y: number } }
    expect([m.a.y, m.b.y]).toEqual([900 + H, 600 + H])
    expect(L.winds[0]!.y).toBe(1000 + H)
    expect(L.coins![0]!.y).toBe(500 + H)
    expect(L.medallion!.y).toBe(200 + H)
    expect(L.cameraWalls).toEqual([{ dir: 'h', col: 0, row: 2 }, { dir: 'v', col: 1, row: 1 }])
    // Measured from the world's top edge: the ceiling stays.
    expect(L.ceiling).toBe(40)
    // Distances from the floor are kept: the bottom of the world is where the layout was.
    expect(L.world.h - L.platforms[0]!.y).toBe(2 * H - 1340)
  })
  it('taking a row away removes the top one; what was up there is reported as outside', () => {
    const L = make()
    setScreenRowsFromTop(L, 1, H)
    expect(L.world.h).toBe(H)
    expect(L.platforms[0]!.y).toBe(1340 - H)
    expect(L.cameraWalls).toEqual([{ dir: 'h', col: 0, row: 0 }])
    // The medallion (y 200) and the coin (y 500) were in the top screen; the moving platform (y 900) was in the lower one.
    expect(countOutside(L)).toBe(2)
  })
  it('a height change that is not whole screens moves the contents but leaves camera bounds alone', () => {
    const L = make()
    setWorldHeightFromTop(L, 2 * H + 100, H)
    expect(L.platforms[0]!.y).toBe(1440)
    expect(L.cameraWalls).toEqual(make().cameraWalls)
  })
  it('the same height is a no-op, and a round trip restores the level exactly', () => {
    const L = make()
    expect(setScreenRowsFromTop(L, 2, H)).toBe(0)
    setScreenRowsFromTop(L, 4, H)
    setScreenRowsFromTop(L, 2, H)
    expect(L).toEqual(make())
  })
  it('shiftLevel moves sideways too', () => {
    const L = make()
    shiftLevel(L, 10, 0)
    expect(L.spawn.x).toBe(110)
    expect(L.platforms[0]!.x).toBe(70)
    expect(L.platforms[0]!.y).toBe(1340)
  })
  it('countOutside is 0 for a level that fits', () => {
    expect(countOutside(make())).toBe(0)
  })
})
