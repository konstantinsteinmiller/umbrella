import { it, expect } from 'vitest'
import { createWorld, step, embedDepth } from '@/umbrella/engine'
import { DEFAULT_TUNING as T } from '@/umbrella/tuning'
const size = { w: T.playerWidth, h: T.playerHeight }
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
it('a player wedged into still sloped corners is never crushed', () => {
  const found: string[] = []
  for (let n = 0; n < 600 && found.length < 12; n++) {
    const cloud = rnd() < 0.5
    const plats: any[] = [{ x: 0, y: 600, w: 1280, h: 40, cloud: rnd() < 0.5 }]
    const k = 1 + Math.floor(rnd() * 3)
    for (let j = 0; j < k; j++) {
      const a = Math.round((rnd() * 2 - 1) * 80)
      plats.push({ x: 300 + rnd() * 500, y: 300 + rnd() * 300, w: 80 + rnd() * 300, h: 20 + rnd() * 60, angle: a, cloud })
    }
    const level: any = { id: 1, world: { w: 1280, h: 720 }, spawn: { x: 200 + rnd() * 800, y: 100 }, winds: [], hazards: [], platforms: plats }
    const w = createWorld(level, size)
    let dir = 0
    for (let i = 0; i < 900; i++) {
      if (i % 60 === 0) dir = Math.floor(rnd() * 3) - 1
      const vy = w.player.vy
      const ev = step(w, { left: dir < 0, right: dir > 0, toggle: rnd() < 0.02 }, 1 / 120, T)
      if (ev.includes('splat') && Math.abs(vy) < T.terminalVelocity * T.splatFraction * 0.9) {
        const depths = w.platforms.map((p, ix) => embedDepth(w.player, p, !!p.angle).toFixed(1)).join(',')
        found.push(JSON.stringify({ n, i, vy: Math.round(vy), depths, pl: { x: Math.round(w.player.x), y: Math.round(w.player.y) }, plats }))
        break
      }
      if (w.phase !== 'play') break
    }
  }
  expect(found).toEqual([])
})
