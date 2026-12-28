/**
 * Parallax layers: up to four picture layers around the level, each one repeating image (a designer upload on the
 * levels bucket, like a picture board's).
 *
 *   BG3 (farthest) · BG2 · BG1 · [the level itself: the Player layer] · FG1 (in front of everything)
 *
 * A layer's `speed` is how fast it moves against the level as the camera moves (0: it stands still on screen, 1: with
 * the level, above 1: faster, as a foreground does); `axis` says which of the camera's movements it follows. It can also
 * drift on its own (`drift` px/s towards `driftDir`), like clouds. The lantern build's painted night sky stays behind BG3.
 */
import type { LevelDef, ParallaxAxis, ParallaxDir, ParallaxLayer, ParallaxSlot } from './levels'
import { PARALLAX_SLOTS } from './levels'

/** The default speed of each layer: the farther, the slower. */
export const PARALLAX_DEFAULT_SPEED: Record<ParallaxSlot, number> = { bg3: 0.2, bg2: 0.4, bg1: 0.7, fg1: 1.25 }
export const PARALLAX_SPEED_MAX = 2
export const PARALLAX_DRIFT_MAX = 400
/** The slots drawn behind the level, farthest first, and the one in front. */
export const BACK_SLOTS: ParallaxSlot[] = ['bg3', 'bg2', 'bg1']
export const FRONT_SLOTS: ParallaxSlot[] = ['fg1']

export const layerSpeed = (l: ParallaxLayer, slot: ParallaxSlot): number =>
  Math.max(0, Math.min(PARALLAX_SPEED_MAX, l.speed ?? PARALLAX_DEFAULT_SPEED[slot]))
export const layerAxis = (l: ParallaxLayer): ParallaxAxis => l.axis ?? 'both'
/** The drift as a velocity (world units per second). */
export const layerDrift = (l: ParallaxLayer): { x: number; y: number } => {
  const v = Math.max(0, Math.min(PARALLAX_DRIFT_MAX, l.drift ?? 0))
  const d: ParallaxDir = l.driftDir ?? 'left'
  return d === 'left' ? { x: -v, y: 0 } : d === 'right' ? { x: v, y: 0 } : d === 'up' ? { x: 0, y: -v } : { x: 0, y: v }
}

/**
 * Where a layer's image sits, in world units, for a camera whose visible area starts at (camX, camY) and is `viewH` tall:
 * the top-left of one tile, and its size. The image is as tall as one screen (times `scale`), its bottom on the world's
 * floor when the camera is at the bottom of the world; a layer that does not follow the camera stays put on screen.
 */
export const layerPlacement = (
  l: ParallaxLayer, slot: ParallaxSlot, img: { width: number; height: number },
  cam: { x: number; y: number }, viewH: number, world: { w: number; h: number }, time: number
): { x: number; y: number; w: number; h: number } => {
  const f = layerSpeed(l, slot)
  const axis = layerAxis(l)
  const fx = axis === 'y' ? 0 : f
  const fy = axis === 'x' ? 0 : f
  const h = viewH * Math.max(0.1, l.scale ?? 1)
  const w = (img.width / Math.max(1, img.height)) * h
  const drift = layerDrift(l)
  // A point of the layer moves (1 - f) as far as the camera does: f = 0 rides with the camera, f = 1 is the level's own.
  const x = cam.x * (1 - fx) + drift.x * time
  const camBottom = world.h - viewH
  const y = world.h - h + (cam.y - camBottom) * (1 - fy) + (l.offsetY ?? 0) + drift.y * time
  return { x, y, w, h }
}

/** The level's layers that have an image, in drawing order for one side of the level. */
export const layersOf = (level: Pick<LevelDef, 'layers'>, side: 'back' | 'front'): [ParallaxSlot, ParallaxLayer][] =>
  (side === 'back' ? BACK_SLOTS : FRONT_SLOTS).flatMap((slot) => {
    const l = level.layers?.[slot]
    return l?.image && !l.hidden ? [[slot, l] as [ParallaxSlot, ParallaxLayer]] : []
  })

/**
 * Draws one side's layers, tiled to cover the visible world box `vis` (world units; the canvas is in world transform).
 * `image` looks up an uploaded image. A layer repeats sideways always, and up and down too when it drifts that way.
 */
export const drawLayers = (
  ctx: CanvasRenderingContext2D, level: Pick<LevelDef, 'layers' | 'world'>, side: 'back' | 'front',
  vis: { x: number; y: number; w: number; h: number }, cam: { x: number; y: number }, viewH: number, time: number,
  image: (id: string | undefined) => CanvasImageSource | null
): void => {
  for (const [slot, l] of layersOf(level, side)) {
    const img = image(l.image) as (CanvasImageSource & { width: number; height: number }) | null
    if (!img || !img.width || !img.height) continue
    const p = layerPlacement(l, slot, img, cam, viewH, level.world, time)
    if (p.w < 1 || p.h < 1) continue
    const x0 = p.x + Math.floor((vis.x - p.x) / p.w) * p.w
    const tileY = layerDrift(l).y !== 0 || !!l.repeatY
    const y0 = tileY ? p.y + Math.floor((vis.y - p.y) / p.h) * p.h : p.y
    const y1 = tileY ? vis.y + vis.h : p.y + 0.5
    // One device pixel of overlap between tiles hides the seam an anti-aliased edge would leave.
    const seam = 1 / Math.max(0.01, Math.abs(ctx.getTransform?.().a ?? 1))
    ctx.save()
    ctx.globalAlpha *= Math.max(0, Math.min(1, l.opacity ?? 1))
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    for (let y = y0; y <= y1; y += p.h) {
      for (let x = x0; x < vis.x + vis.w; x += p.w) ctx.drawImage(img, x, y, p.w + seam, p.h + seam)
    }
    ctx.restore()
  }
}

export { PARALLAX_SLOTS }
