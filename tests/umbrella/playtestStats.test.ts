import { describe, expect, it } from 'vitest'
import { createPlaytestStats } from '@/umbrella/playtestStats'
import type { GameEvent, Input, World } from '@/umbrella/engine'

const world = (): World => ({
  level: { world: { w: 1280, h: 720 }, stars: [{}, {}], medallion: {} },
  player: { x: 700, y: 400, w: 24, h: 36 },
  starsGot: [false, false],
  medallionGot: false
}) as unknown as World

const IDLE: Input = { left: false, right: false, toggle: false }
const LEVEL = { n: 3, id: 7 }

const setup = () => {
  const log: string[] = []
  const stats = createPlaytestStats((c, w, a) => log.push(`${c} ${w} ${a}`))
  const tick = (w: World, events: GameEvent[] = [], input = IDLE, dt = 0.5) => stats.tick(LEVEL, w, input, events, dt, () => 'mine')
  const rows = (prefix: string) => log.filter((l) => l.startsWith(prefix))
  return { log, stats, tick, rows }
}

describe('playtest statistics', () => {
  it('reports a visit with a death, a retry, pickups and the win', () => {
    const { tick, rows, log } = setup()
    const first = world()
    tick(first)
    tick(first)
    tick(first, [], { ...IDLE, left: true })
    tick(first, ['hit'])
    const second = world()
    second.starsGot = [true, false]
    tick(second)
    tick(second, ['win'])
    tick(second) // the win dance
    expect(rows('level l03_id7')).toEqual(['level l03_id7 start', 'level l03_id7 complete'])
    expect(rows('attempt ').map((l) => l.split(' ')[2])).toEqual(['start', 'fail', 'start', 'complete'])
    expect(rows('death_enemy')).toHaveLength(2)
    expect(rows('death_by l03_id7_mine')).toHaveLength(2)
    expect(rows('umbrellas').map((l) => l.split(' ')[2])).toEqual(['start', 'start', 'complete', 'fail'])
    expect(rows('medallion').map((l) => l.split(' ')[2])).toEqual(['start', 'fail'])
    expect(log).toContain('first_input l03_id7_under002 complete')
    expect(log).toContain('reached l03 complete')
    expect(log.every((l) => !/[/^]/.test(l))).toBe(true)
  })

  it('tells a fall from a splat, and sends the quit position once until the player returns', () => {
    const { tick, stats, rows } = setup()
    const w = world()
    tick(w, ['out'])
    expect(rows('death_fall')).toHaveLength(2)
    stats.hidden(LEVEL, w, 'dead')
    stats.hidden(LEVEL, w, 'dead')
    expect(rows('quit_at')).toEqual(['quit_at l03_id7_x02_y01 start', 'quit_at l03_id7_x02_y01 complete'])
    stats.shown()
    expect(rows('quit_returned')).toHaveLength(2)
  })

  it('sends nothing off Poki', () => {
    const stats = createPlaytestStats(null)
    expect(() => stats.tick(LEVEL, world(), IDLE, [], 1, () => undefined)).not.toThrow()
  })
})
