import { describe, expect, it } from 'vitest'
import { parseLevel } from '@/umbrella/customLevels'
import { createWorld, platformActive, step, type GameEvent, type Input, type World } from '@/umbrella/engine'
import type { LevelDef } from '@/umbrella/levels'
import { setScreenRowsFromTop } from '@/umbrella/levelShift'
import { makePrefab } from '@/umbrella/prefabs'
import { CHEST_BONUS, CHEST_DRAIN, CHEST_GOLD, CHEST_MAGNET, KEY_FLY, KEY_TURN, chestFrame, keptDoors } from '@/umbrella/treasures'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'

const DT = 1 / 60
const NONE: Input = { left: false, right: false, toggle: false }
const RIGHT: Input = { ...NONE, right: true }
const size = { w: T.playerWidth, h: T.playerHeight }

/** A long floor; a key at x 300; a locked door at x 900 (index 1); spawn at x 100. */
const keyLevel = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 0, world: { w: 2400, h: 720 }, spawn: { x: 100, y: 600 },
  platforms: [{ x: 0, y: 600, w: 2400, h: 40 }, { x: 900, y: 420, w: 40, h: 180, lock: true }],
  winds: [], hazards: [],
  keys: [{ x: 300, y: 585 }],
  ...extra
})
const run = (w: World, s: number, input = NONE): GameEvent[] => {
  const all: GameEvent[] = []
  for (let i = 0; i < Math.round(s / DT); i++) all.push(...step(w, input, DT, T))
  return all
}

describe('keys and locked doors', () => {
  it('a locked door stops him until a key he carries flies into it; then it opens and he walks through', () => {
    const w = createWorld(keyLevel(), size)
    const ev = run(w, 1.2, RIGHT)
    expect(ev).toContain('key')
    expect(w.keys[0]!.state).toBe('follow')
    // On to the door: the key flies in once he is within reach, turns, and the door opens.
    const more = run(w, 4, RIGHT)
    expect(more).toContain('unlock')
    expect(w.keys[0]!.state).toBe('used')
    expect(platformActive(w, w.platforms[1]!)).toBe(false)
    expect(w.player.x).toBeGreaterThan(950)
  })
  it('without a key the door holds', () => {
    const w = createWorld(keyLevel({ keys: [] }), size)
    run(w, 5, RIGHT)
    expect(w.player.x + w.player.w).toBeLessThanOrEqual(900.5)
  })
  it('the key flies, then turns, then the door opens (in that order and those times)', () => {
    const w = createWorld(keyLevel(), size)
    Object.assign(w.player, { x: 800 })
    w.keys[0]!.state = 'follow'
    step(w, NONE, DT, T)
    expect(w.keys[0]!.state).toBe('fly')
    expect(w.keys[0]!.door).toBe(1)
    run(w, KEY_FLY + DT)
    expect(w.keys[0]!.state).toBe('turn')
    expect(platformActive(w, w.platforms[1]!)).toBe(true)
    const ev = run(w, KEY_TURN + DT)
    expect(ev).toContain('unlock')
    expect(w.platforms[1]!.unlockedAt).toBeGreaterThan(0)
  })
  it('one key opens one door: two doors need two keys, and the two keys follow in a line', () => {
    const lvl = keyLevel({
      platforms: [{ x: 0, y: 600, w: 2400, h: 40 }, { x: 900, y: 420, w: 40, h: 180, lock: true }, { x: 1300, y: 420, w: 40, h: 180, lock: true }],
      keys: [{ x: 300, y: 585 }]
    })
    const w = createWorld(lvl, size)
    run(w, 8, RIGHT)
    expect(platformActive(w, w.platforms[1]!)).toBe(false)
    expect(platformActive(w, w.platforms[2]!)).toBe(true)
    expect(w.player.x + w.player.w).toBeLessThanOrEqual(1300.5)
    const two = createWorld({ ...lvl, keys: [{ x: 300, y: 585 }, { x: 360, y: 585 }] }, size)
    run(two, 1.6, RIGHT)
    expect(two.keys.map((k) => k.state)).toEqual(['follow', 'follow'])
    run(two, 8, RIGHT)
    expect(platformActive(two, two.platforms[2]!)).toBe(false)
  })
  it('a checkpoint revive keeps a carried key and an opened door; a fresh start puts the key back', () => {
    const w = createWorld(keyLevel({ checkpoints: [{ x: 600, y: 600 }] }), size)
    run(w, 1.2, RIGHT)
    const revived = createWorld(w.level, size, 0, { keys: w.keys.map((k) => k.state), doors: keptDoors(w.keys) })
    expect(revived.keys[0]!.state).toBe('follow')
    const fresh = createWorld(w.level, size)
    expect(fresh.keys[0]!.state).toBe('idle')
    const opened = createWorld(w.level, size, 0, { keys: ['used'], doors: [1] })
    expect(platformActive(opened, opened.platforms[1]!)).toBe(false)
  })
})

describe('treasure chests', () => {
  const chestLevel = (extra: Partial<LevelDef> = {}): LevelDef => ({
    id: 0, world: { w: 2400, h: 720 }, spawn: { x: 100, y: 600 },
    platforms: [{ x: 0, y: 600, w: 2400, h: 40 }], winds: [], hazards: [],
    chests: [{ x: 600, y: 600 }], ...extra
  })
  const paidOf = (w: World) => (w.paid ?? []).reduce((n, p) => n + p.amount, 0)
  it('near it, the gold streams out over CHEST_DRAIN seconds (all of it, never more), and the heap sinks frame by frame', () => {
    const w = createWorld(chestLevel(), size)
    // Stand within the magnet's reach but not touching it.
    Object.assign(w.player, { x: 600 - CHEST_MAGNET * 0.7, y: 600 - w.player.h, grounded: true, standing: 0 })
    let total = 0
    const frames = new Set<number>()
    for (let i = 0; i < (CHEST_DRAIN + 1) / DT; i++) {
      step(w, NONE, DT, T)
      total += paidOf(w)
      frames.add(chestFrame(w.chests[0], w.level.chests![0]!))
    }
    expect(total).toBe(CHEST_GOLD)
    expect(w.chests[0]!.left).toBe(0)
    expect([...frames].sort()).toEqual([0, 1, 2, 3])
  })
  it('the stream takes about CHEST_DRAIN seconds', () => {
    const w = createWorld(chestLevel(), size)
    Object.assign(w.player, { x: 600 - CHEST_MAGNET * 0.7, y: 600 - w.player.h, grounded: true, standing: 0 })
    run(w, CHEST_DRAIN / 2)
    expect(w.chests[0]!.left).toBeGreaterThan(CHEST_GOLD * 0.4)
    expect(w.chests[0]!.left).toBeLessThan(CHEST_GOLD * 0.6)
  })
  it('touching it pays the rest plus its bonus at once, and it stays empty', () => {
    const w = createWorld(chestLevel(), size)
    let total = 0
    const ev: GameEvent[] = []
    for (let i = 0; i < 2 / DT; i++) { ev.push(...step(w, RIGHT, DT, T)); total += paidOf(w) }
    expect(ev.filter((e) => e === 'chest')).toHaveLength(1)
    expect(total).toBe(CHEST_GOLD + CHEST_BONUS)
    expect(w.chests[0]!.open).toBe(true)
    expect(chestFrame(w.chests[0], w.level.chests![0]!)).toBe(3)
  })
  it('own gold and bonus count; a saved empty chest pays nothing more', () => {
    const w = createWorld(chestLevel({ chests: [{ x: 600, y: 600, gold: 100, bonus: 7 }] }), size)
    let total = 0
    for (let i = 0; i < 2 / DT; i++) { step(w, RIGHT, DT, T); total += paidOf(w) }
    expect(total).toBe(107)
    const looted = createWorld(chestLevel(), size, -1, { chests: [{ left: 0, open: true }] })
    total = 0
    for (let i = 0; i < 2 / DT; i++) { step(looted, RIGHT, DT, T); total += paidOf(looted) }
    expect(total).toBe(0)
  })
})

describe('treasures in levels', () => {
  it('the importer checks keys, chests and locks', () => {
    const good = keyLevel({ chests: [{ x: 600, y: 600, gold: 1200 }], keys: [{ x: 300, y: 585, angle: 90 }] })
    expect(parseLevel(JSON.parse(JSON.stringify(good)))).not.toBeNull()
    expect(parseLevel({ ...JSON.parse(JSON.stringify(good)), keys: [{ x: 1, y: 2, angle: 45 }] })).toBeNull()
    expect(parseLevel({ ...JSON.parse(JSON.stringify(good)), chests: [{ x: 1, y: 2, gold: -5 }] })).toBeNull()
    expect(parseLevel({ ...JSON.parse(JSON.stringify(good)), chests: [{ x: 1, y: 2, bonus: 1e9 }] })).toBeNull()
    const badLock = JSON.parse(JSON.stringify(good))
    badLock.platforms[1].lock = 'yes'
    expect(parseLevel(badLock)).toBeNull()
  })
  it('a screen added on top moves keys and chests too; prefabs carry them', () => {
    const L = keyLevel({ chests: [{ x: 600, y: 600 }] })
    setScreenRowsFromTop(L, 2, 720)
    expect(L.keys![0]!.y).toBe(585 + 720)
    expect(L.chests![0]!.y).toBe(600 + 720)
    const p = makePrefab('loot', L, [{ group: 'keys', i: 0 }, { group: 'chests', i: 0 }])!
    expect(p.items.keys).toHaveLength(1)
    expect(p.items.chests).toHaveLength(1)
  })
})
