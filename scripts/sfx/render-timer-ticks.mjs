// Renders the Timed Door countdown sounds (synthesised, no source recordings):
//   src/assets/audio/timer_tick.ogg         — a seamless 1 s clock loop: tick on the second, tock on the half
//   src/assets/audio/timer_running_out.ogg  — exactly 2 s: the last two seconds, ticks quickening and rising to the end
// The game streams the loop while a timed door's countdown runs and switches to the second file at the 2 s mark
// (umbrella/countdownAudio.ts). A designer's recording can replace either file under the same name.
//
// Usage: node scripts/sfx/render-timer-ticks.mjs

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ffmpeg from 'ffmpeg-static'

const RATE = 48000
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(root, 'src', 'assets', 'audio')

// A deterministic noise source, so a re-render is byte-for-byte the same sound.
let seed = 0x2f6e2b1
const noise = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 2 ** 31 - 1
}

/** One clock tick added into `buf` at `at` seconds: a short noise click into a ringing wooden body (two damped partials). */
const tick = (buf, at, { pitch = 1, gain = 1, decay = 1 } = {}) => {
  const start = Math.round(at * RATE)
  const len = Math.round(0.09 * RATE)
  const f1 = 1850 * pitch
  const f2 = 3400 * pitch
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / RATE
    const click = i < RATE * 0.0025 ? noise() * (1 - i / (RATE * 0.0025)) * 0.55 : 0
    const body = Math.sin(2 * Math.PI * f1 * t) * Math.exp(-t * 70 * decay) * 0.7 + Math.sin(2 * Math.PI * f2 * t) * Math.exp(-t * 120 * decay) * 0.35
    // A 1 ms fade-in keeps the attack from clicking digitally.
    const attack = Math.min(1, i / (RATE * 0.001))
    buf[start + i] += (click + body * attack) * gain
  }
}

const normalise = (buf, peak) => {
  let m = 0
  for (const v of buf) m = Math.max(m, Math.abs(v))
  const k = m ? peak / m : 1
  for (let i = 0; i < buf.length; i++) buf[i] *= k
}

const wav = (buf) => {
  const data = Buffer.alloc(buf.length * 2)
  for (let i = 0; i < buf.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), i * 2)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8)
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
  h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

const encode = (buf, name) => {
  const dir = mkdtempSync(join(tmpdir(), 'umb-ticks-'))
  try {
    const src = join(dir, 'in.wav')
    writeFileSync(src, wav(buf))
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-c:a', 'libvorbis', '-q:a', '5', join(out, name)])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  console.log(`wrote src/assets/audio/${name} (${(buf.length / RATE).toFixed(2)} s)`)
}

// The loop: tick (bright) on 0, tock (lower, softer) on 0.5. The tail of each dies well inside its half second, so the loop is seamless.
const loop = new Float32Array(RATE)
tick(loop, 0, { pitch: 1.08, gain: 1 })
tick(loop, 0.5, { pitch: 0.86, gain: 0.8 })
normalise(loop, 0.5)
encode(loop, 'timer_tick.ogg')

// The last two seconds: four ticks a second, then eight, rising in pitch and loudness, the final one a little longer.
const end = new Float32Array(RATE * 2)
const hits = []
for (let t = 0; t < 1; t += 0.25) hits.push(t)
for (let t = 1; t < 2 - 1e-6; t += 0.125) hits.push(t)
hits.forEach((t, k) => {
  const u = t / 2
  tick(end, t, { pitch: 1.05 + u * 0.45, gain: 0.75 + u * 0.35, decay: k === hits.length - 1 ? 0.6 : 1.2 })
})
normalise(end, 0.62)
encode(end, 'timer_running_out.ogg')
