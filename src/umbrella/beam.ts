// ─── Beam-in: the spawn and respawn animation (Crash Bandicoot 3 warp room) ───
//
// A column of light drops from the top of the screen onto the start spot, the
// player streaks down it, lands with a squash and a burst of coloured
// sparkles, and the light narrows away. The scene holds the world still while
// it plays (advanceBeam from its fixed step); a world nobody called startBeam
// on (editor, thumbnails, cutscenes) draws as before.

import type { World } from './engine'

/** A level start takes its time; a respawn is quicker, so a retry is not slowed down. */
export const BEAM_SPAWN = 1.1
export const BEAM_RESPAWN = 0.8
export type BeamKind = 'spawn' | 'respawn'

/** The moments of the animation, as shares of its length. */
const COLUMN_DOWN = 0.2
const FIGURE_FROM = 0.16
export const BEAM_LANDED = 0.55
const FADE_FROM = 0.68

const beams = new WeakMap<World, { t: number; length: number }>()

export const startBeam = (w: World, kind: BeamKind): void => {
  beams.set(w, { t: 0, length: kind === 'spawn' ? BEAM_SPAWN : BEAM_RESPAWN })
}

/** How far this world's beam is (0..1), or null when none is playing. */
export const beamProgress = (w: World): number | null => {
  const b = beams.get(w)
  return b ? Math.min(1, b.t / b.length) : null
}

export const advanceBeam = (w: World, dt: number): void => {
  const b = beams.get(w)
  if (!b) return
  b.t += dt
  if (b.t >= b.length - 1e-6) beams.delete(w)
}

/** Drops a world's beam: he is simply there. */
export const endBeam = (w: World): void => { beams.delete(w) }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const span = (u: number, from: number, to: number) => clamp01((u - from) / (to - from))

export interface BeamFigure {
  /** World units above the start spot. */
  lift: number
  sx: number
  sy: number
}

/** Where and how stretched the player is at `u`; null before he shows. */
export const beamFigure = (u: number, height: number): BeamFigure | null => {
  if (u < FIGURE_FROM) return null
  if (u < BEAM_LANDED) {
    const k = span(u, FIGURE_FROM, BEAM_LANDED)
    const fall = 1 - k * k
    // A thin streak of light that fills out as it nears the ground.
    return { lift: height * fall, sx: 0.25 + 0.75 * k * k, sy: 1 + 1.4 * fall }
  }
  // Landing: one squash that springs back.
  const k = span(u, BEAM_LANDED, BEAM_LANDED + 0.2)
  const squash = Math.sin(k * Math.PI) * (1 - k * 0.4)
  return { lift: 0, sx: 1 + 0.35 * squash, sy: 1 - 0.28 * squash }
}

const COLORS = ['#5ef2ff', '#ff6bd6', '#ffe14d', '#7dff8a', '#b69bff', '#ff9d4d']
/** A fixed spread per sparkle (no Math.random: a frame draws the same twice). */
const rand = (i: number, salt: number): number => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** A four-pointed twinkle with a white heart, so it reads on a dark and on a painted sky. */
const sparkle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void => {
  if (alpha <= 0.02 || r <= 0.3) return
  ctx.globalAlpha = alpha
  for (const [size, fill] of [[r, color], [r * 0.45, '#ffffff']] as const) {
    const i = size * 0.28
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.moveTo(x, y - size)
    ctx.lineTo(x + i, y - i)
    ctx.lineTo(x + size, y)
    ctx.lineTo(x + i, y + i)
    ctx.lineTo(x, y + size)
    ctx.lineTo(x - i, y + i)
    ctx.lineTo(x - size, y)
    ctx.lineTo(x - i, y - i)
    ctx.closePath()
    ctx.fill()
  }
}

/** The light behind the player. `top`: the world y of the screen's top edge. */
export const drawBeamColumn = (ctx: CanvasRenderingContext2D, w: World, u: number, top: number): void => {
  const pl = w.player
  const x = pl.x + pl.w / 2
  const foot = pl.y + pl.h
  const from = Math.min(top, foot - 320)
  const reach = span(u, 0, COLUMN_DOWN)
  const fade = 1 - span(u, FADE_FROM, 1)
  const half = pl.w * 1.1 * (0.35 + 0.65 * reach) * fade
  if (half <= 0.5) return
  const bottom = from + (foot - from) * reach * reach
  ctx.save()
  const g = ctx.createLinearGradient(x - half, 0, x + half, 0)
  g.addColorStop(0, 'rgba(94, 242, 255, 0)')
  g.addColorStop(0.28, 'rgba(94, 242, 255, 0.45)')
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.92)')
  g.addColorStop(0.72, 'rgba(182, 155, 255, 0.45)')
  g.addColorStop(1, 'rgba(182, 155, 255, 0)')
  ctx.globalAlpha = fade
  ctx.fillStyle = g
  ctx.fillRect(x - half, from, half * 2, bottom - from)
  // Rings of light running down the column.
  ctx.lineWidth = 2.5
  for (let i = 0; i < 4; i++) {
    const k = (u * 2.6 + i / 4) % 1
    const y = from + (foot - from) * k
    if (y > bottom) continue
    ctx.globalAlpha = fade * 0.8 * k
    ctx.strokeStyle = COLORS[i % COLORS.length]!
    ctx.beginPath()
    ctx.ellipse(x, y, half * 0.8, half * 0.22, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

/** The sparkles over the player: a swirl down the column, then the burst and ring of the landing. */
export const drawBeamSparkles = (ctx: CanvasRenderingContext2D, w: World, u: number): void => {
  const pl = w.player
  const x = pl.x + pl.w / 2
  const foot = pl.y + pl.h
  const unit = pl.w
  ctx.save()
  // Swirling down around the column.
  const fade = 1 - span(u, FADE_FROM, 1)
  for (let i = 0; i < 24; i++) {
    const k = (u * 1.5 + rand(i, 1)) % 1
    const a = rand(i, 2) * Math.PI * 2 + u * 9
    const y = foot - (1 - k) * unit * 8
    sparkle(ctx, x + Math.cos(a) * unit * (0.5 + rand(i, 3) * 0.8), y + Math.sin(a) * unit * 0.2,
      unit * (0.25 + rand(i, 4) * 0.28), COLORS[i % COLORS.length]!, span(u, 0.05, COLUMN_DOWN) * fade * (0.5 + 0.5 * Math.sin(a * 3)))
  }
  const k = span(u, BEAM_LANDED, 1)
  if (u >= BEAM_LANDED && k < 1) {
    const out = 1 - (1 - k) * (1 - k)
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 3 * (1 - k) + 1
    ctx.beginPath()
    ctx.ellipse(x, foot, unit * (0.5 + 2.4 * out), unit * (0.14 + 0.5 * out), 0, 0, Math.PI * 2)
    ctx.stroke()
    // Thrown up and out from the middle of the body, falling a little.
    for (let i = 0; i < 28; i++) {
      const a = Math.PI * (1.02 + 0.96 * rand(i, 5)) + (i % 5 === 0 ? Math.PI : 0)
      // Starting around him, not on him: he stays visible as he lands.
      const d = unit * (1.3 + (0.3 + rand(i, 6) * 1.9) * out)
      sparkle(ctx, x + Math.cos(a) * d, foot - pl.h * 0.45 + Math.sin(a) * d + unit * 1.6 * k * k,
        unit * (0.32 + rand(i, 7) * 0.38) * (1 - k * 0.5), COLORS[(i + 2) % COLORS.length]!, 1 - k * k)
    }
  }
  ctx.restore()
}
