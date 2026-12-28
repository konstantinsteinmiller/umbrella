// ─── Feel parameters ────────────────────────────────────────────────────────
//
// Every number the GDD asks the designers to "find what feels right and send
// the decimal" for lives here. The tuning panel ("cmonc") edits this object live
// and persists it under `umb_tuning`; "Copy values" puts the current set on the
// clipboard for Discord.
//
// Units: world pixels (a 1280×720 screen at zoom 1) and seconds.

export interface Tuning {
  /** Player hitbox size (px). */
  playerWidth: number
  playerHeight: number
  /** Forgiveness on enemy/spike contact: the hitbox shrinks by this on every side (px). */
  hitboxInset: number
  /** Downward acceleration with the umbrella closed (px/s²). */
  gravity: number
  /** Max fall speed with the umbrella closed (px/s). */
  terminalVelocity: number
  /** Reopening at or above this fraction of terminal velocity breaks the umbrella. */
  breakFraction: number
  /** Landing at or above this fraction of terminal velocity is a splat. */
  splatFraction: number
  /** Gentle descent speed with the umbrella open (px/s). */
  floatSpeed: number
  /** Time for an open umbrella to brake a fall down to float speed (s). */
  brakingSnap: number
  /** Time for an open umbrella to settle back to float speed from a slower
   *  fall or a rise (s) — longer = softer bob at the top of an updraft. */
  floatEaseTime: number
  /** Time for a wind current to turn the player into its direction (s). */
  windTurnTime: number
  /** Depth of a current's soft leading edge where its push fades in (px). */
  windEdge: number
  /** How fast the bob at the top of an updraft dies out (1/s). Lower = longer bob. */
  bobDamping: number
  /** Multiplier on every level's wind speeds. */
  windScale: number
  /** Multiplier on Super Stream speeds (on top of windScale). */
  superStreamScale: number
  /** Time for a Super Stream to build an open umbrella up to its speed (s). */
  superStreamBuildTime: number
  /** Fraction of gravity an updraft takes off a closed umbrella's fall. */
  closedWindResistance: number
  /** Same, inside a Super Stream. */
  superClosedResistance: number
  /** Hitting a ceiling or wall at this speed or faster is a splat (px/s). */
  wallSplatSpeed: number
  /** Ground walk speed (px/s) and time to reach it (s). */
  walkSpeed: number
  walkAccelTime: number
  /** Time to stop from walk speed on the ground once the key is let go or reversed (s). */
  walkDecelTime: number
  /** Top horizontal air speed (px/s) and time to turn around / reach it (s). */
  airSpeed: number
  airTurnTime: number
  /** Air drag when no direction is held — low, so the player drifts (px/s²). */
  airDrag: number
  /** How long the whistling fall fades out after leaving the screen (s). */
  whistleFade: number
  /** Pause on the splat before the level resets (s). 0 = instant. */
  splatReset: number
  /** How long the win dance plays before the next level (s). */
  winHold: number
  /** How far past the side edges counts as out of bounds (px). */
  outOfBoundsMargin: number
  /** Free fall (umbrella closed or broken) longer than this is out of bounds too:
   *  whistle and reset, like leaving the screen (s; 0 = off). Floating never counts. */
  maxFallTime: number
  /** Time multiplier for every enemy's movement (2 = twice as fast). */
  enemySpeedScale: number
  /** Time multiplier for every moving platform. */
  platformSpeedScale: number
  /** Attacking pillar cycle, as fractions of its period: rest, strike, hold (the rest is pull-back). */
  lungeRest: number
  lungeStrike: number
  lungeHold: number
  /** Bouncy Walldorf: speed it throws Pweeg off at (px/s), unless the Walldorf sets its own. */
  walldorfBounce: number
  /** Bouncy Walldorf charging: this share of its own speed toward Pweeg adds to the throw. */
  walldorfChargeKnock: number
  /** Fall speed (fraction of terminal velocity) where he turns sideways. */
  fallPoseSideways: number
  /** How quickly the fall pose rotates (1/s). */
  fallPoseEase: number
  /** Landing from a fall fast enough to have turned him sideways (fallPoseSideways) but under the splat speed, he bounces
   *  once: up at this share of his landing speed (Kirby's fall bounce). 0 = never. */
  fallBounce: number
  /** Ladders: climbing up (px/s), sliding down (px/s, quick) and sideways while holding on (px/s). */
  climbUpSpeed: number
  climbDownSpeed: number
  climbSideSpeed: number
  /** Walking into a ledge whose top is at most this far above his feet steps him up onto it, and walking off onto one at
   *  most this far below steps him down, instead of stopping him or dropping him (px). 0 = off. */
  stepHeight: number
  /** A stomp (landing on an enemy from above) throws him back up at this speed (px/s). */
  stompBounce: number
  /** Up boost (Up / W held in the air with the umbrella open): speed added each frame (px/s per 1/60 s). 0 = off. */
  upBoost: number
  /** Up boost in an updraft: how much faster than the current alone he may rise (px/s). */
  upBoostCap: number
  /** Up boost in a sideways current: the gentle rise it nudges him to (px/s upward). */
  upNudge: number
  /** Up boost outside any current: the slowest he still floats down (px/s); it never makes him rise there. */
  upFloatMin: number
  /** Opening the umbrella in a fast fall (past fallPoseSideways) swings him side to side up to this angle (degrees)… */
  swivelAngle: number
  /** …settling at 0° after this long (s). 0 = no swivel. */
  swivelTime: number
  /** Mix levels (1 = as designed): everything, the score, the one-shots, the wind bed. */
  masterVolume: number
  musicVolume: number
  sfxVolume: number
  windVolume: number
}

// GDD Revision 1 ("a weighted feather"): slower walk + walk-up, softer gravity,
// a gentler umbrella catch, a bob at the top of updrafts, floatier air turns.
export const GAME_TUNING: Tuning = {
  playerWidth: 26,
  playerHeight: 31,
  hitboxInset: 3,
  gravity: 1000,
  terminalVelocity: 1250,
  breakFraction: 1,
  splatFraction: 1,
  floatSpeed: 85,
  brakingSnap: 0.4,
  floatEaseTime: 0.11,
  windTurnTime: 0.35,
  windEdge: 130,
  bobDamping: 0.5,
  windScale: 1.35,
  superStreamScale: 2.5,
  superStreamBuildTime: 1.2,
  closedWindResistance: 0.4,
  superClosedResistance: 0.75,
  wallSplatSpeed: 870,
  walkSpeed: 310,
  walkAccelTime: 0.28,
  walkDecelTime: 0.15,
  airSpeed: 310,
  airTurnTime: 0.85,
  airDrag: 320,
  whistleFade: 1.2,
  splatReset: 0.5,
  winHold: 1.6,
  outOfBoundsMargin: 60,
  maxFallTime: 6,
  enemySpeedScale: 1,
  platformSpeedScale: 1,
  lungeRest: 0.45,
  lungeStrike: 0.15,
  lungeHold: 0.12,
  walldorfBounce: 280,
  walldorfChargeKnock: 0.5,
  fallPoseSideways: 0.63,
  fallPoseEase: 2,
  fallBounce: 0.28,
  climbUpSpeed: 200,
  climbDownSpeed: 320,
  climbSideSpeed: 145,
  stepHeight: 24,
  stompBounce: 480,
  upBoost: 5,
  upBoostCap: 150,
  upNudge: 60,
  upFloatMin: 30,
  swivelAngle: 15,
  swivelTime: 1,
  // Set from the level report (scripts/sfx/render-umbrella-sounds.mjs, 2026-10): the effects 3 dB
  // under their design level so a first play is never loud (win -17.9, a fast open -19.2 LUFS max
  // momentary), the wind with them, and the music track (bg-cozy.ogg) a quiet bed about 8 dB under
  // the quietest headline effect, ducking further under the big ones; then 30 % quieter again by
  // ear (about 11 dB under it).
  masterVolume: 1,
  musicVolume: 0.75,
  sfxVolume: 0.7,
  windVolume: 0.7
}

/** What every build plays with: the game's tuning. */
export const DEFAULT_TUNING: Tuning = GAME_TUNING

/** Slider ranges for the tuning panel. */
export const TUNING_RANGES: Record<keyof Tuning, [min: number, max: number, step: number]> = {
  playerWidth: [8, 80, 1],
  playerHeight: [8, 120, 1],
  hitboxInset: [0, 12, 0.5],
  gravity: [300, 5000, 50],
  terminalVelocity: [300, 4000, 50],
  breakFraction: [0.5, 1, 0.01],
  splatFraction: [0.3, 1, 0.01],
  floatSpeed: [20, 500, 5],
  brakingSnap: [0.02, 1, 0.01],
  floatEaseTime: [0.05, 2, 0.01],
  windTurnTime: [0.1, 2, 0.05],
  windEdge: [1, 200, 1],
  bobDamping: [0, 10, 0.1],
  windScale: [0.2, 3, 0.05],
  superStreamScale: [0.2, 3, 0.05],
  superStreamBuildTime: [0.2, 5, 0.05],
  closedWindResistance: [0, 1, 0.01],
  superClosedResistance: [0, 1, 0.01],
  wallSplatSpeed: [100, 2000, 10],
  walkSpeed: [50, 800, 10],
  walkAccelTime: [0.01, 1, 0.01],
  walkDecelTime: [0.01, 1, 0.01],
  airSpeed: [50, 800, 10],
  airTurnTime: [0.05, 2, 0.05],
  airDrag: [0, 2000, 10],
  whistleFade: [0, 5, 0.1],
  splatReset: [0, 2, 0.05],
  winHold: [0, 5, 0.1],
  outOfBoundsMargin: [0, 400, 5],
  maxFallTime: [0, 20, 0.5],
  enemySpeedScale: [0, 3, 0.05],
  platformSpeedScale: [0, 3, 0.05],
  lungeRest: [0, 0.9, 0.01],
  lungeStrike: [0.02, 0.5, 0.01],
  lungeHold: [0, 0.5, 0.01],
  walldorfBounce: [50, 2000, 10],
  walldorfChargeKnock: [0, 2, 0.05],
  fallPoseSideways: [0.1, 1, 0.01],
  fallPoseEase: [1, 40, 0.5],
  fallBounce: [0, 0.8, 0.01],
  climbUpSpeed: [20, 800, 5],
  climbDownSpeed: [20, 2000, 10],
  climbSideSpeed: [0, 600, 5],
  stepHeight: [0, 40, 1],
  stompBounce: [0, 2000, 10],
  upBoost: [0, 30, 0.5],
  upBoostCap: [0, 800, 10],
  upNudge: [0, 400, 5],
  upFloatMin: [0, 200, 5],
  swivelAngle: [0, 45, 1],
  swivelTime: [0, 4, 0.05],
  masterVolume: [0, 2, 0.05],
  musicVolume: [0, 2, 0.05],
  sfxVolume: [0, 2, 0.05],
  windVolume: [0, 2, 0.05]
}

/** Panel folders, in display order. */
export const TUNING_GROUPS: Record<string, (keyof Tuning)[]> = {
  Player: ['playerWidth', 'playerHeight'],
  Ground: ['walkSpeed', 'walkAccelTime', 'walkDecelTime', 'stepHeight'],
  Ladders: ['climbUpSpeed', 'climbDownSpeed', 'climbSideSpeed'],
  'Falling (closed)': ['gravity', 'terminalVelocity', 'breakFraction', 'splatFraction'],
  Umbrella: ['floatSpeed', 'brakingSnap', 'floatEaseTime'],
  'Mid-air': ['airSpeed', 'airTurnTime', 'airDrag'],
  'Up boost': ['upBoost', 'upBoostCap', 'upNudge', 'upFloatMin'],
  Wind: ['windTurnTime', 'windEdge', 'bobDamping', 'windScale', 'closedWindResistance'],
  'Super Stream': ['superStreamScale', 'superStreamBuildTime', 'superClosedResistance', 'wallSplatSpeed'],
  Enemies: ['enemySpeedScale', 'hitboxInset', 'lungeRest', 'lungeStrike', 'lungeHold', 'walldorfBounce', 'walldorfChargeKnock', 'stompBounce'],
  'Moving platforms': ['platformSpeedScale'],
  'Fall pose': ['fallPoseSideways', 'fallPoseEase', 'fallBounce', 'swivelAngle', 'swivelTime'],
  'Reset / audio': ['splatReset', 'winHold', 'outOfBoundsMargin', 'maxFallTime', 'whistleFade'],
  Audio: ['masterVolume', 'musicVolume', 'sfxVolume', 'windVolume']
}
