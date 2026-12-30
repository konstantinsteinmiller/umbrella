// Paints the Puffy Pastel mood board through the umbrella Art Desk's Gemini window
// (its own signed-in profile, same throttle and daily ledger as the desk's queue).
//   node scripts/art/moodboard/paint.mjs [key-art pweeg enemies props worlds]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { loadConfig } from '../umbrella-desk/config.mjs'
import { Gemini } from '../umbrella-desk/gemini.mjs'

const root = resolve(import.meta.dirname, '../../..')
const dir = join(root, 'docs/design/puffy-pastel')
const cfg = loadConfig(root)

const STYLE = `STYLE — "Puffy Pastel", an ORIGINAL cute 2D platformer art style for a game called Umbrella:
- Soft, round, plush-toy shapes: every form is built from circles, ovals and capsules; no sharp corners (even spikes have rounded tips).
- Thick, even, warm dark-plum outlines (#4A2C4F) on every character and gameplay object — never black. Background scenery has NO outlines and paler values.
- Pastel candy colours at high brightness: marshmallow cream #FFE8DC, bubblegum pink #F2679A, mint #A6F0D8, butter yellow #FFE48A, lilac #CDB6FF, baby blue sky #BFE6FF.
- Polished painted finish like a premium mobile/console platformer: smooth soft cel shading, one glossy white highlight streak at the top-left of each object, a gentle plum-tinted shade at the bottom, subtle ambient occlusion. Clean, no grain, no gritty texture, no hard drop shadows.
- Faces: tall glossy oval eyes with white catchlights and pink cheek blush.
- Gameplay colours are rules: deadly = coral red #FF6F7F, solid = pebble blue #A8B6DC, bouncy = amber #FFBF5E, rewards = butter gold.
- Entirely original designs: do NOT draw any existing video-game character, enemy, logo or item from any franchise. Keep the designs exactly as in the attached reference.
- NO text, NO letters, NO labels, NO captions, NO UI, NO watermark anywhere in the picture.`

const JOBS = {
  'key-art': `Repaint the attached reference as finished, fully painted KEY ART for the game — same composition, same characters and objects in the same places, landscape 16:9.
WHAT IS IN IT: Pweeg, the hero — a small round cream marshmallow-like creature with pink oval feet, tiny round hands and blush cheeks — floating under an open umbrella (white canopy with one pink-red panel, scalloped rim, pink ball tip, J-shaped handle) inside a glowing mint-green updraft with soft chevron arrows. To the left a big puffy white cloud platform with a sleepy little face; a lilac spiky round mine creature with angry brows and a gold fuse on the far left; an arc of three gold star coins; a pink five-petal flower medallion; on the right the finish: a round strawberry-cake platform with cream frosting drips and a yellow pennant flag. Background: baby-blue sky, soft background clouds, rolling mint hills with tiny flowers.
Make it lush and inviting: depth, soft light from the top right, sparkles in the air.

${STYLE}

OUTPUT: one landscape 16:9 image, PNG if possible.`,

  pweeg: `Repaint the attached reference as a finished CHARACTER POSE SHEET of the hero Pweeg — six poses in one row, left to right, exactly matching the reference poses, on a plain soft cream background (#FFF6EC), each pose with a soft round ground shadow:
1 idle, holding the furled umbrella; 2 floating under the open umbrella; 3 free fall with arms up and feet curled; 4 terminal velocity upside down with goggle eyes and an open mouth, speed lines; 5 holding a torn broken umbrella, worried; 6 a happy win dance with the umbrella raised and sparkles.
Pweeg: a small round cream marshmallow body (the whole body is one ball, no neck), tall glossy dark oval eyes with white catchlights, pink cheek blush, a small smile, tiny round cream hands, pink bean-shaped feet. The umbrella: white canopy with one pink-red panel, scalloped rim, pink ball tip, J-handle.
The same character in every pose: same size, colours and proportions.

${STYLE}

OUTPUT: one wide image, the six poses evenly spaced in one row, PNG if possible.`,

  enemies: `Repaint the attached reference as a finished ENEMY / HAZARD SHEET — six figures in one row, left to right, exactly matching the reference, on a plain soft cream background (#FFF6EC), each with a soft round ground shadow:
1 Walldorf, deadly: a soft capsule-shaped pillar creature in coral red with two eyes stacked vertically and angry slanted brows; 2 Walldorf, solid: the same pillar in pebble blue, calm, no brows; 3 Walldorf, bouncy: the same pillar in amber, jelly-like and shiny; 4 Spiked Walldorf: coral red pillar with angry brows wearing a crown of cream spikes with red tips; 5 Plated Walldorf: coral red pillar with angry brows wearing a shiny pale-steel helmet band with gold rivets; 6 Prickbait: a round lilac mine creature with soft spikes all around, angry brows, eyes looking sideways, a small gold fuse on top.
Cute but clearly dangerous where they are deadly.

${STYLE}

OUTPUT: one wide image, the six figures evenly spaced in one row, PNG if possible.`,

  props: `Repaint the attached reference as a finished PROPS & LEVEL PIECES SHEET — the same 12 objects in the same 5-column grid positions as the reference, on a plain white background, each object alone in its own area (no boxes or frames drawn around them):
row 1: a puffy white cloud platform with a sleepy face; a dissolving cloud (dashed outline with loose puffs drifting away); a mint-green wind-current ribbon with soft upward chevrons; a golden "super stream" current with bold outlined upward arrows and sparkles; a pinwheel fan with four candy-coloured blades on a blue base.
row 2: a ladder with candy-cane striped rails and butter-yellow rungs; a row of rounded cream spikes with coral-red tips on a blue rail; two gold star coins and a pink five-petal flower medallion; a bonus-room gate shaped like a mint tulip bud tube with a pink petal rim; a candy-striped timed door with a round clock face and a pink jelly push button.
row 3: a start pad (round pebble-blue drum with a cream top and mint studs); a finish pad (round strawberry cake with cream frosting drips and a yellow pennant flag).

${STYLE}

OUTPUT: one wide image with the same grid layout as the reference, PNG if possible.`,

  worlds: `Repaint the attached reference as three finished, fully painted BACKGROUND PANORAMAS side by side, same three scenes and layout as the reference (three equal panels separated by a thin white gap):
1 "Daydream Meadow": morning baby-blue sky, a soft sun, fluffy clouds, rolling mint hills with tiny pink flowers.
2 "Candy Sunset": strawberry-peach sunset sky, a big soft sun, marshmallow towers (pink stems with cream round tops), pink hills.
3 "Lullaby Night": deep lilac-indigo night sky fading to pink, a crescent moon, twinkling stars, purple hills with golden firefly dots.
These are BACKGROUNDS: no outlines, soft painterly depth with layered parallax hills and atmospheric haze, no characters.

${STYLE}

OUTPUT: one wide image with the three panels, PNG if possible.`
}

const USAGE = join(homedir(), '.art-desk', 'usage.json')
const today = () => new Date().toISOString().slice(0, 10)
const count = () => {
  let u = {}
  try { u = JSON.parse(readFileSync(USAGE, 'utf-8')) } catch { /* first */ }
  u[today()] = (u[today()] ?? 0) + 1
  mkdirSync(dirname(USAGE), { recursive: true })
  writeFileSync(USAGE, JSON.stringify(u, null, 2))
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JOBS)
const gemini = new Gemini({ root, ...cfg.gemini, log: (l) => console.log('  ·', l) })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let first = true
for (const name of names) {
  if (!first) {
    const wait = (cfg.gemini.gapSeconds + Math.random() * cfg.gemini.jitterSeconds) * 1000
    console.log(`waiting ${(wait / 1000).toFixed(0)} s`)
    await sleep(wait)
  }
  first = false
  const ref = join(dir, 'refs', `${name}.png`)
  if (!existsSync(ref)) { console.log(`✕ ${name}: no reference`); continue }
  console.log(`▶ ${name}`)
  try {
    const { bytes } = await gemini.paint({ refFile: ref, prompt: JOBS[name], timeoutMs: cfg.gemini.timeoutSeconds * 1000, onPhase: (p) => console.log(`  ${name}: ${p}`) })
    count()
    const ext = bytes[0] === 0x89 ? 'png' : 'jpg'
    writeFileSync(join(dir, `${name}.${ext}`), bytes)
    console.log(`✓ ${name} → ${name}.${ext}`)
  } catch (e) {
    if (e.counted) count()
    console.log(`✕ ${name}: ${e.code} ${e.message}`)
    if (['SIGNED_OUT', 'CONSENT', 'QUOTA'].includes(e.code)) break
  }
}
console.log('DONE')
