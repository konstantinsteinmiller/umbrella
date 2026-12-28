<script setup lang="ts">
/**
 * Umbrella — the single game scene (GDD.md prototype).
 *
 * A fixed-step simulation (src/umbrella/engine.ts) drawn to one DPR-sharp
 * canvas. Failure resets the level at the spawn point; landing on the finish
 * dances, then moves on. Typing "cmonc" opens the hidden feel-tuning panel
 * the GDD asks designers to send numbers from.
 */
import { computed, onMounted, onUnmounted, provide, reactive, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { DEFAULT_COLLECT_SHAPE, LEVELS, type GateDef, type LevelDef, type MedallionColor } from '@/umbrella/levels'
import {
  activeTimeLimit, campaignOrder, chapterRanges, customLevels, customPlay, editorUnlocked, isJamBuild, jamPlay, keepSharedLevel,
  setEditorUnlocked, setJamTest, startLevelIndex, testLevel, testLevelLabel, type CustomPlay
} from '@/umbrella/customLevels'
import { checkpointBox, createWorld, doorRushLeft, gateExit, hudTimer, placeDoor, starBox, liveWinds, step, windInfluence, type GameEvent, type Input, type World } from '@/umbrella/engine'
import { beginDoorShow, doorShot, doorShutAt, openStart, showDone, type DoorShow } from '@/umbrella/doorCutscene'
import { createCountdownAudio, doorCountdownLeft } from '@/umbrella/countdownAudio'
import { clearLevelParam, decodeLevel, levelParam } from '@/umbrella/levelCode'
import { communityEnabled, communityUnlocked, countPlay } from '@/umbrella/community'
import { artLayer, paintedGame } from '@/umbrella/kite'
import { setStillSkyCanvas, watchFrame } from '@/umbrella/liteMode'
import { ART_MODES, artModeUrl, currentArtMode, switchArtMode, type ArtMode } from '@/umbrella/artMode'
import { editorAllowed } from '@/umbrella/editorAccess'
import CommunityLevelsModal from '@/components/umbrella/CommunityLevelsModal.vue'
import RateLevelCard from '@/components/umbrella/RateLevelCard.vue'
import PauseMenu from '@/components/umbrella/PauseMenu.vue'
import RotateLock from '@/components/umbrella/RotateLock.vue'
import ControlsExplain from '@/components/umbrella/ControlsExplain.vue'
import TimeFreeze from '@/components/umbrella/TimeFreeze.vue'
import FullscreenButton from '@/components/umbrella/FullscreenButton.vue'
// Registers the picture boards' image loader with the renderer (a side effect of the module): without it the game, which
// never opens the editor, draws every picture board as its empty placeholder.
import '@/umbrella/levelImages'
import { FREEZE_LESSONS, isLastChanceInCurrent } from '@/umbrella/timeFreeze'
import { CONTROLS_EXPLAIN, CONTROLS_EXPLAINED_KEY, MOBILE_THUMB_DISABLED } from '@/umbrella/controlsExplain'
import UmbrellaStateIcon from '@/components/umbrella/UmbrellaStateIcon.vue'
import TotemIcon from '@/components/umbrella/TotemIcon.vue'
import { createIntro, INTRO_ENABLED, type Intro } from '@/umbrella/intro'
import { splashGone } from '@/use/useSplash'
import { cameraCentre, cameraScreen, previewingFinish, previewFinish, render, resetPlayerPose, roomSliding, setCameraShot, shotCentre, snapCamera } from '@/umbrella/renderer'
import { advanceBeam, beamProgress, endBeam, startBeam } from '@/umbrella/beam'
import { setSignTouch } from '@/umbrella/signArt'
import { playtestStats, type QuitState } from '@/umbrella/playtestStats'
import { stickAt } from '@/umbrella/stick'
import { ARRIVE_TIME, drawWarp, startWarp, warpPosition, warpTime, type Warp } from '@/umbrella/warp'
import { ladderWarpAlpha } from '@/umbrella/ladderWarp'
import { keptDoors } from '@/umbrella/treasures'
import { DEFAULT_TUNING, type Tuning } from '@/umbrella/tuning'
import { applyTuning, createTuningGui, exportTuning, type TuningExport, type TuningGui } from '@/umbrella/tuningGui'
import { createEnemyCues, ENEMY_BED_IDLE } from '@/umbrella/enemySounds'
import { levelSoundBuffer, preloadLevelSounds, type LevelSoundSlot } from '@/umbrella/levelSounds'
import { playCoinPickup, playCommonCoin, playEnemySfx, playLevelBuffer, playSfx, setAudioLevels, setAudioMuted, unlockAudio, updateAmbience, updateEnemyBed } from '@/umbrella/audio'
import { AMBIENCE_IDLE, type AmbienceState } from '@/umbrella/soundKit'
import { getState, setState } from '@/use/useEpicState'
import { mobileCheck } from '@/utils/function'
import useUser, { DEFAULT_MUSIC_VOLUME, DEFAULT_SOUND_VOLUME } from '@/use/useUser'
import { blinkFrom, formatClock, timeStars } from '@/umbrella/timeStars'
import StarRating from '@/components/umbrella/StarRating.vue'
import { isGamePaused, isAudioPaused } from '@/use/useGamePause'
import { acquireModalOpen } from '@/use/useModalState'
import { setRunBreak } from '@/use/usePortalGameplay'
import { notePlayTime, onDeath, requestTestInterstitial, tapLevelLabel } from '@/umbrella/ads'
import { isPlatformAudioMuted } from '@/use/useGamePauseAudio'
import { isMobileAudioMuted } from '@/use/useMobileAudioMute'
import { UI_THEME, uiTheme, uiThemeClass } from '@/umbrella/ui/theme'
import UiGlyph from '@/components/umbrella/ornaments/UiGlyph.vue'
import PanelOrnaments from '@/components/umbrella/ornaments/PanelOrnaments.vue'
import HangingLantern from '@/components/umbrella/ornaments/HangingLantern.vue'
import CollectIcon from '@/components/umbrella/CollectIcon.vue'
import CoinIcon from '@/components/umbrella/CoinIcon.vue'
import { bankCoins, formatWallet, wallet, WALLET_MAX } from '@/umbrella/coinWallet'
import MedallionIcon from '@/components/umbrella/MedallionIcon.vue'
import OrnDivider from '@/components/umbrella/ornaments/OrnDivider.vue'
import { actionForCode, codesFor } from '@/umbrella/keyBindings'
import { keyLabel, loadKeyboardLayout, observeKey } from '@/umbrella/keyLabels'
import { setLessonKeys } from '@/umbrella/lessonArt'

const { t, locale } = useI18n()
const router = useRouter()
// The lantern build dresses the menus, HUD and touch controls in its art (umbrella/ui/theme.ts).
provide(UI_THEME, uiTheme)
const themeClass = uiThemeClass(uiTheme)

/** A level handed over by the editor's "Test" button: it loops until you go back. */
const testing = testLevel.value
/** The first load waits for a click on Play: it hands the page the user's interaction focus, so the
 *  browser lets the intro's sound and the music start. Coming back from the editor needs none. */
let startedOnce = false
const playBtn = ref<HTMLElement | null>(null)
// The "click to play" screen only gave the page focus and a first gesture before the intro began on its own:
// with the intro off (VITE_APP_INTRO_ENABLED=false) the game is live from the first frame. Audio unlocks on the first touch or key.
const started = ref(!!testing || startedOnce || !INTRO_ENABLED)
/** A player level (share link or community) played instead of the campaign. */
const playing = ref<CustomPlay | null>(testing ? null : customPlay.value)
/** The level under test; ‹ › and a horizontal swipe walk it through the draft, the campaign and the library. */
let testDef = testing
const testPos = ref(-1) // -1 = the editor's draft
const testName = ref(testing ? testLevelLabel.value : '')
const testList = () => [...LEVELS.map((l, i) => ({ name: t('umbrella.level', { n: i + 1 }), level: l })), ...Object.entries(customLevels.value).sort(([a], [b]) => a.localeCompare(b)).map(([name, level]) => ({ name, level }))]
const stepTest = (d: number) => {
  const list = testList()
  const n = list.length
  testPos.value = testPos.value < 0 ? (d > 0 ? 0 : n - 1) : (testPos.value + d + n) % n
  const e = list[testPos.value]!
  testReturn = null
  testDef = e.level
  testName.value = e.name
  restart()
}
/** Testing a level with a gate: the challenge it leads to is tested too, and winning it returns here. */
let testReturn: { def: LevelDef; gate: GateDef } | null = null
let swipeX = 0
const onSwipeDown = (e: PointerEvent) => { swipeX = e.clientX }
const onSwipeUp = (e: PointerEvent) => {
  if (!testing || !swipeX) return
  const dx = e.clientX - swipeX
  swipeX = 0
  if (Math.abs(dx) > 90) stepTest(dx < 0 ? 1 : -1)
}
/** A player level's gate: the campaign challenge it leads to is played, and winning it returns to the gate. */
let customReturn: { gate: GateDef; idx: number } | null = null
const levelDef = () => testDef ?? (customReturn ? LEVELS[customReturn.idx] : undefined) ?? playing.value?.level ?? LEVELS[shownIndex()]!
const backToEditor = () => {
  testLevel.value = null
  void router.push('/editor')
}
const openEditor = () => void router.push('/editor')
// The art switch under it: the drawn game or the lantern origami, each its own build (artMode.ts).
const artMode = currentArtMode()
const artSwitch = artModeUrl(window.location.href, 'drawn') !== null
const pickArt = (e: Event) => switchArtMode((e.target as HTMLSelectElement).value as ArtMode)

// ── Player levels: share links, the community list, stars ──
const showCommunity = ref(false)
/** The pause menu (Resume, Restart, Settings → General → language). */
const showPause = ref(false)
const openPause = () => {
  showPause.value = true
  held.left = held.right = held.up = held.down = false
}
// ── The intro cutscene (intro.md): once for a new player before Level 1, again from
//    the pause menu. Any key or tap shows Skip; a second one (or Esc) skips. ──
const INTRO_SEEN = 'umb_intro_seen'
let intro: Intro | null = null
let introWait = 0
const introOn = ref(false)
const skipShown = ref(false)
let skipTimer = 0
const startIntro = () => {
  if (!INTRO_ENABLED) return
  showPause.value = showLevels.value = showCommunity.value = false
  customReturn = null
  if (playing.value) { playing.value = null; customPlay.value = null }
  // The intro plays on, and hands over to, the first level of the start chapter.
  levelIndex.value = startIndex
  challenge.value = null
  warp = null
  held.left = held.right = held.up = held.down = false
  intro = createIntro(LEVELS[startIndex]!, tuning, (name) => {
    if (name === 'land') playSfx('land', { intensity: 0.25 })
    else if (name === 'open') playSfx('open', { intensity: 0.2 })
    else if (name === 'step') playSfx('step', { intensity: 0.6 })
    else if (name === 'whoosh') playSfx('arrive', { hazard: 'mine', duration: 0.6 })
    else if (name === 'cool') playSfx('win', { pan: 0 })
    else playSfx(name as 'land')
  })
  introOn.value = true
  skipShown.value = false
  introWait = 0
}
const endIntro = () => {
  intro = null
  introOn.value = false
  skipShown.value = false
  window.clearTimeout(skipTimer)
  setState(INTRO_SEEN, true)
  // The start level begins from the pose the intro ended on: Pweeg at the spawn.
  loadLevel(startIndex)
  // He is already standing there from the intro: no beam.
  endBeam(world)
  showChapterCard(startIndex, true)
  maybeExplainControls()
}
const requestSkip = () => {
  // Pweeg is looking at the player: the first key, tap or stick move is taking control.
  if (intro?.waiting) { intro.release(); return }
  if (skipShown.value) { endIntro(); return }
  skipShown.value = true
  window.clearTimeout(skipTimer)
  skipTimer = window.setTimeout(() => { skipShown.value = false }, 1500)
}
const watchIntro = () => {
  showPause.value = false
  startIntro()
}
const restartFromPause = () => {
  showPause.value = false
  restart()
}
/** Stars are asked for once the player has finished or failed the level. */
const canRate = ref(false)
const showRate = ref(false)
const rated = ref(false)
const notice = ref('')
const flashNotice = (msg: string) => {
  notice.value = msg
  window.setTimeout(() => { if (notice.value === msg) notice.value = '' }, 3500)
}
const playCustom = (p: CustomPlay) => {
  customReturn = null
  playing.value = p
  customPlay.value = p
  canRate.value = showRate.value = rated.value = false
  showCommunity.value = false
  if (p.communityId) void countPlay(p.communityId)
  loadLevel(levelIndex.value)
}
const leaveCustom = () => {
  const fromCommunity = !!playing.value?.communityId
  customReturn = null
  playing.value = null
  customPlay.value = null
  showRate.value = false
  loadLevel(levelIndex.value)
  if (fromCommunity) showCommunity.value = true
}
/** `?level=<code>`: open the shared level and keep it in the player's library. */
const openSharedLink = async () => {
  const code = levelParam()
  if (!code) return
  clearLevelParam()
  const shared = await decodeLevel(code)
  if (!shared) { flashNotice(t('umbrella.sharedBroken')); return }
  const name = keepSharedLevel(shared.name, shared.level)
  playCustom({ level: shared.level, name })
  flashNotice(t('umbrella.sharedSaved', { name }))
}

const DT = 1 / 120

// The mix levels are saved apart from the rest of the tuning (umb_mix_r1): the background music
// track (2026-10) came with new default levels, and every save that had touched the panel held the
// old ones (music 0, effects 1) under umb_tuning_r4.
const MIX_KEYS = ['masterVolume', 'musicVolume', 'sfxVolume', 'windVolume'] as const
const savedTuning = { ...getState<Partial<Tuning>>('umb_tuning_r4', {}) }
for (const k of MIX_KEYS) delete savedTuning[k]
const tuning = reactive<Tuning>({ ...DEFAULT_TUNING, ...savedTuning, ...getState<Partial<Tuning>>('umb_mix_r1', {}) })
watch(tuning, () => {
  const rest: Partial<Tuning> = { ...tuning }
  const mix: Partial<Tuning> = {}
  for (const k of MIX_KEYS) {
    mix[k] = tuning[k]
    delete rest[k]
  }
  setState('umb_tuning_r4', rest)
  setState('umb_mix_r1', mix)
}, { deep: true })
// Level edits from the panel (wind speeds, platform periods) persist alongside.
applyTuning({ levels: getState<TuningExport['levels']>('umb_levels_r4', []) }, tuning, LEVELS)
const saveLevels = () => setState('umb_levels_r4', exportTuning(tuning, LEVELS).levels)
let gui: TuningGui | null = null
// The "cmonc" cheat shows the tuning panel and the OPEN EDITOR button together.
watch(editorUnlocked, (on) => gui?.toggle(on))

// The jam chapter (itch.io build, or the designer's jam playtest) is its own run of levels: its place
// and its cleared levels are kept apart from the campaign's, which index a different list.
const progressKey = (key: string) => (jamPlay.value ? `${key}_jam` : key)
/** Where a new player begins: the first level of the start chapter. */
const startIndex = startLevelIndex()
const levelIndex = ref(Math.min(LEVELS.length - 1, Math.max(0, getState<number>(progressKey('umb_level'), startIndex))))
watch(levelIndex, (i) => setState(progressKey('umb_level'), i))

// ── Gates and challenge levels ──
// A level that some gate leads to is a challenge: the campaign walks past it, the level
// selector hides it until a gate has taken the player there, and winning it brings the
// player back out of the gate they came through.
interface Challenge { idx: number; ret: { gate: GateDef; levelIdx: number } | null }
const challenge = ref<Challenge | null>(null)
const unlocked = ref<number[]>(getState<number[]>('umb_unlocked', []))
const challengeIds = computed(() => new Set(LEVELS.flatMap((l) => (l.gates ?? []).map((g) => g.to))))
const isChallenge = (i: number) => challengeIds.value.has(LEVELS[i]?.id ?? -1)
// The level a new player begins on is always open, even when some gate also leads to it.
const isLocked = (i: number) => isChallenge(i) && i !== startIndex && !unlocked.value.includes(LEVELS[i]!.id)
const shownIndex = () => challenge.value?.idx ?? levelIndex.value
/** The next campaign level in a direction, walking past challenge levels. */
const walkIndex = (from: number, d: 1 | -1) => {
  const n = LEVELS.length
  for (let k = 1; k <= n; k++) {
    const i = (((from + d * k) % n) + n) % n
    if (!isChallenge(i)) return i
  }
  return from
}
const unlockChallenge = (id: number) => {
  if (unlocked.value.includes(id)) return
  unlocked.value = [...unlocked.value, id]
  setState('umb_unlocked', unlocked.value)
}

// ── Stars: the best count per level is kept; the HUD shows this run's ──
const starBest = ref<Record<number, number>>(getState<Record<number, number>>('umb_stars', {}))
const hudStars = ref<{ got: number; total: number; shape: string }>({ got: 0, total: 0, shape: 'umbrella' })
/** Bumped on each pickup so the badge pops. */
const badgePop = ref(0)
/** Levels whose medallion was collected (kept for good, by level id) and the fastest finish of each timed level, in seconds. */
const medallionsGot = ref<Record<number, boolean>>(getState<Record<number, boolean>>('umb_medallions', {}))
const bestTimes = ref<Record<number, number>>(getState<Record<number, number>>('umb_best_times', {}))
/** The HUD's view of this level's medallion (null: the level has none). */
const hudMedal = ref<{ color: MedallionColor; got: boolean } | null>(null)
// ── Common coins: the wallet (coinWallet.ts), top left. A campaign level pays into it on every run; an editor test or
//    a player / community level only counts on top of it for this visit (anyone can build a level full of coins). ──
const banksCoins = () => !testing && !playing.value && !customReturn
/** Coins taken this visit on levels that do not pay into the wallet. */
const visitCoins = ref(0)
/** Bumped on each pickup so the coin badge pops. */
const coinPop = ref(0)
/** The level on screen has coins (the counter shows on it even while the wallet is empty). */
const levelHasCoins = ref(false)
const hudCoins = computed(() => Math.min(WALLET_MAX, wallet.value + visitCoins.value))
const hudCoinsText = computed(() => formatWallet(hudCoins.value, locale.value))
const showCoins = computed(() => hudCoins.value > 0 || levelHasCoins.value)
const takeCoins = (n: number, pop = true) => {
  if (banksCoins()) bankCoins(n)
  else visitCoins.value += n
  if (pop) coinPop.value++
}
// ── Treasure chests (treasures.ts): a campaign chest pays once per save (what is left in it is saved per level); an
//    editor test or a player level fills it again every run. Payouts rise from the chest as big arcade numbers. ──
const CHESTS_KEY = 'umb_chests'
type ChestSave = { left: number; open: boolean }[]
const savedChests = (id: number): ChestSave | undefined => {
  if (!banksCoins()) return undefined
  const all = getState<Record<string, ChestSave>>(CHESTS_KEY, {})
  return Array.isArray(all?.[id]) ? all[id] : undefined
}
let chestsDirty = false
let chestsSavedAt = 0
const saveChests = (force = false) => {
  if (!chestsDirty || !banksCoins()) return
  const now = performance.now()
  if (!force && now - chestsSavedAt < 500) return
  const all = { ...getState<Record<string, ChestSave>>(CHESTS_KEY, {}) }
  all[world.level.id] = world.chests.map((c) => ({ left: c.left, open: c.open }))
  setState(CHESTS_KEY, all)
  chestsDirty = false
  chestsSavedAt = now
}
/** Numbers rising from a chest: the stream's are gathered into one every POPUP_GATHER seconds. */
interface Popup { x: number; y: number; n: number; t: number; big: boolean; chest: number }
const popups: Popup[] = []
const POPUP_LIFE = 1.1
const POPUP_GATHER = 0.3
const streamed = new Map<number, { n: number; x: number; y: number; since: number; chimeAt: number }>()
const takePayouts = () => {
  const paid = world.paid
  if (!paid?.length) {
    // The stream stopped (out of reach, or emptied): its last gathered coins rise now, and the save catches up.
    for (const [i, s] of streamed) { if (s.n > 0) popups.push({ x: s.x, y: s.y, n: s.n, t: 0, big: false, chest: i }); streamed.delete(i) }
    saveChests(true)
    return
  }
  chestsDirty = true
  for (const p of paid) {
    takeCoins(p.amount, p.kind !== 'drain')
    if (p.kind === 'gold' || p.kind === 'bonus') {
      // Touched: the stream's last gathered coins join the big number (one number, not a third one on top), and the
      // bonus rises with it, just above.
      let n = p.amount
      if (p.kind === 'gold') {
        n += streamed.get(p.chest)?.n ?? 0
        streamed.delete(p.chest)
        // The stream's numbers still rising from this chest fold into the big one too.
        for (let i = popups.length - 1; i >= 0; i--) if (!popups[i]!.big && popups[i]!.chest === p.chest) { n += popups[i]!.n; popups.splice(i, 1) }
      }
      popups.push({ x: p.x, y: p.y, n, t: 0, big: true, chest: p.chest })
      continue
    }
    const s = streamed.get(p.chest) ?? { n: 0, x: p.x, y: p.y, since: world.time, chimeAt: -1 }
    s.n += p.amount
    if (world.time - s.chimeAt >= 0.15) { s.chimeAt = world.time; playCommonCoin(playerPan(), 0) }
    if (world.time - s.since >= POPUP_GATHER) {
      popups.push({ x: s.x, y: s.y, n: s.n, t: 0, big: false, chest: p.chest })
      coinPop.value++
      s.n = 0
      s.since = world.time
    }
    streamed.set(p.chest, s)
  }
  saveChests()
}
/** The rising numbers: bright gold digits with a thick dark ink outline, popping in, rising, fading out. */
const drawPopups = (ctx: CanvasRenderingContext2D, cam: { s: number; ox: number; oy: number }, dt: number) => {
  if (!popups.length) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i]!
    p.t += dt
    if (p.t >= POPUP_LIFE) { popups.splice(i, 1); continue }
    if (p.t < 0) continue
    const u = p.t / POPUP_LIFE
    const pop = 1 + 0.4 * Math.max(0, 1 - p.t / 0.14)
    const size = (p.big ? 34 : 22) * cam.s * pop
    const x = p.x * cam.s + cam.ox
    const y = (p.y - 70 * Math.min(1, u * 1.4)) * cam.s + cam.oy
    ctx.globalAlpha = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28)
    ctx.font = `900 ${size}px system-ui, "Segoe UI", sans-serif`
    const text = `+${formatWallet(p.n, locale.value)}`
    ctx.lineWidth = Math.max(3, size * 0.24)
    ctx.strokeStyle = '#2a1400'
    ctx.strokeText(text, x, y)
    const g = ctx.createLinearGradient(0, y - size * 0.8, 0, y)
    g.addColorStop(0, '#fff7c2')
    g.addColorStop(1, p.big ? '#ffc21a' : '#ffd84a')
    ctx.fillStyle = g
    ctx.fillText(text, x, y)
  }
  ctx.restore()
}

const syncStars = () => {
  const hasCoins = (world.level.coins?.length ?? 0) > 0
  if (levelHasCoins.value !== hasCoins) levelHasCoins.value = hasCoins
  const md = world.level.medallion
  const nextMedal = md ? { color: md.color, got: world.medallionGot } : null
  if (hudMedal.value?.color !== nextMedal?.color || hudMedal.value?.got !== nextMedal?.got) {
    if (nextMedal?.got && !hudMedal.value?.got) badgePop.value++
    hudMedal.value = nextMedal
  }
  const total = world.level.stars?.length ?? 0
  const got = world.starsGot.filter(Boolean).length
  const shape = world.level.stars?.[0]?.shape ?? 'umbrella'
  if (hudStars.value.got !== got || hudStars.value.total !== total || hudStars.value.shape !== shape) {
    if (got > hudStars.value.got && total === hudStars.value.total) badgePop.value++
    hudStars.value = { got, total, shape }
  }
}
const recordStars = () => {
  const got = world.starsGot.filter(Boolean).length
  const id = LEVELS[shownIndex()]?.id
  if (testing || playing.value || id === undefined) return
  if (world.medallionGot && !medallionsGot.value[id]) {
    medallionsGot.value = { ...medallionsGot.value, [id]: true }
    setState('umb_medallions', medallionsGot.value)
  }
  if (got <= (starBest.value[id] ?? 0)) return
  starBest.value = { ...starBest.value, [id]: got }
  setState('umb_stars', starBest.value)
}

// ── The hyper current: opening the umbrella at a gate carries Pweeg through it ──
let warp: Warp | null = null
let warpDone: (() => void) | null = null
let arrive = 0
const beginWarp = (kind: 'in' | 'out', mouth: GateDef, done: () => void) => {
  const pl = world.player
  warp = startWarp(kind, mouth, { x: pl.x + pl.w / 2, y: pl.y + pl.h })
  warpDone = done
  pl.open = true
  pl.vx = pl.vy = 0
  pl.climb = undefined
  held.left = held.right = held.up = held.down = false
  togglePending = false
  playSfx('arrive', { hazard: 'mine', duration: kind === 'in' ? 1.4 : 0.9 })
}
/** The gate a linked one leads out of (another gate of the same level), if it has one. */
const linkedGate = (gate: GateDef): GateDef | undefined => {
  if (gate.link === undefined) return undefined
  const dest = world.level.gates?.[gate.link]
  return dest && dest !== gate ? dest : undefined
}
/** Through the current to the other gate of this level; the level itself (stars, buttons, clock) carries on. */
const warpToGate = (gate: GateDef, dest: GateDef) => {
  beginWarp('in', gate, () => {
    const pl = world.player
    const at = gateExit(dest)
    pl.x = at.x - pl.w / 2
    pl.y = at.y - pl.h
    pl.vx = pl.vy = 0
    pl.open = false
    pl.grounded = false
    pl.standing = -1
    pl.fallTime = 0
    world.gate = -1
    world.gateInside = world.gateInside.map(() => false)
    arrive = ARRIVE_TIME
  })
}
// ── Room triggers (a gate with `instant`): touching one fades to black, moves the player to the gate it is linked to, and fades back ──
const ROOM_FADE_OUT = 0.28
const ROOM_FADE_IN = 0.32
let roomFade: { t: number; dest: GateDef; open: boolean; moved: boolean } | null = null
const startRoomFade = (dest: GateDef, open: boolean) => {
  roomFade = { t: 0, dest, open, moved: false }
  held.left = held.right = held.up = held.down = false
  togglePending = false
  playSfx('arrive', { hazard: 'mine', duration: 0.5, pan: playerPan() })
}
/** The player at a Player Warp's exit: feet on its bottom middle, still, umbrella as the warp says (open: he arrives
 *  with it open, which a landing at once shuts again, so it stays open only when he arrives in the air). */
const placeAtWarp = (dest: GateDef, open: boolean) => {
  const pl = world.player
  const at = gateExit(dest)
  pl.x = at.x - pl.w / 2
  pl.y = at.y - pl.h
  pl.vx = pl.vy = 0
  pl.open = open
  pl.climb = undefined
  pl.grounded = false
  pl.standing = -1
  pl.fallTime = 0
  world.gate = -1
  // Arriving inside a trigger does not set it off again: he has to leave it first.
  const gates = world.level.gates ?? []
  world.gateInside = gates.map((g) => g === dest)
  snapCamera(world)
}
/** One tick of the fade: the world holds still, and at the darkest moment the player is somewhere else. */
const stepRoomFade = () => {
  const f = roomFade!
  f.t += DT
  if (!f.moved && f.t >= ROOM_FADE_OUT) {
    f.moved = true
    placeAtWarp(f.dest, f.open)
  }
  if (f.t >= ROOM_FADE_OUT + ROOM_FADE_IN) roomFade = null
}
/** How black the screen is during a room fade (0..1). */
const roomFadeAlpha = (): number => {
  const f = roomFade
  if (!f) return 0
  return f.t < ROOM_FADE_OUT ? f.t / ROOM_FADE_OUT : Math.max(0, 1 - (f.t - ROOM_FADE_OUT) / ROOM_FADE_IN)
}
// ── Timed Door cutscene (umbrella/doorCutscene.ts): a timed door's button freezes the game while the camera shows the door
//    opening; the countdown starts when it is over (the world's clock stood still meanwhile) ──
let doorShow: DoorShow | null = null
/** Channels whose cutscene this level visit has shown already: a retry (a death, a revive) races without it. The
 *  editor's test shows it every time. */
const seenDoorShows = new Set<number>()
let seenDoorLevel: number | null = null
/** The Timed Door countdown's sound (umbrella/countdownAudio.ts): heard, not seen. */
const countdownAudio = createCountdownAudio()
const applyDoorShow = () => {
  const s = doorShow!
  setCameraShot(world, s.target ? { ...s.target, mix: doorShot(s).mix } : null)
  const shut = doorShutAt(s)
  for (const i of s.doors) placeDoor(world, i, shut)
}
/** A countdown that began this tick and opens a shut door starts the cutscene (the first such one). */
const startDoorShow = () => {
  const starts = world.started
  if (!starts?.length || doorShow || roomFade || warp || world.phase !== 'play') return
  if (seenDoorLevel !== world.level.id) { seenDoorShows.clear(); seenDoorLevel = world.level.id }
  for (const st of starts) {
    if (!testing && seenDoorShows.has(st.channel)) continue
    const show = beginDoorShow(world, st, { centre: cameraCentre(world), screen: cameraScreen(world) }, (b) => shotCentre(world, b))
    if (!show) continue
    seenDoorShows.add(st.channel)
    doorShow = show
    // Keys still held stay held (their key-up is still heard during the cutscene): a player walking through the button
    // walks on when it is over, instead of standing still until he presses the key again.
    togglePending = false
    applyDoorShow()
    return
  }
}
/** One tick of the cutscene: the world holds still, the camera and the doors move. */
const stepDoorShow = () => {
  const s = doorShow!
  const before = s.t
  s.t += DT
  const from = openStart(s)
  if (before < from && s.t >= from) playSfx('arrive', { hazard: 'pillar', duration: Math.max(0.3, s.open) })
  if (showDone(s)) { endDoorShow(); return }
  applyDoorShow()
}
const endDoorShow = () => {
  if (!doorShow) return
  setCameraShot(world, null)
  doorShow = null
  // Keys pressed during the cutscene do not carry over as a stuck move.
  togglePending = false
}
const enterGate = (gate: GateDef) => {
  const dest = linkedGate(gate)
  // A Player Warp: behind the black fade, or (its transition off) a straight cut.
  if (dest && gate.instant) {
    if (gate.cut) { placeAtWarp(dest, !!gate.arriveOpen); playSfx('arrive', { hazard: 'mine', duration: 0.35, pan: playerPan() }) }
    else startRoomFade(dest, !!gate.arriveOpen)
    return
  }
  if (dest) { warpToGate(gate, dest); return }
  const to = LEVELS.findIndex((l) => l.id === gate.to)
  if (to < 0) return
  beginWarp('in', gate, () => {
    if (playing.value) {
      // A player level: the challenge is played, nothing in the campaign's progress changes.
      customReturn = { gate, idx: to }
    } else if (testing && testDef) {
      // The designer's test: the challenge opens as the level under test, progress untouched.
      testReturn = { def: testDef, gate }
      testDef = LEVELS[to]!
    } else {
      unlockChallenge(gate.to)
      challenge.value = { idx: to, ret: { gate, levelIdx: levelIndex.value } }
    }
    reload()
    endBeam(world)
    arrive = ARRIVE_TIME
  })
}
/** Winning a tested challenge: out through the current, back to the level under test. */
const leaveTestChallenge = () => {
  const back = testReturn
  if (!back) return
  const pl = world.player
  const mouth: GateDef = { x: pl.x + pl.w / 2 - 30, y: pl.y + pl.h - 22, w: 60, h: 22, to: back.gate.to }
  beginWarp('out', mouth, () => {
    testReturn = null
    testDef = back.def
    reload({ at: gateExit(back.gate) })
    arrive = ARRIVE_TIME
  })
}
/** Winning a challenge reached from a player level: out through the current, back to that level's gate. */
const leaveCustomChallenge = () => {
  const back = customReturn
  if (!back) return
  const pl = world.player
  const mouth: GateDef = { x: pl.x + pl.w / 2 - 30, y: pl.y + pl.h - 22, w: 60, h: 22, to: LEVELS[back.idx]!.id }
  beginWarp('out', mouth, () => {
    customReturn = null
    reload({ at: gateExit(back.gate) })
    arrive = ARRIVE_TIME
  })
}
/** Winning a challenge: out through the same current, back to where the gate stands. */
const leaveChallenge = () => {
  const c = challenge.value
  if (!c) return
  markCleared(c.idx)
  recordStars()
  const pl = world.player
  const mouth: GateDef = { x: pl.x + pl.w / 2 - 30, y: pl.y + pl.h - 22, w: 60, h: 22, to: LEVELS[c.idx]!.id }
  beginWarp('out', mouth, () => {
    challenge.value = null
    if (c.ret) {
      levelIndex.value = c.ret.levelIdx
      reload({ at: gateExit(c.ret.gate) })
    } else loadLevel(walkIndex(levelIndex.value, 1))
    arrive = ARRIVE_TIME
  })
}

const canvas = ref<HTMLCanvasElement | null>(null)
/** Weak phones: the painted sky sits still on this canvas behind the game (liteMode.ts). */
const bgCanvas = ref<HTMLCanvasElement | null>(null)
const brokenFlash = ref(false)

// ── Level select: every level is open; cleared ones get a tick. ──
const showLevels = ref(false)
const cleared = ref<number[]>(getState<number[]>(progressKey('umb_cleared'), []))
const markCleared = (i: number) => {
  if (cleared.value.includes(i)) return
  cleared.value = [...cleared.value, i]
  setState(progressKey('umb_cleared'), cleared.value)
}
/** The level selector's sections: the chapters (or the jam chapter alone), each with its level indices. */
const chapterSections = computed(() => {
  void campaignOrder.value // LEVELS and the chapters are rebuilt together when the order changes
  return chapterRanges().map((c) => ({
    ...c,
    title: c.name ?? '',
    levels: Array.from({ length: c.to - c.from }, (_, k) => c.from + k).filter((i) => !isLocked(i))
  })).filter((c) => c.levels.length)
})
/** The designer's jam playtest (not the itch.io build, where the jam chapter IS the game). */
const jamTest = computed(() => jamPlay.value && !isJamBuild)
const endJamTest = () => {
  setJamTest(false)
  void router.push('/editor')
}
/** The player's saved levels (share links, the editor), shown under the campaign. */
const myLevelNames = computed(() => Object.keys(customLevels.value).sort((a, b) => a.localeCompare(b)))
const playMine = (name: string) => {
  const level = customLevels.value[name]
  if (!level) return
  showLevels.value = false
  playCustom({ level, name })
}
const pickLevel = (i: number) => {
  showLevels.value = false
  if (isLocked(i)) return
  customReturn = null
  if (playing.value) { playing.value = null; customPlay.value = null }
  loadLevel(i)
  // An unlocked challenge opens as a challenge: winning it moves on in the campaign.
  if (isChallenge(i) && !testing) {
    challenge.value = { idx: i, ret: null }
    reload()
  }
  else showChapterCard(i)
}

// ── The chapter card: "Chapter N" (and the designer's subtitle) with the chapter sound, for 3 s
//    on the first level of a chapter. The level waits under it. The start chapter's card plays only
//    right after the intro; any other chapter's when the player arrives at its first level — by
//    finishing the chapter before it, or from the level selector. The jam chapter is Chapter 1. ──
const CHAPTER_CARD_MS = 3000
const chapterCard = ref<{ title: string; subtitle: string; key: number } | null>(null)
let chapterCardTimer = 0
/** Chapter blend-ins are switched off for now (no card, no sound, no wait under it). The card, its lanterns and
 *  the code that places it stay; flip this to bring them back. */
const CHAPTER_CARDS = false
const showChapterCard = (i: number, afterIntro = false) => {
  if (!CHAPTER_CARDS) return
  if (testing || playing.value || challenge.value) return
  if (i === startIndex && !afterIntro) return
  const c = chapterRanges().find((r) => r.from === i && r.to > r.from)
  if (!c) return
  // The designer's chapter name and subtitle only: "Chapter N" is an editor label, never shown to players.
  if (!c.name && !c.subtitle) return
  chapterCard.value = { title: c.name ?? '', subtitle: c.subtitle ?? '', key: Date.now() }
  playSfx('chapter')
  window.clearTimeout(chapterCardTimer)
  chapterCardTimer = window.setTimeout(() => { chapterCard.value = null }, CHAPTER_CARD_MS)
}

/** Life points on screen (top left) on a level that gives more than one; 0: no counter. */
const hudLives = ref(0)
let world: World = createWorld(levelDef(), { w: tuning.playerWidth, h: tuning.playerHeight }, -1, { chests: savedChests(levelDef().id) })
startBeam(world, 'spawn')
const held = { left: false, right: false, up: false, down: false }
let togglePending = false

// ── Timed levels (timeStars.ts): the clock starts on the first move or umbrella press after the spawn
//    (not the spawn itself, so a player can look first) and runs through a checkpoint revive; running
//    out restarts the level at the spawn; landing on the finish rates the run with 1–3 stars. ──
const timeLimit = ref(0)
/** The clock on screen, measured so the HUD bar keeps clear of it (its width differs per look). */
const clockEl = ref<HTMLElement | null>(null)
const clockSpace = ref(0)
let clockSizer: ResizeObserver | null = null
watch(clockEl, (el) => {
  clockSizer?.disconnect()
  clockSizer = null
  clockSpace.value = 0
  if (!el || typeof ResizeObserver === 'undefined') return
  clockSizer = new ResizeObserver(() => { clockSpace.value = Math.ceil(el.getBoundingClientRect().width) })
  clockSizer.observe(el)
})
/** The coin wallet on screen, measured too: a timed level's bar (which spans the width) keeps clear of it on the left. */
const coinEl = ref<HTMLElement | null>(null)
const coinSpace = ref(0)
let coinSizer: ResizeObserver | null = null
watch(coinEl, (el) => {
  coinSizer?.disconnect()
  coinSizer = null
  coinSpace.value = 0
  if (!el || typeof ResizeObserver === 'undefined') return
  coinSizer = new ResizeObserver(() => { coinSpace.value = Math.ceil(el.getBoundingClientRect().width) })
  coinSizer.observe(el)
})
/** The top bar's style: room for the clock on the right and the coin wallet on the left (timed levels only). */
const hudStyle = computed(() => (clockSpace.value ? { '--clock-space': `${clockSpace.value}px`, ...(coinSpace.value ? { '--coin-space': `${coinSpace.value}px` } : {}) } : undefined))
const timeLeft = ref(0)
// ── Door timers (a level's timer elements): an LCD readout top right, shown while one is held or counting ──
const doorTimer = ref<{ left: number; span: number; held: boolean } | null>(null)
const doorText = computed(() => {
  const s = Math.ceil((doorTimer.value?.left ?? 0) - 1e-6)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
const syncDoorTimer = () => {
  const r = hudTimer(world)
  const cur = doorTimer.value
  if (!r) { if (cur) doorTimer.value = null; return }
  if (!cur || cur.held !== r.held || cur.span !== r.span || Math.abs(cur.left - r.left) > 0.02) doorTimer.value = { ...r }
}
const clockText = computed(() => formatClock(timeLeft.value))
const clockBlink = computed(() => timeLimit.value > 0 && timeLeft.value > 0 && timeLeft.value <= blinkFrom(timeLimit.value))
/** Run out: 00:00, held still in red while the player plays on. */
const clockOver = computed(() => timeLimit.value > 0 && timeLeft.value <= 0)
/** The best rating per campaign level (by id). */
const timeStarBest = ref<Record<number, number>>(getState<Record<number, number>>('umb_time_stars', {}))
const startClock = () => {
  timeLimit.value = activeTimeLimit(levelDef(), { test: !!testing })
  preloadLevelSounds(levelDef())
  timeLeft.value = timeLimit.value
  clockArmed = false
  rating.value = null
}
/** False until the player's first input on this attempt: the clock stands still until then. */
let clockArmed = false
/** The rating card over the player: its stars, the time left, and a key that replays its animation. */
const rating = ref<{ stars: number; left: string; key: number } | null>(null)
const ratingEl = ref<HTMLElement | null>(null)
let ratingTimers: number[] = []
const RATING_STAR_GAP_MS = 280
const RATING_FIRST_MS = 260
/** Seconds the win waits on a timed level, so the whole rating plays out. */
const RATING_HOLD = 2.6
const showRating = (stars: number) => {
  ratingTimers.forEach((h) => window.clearTimeout(h))
  rating.value = { stars, left: clockText.value, key: Date.now() }
  // One sound per star, in time with its pop (the CSS delays below).
  ratingTimers = [0, 1, 2].map((i) => window.setTimeout(() => playSfx('rate', { intensity: i / 2, quick: i >= stars }), RATING_FIRST_MS + i * RATING_STAR_GAP_MS))
  const id = world.level.id
  // The fastest finish of a timed level: the time spent, when the clock had not run out.
  const spent = timeLimit.value - timeLeft.value
  if (!testing && !playing.value && timeLeft.value > 0 && spent > 0 && spent < (bestTimes.value[id] ?? Infinity)) {
    bestTimes.value = { ...bestTimes.value, [id]: Math.round(spent * 10) / 10 }
    setState('umb_best_times', bestTimes.value)
  }
  if (!testing && !playing.value && stars > (timeStarBest.value[id] ?? 0)) {
    timeStarBest.value = { ...timeStarBest.value, [id]: stars }
    setState('umb_time_stars', timeStarBest.value)
  }
}
/** Keeps the rating card over the player's head (screen space, from the render's camera). */
const placeRating = (cam: { s: number; ox: number; oy: number }) => {
  const el = ratingEl.value
  const c = canvas.value
  if (!el || !c) return
  const dpr = window.devicePixelRatio || 1
  const r = c.getBoundingClientRect()
  const pl = world.player
  const x = r.left + ((pl.x + pl.w / 2) * cam.s + cam.ox) / dpr
  const y = r.top + ((pl.y - 18) * cam.s + cam.oy) / dpr
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(110, y))}px)`
}
/** The touch controls, measured for the see-through check below. */
const stickEl = ref<HTMLElement | null>(null)
const umbrellaBtnEl = ref<HTMLElement | null>(null)
/** Which touch control covers Pweeg (with the ledge under him) or the finish: it turns see-through so
 *  the player can see where he is and where he goes (some levels start him or end in a bottom corner). */
const seeThrough = reactive({ stick: false, umbrella: false })
let seeThroughAt = 0
const checkSeeThrough = (cam: { s: number; ox: number; oy: number }, now: number) => {
  if (now - seeThroughAt < 150) return
  seeThroughAt = now
  const c = canvas.value
  if (!touchUI.value || !c) {
    seeThrough.stick = false
    seeThrough.umbrella = false
    return
  }
  const dpr = window.devicePixelRatio || 1
  const r = c.getBoundingClientRect()
  const pl = world.player
  const sx = (x: number) => r.left + (x * cam.s + cam.ox) / dpr
  const sy = (y: number) => r.top + (y * cam.s + cam.oy) / dpr
  // Pweeg, with room for his umbrella above and the ledge under his feet.
  const boxes = [{ l: sx(pl.x - pl.w * 1.5), r: sx(pl.x + pl.w * 2.5), t: sy(pl.y - pl.h * 0.8), b: sy(pl.y + pl.h) + 26 }]
  // The finish: its platform and the room above it where Pweeg lands.
  const fin = world.platforms.find((p) => p.finish)
  if (fin) boxes.push({ l: sx(fin.x), r: sx(fin.x + fin.w), t: sy(fin.y - pl.h * 1.5), b: sy(fin.y + fin.h) })
  // Any other thing of the level: ledges, hazards (where they are now), buttons, gates, flags, collectibles.
  // The air currents are left out: they fill half the screen and would make the controls always faint.
  const L = world.level
  const things: { x: number; y: number; w: number; h: number }[] = [
    ...world.platforms,
    ...world.hazards,
    ...(L.buttons ?? []),
    ...(L.timers ?? []),
    ...(L.gates ?? []),
    ...(L.checkpoints ?? []).map(checkpointBox),
    ...(L.stars ?? []).map(starBox)
  ]
  for (const o of things) boxes.push({ l: sx(o.x), r: sx(o.x + o.w), t: sy(o.y), b: sy(o.y + o.h) })
  const covers = (el: HTMLElement | null) => {
    if (!el) return false
    const e = el.getBoundingClientRect()
    return boxes.some((box) => e.left < box.r && e.right > box.l && e.top < box.b && e.bottom > box.t)
  }
  seeThrough.stick = covers(stickEl.value)
  seeThrough.umbrella = covers(umbrellaBtnEl.value)
}
/** Landscape touch play: the stick and umbrella button's band at the bottom (canvas px), kept clear of
 *  the level so they cover sky rather than ledges. At most a fifth of the height (a short phone would
 *  shrink the level too far); where they still reach into play the see-through rule above takes over. */
const CONTROLS_BAND_MAX = 0.2
const controlsBand = (c: HTMLCanvasElement): number => {
  if (!touchUI.value || c.height > c.width) return 0
  const r = c.getBoundingClientRect()
  const tops = [stickEl.value, umbrellaBtnEl.value].filter((e): e is HTMLElement => !!e).map((e) => e.getBoundingClientRect().top)
  if (!tops.length || !r.height) return 0
  const band = Math.min(r.bottom - Math.min(...tops) + 6, r.height * CONTROLS_BAND_MAX)
  return Math.max(0, band) * (c.height / r.height)
}
// The first level on screen is built at setup (not through reload): its clock starts here.
startClock()
let lastTickSecond = -1
const runClock = (input: Input) => {
  // Run out: the clock stays at 00:00 and the player plays on (the finish still rates it ★).
  if (!timeLimit.value || world.phase === 'win' || timeLeft.value <= 0) return
  if (!clockArmed && !(input.left || input.right || input.toggle)) return
  clockArmed = true
  timeLeft.value = Math.max(0, timeLeft.value - DT)
  // The last seconds tick, a little louder each one.
  const sec = Math.ceil(timeLeft.value)
  if (clockBlink.value && sec !== lastTickSecond && sec > 0) playSfx('tick', { intensity: 1 - sec / blinkFrom(timeLimit.value) })
  lastTickSecond = sec
  // Run out: the clock just holds at 00:00 in red, nothing else. The level plays on, and the player
  // decides after landing whether to come back for more stars.
}

const reload = (opts: { at?: { x: number; y: number } } = {}) => {
  // Puffs wiped from a removable cloud stay gone, and a medallion picked up stays picked up, when the same level starts over.
  const same = world.level.id === levelDef().id ? { puffs: world.puffs, medallionGot: world.medallionGot } : {}
  saveChests(true)
  popups.length = 0
  streamed.clear()
  world = createWorld(levelDef(), { w: tuning.playerWidth, h: tuning.playerHeight }, -1, { ...same, chests: savedChests(levelDef().id), ...opts })
  roomFade = null
  doorShow = null
  resetPlayerPose()
  // Beam in at the spawn; not when coming back out of a gate (`at`: he arrives by the current).
  if (!opts.at) startBeam(world, 'respawn')
  mineDeath = false
  timeFrozen.value = false
  startClock()
  gui?.setLevel(world.level)
  brokenFlash.value = false
  hideRevive()
  syncStars()
}
/** Opens a campaign level by position (this leaves any challenge). */
const loadLevel = (i: number) => {
  const from = levelIndex.value
  if (!testing && !playing.value) { levelIndex.value = (i + LEVELS.length) % LEVELS.length; challenge.value = null }
  reload()
  // A new level's start is the long beam-in.
  if (levelIndex.value !== from) startBeam(world, 'spawn')
  // Entered from another level: on a phone held upright the camera shows the finish first, if the
  // start view does not (renderer.ts previewFinish). Never on a restart or a revive.
  if (levelIndex.value !== from) previewFinish(world)
}
const stepLevel = (d: 1 | -1) => loadLevel(walkIndex(levelIndex.value, d))
const restart = () => reload()

// ── Checkpoints: a death after touching one revives there. For a perfect run the
//    player can refuse: a Restart button stays up for the first seconds. ──
const REVIVE_CHOICE_MS = 3000
const showRevive = ref(false)
let reviveTimer = 0
const hideRevive = () => {
  showRevive.value = false
  window.clearTimeout(reviveTimer)
}
const fail = () => {
  if (playing.value) canRate.value = true
  const cp = world.checkpoint
  if (cp < 0) { restart(); return }
  saveChests(true)
  streamed.clear()
  world = createWorld(levelDef(), { w: tuning.playerWidth, h: tuning.playerHeight }, cp, {
    starsGot: world.starsGot, coinsGot: world.coinsGot, medallionGot: world.medallionGot, puffs: world.puffs,
    keys: world.keys.map((k) => k.state), doors: keptDoors(world.keys), chests: world.chests.map((c) => ({ left: c.left, open: c.open }))
  })
  brokenFlash.value = false
  roomFade = null
  doorShow = null
  resetPlayerPose()
  startBeam(world, 'respawn')
  hideRevive()
  showRevive.value = true
  reviveTimer = window.setTimeout(() => { showRevive.value = false }, REVIVE_CHOICE_MS)
}

// ── Sound: events → one-shots, with what the engine knows about them ──
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
/** Where the player is, as a stereo position (kept off the hard edges). */
const playerPan = () => {
  const pl = world.player
  return (((pl.x + pl.w / 2) / world.level.world.w) * 2 - 1) * 0.6
}
/** The hazard the player just touched — its kind picks the hit sound. */
const touchedHazard = () => {
  const pl = world.player
  const cx = pl.x + pl.w / 2
  const cy = pl.y + pl.h / 2
  let best = world.hazards[0]
  let bestD = Infinity
  for (const h of world.hazards) {
    const d = Math.hypot(Math.max(h.x - cx, 0, cx - h.x - h.w), Math.max(h.y - cy, 0, cy - h.y - h.h))
    if (d < bestD) {
      bestD = d
      best = h
    }
  }
  return best?.kind
}
/** The lantern and skinless builds' mines blow up on contact: the death holds until the blast and Pweeg's
 *  destroyed poof (16 frames at 24 fps) have played, instead of the usual quick reset. */
const MINE_DEATH_HOLD = 0.85
let mineDeath = false
let lastToggle = -1
/** Footsteps: one per stride walked, and on each hop of the win dance. */
const STRIDE = 64
let stepDist = 0
let danceHops = 0

/** The level's own uploaded sound for a game event (levelSounds.ts), played instead of the built-in one; true when it played. */
const playOwnSound = (slot: LevelSoundSlot, pan: number): boolean => {
  const id = world.level.sounds?.[slot]
  if (!id) return false
  const buf = levelSoundBuffer(id)
  if (!buf) return false // still loading or unavailable: the built-in sound stands in
  playLevelBuffer(buf, pan)
  return true
}
// ── The designer's debug log (cheat mode only), bottom left: advisories from the running level. Dev-only, not translated. ──
const DEBUG_LOG_MAX = 5
const DEBUG_LOG_MS = 6000
const debugLines = ref<{ id: number; text: string }[]>([])
let debugId = 0
const debugLog = (text: string) => {
  const id = ++debugId
  debugLines.value = [...debugLines.value, { id, text }].slice(-DEBUG_LOG_MAX)
  window.setTimeout(() => { debugLines.value = debugLines.value.filter((l) => l.id !== id) }, DEBUG_LOG_MS)
}
/** Coins taken one after another (each within COIN_CHAIN_S of the last) step their pitch up. */
const COIN_CHAIN_S = 0.6
/** Ladder rungs: a step sound every this many px climbed. */
const RUNG = 28
let climbDist = 0
let coinChain = 0
let lastCoinAt = -Infinity
const onEvents = (events: GameEvent[], vyBefore: number) => {
  const pan = playerPan()
  const pl = world.player
  let coinSound = false
  for (const e of events) {
    // A trigger that would have fired but is covered by something solid (engine.ts obscured): the designer's log says so.
    if (e === 'obscured') { if (editorUnlocked.value) debugLog('Trigger Obscured'); continue }
    // Ladders: hands on the rungs (letting go is silent; the umbrella that opens has its own sound).
    if (e === 'grab') { climbDist = 0; playSfx('step', { intensity: 0.55, quick: true, pan }); continue }
    if (e === 'let-go' || e === 'door-rush') continue
    // A stomp lands like a short drop on the enemy (its own thud comes with the enemy cues).
    if (e === 'stomp' || e === 'stomp-defeat' || e === 'stomp-plated') { playSfx('land', { intensity: e === 'stomp-plated' ? 0.4 : 0.6, pan }); continue }
    // A common coin: one chime per tick however many went at once (the counter takes them all).
    if (e === 'coin') {
      if (coinSound) continue
      coinSound = true
      coinChain = world.time - lastCoinAt <= COIN_CHAIN_S ? coinChain + 1 : 0
      lastCoinAt = world.time
      if (!playCommonCoin(pan, coinChain)) playSfx('step', { intensity: 0.35, quick: true, pan })
      continue
    }
    // A life point lost: the hit sound (the level's own, if it has one), and the run goes on.
    if (e === 'hurt') {
      if (!playOwnSound('hit', pan)) { const k = touchedHazard(); playSfx('hit', { hazard: (k === 'fan' ? 'mine' : k) as 'pillar' | 'mine' | 'spikes' | undefined, pan }) }
      continue
    }
    // The fall bounce sounds like the landing it is (the level's own landing sound, if it has one), a little lighter.
    if (e === 'bounce') {
      stepDist = 0
      if (!playOwnSound('land', pan)) playSfx('land', { intensity: 0.8 * clamp01(vyBefore / (tuning.terminalVelocity * tuning.splatFraction)), pan })
      continue
    }
    // A Death Zone is a fall cut short: its 'out' (just before) already whistles.
    if (e === 'death-zone') continue
    // A ladder warp: the keys held are let go (he climbs by himself on the other side), and the camera jumps with him.
    if (e === 'ladder-warp') {
      held.left = held.right = held.up = held.down = false
      togglePending = false
      playSfx('arrive', { hazard: 'mine', duration: 0.5, pan })
      continue
    }
    if (e === 'ladder-arrive') { snapCamera(world); continue }
    // Treasures: a key's pickup, a lock turning open, a chest's lid.
    if (e === 'key') { playSfx('open', { intensity: 0.6, quick: true, pan }); continue }
    if (e === 'unlock') { playSfx('step', { intensity: 1, pan }); playSfx('open', { intensity: 0.5, pan }); continue }
    if (e === 'chest') { if (!playCoinPickup(pan)) playSfx('open', { intensity: 0.9, quick: true, pan }); continue }
    // A designer's uploaded sound replaces the built-in one for these events (the effects around it still run).
    if (e !== 'bump' && e !== 'charge-bump' && e !== 'mine-clash' && playOwnSound(e, pan)) {
      if (e === 'win') { danceHops = 0; if (timeLimit.value) showRating(timeStars(timeLeft.value, timeLimit.value)) }
      else if (e === 'land') stepDist = 0
      else if (e === 'hit') mineDeath = (paintedGame || !artLayer) && touchedHazard() === 'mine'
      else if (e === 'splat') mineDeath = false
      else if (e === 'break') brokenFlash.value = true
      else if (e === 'gate') { if (linkedGate(world.level.gates![world.gate]!) || (!challenge.value?.ret && !testReturn && !customReturn)) enterGate(world.level.gates![world.gate]!) }
      continue
    }
    switch (e) {
      case 'open':
      case 'close': {
        const quick = world.time - lastToggle < 0.25
        lastToggle = world.time
        if (e === 'open') {
          const v = (vyBefore - tuning.floatSpeed) / (tuning.terminalVelocity * tuning.breakFraction - tuning.floatSpeed)
          playSfx('open', { intensity: clamp01(v), quick, pan })
        } else playSfx('close', { auto: events.includes('land'), quick, pan })
        break
      }
      case 'land':
        stepDist = 0
        playSfx('land', { intensity: clamp01(vyBefore / (tuning.terminalVelocity * tuning.splatFraction)), pan })
        break
      case 'win':
        danceHops = 0
        // A timed level: the time left rates the run (timeStars.ts).
        if (timeLimit.value) showRating(timeStars(timeLeft.value, timeLimit.value))
        playSfx('win', { pan: pan * 0.5 })
        break
      case 'splat': mineDeath = false; playSfx('splat', { intensity: 1, pan }); break
      case 'hit': mineDeath = (paintedGame || !artLayer) && touchedHazard() === 'mine'; playSfx('hit', { hazard: (touchedHazard() === 'fan' ? 'mine' : touchedHazard()) as 'pillar' | 'mine' | 'spikes' | undefined, pan }); break
      case 'out': playSfx('whistle', { fade: tuning.whistleFade, pan }); break
      case 'break':
        playSfx('break', { pan })
        brokenFlash.value = true
        break
      case 'button': playSfx('step', { intensity: 1, pan }); break
      case 'checkpoint': playSfx('open', { intensity: 0.5, pan }); break
      case 'puff': playSfx('step', { intensity: 0.15, quick: true, pan }); break
      // The recorded coin; the synthesised pair stands in until it has loaded.
      case 'medallion':
      case 'star':
        if (!playCoinPickup(pan)) { playSfx('open', { intensity: 0.9, quick: true, pan }); playSfx('step', { intensity: 0.3, pan }) }
        break
      case 'gate':
        // Not again from inside the challenge it led to (the way back is the win).
        // A linked gate (to another gate of this level) works anywhere.
        if (linkedGate(world.level.gates![world.gate]!) || (!challenge.value?.ret && !testReturn && !customReturn)) enterGate(world.level.gates![world.gate]!)
        break
      // 'bump' / 'charge-bump' and the mine's sting: the enemy cues below.
    }
  }
  // Climbing: a soft step on every rung passed.
  if (world.phase === 'play' && pl.climb !== undefined && Math.abs(pl.vy) > 1) {
    climbDist += Math.abs(pl.vy) * DT
    if (climbDist >= RUNG) {
      climbDist -= RUNG
      playSfx('step', { intensity: pl.vy < 0 ? 0.35 : 0.2, quick: true, pan })
    }
  }
  if (world.phase === 'play' && pl.grounded && Math.abs(pl.vx) > 30) {
    stepDist += Math.abs(pl.vx) * DT
    if (stepDist >= STRIDE) {
      stepDist -= STRIDE
      playSfx('step', { intensity: Math.abs(pl.vx) / tuning.walkSpeed, pan })
    }
  } else if (world.phase === 'win') {
    // The renderer's dance hops on |sin(9t)|: a foot lands every π/9 s.
    const hops = Math.floor((world.phaseTime * 9) / Math.PI)
    if (hops > danceHops) {
      danceHops = hops
      playSfx('step', { intensity: 0.5, pan })
    }
  }
}

// ── Enemy sounds (enemySounds.ts): telegraphs, bumps, stings and the enemy bed ──
const enemyCueTracker = createEnemyCues()
let lastEnemyTime = 0
const enemyCues = (events: GameEvent[]) => {
  for (const c of enemyCueTracker.tick(world, events, tuning)) playEnemySfx(c.name, c.params)
  // An enemy flying in (the kit's arrive sound).
  const prev = lastEnemyTime
  const now = world.enemyTime
  lastEnemyTime = now
  if (now <= prev || world.phase !== 'play') return
  const cx = world.player.x + world.player.w / 2
  for (const h of world.hazards) {
    const m = h.motion
    if (m?.kind !== 'arrive' || prev >= m.delay || now < m.delay) continue
    const pan = Math.max(-0.8, Math.min(0.8, (h.x + h.w / 2 - cx) / 500))
    playSfx('arrive', { hazard: h.kind === 'pillar' ? 'pillar' : 'mine', duration: m.duration / Math.max(0.05, tuning.enemySpeedScale), pan })
  }
}

/** The air around the player, for the wind bed (see soundKit `createAmbience`). */
const ambience = (): AmbienceState => {
  const pl = world.player
  if (world.phase !== 'play' || showLevels.value) return AMBIENCE_IDLE
  const cx = pl.x + pl.w / 2
  const cy = pl.y + pl.h / 2
  let wind = 0
  let superWind = 0
  let pan = 0
  let loudest = 0
  for (const wd of liveWinds(world)) {
    let s = windInfluence(pl, wd, tuning.windEdge)
    if (!s) {
      // Close by: hear the current before you ride it.
      const dx = Math.max(wd.x - cx, 0, cx - (wd.x + wd.w))
      const dy = Math.max(wd.y - cy, 0, cy - (wd.y + wd.h))
      s = 0.35 * Math.max(0, 1 - Math.hypot(dx, dy) / (wd.super ? 320 : 220))
    }
    const v = wd.super ? s : s * Math.min(1, 0.45 + (wd.speed * tuning.windScale) / 500)
    if (wd.super) superWind = Math.max(superWind, v)
    else wind = Math.max(wind, v)
    if (v > loudest) {
      loudest = v
      pan = Math.max(-1, Math.min(1, (wd.x + wd.w / 2 - cx) / 400))
    }
  }
  const airborne = !pl.grounded
  const breakSpeed = tuning.terminalVelocity * tuning.breakFraction
  return {
    ...AMBIENCE_IDLE,
    wind,
    superWind,
    pan,
    speed: airborne ? Math.hypot(pl.vx, pl.vy) / tuning.terminalVelocity : 0,
    danger: airborne && !pl.open && !pl.broken ? clamp01((pl.vy / breakSpeed - 0.72) / 0.28) : 0,
    // A broken canopy keeps flapping on the way down.
    canopy: airborne ? (pl.open ? 1 : pl.broken ? 0.6 : 0) : 0
  }
}
let ambienceClock = 0

/** A death interstitial is up: the world stays frozen on the death until it closes. */
let deathAdHold = false
/** Dying: the interstitial first when one is due (umbrella/ads.ts), then the respawn. */
const die = () => {
  if (testing) { fail(); return }
  deathAdHold = onDeath(() => {
    deathAdHold = false
    fail()
  })
}

// ── Time freeze (umbrella/timeFreeze.ts): on levels 1-2, at the last moment opening the umbrella inside a current still
//    saves a player who would die in it, the game holds still and the umbrella control is lit until he presses it ──
const FREEZE_KEY = 'umb_freeze_lessons'
/** How many times the lesson was taken (the click made); at FREEZE_LESSONS it never comes back. */
const freezeTaken = ref(getState<number>(FREEZE_KEY, 0))
const timeFrozen = ref(false)
const freezeTarget = ref<HTMLElement | null>(null)
const controlsEl = ref<HTMLElement | null>(null)
const freezeEligible = () => started.value && !testing && !playing.value && !challenge.value && levelIndex.value < 2 && freezeTaken.value < FREEZE_LESSONS
let freezeCheck = 0
const beginFreeze = () => {
  held.left = held.right = held.up = held.down = false
  freezeTarget.value = touchUI.value ? umbrellaBtnEl.value : (controlsEl.value?.lastElementChild?.querySelector('.keys') as HTMLElement | null) ?? null
  timeFrozen.value = true
}
/** The umbrella control was pressed (button, right half, key): it ends a freeze and is the toggle the freeze asked for. */
const pressUmbrella = () => {
  if (timeFrozen.value) {
    timeFrozen.value = false
    freezeTaken.value += 1
    setState(FREEZE_KEY, freezeTaken.value)
  }
  togglePending = true
}

let beamWait = 0
/** The world waits while the player beams in (umbrella/beam.ts); true while it does. */
const holdForBeam = (): boolean => {
  const u = beamProgress(world)
  if (u === null) return false
  // Not behind the boot splash or the controls page.
  // (5 s at most for the splash, as the intro does.)
  if (explainOn.value || (!splashGone.value && (beamWait += DT) < 5)) return true
  // The finish is on screen first (portrait): a move cuts that short, as in play.
  if (previewingFinish(world)) {
    if (held.left || held.right || held.up || held.down || stickDir.value || stickVert.value || togglePending) world.moved = true
    return true
  }
  if (u === 0) playSfx('beam', { pan: playerPan() })
  advanceBeam(world, DT)
  return true
}

// ── Playtest statistics (umbrella/playtestStats.ts): campaign levels only ──
const statsLevel = () => (testing || playing.value || customReturn ? null : { n: shownIndex() + 1, id: world.level.id })
const quitState = (): QuitState => {
  if (introOn.value) return 'intro'
  if (menuOpen.value) return 'menu'
  if (world.phase === 'play') return 'play'
  return world.phase === 'win' ? 'win' : 'dead'
}
const onPageHidden = () => playtestStats.hidden(statsLevel(), world, quitState())
const onVisibility = () => { if (document.visibilityState === 'hidden') onPageHidden(); else playtestStats.shown() }

const tick = () => {
  if (deathAdHold || timeFrozen.value) return
  if (roomFade) { stepRoomFade(); return }
  if (doorShow) { stepDoorShow(); return }
  if (!warp && holdForBeam()) return
  if (!warp && world.phase === 'play' && freezeEligible() && ++freezeCheck % 3 === 0 && isLastChanceInCurrent(world, tuning)) {
    beginFreeze()
    return
  }
  if (warp) {
    // The current carries him: no physics, just the ride up the column.
    warp.t += DT
    const p = warpPosition(warp)
    world.player.x = p.x - world.player.w / 2
    world.player.y = p.y - world.player.h
    if (warp.t >= warpTime(warp.kind)) {
      const done = warpDone
      warp = null
      warpDone = null
      done?.()
    }
    return
  }
  // Screen transitions: the world holds still while the camera slides to the next room.
  if (roomSliding(world)) return
  const input: Input = {
    left: held.left || stickDir.value < 0,
    right: held.right || stickDir.value > 0,
    toggle: togglePending,
    up: held.up || stickVert.value < 0,
    down: held.down || stickVert.value > 0
  }
  togglePending = false
  const vyBefore = world.player.vy
  if (world.phase === 'play') notePlayTime(DT)
  // Run out, the clock holds at 00:00 and the level plays on (timeStars.ts).
  runClock(input)
  const events = step(world, input, DT, tuning)
  syncDoorTimer()
  if (umbrellaOpen.value !== world.player.open) umbrellaOpen.value = world.player.open
  playtestStats.tick(statsLevel(), world, input, events, DT, touchedHazard)
  onEvents(events, vyBefore)
  if (events.includes('star') || events.includes('medallion')) syncStars()
  if (events.includes('coin')) takeCoins(events.reduce((n, e) => (e === 'coin' ? n + 1 : n), 0))
  if (world.chests.length) takePayouts()
  enemyCues(events)
  startDoorShow()
  // Failure resets the level at the spawn point, or revives at the last checkpoint.
  if (world.phase === 'out') die()
  else if (world.phase === 'splat' && world.phaseTime >= (mineDeath ? Math.max(tuning.splatReset, MINE_DEATH_HOLD) : tuning.splatReset)) die()
  else if (world.phase === 'win' && world.phaseTime >= (timeLimit.value ? Math.max(tuning.winHold, RATING_HOLD) : tuning.winHold)) {
    if (testing) { if (testReturn) leaveTestChallenge(); else restart() }
    else if (customReturn) leaveCustomChallenge()
    else if (challenge.value) leaveChallenge()
    else if (playing.value) {
      // A player level loops; a community one asks for stars after the first win.
      canRate.value = true
      if (playing.value.communityId && !rated.value) showRate.value = true
      restart()
    } else {
      markCleared(levelIndex.value)
      recordStars()
      const next = walkIndex(levelIndex.value, 1)
      loadLevel(next)
      showChapterCard(next)
    }
  }
}

// ── Loop ──
let raf = 0
let last = 0
let acc = 0
const frame = (now: number) => {
  raf = requestAnimationFrame(frame)
  const el = canvas.value
  if (!el) return
  const dtReal = Math.min(0.1, (now - (last || now)) / 1000)
  last = now
  if (intro) {
    // The intro waits for the boot splash to leave (5 s at most): its first frames matter.
    introWait += dtReal
    if (!isGamePaused.value && !showPause.value && (splashGone.value || introWait > 5)) intro.update(dtReal)
    if (intro.done) endIntro()
  }
  // The level waits under a chapter card.
  if (!intro && !chapterCard.value && !timeFrozen.value && started.value && !isGamePaused.value && !showLevels.value && !showCommunity.value && !showRate.value && !showPause.value) {
    acc += dtReal
    // Weak phones: a slow median frame switches the painted styles to their light look (liteMode.ts).
    if (paintedGame) watchFrame(dtReal * 1000)
    while (acc >= DT) {
      tick()
      acc -= DT
    }
  }
  ambienceClock += dtReal
  if (ambienceClock >= 1 / 30) {
    ambienceClock = 0
    updateAmbience(isGamePaused.value || intro || timeFrozen.value ? AMBIENCE_IDLE : ambience())
    const frozen = isGamePaused.value || !!intro || timeFrozen.value || showLevels.value || showCommunity.value || showRate.value || showPause.value
    updateEnemyBed(frozen ? ENEMY_BED_IDLE : enemyCueTracker.bed(world, tuning, DT))
    // The Timed Door countdown ticks only while the game runs (never under a cutscene, a pause, an ad or a mute).
    const ticking = started.value && !frozen && !chapterCard.value && !audioMuted.value && !doorShow && !roomFade && !warp && world.phase === 'play'
    countdownAudio.update(doorCountdownLeft(world), ticking, doorRushLeft(world))
  }
  const lives = (world.level.lives ?? 1) > 1 ? world.lives : 0
  if (hudLives.value !== lives) hudLives.value = lives
  resize(el)
  const ctx = el.getContext('2d')
  if (ctx && intro) intro.draw(ctx, { finish: t('umbrella.finish') }, dtReal)
  else if (ctx) {
    const cam = render(ctx, world, { finish: t('umbrella.finish') }, tuning, timeFrozen.value ? 0 : dtReal, undefined, { padBottom: controlsBand(el) })
    // What the camera shows, for the engine (a ladder warp hands the controls back once he is wholly in it).
    const seen = { x: -cam.ox / cam.s, y: -cam.oy / cam.s, w: el.width / cam.s, h: el.height / cam.s }
    if (cam.view) {
      const x0 = Math.max(seen.x, cam.view.x)
      const y0 = Math.max(seen.y, cam.view.y)
      world.viewBox = { x: x0, y: y0, w: Math.min(seen.x + seen.w, cam.view.x + cam.view.w) - x0, h: Math.min(seen.y + seen.h, cam.view.y + cam.view.h) - y0 }
    } else world.viewBox = seen
    if (rating.value) placeRating(cam)
    checkSeeThrough(cam, now)
    if (warp) drawWarp(ctx, cam, warp)
    drawPopups(ctx, cam, timeFrozen.value ? 0 : dtReal)
    // A Timed Door cutscene's cut: a quick white flash hides the camera's jump.
    const flash = doorShow ? doorShot(doorShow).flash : 0
    if (flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = `rgba(255, 255, 255, ${flash})`
      ctx.fillRect(0, 0, el.width, el.height)
    }
    const dark = Math.max(roomFadeAlpha(), ladderWarpAlpha(world.ladderWarp))
    if (dark > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = `rgba(0, 0, 0, ${dark})`
      ctx.fillRect(0, 0, el.width, el.height)
    }
    if (arrive > 0) {
      arrive = Math.max(0, arrive - dtReal)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = `rgba(255, 255, 255, ${arrive / ARRIVE_TIME})`
      ctx.fillRect(0, 0, el.width, el.height)
    }
  }
}

/** Backing store at css × devicePixelRatio — never draw below native. */
const resize = (el: HTMLCanvasElement) => {
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(el.clientWidth * dpr)
  const h = Math.round(el.clientHeight * dpr)
  if (el.width !== w || el.height !== h) {
    el.width = w
    el.height = h
  }
}

// ── Input (physical keys through umbrella/keyBindings.ts: A / D sit under the same fingers on any layout) ──
// Typed letters (not physical keys): the designer types the word itself.
const GUI_CODE = 'cmonc'
/** Typed in the game: an interstitial right away (the tester's shortcut, umbrella/ads.ts). */
const AD_CODE = 'cmunc'
let typed = ''
const onKey = (down: boolean) => (e: KeyboardEvent) => {
  if ((e.target as HTMLElement | null)?.tagName === 'INPUT' || !started.value) return
  if (down) unlockAudio() // a keyboard-only first visit must hear the intro too
  if (down) lastTouch.value = false // a keyboard player at a desktop needs no joystick
  if (introOn.value && !showPause.value) {
    if (down && !e.repeat) {
      if (e.code === 'Escape') endIntro()
      else requestSkip()
    }
    e.preventDefault()
    return
  }
  if (down && e.key.length === 1) {
    typed = (typed + e.key.toLowerCase()).slice(-GUI_CODE.length)
    if (typed === GUI_CODE) { typed = ''; setEditorUnlocked(!editorUnlocked.value) }
    else if (typed === AD_CODE) { typed = ''; requestTestInterstitial() }
  }
  if (down && !tapDevice) observeKey(e)
  const action = actionForCode(e.code)
  if (down && (action === 'levels' || (e.code === 'Escape' && showLevels.value))) {
    showLevels.value = !showLevels.value
    held.left = held.right = held.up = held.down = false
    e.preventDefault()
    return
  }
  if (down && e.code === 'Escape' && !showLevels.value && !showCommunity.value && !showRate.value && !showPause.value) {
    openPause()
    e.preventDefault()
    return
  }
  if (showLevels.value || showCommunity.value || showRate.value || showPause.value) return
  if (action === 'left') held.left = down
  else if (action === 'right') held.right = down
  else if (action === 'up') held.up = down
  else if (action === 'down') held.down = down
  else if (action === 'umbrella') {
    if (down && !e.repeat) pressUmbrella()
  } else if (timeFrozen.value) return
  else if (down && action === 'restart') restart()
  else return
  e.preventDefault()
  if (down) unlockAudio()
}
// ── Touch: a left/right joystick bottom-left, the umbrella button bottom-right ──
/**
 * The key hints' rows, in this keyboard's letters and as the player bound them: the moving keys as an arrow pair and a
 * letter pair (whichever of them still works), the umbrella's keys one per group.
 */
const hintRows = computed(() => {
  const label = (c: string) => keyLabel(c, t)
  const left = codesFor('left')
  const right = codesFor('right')
  const pairs: string[][] = []
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const pair = [left[i], right[i]].filter((c): c is string => !!c).map(label)
    if (pair.length) pairs.push(pair)
  }
  // Arrows first, as the hint has always read.
  pairs.sort((a, b) => Number(!a.includes('←')) - Number(!b.includes('←')))
  const umbrella = codesFor('umbrella').filter((c) => c !== 'NumpadEnter').map((c) => [label(c)])
  return [
    { what: 'umbrella.ctlMove', groups: pairs },
    { what: 'umbrella.ctlUmbrella', groups: umbrella }
  ]
})
// The controls boards (lessonArt.ts) show this keyboard's letters, as the player bound them: arrows first, then letters.
watchEffect(() => {
  const side = (a: 'left' | 'right', arrow: string) => codesFor(a).map((c) => keyLabel(c, t)).sort((x, y) => Number(x !== arrow) - Number(y !== arrow))
  const umb = codesFor('umbrella').filter((c) => c !== 'NumpadEnter').map((c) => keyLabel(c, t))
  setLessonKeys({ left: side('left', '←'), right: side('right', '→'), umbrella: umb[0] ?? 'SPACE' })
})
/** The desktop key hints: a teaching aid, so only for the first three campaign levels and never beside the touch controls. */
const showControls = computed(() => !touchUI.value && !introOn.value && !testing && !playing.value && !challenge.value && levelIndex.value < 3)
// The touch controls are how a phone plays, not hints: on a phone or tablet they show on every level, whatever the
// last input was. The DEVICE decides (the shared `mobileCheck()` user-agent test, Android / Kindle tablets, and
// iPadOS asking for the desktop site: a Mac user agent with several touch points) — never `(pointer: coarse)` or
// `'ontouchstart' in window`, which are true on desktops with a touch screen and put the joystick there. A
// phone-sized portrait viewport counts as a phone too. Only a desktop-sized window follows the last input: a
// touch shows them, a mouse click or a key press hides them.
/** Phones and tablets (the primary pointer is a finger): "Tap to play"; a mouse or a touch laptop: "Click to play". */
const tapDevice = (() => {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return mobileCheck() || /Android|iPad|Tablet|Kindle|Silk/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
})()
/** Taller than wide and phone-narrow: laid out (and played) as a phone. */
const PHONE_VIEWPORT_MAX = 600
const isPhoneViewport = () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth && window.innerWidth <= PHONE_VIEWPORT_MAX
const phoneViewport = ref(isPhoneViewport())
/** Wider than tall: the touch controls then own the two halves of the screen (the left one steers, the right one works the umbrella). */
const isLandscape = () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight
const landscapeView = ref(isLandscape())
const onViewport = () => { phoneViewport.value = isPhoneViewport(); landscapeView.value = isLandscape() }
/** The last input was a finger (a desktop only: phones and tablets always show the controls). */
const lastTouch = ref(false)
const touchUI = computed(() => tapDevice || phoneViewport.value || lastTouch.value)
// The hint board in a level shows the umbrella button on touch and the SPACE key otherwise.
watchEffect(() => setSignTouch(touchUI.value))
const onAnyPointer = (e: PointerEvent) => {
  if (e.pointerType === 'touch') lastTouch.value = true
  else if (e.pointerType === 'mouse') lastTouch.value = false
  unlockAudio()
  if (introOn.value && !(e.target as HTMLElement | null)?.closest('.intro-skip')) requestSkip()
}
let stickRange = 52 // how far the knob travels: set from the pad's own width on touch-down
const stickDir = ref(0)
const knobX = ref(0)
/** The stick pushed up (-1) or down (1) far enough to climb a ladder; 0 otherwise. */
const STICK_CLIMB = 0.45
// The knob itself follows the finger anywhere (offset from the pad's centre, in px) and leaves the pad until it is
// let go; `knobX` is only the pad's own reading (how far it is pushed along the pad, which sets the direction).
const knobPos = ref({ x: 0, y: 0 })
const stickVert = computed(() => {
  const k = Math.max(18, stickRange * STICK_CLIMB)
  return knobPos.value.y < -k ? -1 : knobPos.value.y > k ? 1 : 0
})
const knobDragging = ref(false)
let padCx = 0
let padCy = 0
let stickId = -1
let stickOrigin = 0
// The wordless control coach: on levels 1-2 the stick and the umbrella button pulse until the player has
// used each COACH_USES times (kept in the save, so it never comes back): glyphs earned away by use.
const COACH_USES = 3
const COACH_KEY = 'umb_coach_r1'
const coachUses = ref(getState<{ stick: number; umbrella: number }>(COACH_KEY, { stick: 0, umbrella: 0 }))
const coachOn = computed(() => touchUI.value && started.value && !testing && !playing.value && !challenge.value && levelIndex.value < 2)
const coachStick = computed(() => !MOBILE_THUMB_DISABLED && coachOn.value && coachUses.value.stick < COACH_USES)
const coachUmbrella = computed(() => coachOn.value && coachUses.value.umbrella < COACH_USES)
const coachUsed = (k: 'stick' | 'umbrella') => {
  if (coachUses.value[k] >= COACH_USES) return
  coachUses.value = { ...coachUses.value, [k]: coachUses.value[k] + 1 }
  setState(COACH_KEY, coachUses.value)
}
const onStickDown = (e: PointerEvent) => {
  coachUsed('stick')
  stickId = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  stickOrigin = r.left + r.width / 2
  padCx = stickOrigin
  padCy = r.top + r.height / 2
  knobDragging.value = true
  stickRange = Math.max(22, r.width / 2 - 24)
  // The finger is followed on the WINDOW, not on the pad: it may leave the pad's outline (a long drag to
  // one side) and the stick must still answer it.
  window.addEventListener('pointermove', onStickMove)
  window.addEventListener('pointerup', onStickUp)
  window.addEventListener('pointercancel', onStickUp)
  onStickMove(e)
}
const onStickMove = (e: PointerEvent) => {
  if (e.pointerId !== stickId) return
  // Dragged past the end of the pad, its centre follows the finger (see stick.ts): turning back reverses at once.
  const st = stickAt(stickOrigin, stickRange, e.clientX)
  stickOrigin = st.origin
  knobX.value = st.dx
  knobPos.value = { x: e.clientX - padCx, y: e.clientY - padCy }
  stickDir.value = st.dir
}
const stopStickListeners = () => {
  window.removeEventListener('pointermove', onStickMove)
  window.removeEventListener('pointerup', onStickUp)
  window.removeEventListener('pointercancel', onStickUp)
}
const onStickUp = (e: PointerEvent) => {
  if (e.pointerId !== stickId) return
  stickId = -1
  stopStickListeners()
  knobX.value = 0
  knobPos.value = { x: 0, y: 0 }
  knobDragging.value = false
  stickDir.value = 0
  padShift.value = { x: 0, y: 0 }
  stickBare.value = false
}
const umbrellaPressed = ref(false)
/** Pweeg's umbrella as it is now (what the button shows), not whether a finger is on it. */
const umbrellaOpen = ref(false)
const onUmbrellaDown = (e: PointerEvent) => {
  coachUsed('umbrella')
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  pressUmbrella()
  umbrellaPressed.value = true
}
const onUmbrellaUp = () => { umbrellaPressed.value = false }

// ── Landscape touch: the whole left half of the screen steers, the whole right half opens and closes the umbrella ──
// (the pad and the button are only where they are drawn: a thumb that lands beside them, or slides off the button,
// would miss). A finger on the left half puts the pad under itself and steers from there; a tap on the right half is a
// press of the umbrella button. Touch only: a mouse has the keyboard.
const padShift = ref({ x: 0, y: 0 })
/** The steering finger came down on the left half rather than on the drawn pad: only the knob shows, under the finger. */
const stickBare = ref(false)
const onZoneStickDown = (e: PointerEvent) => {
  if (e.pointerType === 'mouse' || stickId !== -1) return
  const pad = stickEl.value
  if (!pad) return
  coachUsed('stick')
  const r = pad.getBoundingClientRect()
  const homeX = r.left + r.width / 2 - padShift.value.x
  const homeY = r.top + r.height / 2 - padShift.value.y
  // The stick starts where the finger came down (its neutral point), wherever that is: its drawn pad is hidden, only the
  // knob is seen, so nothing needs to stay inside the screen or the half.
  const cx = e.clientX
  const cy = e.clientY
  padShift.value = { x: cx - homeX, y: cy - homeY }
  stickBare.value = true
  stickId = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  stickOrigin = cx
  padCx = cx
  padCy = cy
  knobDragging.value = true
  stickRange = Math.max(22, r.width / 2 - 24)
  window.addEventListener('pointermove', onStickMove)
  window.addEventListener('pointerup', onStickUp)
  window.addEventListener('pointercancel', onStickUp)
  onStickMove(e)
}
const onZoneUmbrellaDown = (e: PointerEvent) => {
  if (e.pointerType === 'mouse') return
  coachUsed('umbrella')
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  pressUmbrella()
  umbrellaPressed.value = true
}

const onKeyDown = onKey(true)
const onKeyUp = onKey(false)
const onBlur = () => {
  held.left = held.right = held.up = held.down = false
  stickId = -1
  stopStickListeners()
  knobX.value = 0
  knobPos.value = { x: 0, y: 0 }
  knobDragging.value = false
  stickDir.value = 0
  padShift.value = { x: 0, y: 0 }
  stickBare.value = false
}

// Every reason the game must be silent: ads, hidden tab, platform pause, and
// the portal / mobile hard mutes. `sync` so the mute lands in the same call
// stack that opens an ad (see useGamePause.ts).
// The player's own mute button, remembered across visits.
const { userMusicVolume, userSoundVolume } = useUser()
const userMuted = ref(getState<boolean>('umb_muted', false))
const toggleMute = () => {
  userMuted.value = !userMuted.value
  setState('umb_muted', userMuted.value)
}
// The menus (pause, level list, community, star rating) are modals: they freeze the game, tell the
// portal gameplay has stopped, and silence the music and sounds until they close.
const menuOpen = computed(() => showPause.value || showLevels.value || showCommunity.value || showRate.value)
/** The pause menu's Audio tab is open: the music may be heard there while the player sets it. */
const auditioning = ref(false)
let releaseMenu: (() => void) | null = null
watch(menuOpen, (open) => {
  if (open) releaseMenu ??= acquireModalOpen()
  else {
    releaseMenu?.()
    releaseMenu = null
  }
}, { immediate: true, flush: 'sync' })
// The click-to-play screen and the intro cutscene are not gameplay: no portal gameplayStart under them.
// (Default flush: the click that starts a new player's intro settles before the bracket reads it.)
watch(() => !started.value || introOn.value, (held) => setRunBreak(held), { immediate: true })
const audioMuted = computed(() => userMuted.value || (menuOpen.value && !(auditioning.value && showPause.value)) || isAudioPaused.value || isPlatformAudioMuted.value || isMobileAudioMuted.value)
watch(audioMuted, (m) => setAudioMuted(m), { immediate: true, flush: 'sync' })
watch(
  // The player's volumes (pause menu → Settings → Audio) scale the tuned mix; at their defaults
  // it plays as tuned. The effects volume carries the wind and the enemies too (the effects bus).
  () => [tuning.masterVolume, tuning.musicVolume * (userMusicVolume.value / DEFAULT_MUSIC_VOLUME), tuning.sfxVolume * (userSoundVolume.value / DEFAULT_SOUND_VOLUME), tuning.windVolume * (userSoundVolume.value / DEFAULT_SOUND_VOLUME)],
  ([master, music, sfx, wind]) => setAudioLevels({ master: master!, music: music!, sfx: sfx!, wind: wind! }),
  { immediate: true }
)

onMounted(() => {
  if (!tapDevice) void loadKeyboardLayout()
  setStillSkyCanvas(canvas.value, bgCanvas.value)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  window.addEventListener('resize', onViewport)
  window.addEventListener('pagehide', onPageHidden)
  window.addEventListener('pageshow', playtestStats.shown)
  document.addEventListener('visibilitychange', onVisibility)
  gui = createTuningGui({ tuning, levels: LEVELS, onLevelsChange: saveLevels })
  gui.setLevel(world.level)
  gui.toggle(editorUnlocked.value)
  raf = requestAnimationFrame(frame)
  if (started.value) begin()
  else playBtn.value?.focus()
})
const begin = () => {
  if (!testing) void openSharedLink()
  // A new player's first start: the intro, then Level 1 (not when a shared level opens).
  if (INTRO_ENABLED && !testing && !playing.value && !levelParam() && levelIndex.value === startIndex && !getState<boolean>(INTRO_SEEN, false)) startIntro()
  else maybeExplainControls()
}
// ── The controls page (controlsExplain.ts): once, before a new player's first level, behind a flag ──
const explainOn = ref(false)
const maybeExplainControls = () => {
  if (CONTROLS_EXPLAIN && !testing && !playing.value && !levelParam() && levelIndex.value === startIndex && !getState<boolean>(CONTROLS_EXPLAINED_KEY, false)) explainOn.value = true
}
const dismissExplain = () => {
  explainOn.value = false
  setState(CONTROLS_EXPLAINED_KEY, true)
  unlockAudio() // the tap that ends it is the first one: sound may start from here
}
const onPlay = () => {
  unlockAudio()
  startedOnce = true
  started.value = true
  begin()
}
onUnmounted(() => {
  countdownAudio.stop()
  stopStickListeners()
  clockSizer?.disconnect()
  coinSizer?.disconnect()
  setStillSkyCanvas(null, null)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', onBlur)
  window.removeEventListener('resize', onViewport)
  window.removeEventListener('pagehide', onPageHidden)
  window.removeEventListener('pageshow', playtestStats.shown)
  document.removeEventListener('visibilitychange', onVisibility)
  cancelAnimationFrame(raf)
  window.clearTimeout(reviveTimer)
  window.clearTimeout(skipTimer)
  window.clearTimeout(chapterCardTimer)
  ratingTimers.forEach((h) => window.clearTimeout(h))
  releaseMenu?.()
  releaseMenu = null
  setRunBreak(false)
  // Leaving the scene ends a jam playtest (a reload stays in it: the flag lives in this tab).
  if (jamTest.value) setJamTest(false)
  gui?.destroy()
})

</script>

<template>
  <div class="umbrella-scene" :class="themeClass" @pointerdown="onAnyPointer" @pointerdown.capture="onSwipeDown" @pointerup="onSwipeUp">
    <canvas ref="bgCanvas" class="umbrella-bg" aria-hidden="true" hidden />
    <canvas ref="canvas" class="umbrella-canvas" />
    <!-- A phone held upright is asked to turn: the landscape lock covers everything until it does. -->
    <RotateLock />
    <!-- Landscape touch: the left half of the screen steers, the right half opens and closes the umbrella. They sit under
         the HUD and every menu in the page order, over the level. -->
    <ControlsExplain v-if="explainOn && (!tapDevice || landscapeView) && !introOn" @done="dismissExplain" />
    <TimeFreeze v-if="timeFrozen && !menuOpen && !introOn" :target="freezeTarget" :round="touchUI" @press="pressUmbrella" />
    <template v-if="touchUI && (landscapeView || MOBILE_THUMB_DISABLED) && started && !introOn">
      <div class="touch-zone left" aria-hidden="true" @pointerdown="onZoneStickDown" />
      <div class="touch-zone right" aria-hidden="true" @pointerdown="onZoneUmbrellaDown" @pointerup="onUmbrellaUp" @pointercancel="onUmbrellaUp" @contextmenu.prevent />
    </template>

    <!-- The whole screen is the start button: the first click or tap is what lets the browser play sound. -->
    <div
      v-if="!started"
      ref="playBtn"
      class="start-screen u-backdrop"
      role="button"
      tabindex="0"
      :aria-label="t(tapDevice ? 'umbrella.tapToPlay' : 'umbrella.clickToPlay')"
      @click="onPlay"
      @keydown.enter.prevent="onPlay"
      @keydown.space.prevent="onPlay"
    >
      <template v-if="uiTheme === 'lantern'">
        <HangingLantern class="start-lantern l" />
        <HangingLantern class="start-lantern r" />
        <HangingLantern class="start-lantern s" />
      </template>
      <span class="start-label">{{ t(tapDevice ? 'umbrella.tapToPlay' : 'umbrella.clickToPlay') }}</span>
      <OrnDivider class="start-divider" />
    </div>

    <!-- Designer tools behind the "cmonc" cheat: English only, like the lil-gui panel. -->
    <button v-if="introOn && skipShown" class="intro-skip u-btn" @click.stop="endIntro">{{ t('umbrella.intro.skip') }}</button>
    <template v-if="!introOn">
    <div v-if="testing" class="hud" :class="{ timed: clockSpace > 0 }" :style="hudStyle">
      <button class="hud-btn wide" @click="backToEditor">◀ Editor</button>
      <button class="hud-btn" aria-label="Previous level" @click="stepTest(-1)">‹</button>
      <span class="hud-level">{{ testName || 'TEST LEVEL' }}</span>
      <button class="hud-btn" aria-label="Next level" @click="stepTest(1)">›</button>
      <button class="hud-btn" :aria-label="t('umbrella.restart')" @click="restart"><UiGlyph name="restart" fallback="↻" /></button>
      <button class="hud-btn" :aria-label="t('umbrella.pause.open')" @click="openPause"><UiGlyph name="pause" fallback="⏸" /></button>
      <!-- The same mute as in the game (it is one setting): a mute made there must be undoable here too. -->
      <button class="hud-btn" :aria-label="t(userMuted ? 'umbrella.unmute' : 'umbrella.mute')" :aria-pressed="userMuted" @click="toggleMute"><UiGlyph :name="userMuted ? 'mute' : 'sound'" :fallback="userMuted ? '🔇' : '🔊'" /></button>
      <FullscreenButton />
    </div>
    <div v-else-if="playing" class="hud" :class="{ timed: clockSpace > 0 }" :style="hudStyle">
      <button class="hud-btn" :aria-label="t('umbrella.back')" @click="leaveCustom"><UiGlyph name="prev" fallback="‹" /></button>
      <span class="hud-level custom" :title="playing.name">{{ playing.name }}</span>
      <button class="hud-btn" :aria-label="t('umbrella.selectLevel')" @click="showLevels = true"><svg class="grid-ico" viewBox="0 0 18 18" aria-hidden="true"><rect v-for="k in 9" :key="k" :x="((k - 1) % 3) * 6 + 0.6" :y="Math.floor((k - 1) / 3) * 6 + 0.6" width="4.8" height="4.8" rx="1.3" /></svg></button>
      <button class="hud-btn" :aria-label="t('umbrella.pause.open')" @click="openPause"><UiGlyph name="pause" fallback="⏸" /></button>
      <button v-if="playing.communityId && canRate" class="hud-btn" :aria-label="t('umbrella.rateLevel')" @click="showRate = true"><UiGlyph name="star" fallback="★" /></button>
      <button class="hud-btn" :aria-label="t(userMuted ? 'umbrella.unmute' : 'umbrella.mute')" :aria-pressed="userMuted" @click="toggleMute"><UiGlyph :name="userMuted ? 'mute' : 'sound'" :fallback="userMuted ? '🔇' : '🔊'" /></button>
      <FullscreenButton />
    </div>
    <div v-else class="hud" :class="{ timed: clockSpace > 0 }" :style="hudStyle">
      <!-- The designer's jam playtest (from the editor): English, like the other designer tools. -->
      <button v-if="jamTest" class="hud-btn wide jam-test" title="Back to the editor" @click="endJamTest">◀ Jam test</button>
      <button class="hud-btn" :aria-label="t('umbrella.prevLevel')" @click="stepLevel(-1)"><UiGlyph name="prev" fallback="‹" /></button>
      <span class="hud-level" @pointerdown="tapLevelLabel">{{ t('umbrella.level', { n: shownIndex() + 1 }) }}<template v-if="challenge"> · {{ t('umbrella.challenge') }}</template></span>
      <button class="hud-btn" :aria-label="t('umbrella.nextLevel')" @click="stepLevel(1)"><UiGlyph name="next" fallback="›" /></button>
      <button class="hud-btn" :aria-label="t('umbrella.selectLevel')" @click="showLevels = true"><svg class="grid-ico" viewBox="0 0 18 18" aria-hidden="true"><rect v-for="k in 9" :key="k" :x="((k - 1) % 3) * 6 + 0.6" :y="Math.floor((k - 1) / 3) * 6 + 0.6" width="4.8" height="4.8" rx="1.3" /></svg></button>
<button class="hud-btn" :aria-label="t('umbrella.pause.open')" @click="openPause"><UiGlyph name="pause" fallback="⏸" /></button>
      <button v-if="communityEnabled && communityUnlocked(cleared)" class="hud-btn wide" :aria-label="t('umbrella.community.open')" @click="showCommunity = true"><UiGlyph name="globe" fallback="🌐" /> <span class="hud-btn-text">{{ t('umbrella.community.button') }}</span></button>
      <button class="hud-btn" :aria-label="t(userMuted ? 'umbrella.unmute' : 'umbrella.mute')" :aria-pressed="userMuted" @click="toggleMute"><UiGlyph :name="userMuted ? 'mute' : 'sound'" :fallback="userMuted ? '🔇' : '🔊'" /></button>
      <FullscreenButton />
    </div>
    </template>

    <button v-if="showRevive" class="revive-restart u-btn u-primary" @click="restart"><UiGlyph name="restart" fallback="↻" /> {{ t('umbrella.reviveRestart') }}</button>
    <div v-if="notice" class="toast info" role="status">{{ notice }}</div>

    <!-- The themed builds fold / squash the menus away (u-dlg in umbrella-ui.css); the plain UI closes at once. -->
    <Transition name="u-dlg" :css="!!uiTheme">
      <PauseMenu v-if="showPause" :keys="!tapDevice" :intro="INTRO_ENABLED" @audition="auditioning = $event" @resume="showPause = false" @restart="restartFromPause" @intro="watchIntro" />
    </Transition>
    <Transition name="u-dlg" :css="!!uiTheme">
      <CommunityLevelsModal v-if="showCommunity" @close="showCommunity = false" @play="playCustom" />
    </Transition>
    <Transition name="u-dlg" :css="!!uiTheme">
      <RateLevelCard
        v-if="showRate && playing?.communityId"
        :level-id="playing.communityId"
        :name="playing.name"
        @done="showRate = false; rated = true"
        @close="showRate = false"
      />
    </Transition>

    <div v-if="editorUnlocked && ((!testing && editorAllowed) || debugLines.length)" class="designer-tools" :class="{ 'above-stick': touchUI }">
      <!-- The debug log: advisories from the level (e.g. a trigger that is covered and so does not work). Cheat mode only. -->
      <ul v-if="debugLines.length" class="debug-log" role="log" aria-live="polite">
        <li v-for="l in debugLines" :key="l.id">⚠ {{ l.text }}</li>
      </ul>
      <template v-if="!testing && editorAllowed">
        <button class="open-editor" @click="openEditor">OPEN EDITOR</button>
        <!-- Which art the game is drawn in: picking one reloads the game in it (artMode.ts). -->
        <label v-if="artSwitch" class="art-mode">
          <span>Art</span>
          <select :value="artMode" aria-label="Art style" @change="pickArt">
            <option v-for="m in ART_MODES" :key="m.id" :value="m.id">{{ m.label }}</option>
          </select>
        </label>
      </template>
    </div>
    <!-- The controls, in the bottom right, for the first three campaign levels. -->
    <ul v-if="showControls" ref="controlsEl" class="controls" :aria-label="t('umbrella.controls')">
      <li v-for="row in hintRows" :key="row.what">
        <span class="keys">
          <template v-for="(group, gi) in row.groups" :key="gi">
            <i v-if="gi">/</i>
            <kbd v-for="(k, ki) in group" :key="ki" :class="{ wide: k.length > 1 }">{{ k }}</kbd>
          </template>
        </span>
        <span class="what">{{ t(row.what) }}</span>
      </li>
    </ul>
    <!-- The touch controls (`touchUI`): on phones, tablets and phone-sized portrait viewports at every level (they
         are the controls, not hints); on a desktop only after a touch — never because the key list is hidden. -->
    <template v-if="touchUI && !introOn">
      <div
        ref="stickEl"
        class="stick"
        :class="{ 'no-thumb': MOBILE_THUMB_DISABLED, 'see-through': seeThrough.stick, coach: coachStick, held: knobX !== 0, floating: knobDragging, bare: stickBare, 'dir-l': stickDir < 0, 'dir-r': stickDir > 0 }"
        :style="{ '--sx': `${padShift.x}px`, '--sy': `${padShift.y}px` }"
        role="slider"
        :aria-label="t('umbrella.joystick')"
        aria-valuemin="-1"
        aria-valuemax="1"
        :aria-valuenow="stickDir"
        @pointerdown.stop="onStickDown"
      >
        <span class="stick-arrow left"><UiGlyph name="prev" fallback="‹" /></span>
        <span class="stick-arrow right"><UiGlyph name="next" fallback="›" /></span>
        <span
          class="stick-knob"
          :class="{ idle: !knobDragging }"
          :style="{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)`, transition: knobDragging ? 'box-shadow 0.12s ease' : 'transform 0.16s ease-out, box-shadow 0.12s ease, filter 0.15s ease' }"
        />
      </div>
      <button
        ref="umbrellaBtnEl"
        class="umbrella-btn"
        :class="{ pressed: umbrellaPressed, open: umbrellaOpen, closed: !umbrellaOpen, 'see-through': seeThrough.umbrella, coach: coachUmbrella }" :aria-pressed="umbrellaOpen"
        :aria-label="t('umbrella.umbrellaButton')"
        @pointerdown.stop="onUmbrellaDown"
        @pointerup="onUmbrellaUp"
        @pointercancel="onUmbrellaUp"
        @contextmenu.prevent
      ><UmbrellaStateIcon :open="!umbrellaOpen" /></button>
    </template>
    <!-- The coin wallet (coinWallet.ts): the player's wealth, top left, opposite the collectible badge; it pops with every coin. -->
    <div v-if="showCoins && started && !introOn" ref="coinEl" class="coin-badge" role="status" :aria-label="t('umbrella.coins', { n: hudCoinsText })">
      <span :key="'c' + coinPop" class="coin-glyph"><CoinIcon :size="24" /></span>
      <span class="coin-count" aria-hidden="true">{{ hudCoinsText }}</span>
    </div>
    <!-- Life points (a level's `lives`): a totem and the count, top left (under the coins), on levels that give more than one. -->
    <div v-if="hudLives && started && !introOn" :key="'lives' + hudLives" class="lives-badge" :class="{ below: showCoins }" role="status" :aria-label="t('umbrella.lives', { n: hudLives })">
      <TotemIcon :size="34" />
      <span class="lives-count" aria-hidden="true">{{ hudLives }}</span>
    </div>
    <!-- Collectibles: a gold badge in the top right, popping with every pickup. -->
    <div v-if="(hudStars.total || hudMedal) && started && !introOn" :key="'badge' + hudStars.total + (hudMedal ? 'm' : '')" class="collect-badge" :class="{ done: hudStars.got === hudStars.total && (!hudMedal || hudMedal.got) }" role="status" :aria-label="t('umbrella.stars', hudStars)">
      <template v-if="hudStars.total">
        <span :key="badgePop" class="collect-glyph">
          <CollectIcon :shape="hudStars.shape" :size="20" />
        </span>
        <span class="collect-count"><b>{{ hudStars.got }}</b><i>/</i>{{ hudStars.total }}</span>
      </template>
      <span v-if="hudMedal" :key="'m' + badgePop" class="collect-medal" :aria-label="t('umbrella.medallion.' + hudMedal.color)"><MedallionIcon :color="hudMedal.color" :got="hudMedal.got" :size="22" /></span>
    </div>
    <!-- A timed level's clock (timeStars.ts), under the collectible badge; it blinks near the end. -->
    <div
      v-if="timeLimit && started && !introOn"
      ref="clockEl"
      class="clock"
      :class="{ blink: clockBlink, over: clockOver, below: !!hudStars.total || !!hudMedal }"
      role="timer"
      :aria-label="t('umbrella.timeLeft', { t: clockText })"
    >
      <span class="clock-face"><i :style="{ transform: `rotate(${360 * (1 - timeLeft / timeLimit)}deg)` }" /></span>
      <span class="clock-time">{{ clockText }}</span>
      <span class="clock-bar"><i :style="{ transform: `scaleX(${timeLeft / timeLimit})` }" /></span>
    </div>
    <!-- A door timer (a timer element of the level): held at its full time while the player stands on the button, counting down once he steps off. -->
    <div
      v-if="doorTimer && started && !introOn"
      class="door-timer"
      :class="{ held: doorTimer.held, low: !doorTimer.held && doorTimer.left <= 5, below: !!timeLimit }"
      role="timer"
      :aria-label="t('umbrella.doorTimer', { t: doorText })"
    >
      <span class="door-timer-icon" aria-hidden="true" />
      <span class="door-timer-digits">{{ doorText }}</span>
    </div>
    <!-- The rating of a timed level, over the player's head when he lands on the finish. -->
    <div v-if="rating" :key="rating.key" ref="ratingEl" class="rating-card" role="status">
      <div class="rating-inner">
        <StarRating class="rating-stars" :stars="rating.stars" pop :label="t('umbrella.rating', { n: rating.stars })" />
        <span class="rating-time"><span class="clock-face small"><i /></span>{{ rating.left }}</span>
      </div>
    </div>
    <div v-if="brokenFlash" class="toast">{{ t('umbrella.broken') }}</div>
    <!-- The chapter card: 3 s on a chapter's first level (showChapterCard). -->
    <div v-if="chapterCard" :key="chapterCard.key" class="chapter-card" role="status" aria-live="polite">
      <div class="chapter-card-row">
        <HangingLantern v-if="uiTheme === 'lantern'" class="cc-lantern" />
        <div class="chapter-card-title">{{ chapterCard.title }}</div>
        <HangingLantern v-if="uiTheme === 'lantern'" class="cc-lantern" />
      </div>
      <OrnDivider class="cc-divider" />
      <div v-if="chapterCard.subtitle" class="chapter-card-sub">{{ chapterCard.subtitle }}</div>
    </div>

    <Transition name="u-dlg" :css="!!uiTheme">
    <div v-if="showLevels" class="levels-backdrop u-backdrop" @click.self="showLevels = false">
      <!-- The frame holds the theme's ornaments outside the scrolling sheet (plain UI: no box at all). -->
      <div class="levels-frame u-modal">
      <PanelOrnaments />
      <div class="levels u-panel" role="dialog" :aria-label="t('umbrella.selectLevel')">
        <div class="levels-head">
          <b class="u-title">{{ t('umbrella.selectLevel') }}</b>
          <button class="hud-btn u-icon-btn u-close" :aria-label="t('umbrella.close')" @click="showLevels = false"><UiGlyph name="close" fallback="✕" /></button>
        </div>
        <section v-for="ch in chapterSections" :key="ch.id" class="chapter" :aria-label="ch.title">
          <h3 v-if="ch.name" class="chapter-title">{{ ch.title }}</h3>
          <div class="levels-grid">
            <button
              v-for="(i, k) in ch.levels"
              :key="LEVELS[i]!.id"
              :style="{ '--i': k }"
              class="level-tile"
              :class="{ current: i === shownIndex(), cleared: cleared.includes(i), challenge: isChallenge(i), plain: !activeTimeLimit(LEVELS[i]!) && !LEVELS[i]!.stars?.length && !LEVELS[i]!.medallion }"
              :aria-label="t('umbrella.level', { n: i + 1 }) + (isChallenge(i) ? ' · ' + t('umbrella.challenge') : '')"
              @click="pickLevel(i)"
            >
              <span class="level-num" :class="{ timed: !!activeTimeLimit(LEVELS[i]!) }">{{ i + 1 }}</span>
              <StarRating v-if="activeTimeLimit(LEVELS[i]!)" class="tile-stars" :stars="timeStarBest[LEVELS[i]!.id] ?? 0" :label="t('umbrella.rating', { n: timeStarBest[LEVELS[i]!.id] ?? 0 })" />
              <!-- A timed level: the fastest finish, right under the rating. -->
              <span v-if="activeTimeLimit(LEVELS[i]!) && bestTimes[LEVELS[i]!.id]" class="level-best" :aria-label="t('umbrella.bestTime', { t: formatClock(bestTimes[LEVELS[i]!.id]!) })">{{ formatClock(bestTimes[LEVELS[i]!.id]!) }}</span>
              <!-- The level's own collectible (its golden umbrella, star or cloud), then its medallion's facet to the right (grey until found). -->
              <span v-if="LEVELS[i]!.stars?.length || LEVELS[i]!.medallion" class="level-collect">
                <span v-if="LEVELS[i]!.stars?.length" class="level-stars"><CollectIcon :shape="LEVELS[i]!.stars![0]!.shape ?? DEFAULT_COLLECT_SHAPE" :size="11" />{{ starBest[LEVELS[i]!.id] ?? 0 }}/{{ LEVELS[i]!.stars!.length }}</span>
                <MedallionIcon v-if="LEVELS[i]!.medallion" class="level-medal" :color="LEVELS[i]!.medallion!.color" :got="!!medallionsGot[LEVELS[i]!.id]" :size="16" :title="t('umbrella.medallion.' + LEVELS[i]!.medallion!.color)" />
              </span>
            </button>
          </div>
        </section>
        <!-- The player's own levels: opened from share links, built in the editor. -->
        <div class="levels-head mine">
          <b class="u-title">{{ t('umbrella.myLevels') }}</b>
        </div>
        <div v-if="myLevelNames.length" class="my-levels">
          <button
            v-for="n in myLevelNames"
            :key="n"
            class="my-level u-btn"
            :class="{ current: playing?.name === n && !playing?.communityId }"
            @click="playMine(n)"
          ><UiGlyph name="play" fallback="▶" /> {{ n }}</button>
        </div>
        <p v-else class="my-empty">{{ t('umbrella.myLevelsEmpty') }}</p>
      </div>
      </div>
    </div>
    </Transition>

  </div>
</template>

<style scoped>
.umbrella-scene {
  position: fixed;
  inset: 0;
  background: #0d1018;
  color: #fff;
  font-family: system-ui, sans-serif;
  user-select: none;
}
.umbrella-canvas {
  position: relative;
  width: 100%;
  height: 100%;
  display: block;
}
.umbrella-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.umbrella-bg[hidden] { display: none; }
.hud {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
}
.hud-level {
  font-weight: 700;
  font-size: 20px;
  min-width: 110px;
  text-align: center;
  text-shadow: 0 1px 0 #000, 0 0 4px rgba(0, 0, 0, 0.9), 0 2px 3px rgba(0, 0, 0, 0.7);
  /* Tapped twenty times in a row it requests a rewarded ad (umbrella/ads.ts): no text selection, no double-tap zoom. */
  user-select: none;
  touch-action: manipulation;
}
.hud-btn {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  /* Readable over anything the level draws (white clouds, dark sky): a solid dark plate, a light rim, white text with a dark shadow. */
  background: rgba(18, 28, 48, 0.88);
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  color: #fff;
  text-shadow: 0 1px 0 #000, 0 0 4px rgba(0, 0, 0, 0.9), 0 2px 3px rgba(0, 0, 0, 0.7);
  font-size: 20px;
  line-height: 1;
}
.hud-btn > * { filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.9)); }
.hud-btn:hover { background: rgba(40, 58, 92, 0.95); }
/* The level selector: a 3 × 3 grid of little cards. */
.grid-ico { display: block; width: 18px; height: 18px; margin: auto; fill: currentColor; }
.hud-btn.jam-test { background: rgba(150, 105, 0, 0.92); }
.controls {
  position: absolute;
  right: calc(16px + env(safe-area-inset-right, 0px));
  bottom: calc(14px + env(safe-area-inset-bottom, 0px));
  z-index: 3;
  margin: 0;
  padding: 10px 14px;
  list-style: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  border-radius: 12px;
  background: rgba(13, 16, 24, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: 14px;
  opacity: 0.85;
  pointer-events: none;
}
.controls li { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
.controls .keys { display: inline-flex; align-items: center; gap: 4px; }
.controls i { font-style: normal; opacity: 0.5; margin: 0 2px; }
.controls kbd {
  min-width: 26px;
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-bottom-width: 3px;
  background: rgba(255, 255, 255, 0.1);
  font: 700 13px system-ui, sans-serif;
  text-align: center;
}
.controls kbd.wide { padding: 3px 10px; }
/* One line per hint: the panel is shrink-to-fit from the right edge, so a narrow window squeezed the label into a
   wrap ("guarda-/chuva") that spilled out of the panel. The panel grows leftwards instead. */
.controls .what { min-width: 150px; text-align: left; opacity: 0.85; white-space: nowrap; }
.designer-tools {
  position: absolute;
  left: 16px;
  bottom: 16px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  z-index: 2;
}
.designer-tools.above-stick { bottom: 170px; }
.debug-log {
  margin: 0;
  padding: 6px 10px;
  list-style: none;
  border: 1px solid rgba(255, 196, 61, 0.8);
  border-radius: 8px;
  background: rgba(7, 10, 20, 0.82);
  color: #ffd66b;
  font: 700 13px ui-monospace, Consolas, monospace;
  pointer-events: none;
}
.debug-log li + li { margin-top: 2px; }
.art-mode {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border: 2px solid #fff;
  border-radius: 10px;
  background: rgba(7, 10, 20, 0.8);
  color: #fff;
  font: 800 14px system-ui, sans-serif;
  letter-spacing: 0.04em;
}
.art-mode select {
  flex: 1;
  min-width: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: #fff;
  color: #000;
  font: 700 14px system-ui, sans-serif;
  cursor: pointer;
}
.open-editor {
  padding: 14px 26px;
  border: 2px solid #fff;
  border-radius: 10px;
  background: #eab308;
  color: #000;
  font: 800 20px system-ui, sans-serif;
  letter-spacing: 0.04em;
  cursor: pointer;
  z-index: 2;
}
.open-editor:hover { filter: brightness(1.1); }
/* The touch controls: drawn 25 % smaller than they were (--ctl), with a touchable area 10 % bigger than the old
   one (the ::before reaches out by the --tx-* amounts), and kept 4.5 % of the screen away from its borders so a
   thumb on a real phone or tablet reaches them comfortably. */
.stick,
.umbrella-btn {
  --ctl: 0.75;
  --pad-x: 4.5vw;
  /* As far from the bottom as from the side (a thumb rests lower than it reaches), and never less than 9 % of the height. */
  --pad-y: max(9vh, var(--pad-x));
  position: absolute;
  bottom: calc(var(--pad-y) + env(safe-area-inset-bottom));
  z-index: 2;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.stick {
  --tx-l: 47.7px;
  --tx-r: 66.7px;
  --tx-y: 41.1px;
  left: calc(var(--pad-x) + env(safe-area-inset-left));
  width: calc(176px * var(--ctl));
  height: calc(84px * var(--ctl));
  border-radius: calc(42px * var(--ctl));
  border: 2px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.08);
}
/* A thumb lands near the stick, not on it: the touchable area reaches well past the drawing. */
.stick::before {
  content: '';
  position: absolute;
  inset: calc(var(--tx-y) * -1) calc(var(--tx-r) * -1) calc(var(--tx-y) * -1) calc(var(--tx-l) * -1);
}
/* Feedback: the pad brightens while held, and the arrow of the pushed direction lights up. */
.stick.held .stick-knob { box-shadow: 0 0 0 5px rgba(255, 231, 166, 0.55); }
.stick.held { background: rgba(255, 255, 255, 0.18); border-color: rgba(255, 255, 255, 0.6); }
.stick.dir-l .stick-arrow.left, .stick.dir-r .stick-arrow.right { opacity: 1; }
.stick-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  font-size: calc(30px * var(--ctl));
  opacity: 0.45;
  pointer-events: none;
}
.stick-arrow.left { left: calc(12px * var(--ctl)); }
.stick-arrow.right { right: calc(12px * var(--ctl)); }
.stick-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(66px * var(--ctl));
  height: calc(66px * var(--ctl));
  margin: calc(-33px * var(--ctl)) 0 0 calc(-33px * var(--ctl));
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  pointer-events: none;
  transition: box-shadow 0.12s ease;
}
.umbrella-btn {
  --tx-u: 51.3px;
  right: calc(var(--pad-x) + env(safe-area-inset-right));
  width: calc(92px * var(--ctl));
  height: calc(92px * var(--ctl));
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.6);
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: calc(44px * var(--ctl));
  line-height: 1;
  cursor: pointer;
  /* The picture sits in the middle of the ring (a bare <button> would leave a block child at its left). */
  display: grid;
  place-items: center;
  padding: 0;
}
.umbrella-btn::before { content: ''; position: absolute; inset: calc(var(--tx-u) * -1); border-radius: 50%; }
.umbrella-btn { transition: color 0.12s ease, background 0.12s ease, transform 0.12s ease; }
/* The picture is the NEXT state (a shut umbrella shows the open one: a tap opens it); the ring says how it is now: dim while
   shut, lit and filled while open. A finger on it only squeezes it. */
.umbrella-btn.closed { color: #fff; }
.umbrella-btn.open { color: #fff; border-color: #ffe7a6; background: rgba(255, 231, 166, 0.3); box-shadow: 0 0 14px rgba(255, 231, 166, 0.45); }
.umbrella-btn.pressed { transform: scale(0.94); }
.umbrella-btn.pressed:not(.open) { background: rgba(255, 255, 255, 0.4); }
/* The control coach (levels 1-2): a pulsing ring, and the stick's knob nudging left and right. */
.stick.coach, .umbrella-btn.coach { animation: coach-pulse 1.4s ease-in-out infinite; }
.stick.coach .stick-knob.idle { animation: coach-nudge 2.2s ease-in-out infinite; }
@keyframes coach-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(255, 231, 166, 0.7); border-color: rgba(255, 255, 255, 0.5); }
  50% { box-shadow: 0 0 0 14px rgba(255, 231, 166, 0); border-color: #ffe7a6; }
}
@keyframes coach-nudge {
  0%, 100% { transform: translateX(0); }
  30% { transform: translateX(-34px); }
  70% { transform: translateX(34px); }
}
@media (prefers-reduced-motion: reduce) {
  .stick.coach, .umbrella-btn.coach, .stick.coach .stick-knob.idle { animation: none; }
  .stick.coach, .umbrella-btn.coach { border-color: #ffe7a6; }
}
/* The controls are never fully opaque (at most 0.85), and fainter still when Pweeg or any part of the level
   (a ledge, a hazard, the finish...) is behind them, so it can be seen through them. */
.stick, .umbrella-btn { opacity: 0.85; transition: opacity 0.3s ease; }
/* The pad moves to the finger that steers it (--sx / --sy), and glides home when it lets go. */
.stick { translate: var(--sx, 0px) var(--sy, 0px); transition: opacity 0.3s ease, translate 0.18s ease-out; }
.stick.floating { transition: opacity 0.3s ease; }
/* Steering from the left half: no pad behind the knob (its outline, fill, glow and arrows go), the knob alone follows the finger. */
.stick.bare,
.ui-lantern .stick.bare { background: none !important; border-color: transparent !important; box-shadow: none !important; }
.stick.bare .stick-arrow { opacity: 0 !important; }
/* No thumb stick (VITE_APP_MOBILE_THUMB_DISABLED): nothing of it is drawn or touched; it keeps its place, the left half steers. */
.stick.no-thumb { visibility: hidden; pointer-events: none; }
/* The two halves of the screen in landscape touch play. */
.touch-zone { position: absolute; top: 0; bottom: 0; width: 50%; z-index: 0; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
.touch-zone.left { left: 0; }
.touch-zone.right { right: 0; }
.stick.see-through, .umbrella-btn.see-through { opacity: 0.45; }
/* Short landscape phones: smaller controls, closer to the edge, so their band at the bottom (kept clear
   of the level, controlsBand) costs the level less height. */
@media (orientation: landscape) and (max-height: 460px) {
  .stick { --tx-l: 40.2px; --tx-r: 56px; --tx-y: 36.9px; width: calc(124px * var(--ctl)); height: calc(60px * var(--ctl)); border-radius: calc(30px * var(--ctl)); }
  .umbrella-btn { --tx-u: 45.9px; width: calc(76px * var(--ctl)); height: calc(76px * var(--ctl)); font-size: calc(36px * var(--ctl)); }
  .stick-knob { width: calc(48px * var(--ctl)); height: calc(48px * var(--ctl)); margin: calc(-24px * var(--ctl)) 0 0 calc(-24px * var(--ctl)); }
}
.hud-btn.wide { width: auto; padding: 0 12px; font-size: 16px; font-weight: 700; }
/* A phone held upright: the bar would run off both edges, so Community keeps only its globe,
   the gaps tighten and, on the narrowest screens, the row wraps instead of clipping. */
/* A timed level: the bar keeps clear of the clock in the top right corner, centred in the room left
   of it and wrapping to a second row where that room runs out (it ran under the clock before). */
.hud.timed {
  left: calc(var(--coin-space, -12px) + 20px + env(safe-area-inset-left, 0px));
  right: calc(var(--clock-space, 160px) + 20px + env(safe-area-inset-right, 0px));
  transform: none;
  flex-wrap: wrap;
  justify-content: center;
}
@media (max-width: 560px) {
  .hud { left: 8px; right: 8px; transform: none; gap: 6px; flex-wrap: wrap; justify-content: center; }
  .hud-level { min-width: 76px; font-size: 18px; }
  .hud-btn.wide { width: 36px; padding: 0; }
  .hud-btn-text { display: none; }
}
.hud-level.custom {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 18px;
}
.revive-restart {
  position: absolute;
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  padding: 10px 20px;
  border-radius: 10px;
  border: 2px solid #fff;
  background: #eab308;
  color: #000;
  font: 800 18px system-ui, sans-serif;
  cursor: pointer;
}
.toast.info { background: #2563eb; top: 112px; }
.start-screen {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 16px;
  background: rgba(13, 16, 24, 0.55);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.start-screen:focus-visible { outline: none; }
/* Like the arena's "tap to start": big, white, uppercase, softly pulsing over the dimmed scene. */
.start-label {
  max-width: 100%;
  color: #fff;
  font-weight: 900;
  font-size: clamp(28px, 6vw, 56px);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  text-align: center;
  text-wrap: balance;
  text-shadow: 0 3px 0 rgba(0, 0, 0, 0.45), 0 0 26px rgba(0, 0, 0, 0.6);
  animation: start-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
@keyframes start-pulse { 50% { opacity: 0.5; } }
@media (prefers-reduced-motion: reduce) { .start-label { animation: none; } }
.intro-skip {
  position: absolute;
  right: calc(20px + env(safe-area-inset-right));
  bottom: calc(20px + env(safe-area-inset-bottom));
  z-index: 3;
  padding: 10px 18px;
  border-radius: 10px;
  border: 2px solid rgba(255, 255, 255, 0.7);
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  font: 800 18px system-ui, sans-serif;
  cursor: pointer;
}
.toast {
  position: absolute;
  top: 64px;
  left: 50%;
  transform: translateX(-50%);
  background: #c0392b;
  padding: 6px 14px;
  border-radius: 8px;
  font-weight: 700;
}
.chapter-card {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(8, 10, 20, 0.62) 0%, rgba(8, 10, 20, 0.35) 55%, transparent 80%);
  /* A fade and a short slide, never a scale (a scaled card rasterises small and reads soft). */
  animation: chapter-card 3s ease-out both;
}
.chapter-card-title {
  font-size: clamp(34px, 8vw, 72px);
  font-weight: 800;
  letter-spacing: 0.06em;
  text-shadow: 0 3px 18px rgba(0, 0, 0, 0.6);
}
.chapter-card-sub {
  font-size: clamp(16px, 3.2vw, 26px);
  font-style: italic;
  opacity: 0.9;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}
/* Arabic is joined: any tracking breaks it. */
html[lang^='ar'] .chapter-card-title,
html[lang^='ar'] .chapter-title { letter-spacing: 0; }
@keyframes chapter-card {
  0% { opacity: 0; transform: translateY(14px); }
  15% { opacity: 1; transform: translateY(0); }
  82% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-6px); }
}
.levels-backdrop {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.55);
  /* Starts below the HUD bar (top 12px + 40px buttons) so the sheet never overlaps it. */
  padding: calc(64px + env(safe-area-inset-top, 0px)) 16px 16px;
}
.levels {
  /* A visible scroll cue: a thick light thumb on a dark track (Firefox + WebKit). */
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.55) rgba(255, 255, 255, 0.1);
  width: min(560px, 100%);
  max-height: 100%;
  overflow: auto;
  background: #1a1f2e;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 14px;
  padding: 16px;
}
.levels-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 20px;
}
.levels-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 10px;
}
/* A phone held upright: four to a row, so each tile has room for its number, rating and count. */
@media (max-width: 560px) and (orientation: portrait) {
  .levels-grid { grid-template-columns: repeat(4, 1fr); }
}
.levels::-webkit-scrollbar { width: 8px; }
.levels::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.1); border-radius: 4px; }
.levels::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.55); border-radius: 4px; }
.chapter + .chapter { margin-top: 16px; }
.chapter-title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.02em;
  opacity: 0.8;
}
.level-tile {
  position: relative;
  /* A little taller than wide: the number, then (timed) the rating, then (collectibles) the count,
     stacked in one centred column that fits the tile. */
  aspect-ratio: 5 / 6;
  /* At least that tall, and taller when the rating, best time and collectibles need the room (tiles in a row share a height). */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4%;
  padding: 6% 4%;
  container-type: inline-size;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 22px;
  font-weight: 700;
}
.level-tile:hover { background: rgba(255, 255, 255, 0.22); }
.level-tile.current { outline: 2px solid #6fa8ff; }
.levels-head.mine { margin-top: 18px; font-size: 18px; }
.my-levels { display: flex; flex-direction: column; gap: 6px; }
.my-level {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(79, 70, 229, 0.3);
  font-size: 16px;
  font-weight: 700;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.my-level:hover { background: rgba(79, 70, 229, 0.5); }
.my-level.current { outline: 2px solid #6fa8ff; }
.my-empty { margin: 0; font-size: 14px; opacity: 0.7; }
.level-tile.challenge { background: rgba(34, 163, 90, 0.35); }
.level-stars {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: max(11px, 14cqw);
  line-height: 1;
  color: #facc15;
  text-align: center;
}
.level-collect { display: flex; align-items: center; justify-content: center; gap: 6px; }
.level-medal { width: max(14px, 17cqw); height: max(14px, 17cqw); }
.level-best {
  font-size: max(10px, 12cqw);
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: #cfe3ff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}
.collect-medal { position: relative; display: inline-flex; margin-left: 6px; animation: collect-pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1); }
.collect-medal:first-child { margin-left: 0; }
.level-stars .collect-icon { flex: none; fill: currentColor; width: 1em; height: 1em; }
/* The life points: the totem and their count in the top left corner, popping on every change. */
.lives-badge {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  left: calc(12px + env(safe-area-inset-left, 0px));
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 14px 3px 8px;
  border-radius: 999px;
  color: #fff;
  background: rgba(22, 33, 56, 0.88);
  border: 2px solid #ffd66b;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
  font-size: 22px;
  font-weight: 800;
  pointer-events: none;
  animation: collect-pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
}
/* Under the coin wallet when both are up. */
.lives-badge.below { top: calc(62px + env(safe-area-inset-top, 0px)); }
/* The coin wallet: a dark pill with a gold rim in the top left corner (opposite the gilded collectible badge),
   digits that keep their width while counting, and the coin popping on every pickup. */
.coin-badge {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  left: calc(12px + env(safe-area-inset-left, 0px));
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  box-sizing: border-box;
  padding: 0 14px 0 6px;
  border-radius: 999px;
  color: #fff3a8;
  background: rgba(22, 33, 56, 0.88);
  border: 2px solid #facc15;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
  font-weight: 800;
  pointer-events: none;
}
.coin-glyph { display: inline-flex; animation: coin-pop 0.35s cubic-bezier(0.2, 1.6, 0.4, 1); }
.coin-glyph svg { filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.6)); }
.coin-count {
  font-size: 20px;
  letter-spacing: 0.5px;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 0 #000, 0 0 4px rgba(0, 0, 0, 0.8);
}
@keyframes coin-pop { 0% { transform: scale(1.45); } 100% { transform: scale(1); } }
/* A small landscape phone: the corner badges shrink so the centred top bar keeps its room. */
@media (max-height: 430px) and (max-width: 900px) {
  .coin-badge { height: 34px; padding: 0 10px 0 4px; gap: 4px; }
  .coin-count { font-size: 17px; }
  .lives-badge.below { top: calc(54px + env(safe-area-inset-top, 0px)); }
}
/* The collectible badge: a gilded pill in the top right corner. */
.collect-badge {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: calc(12px + env(safe-area-inset-right, 0px));
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px 6px 8px;
  border-radius: 999px;
  color: #3b2400;
  background: linear-gradient(180deg, #fff3a8 0%, #facc15 48%, #d99a06 100%);
  border: 2px solid #fff8d6;
  box-shadow: 0 0 0 2px #8a5a00, 0 4px 14px rgba(0, 0, 0, 0.45), 0 0 18px rgba(250, 204, 21, 0.45);
  font-weight: 800;
  pointer-events: none;
}
.collect-badge::before {
  content: '';
  position: absolute;
  inset: 3px 12px auto 12px;
  height: 38%;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.65), rgba(255, 255, 255, 0));
}
.collect-badge.done { animation: collect-shine 1.6s ease-in-out infinite; }
.collect-glyph {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  font-size: 20px;
  line-height: 1;
  color: #facc15;
  background: radial-gradient(circle at 35% 30%, #5b3a00, #2a1800);
  box-shadow: inset 0 0 0 2px #fff3a8;
  animation: collect-pop 0.5s cubic-bezier(0.2, 1.6, 0.4, 1);
}
.collect-glyph svg { fill: #facc15; }
.collect-count { font-size: 20px; letter-spacing: 0.5px; position: relative; }
.collect-count i { font-style: normal; opacity: 0.55; margin: 0 1px; }
@keyframes collect-pop { 0% { transform: scale(0.5) rotate(-25deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes collect-shine { 50% { filter: brightness(1.25); box-shadow: 0 0 0 2px #8a5a00, 0 4px 14px rgba(0, 0, 0, 0.45), 0 0 30px rgba(250, 204, 21, 0.9); } }
/* ── Timed levels: the clock, the rating card, the tile's stars ── */
.clock {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: calc(12px + env(safe-area-inset-right, 0px));
  z-index: 5;
  display: grid;
  grid-template-columns: auto auto;
  align-items: center;
  column-gap: 8px;
  padding: 5px 14px 9px 8px;
  border-radius: 16px;
  color: #fff;
  background: linear-gradient(180deg, #33406a 0%, #1d2440 100%);
  border: 2px solid #c9d6ff;
  box-shadow: 0 0 0 2px #0d1226, 0 4px 14px rgba(0, 0, 0, 0.45);
  font-weight: 800;
  pointer-events: none;
}
.clock.below { top: calc(66px + env(safe-area-inset-top, 0px)); }
.clock-face {
  position: relative;
  display: inline-block;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffffff, #dfe7ff);
  box-shadow: inset 0 0 0 2px #0d1226, 0 0 0 2px #c9d6ff;
}
.clock-face::before {
  content: '';
  position: absolute;
  left: 50%;
  top: -5px;
  width: 8px;
  height: 5px;
  margin-left: -4px;
  border-radius: 2px 2px 0 0;
  background: #c9d6ff;
}
.clock-face i {
  position: absolute;
  left: 50%;
  top: 4px;
  width: 3px;
  height: 9px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: #e0453a;
  transform-origin: 50% 9px;
}
.clock-face.small { width: 16px; height: 16px; margin-right: 6px; vertical-align: -2px; }
.clock-face.small::before { display: none; }
.clock-face.small i { top: 2px; height: 6px; width: 2px; margin-left: -1px; transform-origin: 50% 6px; }
.clock-time { font-size: 22px; letter-spacing: 0.04em; font-variant-numeric: tabular-nums; min-width: 3.3em; text-align: right; }
.clock-bar {
  grid-column: 1 / -1;
  height: 4px;
  margin-top: 4px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.18);
  overflow: hidden;
}
.clock-bar i { display: block; height: 100%; background: linear-gradient(90deg, #7ee08a, #c8f56b); transform-origin: left; }
.clock.blink { animation: clock-blink 0.5s steps(2, jump-none) infinite alternate, clock-shake 0.5s ease-in-out infinite; }
.clock.blink .clock-time, .clock.over .clock-time { color: #ff6b5e; }
.clock.blink .clock-bar i { background: linear-gradient(90deg, #ff6b5e, #ffb347); }
@keyframes clock-blink {
  from { border-color: #ff6b5e; box-shadow: 0 0 0 2px #0d1226, 0 0 22px rgba(255, 90, 80, 0.9); }
  to { border-color: #c9d6ff; box-shadow: 0 0 0 2px #0d1226, 0 4px 14px rgba(0, 0, 0, 0.45); }
}
.door-timer {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top, 0px));
  right: calc(12px + env(safe-area-inset-right, 0px));
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px 5px 8px;
  border-radius: 8px;
  background: #1a2418;
  border: 2px solid #c9d6ff;
  box-shadow: 0 0 0 2px #0d1226, 0 4px 14px rgba(0, 0, 0, 0.45);
  pointer-events: none;
}
.door-timer.below { top: calc(70px + env(safe-area-inset-top, 0px)); }
.clock.below ~ .door-timer.below { top: calc(124px + env(safe-area-inset-top, 0px)); }
.door-timer-icon { width: 14px; height: 14px; border: 2px solid #9dffa4; border-radius: 3px; box-sizing: border-box; }
.door-timer-digits { font: 800 24px ui-monospace, 'Courier New', monospace; letter-spacing: 0.06em; color: #9dffa4; text-shadow: 0 0 8px rgba(157, 255, 164, 0.7); font-variant-numeric: tabular-nums; }
.door-timer.held .door-timer-digits { animation: door-timer-hold 1s steps(2, jump-none) infinite; }
.door-timer.low { border-color: #ff6b5e; }
.door-timer.low .door-timer-digits { color: #ff6b5e; text-shadow: 0 0 8px rgba(255, 107, 94, 0.7); }
@keyframes door-timer-hold { 50% { opacity: 0.55; } }
@keyframes clock-shake { 0%, 100% { rotate: 0deg; } 25% { rotate: -2deg; } 75% { rotate: 2deg; } }

.rating-card { position: fixed; left: 0; top: 0; z-index: 7; pointer-events: none; will-change: transform; }
.rating-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  translate: -50% -100%;
  animation: rating-in 2.6s cubic-bezier(0.2, 1.3, 0.4, 1) both;
}
.rating-stars {
  font-size: clamp(38px, 6vw, 58px);
  padding: 14px 18px 10px;
  border-radius: 22px;
  background: radial-gradient(ellipse at 50% 30%, rgba(60, 70, 120, 0.92), rgba(24, 28, 56, 0.92));
  box-shadow: 0 0 0 3px #fff3c4, 0 0 0 6px #7a4300, 0 10px 26px rgba(0, 0, 0, 0.5);
}
.rating-time {
  padding: 3px 12px;
  border-radius: 999px;
  color: #3b2400;
  background: linear-gradient(180deg, #fff3a8 0%, #facc15 100%);
  box-shadow: 0 0 0 2px #7a4300;
  font-weight: 800;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
@keyframes rating-in {
  0% { opacity: 0; scale: 0.3; translate: -50% -60%; }
  12% { opacity: 1; scale: 1.12; translate: -50% -108%; }
  20% { scale: 0.96; translate: -50% -100%; }
  26% { scale: 1; }
  86% { opacity: 1; translate: -50% -100%; }
  100% { opacity: 0; translate: -50% -135%; }
}
.level-num { line-height: 1; }
.tile-stars {
  /* The rating's width is about 3.5em: 24cqw fills most of the tile's width at any size. */
  font-size: 24cqw;
  margin-top: 4%;
}
/* A cleared level shows its number in the tick's green: no extra mark to squeeze into a small tile. */
.level-tile.cleared .level-num { color: #7ee08a; }
/* Wrappers the themed builds dress; the plain UI lays their children out as before. */
.levels-frame,
.chapter-card-row { display: contents; }
</style>

<style scoped src="@/assets/css/umbrella-scene-theme.css"></style>
