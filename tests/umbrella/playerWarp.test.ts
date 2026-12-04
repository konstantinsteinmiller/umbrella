import { describe, expect, it } from 'vitest'
import { createWorld, obscured, step } from '@/umbrella/engine'
import { LEVELS, type GateDef, type LevelDef } from '@/umbrella/levels'
import { DEFAULT_TUNING } from '@/umbrella/tuning'
import { parseLevel } from '@/umbrella/customLevels'

const none = { left: false, right: false, toggle: false }
const size = { w: DEFAULT_TUNING.playerWidth, h: DEFAULT_TUNING.playerHeight }
const floor = { x: 100, y: 500, w: 500, h: 20 }
// A button right under the spawn: the first tick presses it (it sits on the floor, it is not covered by it).
const button = { x: 280, y: 486, w: 44, h: 14, channel: 1 }
const warp: GateDef = { x: 900, y: 100, w: 120, h: 120, to: 0, instant: true, link: 1, channel: 1 }
const exit: GateDef = { x: 1100, y: 300, w: 60, h: 80, to: 0, instant: true }
const base: LevelDef = { id: 1, world: { w: 1280, h: 720 }, spawn: { x: 300, y: 500 }, winds: [], hazards: [], platforms: [floor], buttons: [button], gates: [warp, exit] }
const run = (w: ReturnType<typeof createWorld>, ticks: number) => {
  const heard: string[] = []
  for (let i = 0; i < ticks; i++) heard.push(...step(w, none, 1 / 60, DEFAULT_TUNING))
  return heard
}

describe('Player Warp', () => {
  it('a channel-fired warp goes off when a button switches its channel on, wherever the player is', () => {
    const w = createWorld(base, size)
    const heard = run(w, 5)
    expect(heard).toContain('button')
    expect(heard.filter((e) => e === 'gate')).toHaveLength(1)
    expect(w.gate).toBe(0)
  })
  it('does not work while it is covered by something solid, and says so', () => {
    const covered = { ...base, platforms: [floor, { x: 880, y: 80, w: 160, h: 160 }] }
    const w = createWorld(covered, size)
    const heard = run(w, 5)
    expect(heard).toContain('obscured')
    expect(heard).not.toContain('gate')
    expect(w.gate).toBe(-1)
  })
  it('an obscured button is not pressed', () => {
    const lid = { ...base, platforms: [floor, { x: 270, y: 470, w: 64, h: 30 }] }
    const w = createWorld(lid, size)
    expect(obscured(w, button)).toBe(true)
    const heard = run(w, 3)
    expect(heard).not.toContain('button')
  })
  it('a button set into a cloud\'s drawn puffs but on its hitbox (inset) is not obscured, and standing there presses it', () => {
    // Level 4's channel-6 button: 14 px tall, its bottom 10 px into the pillar's drawing, 5 px above its hitbox top.
    const pillar = { x: 250, y: 490, w: 120, h: 460, cloud: true, inset: 15 }
    const sunk = { x: 280, y: 486, w: 60, h: 14, channel: 1 }
    const w = createWorld({ ...base, platforms: [pillar], buttons: [sunk], spawn: { x: 310, y: 505 } }, size)
    expect(obscured(w, sunk)).toBe(false)
    expect(run(w, 3)).toContain('button')
  })
  it('a one-way ledge or a removable cloud never obscures, a shut channel platform only while it is there', () => {
    const r = { x: 0, y: 0, w: 100, h: 100 }
    const mk = (p: object) => createWorld({ ...base, platforms: [floor, { x: 0, y: 0, w: 100, h: 100, ...p }] }, size)
    expect(obscured(mk({ oneWay: true }), r)).toBe(false)
    expect(obscured(mk({ cloud: true, vanish: true }), r)).toBe(false)
    expect(obscured(mk({ channel: 3 }), r)).toBe(false)
    expect(obscured(mk({ channel: 3, whenOff: true }), r)).toBe(true)
    expect(obscured(mk({ w: 40 }), r)).toBe(false)
  })
  it('shared levels keep a warp\'s channel and transition', () => {
    const l = parseLevel({ ...base, gates: [{ ...warp, cut: true }, exit] })
    expect(l?.gates?.[0]).toMatchObject({ channel: 1, cut: true })
    expect(parseLevel({ ...base, gates: [{ ...warp, channel: 'x' }, exit] })).toBeNull()
    expect(parseLevel({ ...base, gates: [{ ...warp, visible: true }, exit] })?.gates?.[0]?.visible).toBe(true)
    expect(parseLevel({ ...base, gates: [{ ...warp, visible: 1 }, exit] })).toBeNull()
  })
})

describe('the obscured rule and the campaign', () => {
  it('no campaign button, touch timer or Player Warp is covered when its level starts', () => {
    const bad: string[] = []
    for (const level of LEVELS) {
      const w = createWorld(level, size)
      ;(level.buttons ?? []).forEach((b, i) => { if (obscured(w, b)) bad.push(`level ${level.id} button ${i}`) })
      ;(level.timers ?? []).forEach((t, i) => { if (t.onCollision && obscured(w, t)) bad.push(`level ${level.id} timer ${i}`) })
      ;(level.gates ?? []).forEach((g, i) => { if (g.instant && g.link !== undefined && obscured(w, g)) bad.push(`level ${level.id} warp ${i}`) })
    }
    expect(bad).toEqual([])
  })
})
