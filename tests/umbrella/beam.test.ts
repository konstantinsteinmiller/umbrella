import { describe, expect, it } from 'vitest'
import { createWorld } from '@/umbrella/engine'
import { advanceBeam, beamFigure, beamProgress, endBeam, startBeam, BEAM_LANDED, BEAM_RESPAWN, BEAM_SPAWN } from '@/umbrella/beam'
import { LEVELS } from '@/umbrella/levels'

const world = () => createWorld(LEVELS[0]!)

describe('beam-in at the spawn', () => {
  it('only plays on a world it was started on, for its own length', () => {
    expect(beamProgress(world())).toBeNull()
    for (const [kind, length] of [['spawn', BEAM_SPAWN], ['respawn', BEAM_RESPAWN]] as const) {
      const w = world()
      startBeam(w, kind)
      expect(beamProgress(w)).toBe(0)
      let t = 0
      while (beamProgress(w) !== null) { advanceBeam(w, 1 / 120); t += 1 / 120 }
      expect(t).toBeCloseTo(length, 1)
    }
  })

  it('can be dropped', () => {
    const w = world()
    startBeam(w, 'spawn')
    endBeam(w)
    expect(beamProgress(w)).toBeNull()
  })

  it('brings the player down from above onto the start spot', () => {
    expect(beamFigure(0, 400)).toBeNull()
    const high = beamFigure(0.2, 400)!
    const low = beamFigure(0.45, 400)!
    expect(high.lift).toBeGreaterThan(low.lift)
    expect(low.lift).toBeGreaterThan(0)
    expect(beamFigure(BEAM_LANDED, 400)!.lift).toBe(0)
    const end = beamFigure(1, 400)!
    expect(end.lift).toBe(0)
    expect(end.sx).toBeCloseTo(1, 5)
    expect(end.sy).toBeCloseTo(1, 5)
  })
})
