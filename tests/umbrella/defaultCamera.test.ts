import { describe, expect, it } from 'vitest'
import { createWorld } from '@/umbrella/engine'
import { cameraFor, defaultCameraAt, defaultScreen, snapCamera, usesDefaultCamera } from '@/umbrella/renderer'
import { LEVELS, type LevelDef } from '@/umbrella/levels'

const base = LEVELS[0]!
const big = (over: Partial<LevelDef> = {}): LevelDef => ({ ...base, world: { w: 2560, h: 1440 }, view: { w: 1280, h: 720 }, spawn: { x: 160, y: 400 }, ...over })
const put = (w: ReturnType<typeof createWorld>, x: number, y: number) => { w.player.x = x - w.player.w / 2; w.player.y = y - w.player.h / 2 }

describe('the default camera (the Screen transitions camera without the transitions)', () => {
  it('is every level\'s camera but Screen transitions, Fixed Screen and Vertical Camera levels', () => {
    expect(usesDefaultCamera(big())).toBe(true)
    expect(usesDefaultCamera(base)).toBe(true)
    expect(usesDefaultCamera(big({ screenTransitions: true }))).toBe(false)
    expect(usesDefaultCamera(big({ fixedScreen: true }))).toBe(false)
    expect(usesDefaultCamera(big({ verticalCamera: true }))).toBe(false)
  })

  it('fits one screen whole and centred, whatever the device, like the room camera', () => {
    const w = createWorld(big())
    for (const [cw, ch] of [[1920, 1080], [390, 844], [1024, 768]] as const) {
      const cam = cameraFor(w, cw, ch, 0)
      const at = defaultCameraAt(w, 0)
      expect(cam.s).toBeCloseTo(Math.min(cw / 1280, ch / 720))
      expect(cam.ox).toBeCloseTo((cw - 1280 * cam.s) / 2 - at.x * cam.s)
      expect(cam.oy).toBeCloseTo((ch - 720 * cam.s) / 2 - at.y * cam.s)
    }
  })

  it('follows the player continuously instead of cutting between rooms, and never leaves the world', () => {
    const w = createWorld(big())
    put(w, 160, 400)
    expect(defaultCameraAt(w, 0)).toEqual({ x: 0, y: 400 - 360 }) // the player in the middle, the left edge held at the world's
    // Walking across where a room line would be: the camera moves a little each frame, never jumps a screen.
    let last = defaultCameraAt(w, 0).x
    for (let x = 160; x <= 2400; x += 4) {
      put(w, x, 400)
      const at = defaultCameraAt(w, 1 / 60)
      expect(Math.abs(at.x - last)).toBeLessThan(60)
      expect(at.x).toBeGreaterThanOrEqual(0)
      expect(at.x).toBeLessThanOrEqual(2560 - 1280 + 1e-6)
      last = at.x
    }
    for (let i = 0; i < 120; i++) defaultCameraAt(w, 1 / 60)
    expect(defaultCameraAt(w, 0).x).toBeCloseTo(2560 - 1280)
    // Moved across the level (a warp): a snap looks straight at him.
    put(w, 1280, 1300)
    snapCamera(w)
    expect(defaultCameraAt(w, 0)).toEqual({ x: 1280 - 640, y: 1440 - 720 })
  })

  it('a level without a screen size shows its whole world', () => {
    expect(defaultScreen({ world: { w: 1280, h: 720 } })).toEqual({ w: 1280, h: 720 })
    expect(defaultScreen({ world: { w: 1000, h: 600 }, view: { w: 1280, h: 720 } })).toEqual({ w: 1000, h: 600 })
  })
})
