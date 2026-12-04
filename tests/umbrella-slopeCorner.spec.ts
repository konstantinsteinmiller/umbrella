import { describe, expect, it } from 'vitest'
import { createWorld, step } from '@/umbrella/engine'
import { LEVELS, type LevelDef } from '@/umbrella/levels'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'

// A 30–45° slope that meets a floor or a wall: walking down into the corner used to leave Pweeg a few px inside the
// upright cloud (the slope's push and downhill snap ignore upright platforms), which the floor pass read as a bump from
// below and answered by moving him under the whole platform: through the floor and out of the level.

const DT = 1 / 120
type P = LevelDef['platforms'][number]
const FLOOR: P = { x: 0, y: 600, w: 3000, h: 400, cloud: true }
const WALL: P = { x: 0, y: -200, w: 700, h: 1200, cloud: true }
const EDGES: P[] = [{ x: 0, y: -200, w: 100, h: 1200, cloud: true }, { x: 2900, y: -200, w: 100, h: 1200, cloud: true }]

const play = (platforms: P[], spawnX: number, script: { dir: -1 | 1; s: number }[]) => {
  const w = createWorld({ ...LEVELS[0]!, world: { w: 3000, h: 2000 }, platforms, winds: [], hazards: [], stars: [], buttons: [],
    checkpoints: [], gates: [], spawn: { x: spawnX, y: 300 } } as LevelDef)
  let deepest = 0
  for (const { dir, s } of script) {
    for (let i = 0; i < s / DT; i++) {
      step(w, { left: dir < 0, right: dir > 0, toggle: false }, DT, T)
      deepest = Math.max(deepest, w.player.y + w.player.h - FLOOR.y)
      if (w.phase !== 'play') return { phase: w.phase, deepest }
    }
  }
  return { phase: w.phase, deepest }
}

describe('a 30–45° slope meeting a floor or a wall', () => {
  const there = [{ dir: -1, s: 2.5 }, { dir: 1, s: 2 }, { dir: -1, s: 2 }] as const
  for (const angle of [30, 35, 40, 45, -30, -35, -40, -45]) {
    it(`never drops him through the floor (${angle}°)`, () => {
      for (const [sw, sh] of [[200, 120], [300, 200]] as const) {
        for (const cx of [700, 750, 800, 850, 950]) {
          for (const cy of [600, 650, 700]) {
            const slope: P = { x: cx - sw / 2, y: cy - sh / 2, w: sw, h: sh, angle, cloud: true }
            for (const [layout, spawnX] of [[[FLOOR, WALL, EDGES[1]!], 850], [[FLOOR, ...EDGES], 1050]] as const) {
              const r = play([...layout, slope], spawnX, [...there])
              const where = `${sw}x${sh} at (${cx}, ${cy})`
              expect(r.phase, where).toBe('play')
              // His feet never sink into the floor by more than the slope snap (10 px) plus a tick's walk.
              expect(r.deepest, where).toBeLessThan(16)
            }
          }
        }
      }
    })
  }
})
