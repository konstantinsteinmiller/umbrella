import { describe, expect, it } from 'vitest'
import { MAX_COINS, type LevelDef } from '@/umbrella/levels'
import { deletePrefab, makePrefab, pastePrefab, prefabFromClipboard, prefabs, prefabSize, prefabToClipboard, savePrefab } from '@/umbrella/prefabs'
import { getState } from '@/use/useEpicState'

const source = (): LevelDef => ({
  id: 1,
  world: { w: 2560, h: 720 },
  spawn: { x: 100, y: 400 },
  platforms: [
    { x: 100, y: 500, w: 200, h: 20 },
    { x: 400, y: 300, w: 100, h: 20, motion: { kind: 'line', a: { x: 400, y: 300 }, b: { x: 600, y: 300 }, period: 3 } }
  ],
  winds: [{ x: 300, y: 200, w: 100, h: 300, dir: 'up', speed: 260 }],
  hazards: [],
  coins: [{ x: 120, y: 460, group: 1 }, { x: 160, y: 460, group: 1 }, { x: 900, y: 100, group: 2 }],
  gates: [
    { x: 120, y: 400, w: 60, h: 80, to: 0, instant: true, link: 1 },
    { x: 260, y: 400, w: 60, h: 80, to: 0 },
    { x: 2000, y: 400, w: 60, h: 80, to: 0 }
  ],
  medallion: { x: 200, y: 200, color: 'red' }
})

describe('level editor prefabs', () => {
  it('keeps the picked elements with their box; links inside the set survive, links out of it are dropped', () => {
    const L = source()
    L.gates![1]!.link = 2 // to a gate left out of the prefab
    const p = makePrefab(' Room A ', L, [
      { group: 'platforms', i: 0 }, { group: 'platforms', i: 1 }, { group: 'winds', i: 0 },
      { group: 'coins', i: 0 }, { group: 'coins', i: 1 }, { group: 'gates', i: 0 }, { group: 'gates', i: 1 }
    ])!
    expect(p.name).toBe('Room A')
    expect(prefabSize(p)).toBe(7)
    expect(p.bounds).toEqual({ x: 100, y: 200, w: 400, h: 320 })
    expect(p.items.gates![0]!.link).toBe(1)
    expect(p.items.gates![1]!.link).toBeUndefined()
    // A copy: editing the level later does not change the prefab.
    L.platforms[0]!.x = 999
    expect(p.items.platforms![0]!.x).toBe(100)
    expect(makePrefab('empty', L, [])).toBeNull()
  })

  it('pastes centred on a point by a grid-snapped offset, moving paths, re-linking gates and regrouping coins', () => {
    const p = makePrefab('Room', source(), [
      { group: 'platforms', i: 1 }, { group: 'coins', i: 0 }, { group: 'coins', i: 1 }, { group: 'gates', i: 0 }, { group: 'gates', i: 1 }
    ])!
    const target: LevelDef = { id: 2, world: { w: 1280, h: 720 }, spawn: { x: 0, y: 0 }, platforms: [{ x: 0, y: 600, w: 1280, h: 20 }], winds: [], hazards: [], coins: [{ x: 10, y: 10, group: 1 }], gates: [{ x: 1000, y: 100, w: 60, h: 80, to: 0 }] }
    const snap10 = (v: number) => Math.round(v / 10) * 10
    const center = { x: 1003, y: 507 }
    const res = pastePrefab(target, p, center, snap10)
    const dx = snap10(center.x - (p.bounds.x + p.bounds.w / 2))
    const dy = snap10(center.y - (p.bounds.y + p.bounds.h / 2))
    expect(dx % 10).toBe(0)
    const moved = target.platforms[1]!
    expect(moved).toMatchObject({ x: 400 + dx, y: 300 + dy })
    expect(moved.motion).toMatchObject({ a: { x: 400 + dx, y: 300 + dy }, b: { x: 600 + dx, y: 300 + dy } })
    // The pasted Player Warp leads to the pasted gate, not to the target's own first gate.
    expect(target.gates![1]!.link).toBe(2)
    // Pasted coins form a group of their own.
    expect(target.coins!.slice(1).map((c) => c.group)).toEqual([2, 2])
    expect(res.made).toEqual([
      { group: 'platforms', i: 1 }, { group: 'coins', i: 1 }, { group: 'coins', i: 2 }, { group: 'gates', i: 1 }, { group: 'gates', i: 2 }
    ])
    // The prefab itself is untouched by a paste: pasting twice gives two separate copies.
    pastePrefab(target, p, center, snap10)
    expect(target.platforms).toHaveLength(3)
    expect(target.coins!.slice(3).map((c) => c.group)).toEqual([3, 3])
    expect(target.gates![3]!.link).toBe(4)
  })

  it('pastes the medallion only into a level without one, and stops at the coin limit', () => {
    const p = makePrefab('M', source(), [{ group: 'medallions', i: 0 }, { group: 'coins', i: 0 }, { group: 'coins', i: 1 }])!
    const full: LevelDef = { id: 3, world: { w: 1280, h: 720 }, spawn: { x: 0, y: 0 }, platforms: [], winds: [], hazards: [], medallion: { x: 5, y: 5, color: 'red' }, coins: Array.from({ length: MAX_COINS - 1 }, (_, i) => ({ x: i, y: 0 })) }
    const res = pastePrefab(full, p, { x: 640, y: 360 })
    expect(res.medallionSkipped).toBe(true)
    expect(full.medallion).toEqual({ x: 5, y: 5, color: 'red' })
    expect(res.coinsSkipped).toBe(1)
    expect(full.coins).toHaveLength(MAX_COINS)
    const empty: LevelDef = { id: 4, world: { w: 1280, h: 720 }, spawn: { x: 0, y: 0 }, platforms: [], winds: [], hazards: [] }
    expect(pastePrefab(empty, p, { x: 640, y: 360 }).made).toContainEqual({ group: 'medallions', i: 0 })
    expect(empty.medallion).toBeDefined()
  })

  it('saves to the game state, replaces one of the same name, and deletes', () => {
    const a = makePrefab('Same', source(), [{ group: 'winds', i: 0 }])!
    const b = makePrefab('Same', source(), [{ group: 'platforms', i: 0 }])!
    expect(savePrefab(a)).toBe(false)
    expect(savePrefab(b)).toBe(true)
    expect(prefabs.value.filter((p) => p.name === 'Same')).toHaveLength(1)
    expect(getState<{ id: string }[]>('umb_editor_prefabs', [])[0]!.id).toBe(b.id)
    deletePrefab(b.id)
    expect(prefabs.value.some((p) => p.id === b.id)).toBe(false)
  })

  it('goes through the clipboard as text and comes back the same; foreign or broken text pastes nothing', () => {
    const L = source()
    const p = makePrefab('clip', L, [{ group: 'platforms', i: 1 }, { group: 'coins', i: 0 }, { group: 'gates', i: 0 }, { group: 'gates', i: 1 }, { group: 'medallions', i: 0 }])!
    const back = prefabFromClipboard(prefabToClipboard(p))!
    expect(back.items).toEqual(p.items)
    expect(back.bounds).toEqual(p.bounds)
    // Pasted like a prefab.
    const target: LevelDef = { id: 5, world: { w: 1280, h: 720 }, spawn: { x: 0, y: 0 }, platforms: [], winds: [], hazards: [] }
    expect(pastePrefab(target, back, { x: 640, y: 360 }).made).toHaveLength(5)
    expect(target.gates![0]!.link).toBe(1)
    for (const bad of ['', 'hello', '{"umbrella-elements":1}', '{"umbrella-elements":2,"items":{"platforms":[{"x":1,"y":1,"w":5,"h":5}]}}', '{"umbrella-elements":1,"items":{"platforms":[{"x":"1","y":1,"w":5,"h":5}]}}', '{"umbrella-elements":1,"items":{}}', '{"umbrella-elements":1,"items":{"hazards":[{"kind":"laser","x":0,"y":0,"w":5,"h":5}]}}', 'umbrella-elements {']) {
      expect(prefabFromClipboard(bad)).toBeNull()
    }
    // A link that leads to no pasted gate is dropped.
    const odd = prefabFromClipboard(JSON.stringify({ 'umbrella-elements': 1, items: { gates: [{ x: 0, y: 0, w: 60, h: 80, to: 0, link: 7 }] } }))!
    expect(odd.items.gates![0]!.link).toBeUndefined()
  })
})
