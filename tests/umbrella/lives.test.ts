import { describe, expect, it } from 'vitest'
import { createWorld, step, INVINCIBLE_TIME } from '@/umbrella/engine'
import { parseLevel } from '@/umbrella/customLevels'
import { MAX_LIVES, type HazardDef, type LevelDef } from '@/umbrella/levels'
import { DEFAULT_TUNING } from '@/umbrella/tuning'

const level = (lives?: number, kind: HazardDef['kind'] = 'spikes'): LevelDef => ({
  id: 1, world: { w: 1280, h: 720 }, spawn: { x: 200, y: 600 }, winds: [],
  platforms: [{ x: 0, y: 600, w: 1280, h: 40 }],
  hazards: [{ x: 170, y: 560, w: 60, h: 40, kind }],
  ...(lives !== undefined ? { lives } : {})
})
const idle = { left: false, right: false, toggle: false }
const DT = 1 / 120
const world = (l: LevelDef) => createWorld(l, { w: DEFAULT_TUNING.playerWidth, h: DEFAULT_TUNING.playerHeight })
const run = (w: ReturnType<typeof world>, seconds: number) => {
  const events: string[] = []
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...step(w, idle, DT, DEFAULT_TUNING))
  return events
}

describe('life points', () => {
  it('one by default: the first hit ends the attempt', () => {
    const w = world(level())
    expect(w.lives).toBe(1)
    expect(run(w, DT)).toContain('hit')
    expect(w.phase).toBe('splat')
  })

  it('with more, a hit takes one and leaves him untouchable for half a second', () => {
    const w = world(level(3))
    expect(run(w, DT)).toContain('hurt')
    expect([w.lives, w.phase, w.invincible]).toEqual([2, 'play', INVINCIBLE_TIME])
    expect(run(w, INVINCIBLE_TIME - 3 * DT)).not.toContain('hurt')
    expect(w.lives).toBe(2)
    run(w, 5 * DT)
    expect(w.lives).toBe(1)
    run(w, INVINCIBLE_TIME + 5 * DT)
    expect(w.phase).toBe('splat')
  })

  it('a mine that takes a point goes off and takes no second one', () => {
    const w = world(level(3, 'mine'))
    const events = run(w, 2)
    expect(events.filter((e) => e === 'hurt')).toHaveLength(1)
    expect(events).toContain('mine-clash')
    expect(w.hazards[0]!.blownAt).toBeDefined()
    expect(w.lives).toBe(2)
  })

  it('a level keeps only a sensible count', () => {
    for (const [given, kept] of [[3, 3], [1, undefined], [0, undefined], [99, MAX_LIVES], ['4', undefined]] as const) {
      expect(parseLevel(level(given as number))!.lives).toBe(kept)
    }
  })
})
