/**
 * In-game markers for ladder warp points (ladderWarp.ts), in the indicator language of the `safe` mark: three thin
 * arcs turning round the warp point, no fill, flat green on a dark ink line, and a chevron inside showing the way to
 * climb that sets it off (up out of a top, down to a foot, either way past a middle). Only the arcs move; with reduced
 * motion they stand still.
 */
import type { LadderPoint } from './levels'
import type { LadderWarpMark } from './ladderWarp'

const INK = '#0d1018'
export const WARP_MARK_COLOR = '#4ade80'
const TAU = Math.PI * 2

const reducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))

/** The path just drawn: a dark ink line round it, flat colour in it. */
const pen = (c: CanvasRenderingContext2D, ink: number, alpha: number): void => {
  c.lineJoin = 'round'
  c.globalAlpha = 0.85 * alpha
  c.strokeStyle = INK
  c.lineWidth = ink * 2
  c.stroke()
  c.globalAlpha = alpha
  c.fillStyle = WARP_MARK_COLOR
  c.fill('evenodd')
}

/** Three arcs of the band from `ri` to `ro`, each covering two thirds of its share, turned by `turn`. */
const arcs = (c: CanvasRenderingContext2D, x: number, y: number, ri: number, ro: number, turn: number): void => {
  const half = (Math.PI / 3) * 0.66
  c.beginPath()
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * TAU
    c.moveTo(x + Math.cos(a - half) * ro, y + Math.sin(a - half) * ro)
    c.arc(x, y, ro, a - half, a + half)
    c.arc(x, y, ri, a + half, a - half, true)
    c.closePath()
  }
}

/** A thick chevron centred on (x, cy), `s` wide, pointing up (dir -1) or down (dir 1). */
const chevron = (c: CanvasRenderingContext2D, x: number, cy: number, s: number, dir: -1 | 1): void => {
  const h = s * 0.5
  const t = s * 0.26
  const tip = cy + dir * h * 0.5
  const back = cy - dir * h * 0.5
  c.beginPath()
  c.moveTo(x, tip)
  c.lineTo(x + s / 2, back)
  c.lineTo(x + s / 2 - t * 0.7, back - dir * t * 0.55)
  c.lineTo(x, tip - dir * t)
  c.lineTo(x - s / 2 + t * 0.7, back - dir * t * 0.55)
  c.lineTo(x - s / 2, back)
  c.closePath()
}

/** The way a warp point is climbed into: up out of a top, down to a foot, both ways past a middle. */
export const warpMarkArrows = (p: LadderPoint): (-1 | 1)[] => (p === 'top' ? [-1] : p === 'bottom' ? [1] : [-1, 1])

/** One warp point's marker. `time` is any steady clock (s). */
export const drawLadderWarpMark = (c: CanvasRenderingContext2D, m: LadderWarpMark, time: number): void => {
  const rim = clamp(m.r * 0.16, 4, 6)
  const ink = clamp(rim * 0.45, 1.6, 2.5)
  c.save()
  arcs(c, m.x, m.y, m.r - rim, m.r, reducedMotion() ? 0.5 : time * 0.9)
  pen(c, ink, 1)
  const dirs = warpMarkArrows(m.point)
  const s = m.r * 0.78
  if (dirs.length === 1) chevron(c, m.x, m.y, s, dirs[0]!)
  else {
    // Two chevrons well apart (up above, down below): close together they read as one diamond.
    chevron(c, m.x, m.y - s * 0.46, s * 0.72, -1)
    pen(c, ink, 1)
    chevron(c, m.x, m.y + s * 0.46, s * 0.72, 1)
  }
  pen(c, ink, 1)
  c.restore()
}
