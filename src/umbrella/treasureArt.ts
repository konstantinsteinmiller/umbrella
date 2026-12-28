/**
 * Treasure art for the drawn game (treasures.ts): the key, the treasure chest's 4 frames (full → empty) and the locked
 * door. Flat gold and wood on a dark ink line, like the coins. The painted lantern / kite versions are on the art to-do.
 */
import type { ChestDef, PlatformDef } from './levels'
import { CHEST_H, CHEST_W, DOOR_SLIDE, KEY_H, KEY_W, chestBox, keyhole, type KeyRun } from './treasures'

const INK = '#2a1400'
const GOLD = '#f0b40c'
const GOLD_LIGHT = '#ffe066'
const GOLD_DARK = '#9a6400'
const WOOD = '#8a5a2b'
const WOOD_DARK = '#5e3a17'

/** A key centred on (x, y), turned by `angle` (radians), `s` times its size. Bow on the left, bit on the right. */
export const drawKeyShape = (ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, s = 1): void => {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(s, s)
  const w = KEY_W
  const h = KEY_H
  const bowR = h * 0.5
  const bowX = -w / 2 + bowR
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.2
  ctx.strokeStyle = INK
  ctx.fillStyle = GOLD
  // The shaft and the bit's two teeth.
  ctx.beginPath()
  ctx.rect(bowX, -h * 0.12, w - bowR, h * 0.24)
  ctx.rect(w / 2 - h * 0.36, h * 0.12, h * 0.16, h * 0.3)
  ctx.rect(w / 2 - h * 0.7, h * 0.12, h * 0.14, h * 0.22)
  ctx.fill()
  ctx.stroke()
  // The bow: a ring with a hole.
  ctx.beginPath()
  ctx.arc(bowX, 0, bowR, 0, Math.PI * 2)
  ctx.arc(bowX, 0, bowR * 0.45, 0, Math.PI * 2, true)
  ctx.fill('evenodd')
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(bowX, 0, bowR * 0.45, 0, Math.PI * 2)
  ctx.stroke()
  // A highlight along the top.
  ctx.strokeStyle = GOLD_LIGHT
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(bowX, 0, bowR * 0.75, Math.PI * 1.1, Math.PI * 1.6)
  ctx.moveTo(bowX + bowR + 2, -h * 0.05)
  ctx.lineTo(w / 2 - 3, -h * 0.05)
  ctx.stroke()
  ctx.restore()
}

/** A key as the world has it now: lying at its spot (bobbing, turned as placed), following (hopping), flying, turning. */
export const drawKeyRun = (ctx: CanvasRenderingContext2D, k: KeyRun, placedDeg: number, time: number): void => {
  if (k.state === 'used') return
  if (k.state === 'idle') {
    drawKeyShape(ctx, k.x, k.y + Math.sin(time * 2.6 + k.x * 0.01) * 2, (placedDeg * Math.PI) / 180)
    return
  }
  if (k.state === 'follow') {
    const hop = Math.abs(Math.sin(k.hop))
    drawKeyShape(ctx, k.x, k.y - hop * 9, Math.sin(k.hop) * 0.18)
    return
  }
  // Flying in, then turning in the lock (a quarter turn).
  const turn = k.state === 'turn' ? Math.min(1, k.t / 0.4) : 0
  drawKeyShape(ctx, k.x, k.y, 0, 1 - 0.15 * turn)
  if (turn > 0) {
    ctx.save()
    ctx.globalAlpha = 0.6 * (1 - turn)
    ctx.strokeStyle = GOLD_LIGHT
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(k.x, k.y, KEY_W * (0.5 + turn * 0.4), -Math.PI / 2, -Math.PI / 2 + turn * Math.PI / 2)
    ctx.stroke()
    ctx.restore()
  }
}

/** A treasure chest standing on (x, y), lid open, its heap of gold by `frame` (0 full … 3 empty). */
export const drawChest = (ctx: CanvasRenderingContext2D, c: ChestDef, frame: 0 | 1 | 2 | 3, time: number): void => {
  const b = chestBox(c)
  const w = CHEST_W
  const h = CHEST_H
  const bodyY = b.y + h * 0.42
  const bodyH = h * 0.58
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2.4
  ctx.strokeStyle = INK
  // The lid, tipped back behind the box.
  ctx.fillStyle = WOOD_DARK
  ctx.beginPath()
  ctx.moveTo(b.x + 3, bodyY)
  ctx.lineTo(b.x - 2, b.y + h * 0.06)
  ctx.quadraticCurveTo(b.x + w / 2, b.y - h * 0.16, b.x + w + 2, b.y + h * 0.06)
  ctx.lineTo(b.x + w - 3, bodyY)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // The inside, dark.
  ctx.fillStyle = '#1b0e04'
  ctx.fillRect(b.x + 4, bodyY - 5, w - 8, 8)
  // The heap: high and glinting when full, lower each frame, gone when empty.
  const heap = [h * 0.42, h * 0.27, h * 0.13, 0][frame]!
  if (heap > 0) {
    ctx.fillStyle = GOLD
    ctx.beginPath()
    ctx.moveTo(b.x + 5, bodyY + 2)
    ctx.quadraticCurveTo(b.x + w * 0.22, bodyY - heap * 0.9, b.x + w * 0.5, bodyY - heap)
    ctx.quadraticCurveTo(b.x + w * 0.78, bodyY - heap * 0.9, b.x + w - 5, bodyY + 2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Coins on the heap.
    ctx.fillStyle = GOLD_LIGHT
    ctx.lineWidth = 1.4
    const coins = frame === 0 ? 7 : frame === 1 ? 4 : 2
    for (let i = 0; i < coins; i++) {
      const u = (i + 0.5) / coins
      const cx = b.x + 10 + u * (w - 20)
      const cy = bodyY - heap * (1 - Math.pow(2 * u - 1, 2)) * 0.8 + 3
      ctx.beginPath()
      ctx.ellipse(cx, cy, 4.2, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    // A glint that wanders over a full heap.
    if (frame <= 1) {
      const gx = b.x + w * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(time * 1.7)))
      const gy = bodyY - heap * 0.75
      const a = 0.5 + 0.5 * Math.sin(time * 5)
      ctx.strokeStyle = `rgba(255,255,240,${0.4 + 0.6 * a})`
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(gx - 5, gy); ctx.lineTo(gx + 5, gy)
      ctx.moveTo(gx, gy - 5); ctx.lineTo(gx, gy + 5)
      ctx.stroke()
    }
  }
  // The box: wood with gold bands and a lock plate.
  ctx.strokeStyle = INK
  ctx.lineWidth = 2.4
  ctx.fillStyle = WOOD
  ctx.beginPath()
  ctx.rect(b.x, bodyY, w, bodyH)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = WOOD_DARK
  ctx.fillRect(b.x + 2, bodyY + bodyH * 0.5, w - 4, 2)
  ctx.fillStyle = GOLD
  ctx.lineWidth = 1.8
  for (const bx of [b.x + 6, b.x + w - 12]) {
    ctx.beginPath()
    ctx.rect(bx, bodyY, 6, bodyH)
    ctx.fill()
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.rect(b.x + w / 2 - 6, bodyY + 4, 12, 13)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.arc(b.x + w / 2, bodyY + 9, 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(b.x + w / 2 - 1, bodyY + 9, 2, 5)
  // The rim of the box.
  ctx.fillStyle = GOLD_DARK
  ctx.strokeStyle = INK
  ctx.beginPath()
  ctx.rect(b.x - 2, bodyY - 3, w + 4, 5)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** A locked door: a wooden slab with iron straps and a gold lock plate; once opened it slides up into its lintel. */
export const drawLockedDoor = (ctx: CanvasRenderingContext2D, p: PlatformDef & { unlockedAt?: number }, time: number): void => {
  const opened = p.unlockedAt === undefined ? 0 : Math.min(1, Math.max(0, (time - p.unlockedAt) / DOOR_SLIDE))
  const h = p.h * (1 - opened * opened)
  ctx.save()
  ctx.lineJoin = 'round'
  if (h > 0.5) {
    ctx.beginPath()
    ctx.rect(p.x, p.y, p.w, h)
    ctx.save()
    ctx.clip()
    // The slab slides up: its bottom part shows, rising.
    const top = p.y + h - p.h
    ctx.fillStyle = WOOD
    ctx.fillRect(p.x, top, p.w, p.h)
    ctx.fillStyle = WOOD_DARK
    for (let x = p.x + p.w / 3; x < p.x + p.w - 2; x += p.w / 3) ctx.fillRect(x - 1, top, 2, p.h)
    ctx.fillStyle = '#3b3b46'
    for (const f of [0.18, 0.82]) ctx.fillRect(p.x, top + p.h * f - 4, p.w, 8)
    // The lock plate at the keyhole, if it is still in view.
    const kh = keyhole(p)
    const ky = kh.y - opened * opened * p.h
    const r = Math.min(p.w, p.h) * 0.28
    if (r > 4) {
      ctx.fillStyle = GOLD
      ctx.strokeStyle = INK
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.arc(kh.x, ky, Math.min(r, 16), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = INK
      const kr = Math.min(r, 16)
      ctx.beginPath()
      ctx.arc(kh.x, ky - kr * 0.18, kr * 0.26, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(kh.x - kr * 0.16, ky - kr * 0.1)
      ctx.lineTo(kh.x + kr * 0.16, ky - kr * 0.1)
      ctx.lineTo(kh.x + kr * 0.24, ky + kr * 0.5)
      ctx.lineTo(kh.x - kr * 0.24, ky + kr * 0.5)
      ctx.closePath()
      ctx.fill()
      // Still locked: a slow gold shimmer around the plate draws the eye.
      if (p.unlockedAt === undefined) {
        ctx.strokeStyle = `rgba(255,224,102,${0.35 + 0.3 * Math.sin(time * 3)})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(kh.x, ky, kr + 4, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.restore()
    ctx.strokeStyle = INK
    ctx.lineWidth = 2.4
    ctx.strokeRect(p.x, p.y, p.w, h)
  }
  // The lintel it slides into.
  ctx.fillStyle = '#3b3b46'
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.rect(p.x - 6, p.y - 8, p.w + 12, 8)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

