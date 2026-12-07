// Fall bounce (Kirby), Death Zones, and camera walls (room-based camera constraints).
import { describe, expect, it } from 'vitest'
import { createWorld, step, type GameEvent, type World } from '@/umbrella/engine'
import { DEFAULT_TUNING as T, type Tuning } from '@/umbrella/tuning'
import type { LevelDef } from '@/umbrella/levels'
import { parseLevel } from '@/umbrella/customLevels'
import { clampToRegion, hasWall, pruneWalls, regionOfView, roomGrid, toggleWall, wallRegion } from '@/umbrella/cameraWalls'
import { cameraFor, defaultCameraAt, setCameraShot, snapCamera } from '@/umbrella/renderer'

const DT = 1 / 120
const IDLE = { left: false, right: false, toggle: false }
const lvl = (over: Partial<LevelDef>): LevelDef => ({ id: 9400, world: { w: 1280, h: 4000 }, spawn: { x: 300, y: 100 }, platforms: [], winds: [], noAutoOpen: true, ...over }) as LevelDef

/** Drops the player (umbrella shut) from `height` px above a floor; returns every event until he has landed and rested. */
const drop = (height: number, t: Tuning = T, floor: Partial<LevelDef['platforms'][number]> = {}) => {
  const floorY = 3900
  const w = createWorld(lvl({ spawn: { x: 300, y: floorY - height }, platforms: [{ x: 0, y: floorY, w: 1280, h: 40, ...floor }] }))
  const events: GameEvent[] = []
  const vys: number[] = []
  for (let i = 0; i < 120 * 8 && w.phase === 'play'; i++) {
    const e = step(w, IDLE, DT, t)
    events.push(...e)
    if (e.includes('bounce')) vys.push(w.player.vy)
  }
  return { w, events, vys }
}
/** The fall that lands at speed v (v² = 2gh). */
const heightFor = (v: number) => (v * v) / (2 * T.gravity) + 2

describe('the fall bounce', () => {
  it('a fall fast enough to have turned him sideways bounces him back up once, then he lands', () => {
    const v = T.terminalVelocity * (T.fallPoseSideways + 0.1)
    const { events, vys, w } = drop(heightFor(v))
    expect(events.filter((e) => e === 'bounce')).toHaveLength(1)
    expect(vys[0]!).toBeLessThan(0)
    expect(-vys[0]!).toBeCloseTo(v * T.fallBounce, -1)
    expect(events.indexOf('land')).toBeGreaterThan(events.indexOf('bounce'))
    expect(w.phase).toBe('play')
    expect(w.player.grounded).toBe(true)
  })

  it('a slower fall (not turned sideways) just lands', () => {
    const { events } = drop(heightFor(T.terminalVelocity * (T.fallPoseSideways - 0.1)))
    expect(events).not.toContain('bounce')
    expect(events).toContain('land')
  })

  it('at terminal velocity it is still the splat, never a bounce', () => {
    const { events, w } = drop(3800)
    expect(events).toContain('splat')
    expect(events).not.toContain('bounce')
    expect(w.phase).toBe('splat')
  })

  it('never under an open umbrella, never on the finish, never with the knob at 0', () => {
    const v = T.terminalVelocity * (T.fallPoseSideways + 0.1)
    expect(drop(heightFor(v), { ...T, fallBounce: 0 }).events).not.toContain('bounce')
    const fin = drop(heightFor(v), T, { finish: true })
    expect(fin.events).toContain('win')
    expect(fin.events).not.toContain('bounce')
  })
})

describe('Death Zones', () => {
  it('touching one ends the run like a fall out of the world (the same reset)', () => {
    const w = createWorld(lvl({ spawn: { x: 300, y: 100 }, deathZones: [{ x: 0, y: 800, w: 1280, h: 200 }] }))
    const events: GameEvent[] = []
    for (let i = 0; i < 600 && w.phase === 'play'; i++) events.push(...step(w, IDLE, DT, T))
    expect(w.phase).toBe('out')
    expect(events).toEqual(expect.arrayContaining(['out', 'death-zone']))
    expect(w.player.y + w.player.h).toBeGreaterThan(800)
    expect(w.player.y).toBeLessThan(1000)
  })

  it('a shared level keeps its zones, walls and cutscene times; broken ones are refused', () => {
    const base = { world: { w: 2560, h: 1440 }, view: { w: 1280, h: 720 }, spawn: { x: 10, y: 10 }, platforms: [], winds: [] }
    const ok = parseLevel({ ...base, deathZones: [{ x: 0, y: 1300, w: 2560, h: 100 }], cameraWalls: [{ dir: 'h', col: 1, row: 1 }], buttons: [{ x: 0, y: 0, w: 60, h: 14, channel: 1, duration: 5, cutscene: { hold: 2, off: false } }] })
    expect(ok?.deathZones).toHaveLength(1)
    expect(ok?.cameraWalls).toEqual([{ dir: 'h', col: 1, row: 1 }])
    expect(ok?.buttons?.[0]?.cutscene).toEqual({ hold: 2, off: false })
    expect(parseLevel({ ...base, deathZones: [{ x: 0, y: 0 }] })).toBeNull()
    expect(parseLevel({ ...base, cameraWalls: [{ dir: 'x', col: 1, row: 1 }] })).toBeNull()
    expect(parseLevel({ ...base, buttons: [{ x: 0, y: 0, w: 60, h: 14, channel: 1, cutscene: { hold: -1 } }] })).toBeNull()
  })
})

describe('camera walls', () => {
  // Level 6's shape: 2 × 3 rooms; a timed trapdoor in the top-right room drops into the room below.
  const six = (walls: LevelDef['cameraWalls'] = [{ dir: 'h', col: 1, row: 1 }]): LevelDef =>
    lvl({ world: { w: 2560, h: 2160 }, view: { w: 1280, h: 720 }, spawn: { x: 2000, y: 600 }, cameraWalls: walls,
      platforms: [{ x: 1280, y: 600, w: 600, h: 40 }, { x: 1280, y: 1400, w: 1280, h: 40 }] })
  const put = (w: World, x: number, y: number) => { w.player.x = x - w.player.w / 2; w.player.y = y - w.player.h / 2 }

  it('the grid, and toggling an inner edge (the world\'s own edges are never walls)', () => {
    const l = six([])
    expect(roomGrid(l)).toEqual({ vw: 1280, vh: 720, cols: 2, rows: 3 })
    expect(roomGrid({ world: { w: 1280, h: 720 }, view: { w: 1280, h: 720 } })).toBeNull()
    expect(toggleWall(l, 'v', 1, 0)).toBe(true)
    expect(hasWall(l.cameraWalls, 'v', 1, 0)).toBe(true)
    expect(toggleWall(l, 'v', 0, 0)).toBe(false) // the world's left edge
    expect(toggleWall(l, 'h', 0, 3)).toBe(false) // below the last row
    toggleWall(l, 'v', 1, 0)
    expect(l.cameraWalls).toBeUndefined()
  })

  it('a region grows from a room until walls stop it', () => {
    const l = six([{ dir: 'h', col: 1, row: 1 }])
    const g = roomGrid(l)!
    // Top-right room: walled below, open to the left.
    expect(wallRegion(l, g, 1, 0)).toEqual({ x0: 0, y0: 0, x1: 2560, y1: 720 })
    expect(wallRegion(l, g, 0, 0)).toEqual({ x0: 0, y0: 0, x1: 2560, y1: 2160 }) // the wall is only under column 1: column 0 still reaches down
    // A view straddling both columns stops at the wall in either of them.
    expect(regionOfView(l, g, 1280, 0).y1).toBe(720)
    expect(clampToRegion({ x: 1280, y: 300 }, 1280, 720, { x0: 0, y0: 0, x1: 2560, y1: 720 }, l.world)).toEqual({ x: 1280, y: 0 })
  })

  it('Level 6: the player drops through the trapdoor, the camera holds while he is in sight, then cuts to his room', () => {
    const w = createWorld(six())
    put(w, 2000, 580)
    snapCamera(w)
    expect(defaultCameraAt(w, 0)).toEqual({ x: 1280, y: 0 })
    // Dropping through the doorway, still partly on screen: the camera holds the room above.
    for (const y of [650, 700, 730]) {
      put(w, 2000, y)
      w.player.grounded = false
      for (let i = 0; i < 30; i++) defaultCameraAt(w, 1 / 60)
      expect(defaultCameraAt(w, 0).y).toBeCloseTo(0, 3)
    }
    // Landed on the floor just below the line (still in sight): the camera cuts there.
    put(w, 2000, 740)
    w.player.grounded = true
    expect(defaultCameraAt(w, 1 / 60).y).toBeGreaterThanOrEqual(720)
  })

  it('the bug: floating on under the umbrella below a wall never leaves him off-screen (level 7)', () => {
    const w = createWorld(six())
    put(w, 2000, 580)
    snapCamera(w)
    expect(defaultCameraAt(w, 0)).toEqual({ x: 1280, y: 0 })
    // Gone from the screen, in the air (umbrella open over an updraft): the camera cuts to his room at once.
    put(w, 2000, 800)
    w.player.grounded = false
    w.player.open = true
    const at = defaultCameraAt(w, 1 / 60)
    expect(at.y).toBeGreaterThanOrEqual(720)
    expect(800).toBeGreaterThanOrEqual(at.y)
    expect(800).toBeLessThanOrEqual(at.y + 720)
    // Bobbing on the line under the updraft's lift: the camera stays in the lower room, no flip-flop.
    for (const y of [760, 720, 700, 690, 730, 705]) {
      put(w, 2000, y)
      w.time += 0.1
      defaultCameraAt(w, 1 / 60)
      expect(defaultCameraAt(w, 0).y).toBeGreaterThanOrEqual(700)
    }
    // Wholly back above the line, right after a cut: held a moment; past the hold it cuts back up.
    const cutBack = createWorld(six())
    put(cutBack, 2000, 580); snapCamera(cutBack); defaultCameraAt(cutBack, 0)
    put(cutBack, 2000, 800); defaultCameraAt(cutBack, 1 / 60)
    put(cutBack, 2000, 660); cutBack.time += 0.2
    expect(defaultCameraAt(cutBack, 1 / 60).y).toBeGreaterThanOrEqual(700)
    cutBack.time += 1
    expect(defaultCameraAt(cutBack, 1 / 60).y).toBeCloseTo(0, 3)
  })

  it('without the wall the camera follows him down as before', () => {
    const w = createWorld(six([]))
    put(w, 2000, 580)
    snapCamera(w)
    put(w, 2000, 1200)
    for (let i = 0; i < 120; i++) defaultCameraAt(w, 1 / 60)
    expect(defaultCameraAt(w, 0).y).toBeGreaterThan(400)
  })

  it('a resize drops walls that no longer sit on an inner edge', () => {
    const l = six([{ dir: 'h', col: 1, row: 2 }, { dir: 'v', col: 1, row: 0 }])
    l.world = { w: 1280, h: 1440 }
    pruneWalls(l)
    expect(l.cameraWalls).toBeUndefined()
  })
})

describe('a cutscene camera shot', () => {
  it('slides the view, and the screen it shows, onto the shot\'s point', () => {
    const w = createWorld(lvl({ world: { w: 2560, h: 720 }, view: { w: 1280, h: 720 }, spawn: { x: 200, y: 600 } }))
    const own = cameraFor(w, 1280, 720, 0)
    setCameraShot(w, { x: 1920, y: 360, mix: 1 })
    const shot = cameraFor(w, 1280, 720, 0)
    expect(shot.view!.x).toBeCloseTo(1280)
    expect(shot.ox).toBeCloseTo(-1280)
    setCameraShot(w, { x: 1920, y: 360, mix: 0.5 })
    expect(cameraFor(w, 1280, 720, 0).view!.x).toBeCloseTo(640)
    setCameraShot(w, null)
    expect(cameraFor(w, 1280, 720, 0)).toEqual(own)
  })
})
