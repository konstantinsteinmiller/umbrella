import { describe, expect, it } from 'vitest'
import { parseLevel } from '@/umbrella/customLevels'
import { imageIdsOf } from '@/umbrella/levelImages'
import type { LevelDef, ParallaxLayer } from '@/umbrella/levels'
import { drawLayers, layerPlacement, layersOf, PARALLAX_DEFAULT_SPEED } from '@/umbrella/parallax'
// @ts-expect-error a plain .mjs build script
import { imageIdsIn } from '../../scripts/level-image-ids.mjs'

const IMG = { width: 1920, height: 1080 }
const WORLD = { w: 5120, h: 1440 }
const VIEW_H = 720
const ID = 'a'.repeat(24)
const place = (l: ParallaxLayer, cam: { x: number; y: number }, time = 0, slot: 'bg1' | 'fg1' = 'bg1') => layerPlacement(l, slot, IMG, cam, VIEW_H, WORLD, time)
/** Where a layer point appears on screen: its world x minus the camera's. */
const onScreen = (l: ParallaxLayer, camX: number) => place(l, { x: camX, y: WORLD.h - VIEW_H }).x - camX

describe('parallax placement', () => {
  it('speed 1 moves with the level, 0 stays on screen, 0.5 at half the camera\'s pace, above 1 faster', () => {
    expect(onScreen({ speed: 1 }, 0) - onScreen({ speed: 1 }, 1000)).toBeCloseTo(1000)
    expect(onScreen({ speed: 0 }, 0) - onScreen({ speed: 0 }, 1000)).toBeCloseTo(0)
    expect(onScreen({ speed: 0.5 }, 0) - onScreen({ speed: 0.5 }, 1000)).toBeCloseTo(500)
    expect(onScreen({ speed: 1.5 }, 0) - onScreen({ speed: 1.5 }, 1000)).toBeCloseTo(1500)
  })
  it('each slot has its default speed: the farther, the slower', () => {
    expect(PARALLAX_DEFAULT_SPEED.bg3).toBeLessThan(PARALLAX_DEFAULT_SPEED.bg2)
    expect(PARALLAX_DEFAULT_SPEED.bg2).toBeLessThan(PARALLAX_DEFAULT_SPEED.bg1)
    expect(PARALLAX_DEFAULT_SPEED.bg1).toBeLessThan(1)
    expect(PARALLAX_DEFAULT_SPEED.fg1).toBeGreaterThan(1)
    expect(onScreen({}, 0) - onScreen({}, 1000)).toBeCloseTo(1000 * PARALLAX_DEFAULT_SPEED.bg1)
  })
  it('one screen tall, its bottom on the floor with the camera at the bottom; a sideways-only layer stays put on screen as the camera climbs', () => {
    const bottom = place({}, { x: 0, y: WORLD.h - VIEW_H })
    expect(bottom.h).toBe(VIEW_H)
    expect(bottom.w).toBeCloseTo((IMG.width / IMG.height) * VIEW_H)
    expect(bottom.y + bottom.h).toBeCloseTo(WORLD.h)
    const camUp = { x: 0, y: 0 }
    const sideOnly = place({ axis: 'x', speed: 1 }, camUp)
    expect(sideOnly.y - camUp.y).toBeCloseTo(bottom.y - (WORLD.h - VIEW_H))
    const both = place({ axis: 'both', speed: 1 }, camUp)
    expect(both.y).toBeCloseTo(bottom.y)
    // Up-and-down only: sideways it rides with the camera.
    expect(onScreen({ axis: 'y', speed: 1 }, 0) - onScreen({ axis: 'y', speed: 1 }, 1000)).toBeCloseTo(0)
  })
  it('drifts on its own, the way it is told, and scale / offset shape it', () => {
    expect(place({ drift: 30, driftDir: 'left' }, { x: 0, y: 720 }, 2).x - place({}, { x: 0, y: 720 }).x).toBeCloseTo(-60)
    expect(place({ drift: 30, driftDir: 'right' }, { x: 0, y: 720 }, 2).x - place({}, { x: 0, y: 720 }).x).toBeCloseTo(60)
    expect(place({ drift: 30, driftDir: 'down' }, { x: 0, y: 720 }, 2).y - place({}, { x: 0, y: 720 }).y).toBeCloseTo(60)
    expect(place({ scale: 2 }, { x: 0, y: 720 }).h).toBe(2 * VIEW_H)
    expect(place({ offsetY: -50 }, { x: 0, y: 720 }).y - place({}, { x: 0, y: 720 }).y).toBe(-50)
  })
})

describe('parallax drawing', () => {
  const level = (layers: LevelDef['layers']): Pick<LevelDef, 'layers' | 'world'> => ({ layers, world: WORLD })
  it('draws the back layers farthest first, the front one apart, and skips hidden or imageless ones', () => {
    const L = level({ fg1: { image: ID }, bg1: { image: ID }, bg3: { image: ID }, bg2: { image: ID, hidden: true } })
    expect(layersOf(L, 'back').map(([s]) => s)).toEqual(['bg3', 'bg1'])
    expect(layersOf(L, 'front').map(([s]) => s)).toEqual(['fg1'])
    expect(layersOf(level({ bg1: { speed: 0.3 } }), 'back')).toEqual([])
  })
  it('tiles sideways to cover the whole view, wherever the camera is', () => {
    for (const camX of [0, 777, 3333]) {
      const draws: { x: number; w: number }[] = []
      const ctx = { save() {}, restore() {}, drawImage: (_i: unknown, x: number, _y: number, w: number) => draws.push({ x, w }), set globalAlpha(_v: number) {}, set imageSmoothingEnabled(_v: boolean) {}, set imageSmoothingQuality(_v: string) {} }
      const vis = { x: camX, y: WORLD.h - VIEW_H, w: 1280, h: VIEW_H }
      drawLayers(ctx as unknown as CanvasRenderingContext2D, level({ bg2: { image: ID } }), 'back', vis, { x: camX, y: vis.y }, VIEW_H, 0, () => IMG as unknown as CanvasImageSource)
      const left = Math.min(...draws.map((d) => d.x))
      const right = Math.max(...draws.map((d) => d.x + d.w))
      expect(left).toBeLessThanOrEqual(vis.x)
      expect(right).toBeGreaterThanOrEqual(vis.x + vis.w)
    }
  })
  it('draws nothing while the image is not loaded', () => {
    let n = 0
    const ctx = { save() {}, restore() {}, drawImage: () => n++ }
    drawLayers(ctx as unknown as CanvasRenderingContext2D, level({ bg1: { image: ID } }), 'back', { x: 0, y: 0, w: 1280, h: 720 }, { x: 0, y: 0 }, VIEW_H, 0, () => null)
    expect(n).toBe(0)
  })
})

describe('parallax in levels', () => {
  const base = { id: 0, world: { w: 1280, h: 720 }, spawn: { x: 10, y: 10 }, platforms: [], winds: [] }
  it('the importer keeps good layers and refuses bad ones', () => {
    expect(parseLevel({ ...base, layers: { bg1: { image: ID, speed: 0.5, axis: 'x', drift: 20, driftDir: 'up' } } })?.layers?.bg1?.speed).toBe(0.5)
    expect(parseLevel({ ...base, layers: { bg9: { image: ID } } })).toBeNull()
    expect(parseLevel({ ...base, layers: { bg1: { image: 'not-an-id' } } })).toBeNull()
    expect(parseLevel({ ...base, layers: { bg1: { speed: 5 } } })).toBeNull()
    expect(parseLevel({ ...base, layers: { bg1: { axis: 'z' } } })).toBeNull()
    expect(parseLevel({ ...base, layers: { fg1: { driftDir: 'sideways' } } })).toBeNull()
  })
  it('layer images count as the level\'s images (kept on save, baked into builds)', () => {
    const L = { pictures: [{ image: 'b'.repeat(24) }], layers: { bg1: { image: ID }, fg1: { image: ID } } }
    expect(imageIdsOf(L).sort()).toEqual([ID, 'b'.repeat(24)])
    expect((imageIdsIn({ overrides: { 5: L } }) as string[]).sort()).toEqual([ID, 'b'.repeat(24)])
  })
})
