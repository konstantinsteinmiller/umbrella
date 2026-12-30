// ─── The 24 GDD levels (src/assets/art/levels_*.png) ────────────────────
//
// World coordinates: y grows downward. Levels 1–9 are one 1280×720 screen;
// 10–12 are larger worlds the camera zooms out to fit ("far away").

import { FIN, MINE, P, PILLAR, SCREEN, SPIKES, SUPER, UP, WIND } from './levelKit'

export type Vec = { x: number; y: number }

/** How a platform moves. Position is the platform's CENTRE at time t. */
export type Motion =
  | { kind: 'static' }
  /** Ping-pong between two centres; `period` is a full there-and-back. `phase`: where in that
   *  cycle it starts, in degrees of the cycle (0, the default, starts at `a`; 180 starts at `b`). */
  | { kind: 'line'; a: Vec; b: Vec; period: number; phase?: number }
  /** Orbit around `center`, clockwise on screen. `phase`: where on the circle it
   *  is at time 0 (so where it spawns), in degrees clockwise from the right
   *  (3 o'clock = 0, the default; 90 = bottom). */
  | { kind: 'circle'; center: Vec; radius: number; period: number; phase?: number }
  /** Pendulum hanging from `pivot`, swinging ±`amplitude` radians. `angle`: the
   *  whole arc turned clockwise around `pivot`, in degrees (0, the default, hangs
   *  straight down; 90 points left, 180 stands straight up). `phase`: where in its swing it starts,
   *  in degrees of the cycle (0, the default, starts in the middle swinging one way; 90 at one end). */
  | { kind: 'swing'; pivot: Vec; radius: number; amplitude: number; period: number; angle?: number; phase?: number }
  /** Rest at `a`, strike to `b` fast, hold, pull back slowly; repeats every `period`. */
  | {
      kind: 'lunge'; a: Vec; b: Vec; period: number
      /** Where in the repeating cycle it starts, in degrees of the cycle (not for a triggered one). */
      phase?: number
      /** Strike speed multiplier (1 = the tuning's strike time; 2 = twice as fast). */
      speed?: number
      /** Thwomp mode: rest at `a` until the player is airborne within `radius`
       *  of it, then strike once (strike, hold, pull back) and wait again. */
      trigger?: boolean
      radius?: number
      /** Thwomp zone: a rectangle in front of the enemy (toward `b`), `reach` px long past
       *  its front edge and `zoneWidth` px wide (default: its own height plus a margin).
       *  When set it replaces the circular `radius`. */
      reach?: number
      zoneWidth?: number
    }
  /** Wait `delay` s at `a`, glide to `b` over `duration` s, then stay. */
  | { kind: 'arrive'; a: Vec; b: Vec; delay: number; duration: number }
  /** Enemies: slowly track the player at `speed` px/s. With `a`/`b` it keeps to that
   *  path and slides to the point nearest the player (it blocks his way); `axis`
   *  locks free tracking to one direction. Starts where it is placed. */
  | { kind: 'follow'; speed: number; a?: Vec; b?: Vec; axis?: 'x' | 'y' }

export interface PlatformDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  x: number
  y: number
  w: number
  h: number
  finish?: boolean
  /** Drawn as a cloud (a simple cloud outline, a paper cloud in the lantern build). It plays like any platform. */
  cloud?: boolean
  /** A cloud drawn with a thin black outline (absent: no outline, the default). */
  outline?: boolean
  /** A removable cloud (a `cloud` only): a bank of puffs that blocks nothing. Whatever the player (or his open umbrella)
   *  touches vanishes (for good, or until `returnAfter`), so a secret can hide behind it and be found by walking or flying through. May be turned. */
  vanish?: boolean
  /** With `vanish`: drawn exactly like a normal cloud (not as puffs), so it can hide a path. Whatever is touched
   *  melts away in a round hole; the rest of the cloud stays. */
  camouflage?: boolean
  /** With `vanish`: seconds after the player has left the cloud when everything that melted comes back (fading in). Absent / 0: it never returns. */
  returnAfter?: number
  /** A ledge you can jump up through from below and stand on (not a finish, not turned): it only stops a fall from above. */
  oneWay?: boolean
  /** Opening the umbrella while standing on it sinks the player through (not a finish, not turned). Combine with `oneWay`
   *  for a ledge you pass going up and can also drop through. */
  dropThrough?: boolean
  /** Turned by this many degrees (clockwise, about its centre); absent or 0: upright. A turned platform
   *  is solid along its slanted faces; a finish pad is never turned. */
  angle?: number
  motion?: Motion
  /** A locked door (treasures.ts): solid until a carried key reaches it; then it slides up into its lintel. */
  lock?: boolean
  /** A slippery slope (a turned platform): he can neither stand nor walk on it and slides down its face, counted as in
   *  the air, so the umbrella can open and float him off. No effect on an upright platform. */
  slippery?: boolean
  /** Switched by the buttons of this channel: solid only while the channel is on
   *  (or only while it is off, with `whenOff`). Absent: always there. */
  channel?: number
  whenOff?: boolean
  /** With a `channel`: the channel switches the platform's MOTION, not its presence. It is always there and solid, glides
   *  while the channel is on (or off, with `whenOff`) and stands still otherwise, taking up again where it stopped. */
  switchMotion?: boolean
  /** A countdown door (with a `channel`, not turned or moving): shut while the channel is off; when it turns on the door
   *  swings open (nothing left of it) and then lowers from its top edge as the countdown runs, shut again at 0. */
  closing?: boolean
  /** Drawn as a door: a lintel across the top and a rung-ed door body hanging from it (with `closing`). */
  door?: boolean
}

/** A floor button: touching it switches its channel. Without `duration` each press
 *  toggles the channel; with it the channel turns on for `duration` s, then off. */
export interface ButtonDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  x: number
  y: number
  w: number
  h: number
  channel: number
  duration?: number
  /** One-time only: it works the first time it is pressed and never again (a toggle stays as that press left it). */
  once?: boolean
  /** The Timed Door cutscene this button plays when its countdown opens a door (doorCutscene.ts). Absent: on, default times. */
  cutscene?: DoorCutsceneDef
}

/** A Timed Door cutscene: pressing a timed door's button freezes the game, the camera pans to the door (or cuts to it when it
 *  is a full screen away or more), holds while the door opens, goes back, and the game runs on with the countdown starting
 *  then. Every time in seconds; absent fields take DOOR_CUTSCENE_DEFAULTS. */
export interface DoorCutsceneDef {
  /** No cutscene: the countdown starts at once, as before. */
  off?: boolean
  /** The camera's move to the door, and back (s). */
  pan?: number
  /** How long the camera rests on the door, the door opening included (s). */
  hold?: number
  /** How long the door takes to open, inside the hold (s). */
  open?: number
}
export const DOOR_CUTSCENE_DEFAULTS = { pan: 0.6, hold: 1.5, open: 0.5 } as const
/** The editor's input ranges for the cutscene times (s). */
export const DOOR_CUTSCENE_MAX = 10

/** A Death Zone: a box that resets the player (to the level start, or the last checkpoint) the moment he touches it, like a
 *  fall out of the world. Placed off screen, so a fall need not run on for screens before it ends. Invisible in play. */
export interface DeathZoneDef { x: number; y: number; w: number; h: number }

/** A camera constraint: one edge of one room (a `view`-sized cell of the level's screen grid) that the camera never shows
 *  past. `v`: the vertical edge on the LEFT of room (col, row); `h`: the horizontal edge on the TOP of room (col, row). The
 *  player can still cross it; the camera stays in the room it is in until he stands on ground beyond it, dies or warps. */
export interface CameraWall { dir: 'v' | 'h'; col: number; row: number }

/** A timer: a box that counts down `duration` s and holds its output `channel` on meanwhile (off again at 0), so a door,
 *  platform or current on that channel is open / active until the time is up. It starts when the `trigger` channel (a
 *  button's) turns on, and, with `onCollision`, when the player touches the box. Starting it again restarts the count. */
export interface TimerDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  x: number
  y: number
  w: number
  h: number
  /** The channel it sends: on while counting down. */
  channel: number
  /** Countdown length in seconds. */
  duration: number
  /** A button channel that starts the countdown when it turns on (absent: no button starts it). */
  trigger?: number
  /** The player touching the timer's box starts it. */
  onCollision?: boolean
  /** The countdown begins when the player LEAVES: while he stands on the trigger button (or in the box, with
   *  `onCollision`) the channel stays on, the door stays open and the timer shows its full time. Absent: it counts at once. */
  onRelease?: boolean
  /** Drawn in the game (a box and a clock). Absent: invisible in play; the editor always shows it. */
  visible?: boolean
  /** The Timed Door cutscene this timer plays when its countdown opens a door. Absent: on, default times. */
  cutscene?: DoorCutsceneDef
}

/** A ladder: the player passes through it, grabs it (on the ground or in mid-air) with Up / Down, climbs up slowly and
 *  slides down fast, and can stand on its top edge (a one-way ledge: it only stops a fall from above). */
/** A ladder's warp points: its top, its middle and its foot. */
export type LadderPoint = 'top' | 'middle' | 'bottom'
export const LADDER_POINTS: LadderPoint[] = ['top', 'middle', 'bottom']
/** Where a ladder warp point leads: a point on another ladder (index into level.ladders). */
export interface LadderLink { ladder: number; point: LadderPoint }
export interface LadderDef {
  x: number; y: number; w: number; h: number
  /** Ladder warps (ladderWarp.ts): a point leads to a point on another ladder, both ways. Absent: an ordinary ladder. */
  warps?: Partial<Record<LadderPoint, LadderLink>>
  /** Its warps cut straight to the other ladder, without the black fade. */
  warpCut?: boolean
}
export const LADDER_W = 44
export const LADDER_H = 200

/** A checkpoint flag standing on (x, y): touch it and a death respawns you there. */
export interface CheckpointDef { x: number; y: number }

/** What a collectible looks like; they all count the same. */
export type CollectShape = 'star' | 'umbrella' | 'cloud'
export const COLLECT_SHAPES: CollectShape[] = ['umbrella', 'star', 'cloud']
export const DEFAULT_COLLECT_SHAPE: CollectShape = 'umbrella'
/** A collectible (a star, golden umbrella or golden cloud) centred on (x, y): touch it to collect it;
 *  a level remembers the best count. */
export interface StarDef { x: number; y: number; shape?: CollectShape }

/** A common coin centred on (x, y): each pickup adds one to the player's wallet (the wealth counter, kept for good; it pays
 *  out again on every run of the level). `group`: coins placed together in the editor (one drag) share a number, so a
 *  click there selects them all. Absent: a coin of its own. */
export interface CoinDef { x: number; y: number; group?: number }

/** Parallax layers (parallax.ts): BG3 farthest … BG1 behind the level, FG1 in front of it. */
export type ParallaxSlot = 'bg3' | 'bg2' | 'bg1' | 'fg1'
export const PARALLAX_SLOTS: ParallaxSlot[] = ['bg3', 'bg2', 'bg1', 'fg1']
/** Which of the camera's movements a layer follows (at its own speed): sideways, up and down, or both. */
export type ParallaxAxis = 'x' | 'y' | 'both'
export type ParallaxDir = 'left' | 'right' | 'up' | 'down'
export interface ParallaxLayer {
  /** The repeating image (an id on the levels bucket, like a picture board's). Absent: the layer shows nothing. */
  image?: string
  /** Against the level as the camera moves: 0 stands still on screen, 1 moves with the level, up to 2. Absent: the slot's default. */
  speed?: number
  /** Absent: 'both'. */
  axis?: ParallaxAxis
  /** Drifting on its own (world px/s; absent / 0: still) towards `driftDir` (absent: left). */
  drift?: number
  driftDir?: ParallaxDir
  /** The image's height in screens (absent: 1). */
  scale?: number
  /** Moves the image down (+) or up (−) from its place on the floor (world px). */
  offsetY?: number
  /** 0…1 (absent: 1). */
  opacity?: number
  /** Repeats up and down too (it always does while drifting up or down). */
  repeatY?: boolean
  /** Switched off for now (kept with its settings). */
  hidden?: boolean
}

/** A key (treasures.ts) centred on (x, y), lying turned by `angle` (0, 90, 180, 270°; absent: 0): touched, it follows the
 *  player and opens the first locked door he comes near. */
export interface KeyDef { x: number; y: number; angle?: KeyAngle }
export type KeyAngle = 0 | 90 | 180 | 270
export const KEY_ANGLES: KeyAngle[] = [0, 90, 180, 270]
/** A treasure chest (treasures.ts) standing on (x, y): near it, its `gold` streams into the coin counter; touched, it pays
 *  the rest plus its `bonus`. Absent: 5000 and 500. */
export interface ChestDef { x: number; y: number; gold?: number; bonus?: number }
/** The most gold (or bonus) one chest may hold. */
export const CHEST_MAX = 99_999
/** At most this many coins in one level (a shared level is untrusted, and a drag in the editor stops here too). */
export const MAX_COINS = 2000

/** The six medallions: one may hide in a level, to be set into a secret door's facet later. */
export type MedallionColor = 'red' | 'blue' | 'green' | 'purple' | 'pink' | 'orange'
export const MEDALLION_COLORS: MedallionColor[] = ['red', 'blue', 'green', 'purple', 'pink', 'orange']
/** The medallion's own colours: its face, a lit rim and a deep rim shade. */
export const MEDALLION_PAINT: Record<MedallionColor, { face: string; lit: string; deep: string }> = {
  red: { face: '#e0453a', lit: '#ff9a86', deep: '#8f1f1c' },
  blue: { face: '#3f7fe0', lit: '#9cc4ff', deep: '#1b3f8f' },
  green: { face: '#3fb768', lit: '#a2f0b8', deep: '#1a6a3a' },
  purple: { face: '#8c52d6', lit: '#cfa8ff', deep: '#47228f' },
  pink: { face: '#ee6fae', lit: '#ffc0dd', deep: '#9c2d68' },
  orange: { face: '#f08a2a', lit: '#ffc88a', deep: '#9a4a0a' }
}
/** A medallion coin centred on (x, y): touch it to collect it (at most one per level; finishing the level keeps it). */
export interface MedallionDef { x: number; y: number; color: MedallionColor }

/** A warp pipe (like Mario's green tubes): touch it to drop into the campaign level `to` (a level id),
 *  a challenge level. Winning there brings the player back out of the pipe; the challenge is then
 *  open in the level selector. Only the campaign honours gates. */
export interface GateDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  x: number; y: number; w: number; h: number; to: number
  /** Index of another gate in the same level: opening the umbrella here carries the player out of that
   *  one instead of into the challenge `to` (works in every mode, nothing is reloaded). */
  link?: number
  /** A room trigger (with `link`): touching the box, umbrella shut or open, moves the player to the linked gate at once
   *  behind a black fade. Invisible in play. Without `link` it is only a place to arrive at. */
  instant?: boolean
  /** On the sending trigger: he arrives with the umbrella open if he is in the air (landing shuts it); absent: umbrella shut. */
  arriveOpen?: boolean
  /** A Player Warp (`instant` with `link`) fired by a channel instead of by touch: when a button (or timer) switches this
   *  channel on, the player is moved to the exit, wherever he is. Absent: touching the box fires it. */
  channel?: number
  /** A Player Warp that cuts straight to the exit, without the black fade. Absent: the fade. */
  cut?: boolean
  /** A Player Warp drawn in the game (its blue box and arrow), like a visible Timed trigger. Absent: invisible in play; the editor always shows it. */
  visible?: boolean
}

/** A hint board: a paper board hung from two lanterns showing the SPACE key and a big arrow pointing
 *  down ("press Space to drop"). Pure decoration: nothing collides with it. */
export type SignKind = 'drop' | 'float'
export interface SignDef { x: number; y: number; w: number; h: number; /** Absent: 'drop'. 'float': Pweeg under his open umbrella. */ kind?: SignKind }
export const SIGN_W = 120
export const SIGN_H = 170
export const SIGN_KINDS: SignKind[] = ['drop', 'float']

/** A standalone arrow: the big black marker arrow of the hint board, placed on its own (as many as the level
 *  needs). Decoration only. `x`, `y`: its centre; `size`: the side of the box it is drawn in; `angle`: where it
 *  points, in degrees clockwise (0 = up, 90 = right, 180 = down; absent: down, like the board's own). */
export interface ArrowDef { x: number; y: number; size: number; angle?: number }
export const ARROW_SIZE = 90
export const ARROW_DEFAULT_ANGLE = 180
/** A picture board: an image holder in the look of the hint board, for the tutorial levels' instruction images.
 *  `image`: the id of an image in the levels bucket (levelImages.ts); absent: an empty holder. `frame: false`
 *  draws the picture alone, without the paper board. Decoration only. */
export interface PictureDef {
  x: number; y: number; w: number; h: number; image?: string; frame?: boolean
  /** Hang from two ropes above the screen's top edge and sway in the wind. Absent / false: the board stands still, no ropes. */
  ropes?: boolean
  /** Turned by this many degrees clockwise about its centre (absent / 0: upright). Decoration only. */
  angle?: number
  /** The space between the board's edge and the image, in world units. Absent: the default (14, less on a small board);
   *  0: no padding, the image fills the whole board. Not used without the paper board (`frame: false`). */
  pad?: number
}
export const PICTURE_PAD_MAX = 60

/** A controls board: an animated how-to-play lesson hung like a picture board, for the first levels. Which controls it shows
 *  (a finger and an infinity line, or the arrow / letter keys; the SPACE key or the umbrella button) follows the device the
 *  player has. `move`: steering; `auto`: stepping off a ledge opens the umbrella by itself; `toggle`: the umbrella button / key
 *  opens and shuts it. Decoration only. */
export type LessonKind = 'move' | 'auto' | 'toggle'
export const LESSON_KINDS: LessonKind[] = ['move', 'auto', 'toggle']
export interface LessonDef {
  x: number; y: number; w: number; h: number; kind: LessonKind
  /** Hang from two ropes above the screen's top edge and sway in the wind. Absent / false: the board stands still, no ropes. */
  ropes?: boolean
}
export const LESSON_W = 280
export const LESSON_H = 180
export const PICTURE_W = 200
export const PICTURE_H = 140
export const isSoundId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v)
export const isImageId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{24}$/.test(v)

/** The game events whose sound a level can replace with an uploaded file. */
export type LevelSoundSlot = 'open' | 'close' | 'land' | 'win' | 'splat' | 'hit' | 'out' | 'break' | 'button' | 'checkpoint' | 'star' | 'medallion' | 'puff' | 'gate'
export const LEVEL_SOUND_SLOTS: LevelSoundSlot[] = ['open', 'close', 'land', 'win', 'splat', 'hit', 'out', 'break', 'button', 'checkpoint', 'star', 'medallion', 'puff', 'gate']

/** How many button channels the editor offers (each has its own colour). */
export const CHANNELS = 6

export type WindDir = 'up' | 'down' | 'left' | 'right'

export interface WindDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  x: number
  y: number
  w: number
  h: number
  dir: WindDir
  /** Speed the wind pushes an open umbrella to (px/s). */
  speed: number
  /** Super Stream: much faster, builds up slowly, can splat you on a ceiling. */
  super?: boolean
  /** While this button channel is on the current takes `switched`'s direction and/or
   *  speed instead (speed 0: the current stops). */
  channel?: number
  switched?: { dir?: WindDir; speed?: number }
  /** Periodic gusts (windGust.ts): it blows `blow` s, is calm `calm` s, over and over. Absent: it always blows. */
  gust?: WindGust
}

/** A current's gust cycle (seconds): blowing, then calm; `delay` holds the first gust back (absent: 0). */
export interface WindGust { blow: number; calm: number; delay?: number }

/** Touching any hazard resets the level. Mines are circles inscribed in their box. */
export type HazardKind = 'pillar' | 'mine' | 'spikes' | 'fan'

/** A Walldorf's touch: deadly (resets the level), solid (a block to stand on) or
 *  bounce (a pinball bumper that throws Pweeg back; harder while it charges). */
export type WalldorfContact = 'deadly' | 'solid' | 'bounce'

export interface HazardDef {
  /** Collision inset in px: the hitbox is this much smaller than the drawing on every side (negative: bigger). Absent: the drawing. */
  inset?: number
  kind: HazardKind
  x: number
  y: number
  w: number
  h: number
  motion?: Motion
  /** Not deadly: a solid block you can bump into and stand on. Older levels' way of
   *  saying `contact: 'solid'`; still read. */
  harmless?: boolean
  /** Walldorfs only — what touching it does (absent: `harmless` decides, else deadly). */
  contact?: WalldorfContact
  /** Bouncy Walldorf: how hard it throws Pweeg off (px/s; absent: the tuning default). */
  bounce?: number
  /** Spikes only: which way the points face. */
  facing?: 'up' | 'down'
  /** Spikes only: the points' direction in degrees, clockwise, 0 = up (absent: `facing` decides). */
  angle?: number
  /** A deadly Walldorf's armour against a stomp (landing on it from above). Absent: none, a stomp hurts it and Pweeg
   *  bounces off; 'spiked': landing on it is as deadly as any touch; 'plated': Pweeg bounces off and it takes no harm.
   *  Mines, spikes and ventilators can never be stomped. */
  armor?: EnemyArmor
  /** Stomps to defeat: how many stomps it withstands before it is defeated (absent: 1). */
  stomps?: number
}
export type EnemyArmor = 'spiked' | 'plated'
export const MAX_STOMPS = 99
/** Stomps to defeat from untrusted data: a whole number in 1…MAX_STOMPS (absent or bad: 1). */
export const stompsOf = (h: { stomps?: unknown }): number =>
  typeof h.stomps === 'number' && Number.isFinite(h.stomps) ? Math.max(1, Math.min(MAX_STOMPS, Math.round(h.stomps))) : 1

export interface LevelDef {
  id: number
  world: { w: number; h: number }
  /** One screen, in world units: when smaller than the world the camera
   *  scrolls with the player. Absent: the whole world is shown at once. */
  view?: { w: number; h: number }
  spawn: Vec
  /** The player starts with the umbrella already open. */
  spawnOpen?: boolean
  /** Auto Open off: stepping off a ledge leaves the umbrella shut (he falls until the player opens it). Absent: it opens by itself. */
  noAutoOpen?: boolean
  platforms: PlatformDef[]
  winds: WindDef[]
  hazards?: HazardDef[]
  buttons?: ButtonDef[]
  timers?: TimerDef[]
  /** Ladders (climbed with Up / Down). */
  ladders?: LadderDef[]
  checkpoints?: CheckpointDef[]
  stars?: StarDef[]
  /** Common coins: the wallet's (absent: none). */
  coins?: CoinDef[]
  /** Parallax layers around the level (parallax.ts; absent: none). */
  layers?: Partial<Record<ParallaxSlot, ParallaxLayer>>
  /** Keys and treasure chests (treasures.ts; absent: none). */
  keys?: KeyDef[]
  chests?: ChestDef[]
  /** The level's one medallion coin (absent: none). */
  medallion?: MedallionDef
  gates?: GateDef[]
  /** Hint boards (decoration). */
  signs?: SignDef[]
  /** Standalone marker arrows (decoration). */
  arrows?: ArrowDef[]
  /** Picture boards: image holders for instruction images (decoration). */
  pictures?: PictureDef[]
  /** Controls boards: animated how-to-play lessons (decoration). */
  lessons?: LessonDef[]
  /** Death Zones: touching one resets the player like a fall out of the world. */
  deathZones?: DeathZoneDef[]
  /** Camera constraints: room edges the camera never shows past (the default camera on a scrolling level). */
  cameraWalls?: CameraWall[]
  /** Sound effects the designer uploaded (.ogg, levelSounds.ts): the id of a file in the levels bucket per game event,
   *  played instead of the built-in sound on this level. */
  sounds?: Partial<Record<LevelSoundSlot, string>>
  /** Seconds to reach the finish, counted from the spawn (timeStars.ts): running out restarts the
   *  level at the spawn, and the time left rates the finish with 1–3 stars. Absent: no limit. */
  timeLimit?: number
  /** The time limit applies only in the game-jam build (itch.io, and the editor's jam test). */
  timeLimitJamOnly?: boolean
  /** Life points per attempt (2…MAX_LIVES): a deadly enemy takes one instead of killing, until the last. Absent: 1. */
  lives?: number
  /** Fixed screen: the camera never moves (the whole level is shown, whatever the device), and no ceiling stops the
   *  player at the top. Wins over `verticalCamera`. */
  fixedScreen?: boolean
  /** Screen transitions (Celeste): on a level bigger than one `view`, the camera holds the player's room and slides to the
   *  next one only when he is about to cross into it. Wins over `fixedScreen` and `verticalCamera`. */
  screenTransitions?: boolean
  /** Vertical camera: no ceiling stops the player at the top, and the camera follows him up above the level's top. */
  verticalCamera?: boolean
  /** Where the top of the player stops against the ceiling (world y; absent: the default, 56). Lower = higher ceiling. */
  ceiling?: number
  /** When the editor last saved this level (ms since epoch). Edits made in several
   *  places (the levels bucket, a JSON file, the repo) merge by it: the newest wins. */
  editedAt?: number
}

export const MAX_LIVES = 9
/** Life points from untrusted data: a whole number in 2…MAX_LIVES, else none (the default of 1). */
export const parseLives = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && Math.round(v) >= 2 ? Math.min(MAX_LIVES, Math.round(v)) : undefined

const CEILING = P(0, 90, 1280, 30)

/** The campaign (the server's levels bucket and the editor's overrides patch it at runtime). */
const CAMPAIGN: LevelDef[] = [
  // 1 — walk off, an updraft carries you over the gap to the finish.
  {
    id: 1, world: SCREEN, spawn: { x: 160, y: 400 },
    platforms: [P(60, 440), FIN(880, 440)],
    winds: [UP(380, 320, 400, 400)]
  },
  // 2 — a rising staircase of updrafts up to a high finish.
  {
    id: 2, world: SCREEN, spawn: { x: 140, y: 480 },
    platforms: [P(40, 520), FIN(960, 230)],
    winds: [UP(330, 480, 130, 240), UP(460, 390, 130, 330), UP(590, 290, 130, 430), UP(720, 180, 140, 540)]
  },
  // 3 — close the parasol to drop through the stream, open, land.
  {
    id: 3, world: SCREEN, spawn: { x: 140, y: 140 },
    platforms: [P(40, 180), FIN(830, 640)],
    winds: [UP(320, 220, 900, 340, 200)]
  },
  // 4 — the finish rides up and down beside the updraft.
  {
    id: 4, world: SCREEN, spawn: { x: 140, y: 280 },
    platforms: [P(40, 320), FIN(0, 0, 160, { kind: 'line', a: { x: 1060, y: 190 }, b: { x: 1060, y: 630 }, period: 6 })],
    winds: [UP(330, 300, 420, 420)]
  },
  // 5 — the finish orbits a block.
  {
    id: 5, world: SCREEN, spawn: { x: 130, y: 320 },
    platforms: [
      P(40, 360, 180),
      P(900, 330, 60, 60),
      FIN(0, 0, 140, { kind: 'circle', center: { x: 930, y: 360 }, radius: 180, period: 7 })
    ],
    winds: [UP(320, 300, 260, 420)]
  },
  // 6 — a gentle updraft slows the descent onto a slowly sliding finish.
  {
    id: 6, world: SCREEN, spawn: { x: 640, y: 100 },
    platforms: [P(540, 140), FIN(0, 0, 160, { kind: 'line', a: { x: 160, y: 640 }, b: { x: 1120, y: 640 }, period: 9 })],
    winds: [UP(180, 220, 920, 320, 200)]
  },
  // 7 — no wind: float straight down.
  {
    id: 7, world: SCREEN, spawn: { x: 640, y: 120 },
    platforms: [P(540, 160), FIN(560, 560)],
    winds: []
  },
  // 8 — no wind: the finish swings on a medium pendulum.
  {
    id: 8, world: SCREEN, spawn: { x: 640, y: 80 },
    platforms: [P(560, 120, 160), FIN(0, 0, 160, { kind: 'swing', pivot: { x: 640, y: 160 }, radius: 460, amplitude: 1.05, period: 5 })],
    winds: []
  },
  // 9 — no wind: the finish darts back and forth fast.
  {
    id: 9, world: SCREEN, spawn: { x: 180, y: 110 },
    platforms: [P(80, 150), FIN(0, 0, 160, { kind: 'line', a: { x: 400, y: 600 }, b: { x: 1060, y: 420 }, period: 3.2 })],
    winds: []
  },
  // 10 — far away: fall speed builds; land too fast and you splat.
  {
    id: 10, world: { w: 2560, h: 1440 }, spawn: { x: 300, y: 160 },
    platforms: [P(200, 200), FIN(1560, 1340, 220)],
    winds: []
  },
  // 11 — further away, onto a slowly sliding finish.
  {
    id: 11, world: { w: 3840, h: 2160 }, spawn: { x: 700, y: 210 },
    platforms: [P(600, 250, 220), FIN(0, 0, 260, { kind: 'line', a: { x: 1500, y: 2040 }, b: { x: 2400, y: 2040 }, period: 10 })],
    winds: []
  },
  // 12 — a straight long drop: flutter, or the umbrella breaks on opening.
  {
    id: 12, world: { w: 3840, h: 2160 }, spawn: { x: 1640, y: 110 },
    platforms: [P(1540, 150, 220), FIN(1520, 2040, 260)],
    winds: []
  },

  // ── Enemies, Super Streams (GDD Revision 1 sketches) ──

  // 13 — a harmless pillar blocks the updraft: dip under it where the current is short.
  {
    id: 13, world: SCREEN, spawn: { x: 160, y: 400 },
    platforms: [P(60, 440), FIN(1000, 440, 200)],
    winds: [UP(270, 400, 230, 320), UP(500, 470, 220, 250), UP(720, 400, 270, 320)],
    hazards: [{ ...PILLAR(610, 330, undefined, 40, 220), harmless: true }]
  },
  // 14 — the harmless pillar rises and sinks: cross over it while it is down.
  {
    id: 14, world: SCREEN, spawn: { x: 160, y: 400 },
    platforms: [P(60, 440), FIN(1020, 440, 200)],
    winds: [UP(270, 400, 740, 320)],
    hazards: [{ ...PILLAR(610, 0, { kind: 'line', a: { x: 610, y: 170 }, b: { x: 610, y: 540 }, period: 4.5 }), harmless: true }]
  },
  // 15 — the pillar attacks: it charges straight left along your flight line.
  {
    id: 15, world: SCREEN, spawn: { x: 160, y: 400 },
    platforms: [P(60, 440), FIN(1020, 440, 200)],
    winds: [UP(270, 400, 740, 320)],
    hazards: [PILLAR(0, 0, { kind: 'lunge', a: { x: 1260, y: 375 }, b: { x: 480, y: 375 }, period: 3.2 }, 40, 110)]
  },
  // 16 — the spike room: updraft, two headwinds, and a pillar that drops in.
  {
    id: 16, world: SCREEN, spawn: { x: 120, y: 360 },
    platforms: [
      P(20, 400, 220), P(240, 90, 840, 30), P(240, 630, 840, 30),
      P(1060, 90, 40, 230), P(1060, 470, 40, 190), FIN(980, 440, 280)
    ],
    winds: [UP(240, 200, 740, 430, 160), WIND('left', 240, 300, 740, 60, 150), WIND('left', 240, 520, 740, 60, 150)],
    hazards: [
      SPIKES(240, 120, 820, 'down'), SPIKES(240, 604, 740, 'up'),
      PILLAR(0, 0, { kind: 'arrive', a: { x: 880, y: -140 }, b: { x: 880, y: 380 }, delay: 1.2, duration: 1.6 }, 40, 180)
    ]
  },
  // 17 — ride the updraft up, slip left out of it onto the high finish.
  {
    id: 17, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), FIN(60, 150, 200)],
    winds: [UP(320, 60, 720, 660)]
  },
  // 18 — the updraft starts at the line; a crosswind on top blows you away from the finish.
  {
    id: 18, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), FIN(60, 230, 220)],
    winds: [UP(340, 150, 900, 570), WIND('right', 340, 60, 900, 90, 260)],
    hazards: [MINE(760, 400)]
  },
  // 19 — same climb, two mines.
  {
    id: 19, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), FIN(60, 230, 220)],
    winds: [UP(340, 150, 900, 570), WIND('right', 340, 60, 900, 90, 260)],
    hazards: [MINE(560, 340), MINE(900, 330)]
  },
  // 20 — two mines swing fast through the updraft.
  {
    id: 20, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), FIN(60, 230, 220)],
    winds: [UP(340, 150, 900, 570), WIND('right', 340, 60, 900, 90, 260)],
    hazards: [
      MINE(0, 0, { kind: 'circle', center: { x: 600, y: 420 }, radius: 100, period: 2.2 }),
      MINE(0, 0, { kind: 'circle', center: { x: 920, y: 340 }, radius: 100, period: 2.6 })
    ]
  },
  // 21 — intro to the Super Stream: flutter the umbrella or splat on the ceiling.
  {
    id: 21, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), P(0, 90, 300, 30), P(300, 90, 300, 30), P(600, 90, 340, 30), P(940, 90, 340, 30), FIN(1000, 420, 200)],
    winds: [SUPER(340, 120, 900, 600, 1130)]
  },
  // 22 — a mine arrives to guard the finish, over a Super Stream.
  {
    id: 22, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), CEILING, FIN(880, 420, 200)],
    winds: [SUPER(340, 360, 440, 360)],
    hazards: [MINE(0, 0, { kind: 'arrive', a: { x: 1400, y: 300 }, b: { x: 760, y: 380 }, delay: 1.5, duration: 2 })]
  },
  // 23 — Super Stream with two hovering mines.
  {
    id: 23, world: SCREEN, spawn: { x: 160, y: 580 },
    platforms: [P(60, 620), CEILING, FIN(1000, 380, 200)],
    winds: [SUPER(340, 120, 900, 600)],
    hazards: [
      MINE(0, 0, { kind: 'line', a: { x: 560, y: 320 }, b: { x: 560, y: 400 }, period: 2.4 }),
      MINE(0, 0, { kind: 'line', a: { x: 800, y: 360 }, b: { x: 800, y: 280 }, period: 2.8 })
    ]
  },
  // 24 — super, calm, super: and a fast mine circling the finish.
  {
    id: 24, world: SCREEN, spawn: { x: 160, y: 460 },
    platforms: [P(60, 500), CEILING, FIN(980, 420, 200)],
    winds: [SUPER(320, 120, 220, 600), SUPER(760, 120, 520, 600)],
    hazards: [MINE(0, 0, { kind: 'circle', center: { x: 1080, y: 400 }, radius: 120, period: 2.4 })]
  },
  // 25 — "level 55" from the level editor (designer, Revision 3).
  {
    id: 25, world: { w: 1280, h: 720 }, spawn: { x: 180, y: 210 },
    platforms: [
      { x: 60, y: 440, w: 200, h: 20 },
      { x: 1020, y: 440, w: 200, h: 20, finish: true },
      { x: 640, y: 330, w: 200, h: 20, motion: { kind: 'swing', pivot: { x: 579, y: 233 }, radius: 220, amplitude: 0.8, period: 1.5 } }
    ],
    winds: [
      { x: 270, y: 400, w: 740, h: 320, dir: 'up', speed: 260 },
      { x: 310, y: 40, w: 240, h: 320, dir: 'up', speed: 260 },
      { x: 810, y: 30, w: 430, h: 230, dir: 'left', speed: 260 },
      { x: 50, y: 350, w: 220, h: 240, dir: 'up', speed: 760, super: true },
      { x: 700, y: 130, w: 560, h: 620, dir: 'up', speed: 760, super: true }
    ],
    hazards: [
      { kind: 'spikes', x: 440, y: 370, w: 200, h: 26, facing: 'up' },
      { kind: 'mine', x: 574, y: 264, w: 52, h: 52 }
    ]
  },
  // 26 — "level 56" from the level editor (designer, Revision 3).
  {
    id: 26, world: { w: 1280, h: 720 }, spawn: { x: 160, y: 400 },
    platforms: [
      { x: 60, y: 440, w: 200, h: 20 },
      { x: 1020, y: 440, w: 200, h: 20, finish: true }
    ],
    winds: [
      { x: 250, y: 30, w: 740, h: 320, dir: 'up', speed: 260 },
      { x: 640, y: 520, w: 240, h: 320, dir: 'down', speed: 260 },
      { x: 1100, y: 580, w: 240, h: 320, dir: 'left', speed: 260 }
    ],
    hazards: []
    },
  // 27 — the first scrolling level: three updraft hops, the camera follows (Revision 3).
  {
    id: 27, world: { w: 2780, h: 720 }, view: SCREEN, spawn: { x: 160, y: 400 },
    platforms: [P(60, 440), P(880, 440), P(1700, 440), FIN(2520, 440)],
    winds: [UP(380, 320, 400, 400), UP(1200, 320, 400, 400), UP(2020, 320, 400, 400)]
  }
]

/** The levels the game plays: the campaign. customLevels.ts rebuilds this array in place
 *  (order, editor overrides, the dragon kite's first chapter), so it is a copy of its own. */
export const LEVELS: LevelDef[] = [...CAMPAIGN]
