<script setup lang="ts">
/**
 * Umbrella level editor (/editor) — players build, save and share levels here
 * (reached from the community levels dialog); the "cmonc" cheat adds the
 * designer's campaign tools (overwrite / revert / reorder, the levels bucket).
 *
 * The canvas draws the level with the game's own renderer, so what you see is
 * what plays; selection boxes, motion paths and handles are an overlay on top.
 * Tools:
 *  - Platform / Finish / Wind (4 directions) / Super Stream / Spikes: drag a box.
 *  - Pillar / Mine / Spawn: click to place.
 *  - Select: drag to move, the corner square resizes, the round handles move a
 *    mover's path points. Right-click or Del removes (right-click on a multi-selection opens its menu:
 *    Save as prefab… / Duplicate / Delete; Level → Prefabs pastes a saved prefab in the middle of the view).
 * Levels save to a local library, can replace a campaign slot (Reorder drags the
 * campaign into a new order and adds saved levels to it), and export /
 * import as .json files. "Test" plays the edit in the real game; "Mobile view"
 * playtests it right here on a portrait and a landscape phone at once.
 * Scrolling levels: a "screen" smaller than the world makes the camera follow
 * the player; the overlay shows the screen grid and the start screen.
 * Wheel zooms, middle- or Alt-drag pans, double-click the empty field refits.
 *
 * Menus, the tool palette and the quick buttons are driven by one command list,
 * so every shortcut is shown where its button is. Player-facing copy goes
 * through i18n (umbrellaEditor.*); the designer-only campaign tools stay English.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { applyLocaleDirection } from '@/i18n'
import { useRouter } from 'vue-router'
import { isTurned, spikeAngle, spikeBounds } from '@/umbrella/spikeGeometry'
import { DOOR_CUTSCENE_DEFAULTS, DOOR_CUTSCENE_MAX, type DeathZoneDef } from '@/umbrella/levels'
import { hasWall, pruneWalls, roomGrid, toggleWall, type RoomGrid } from '@/umbrella/cameraWalls'
import { ARROW_DEFAULT_ANGLE, ARROW_SIZE, LESSON_H, LESSON_KINDS, LESSON_W, PICTURE_PAD_MAX, CHANNELS, COLLECT_SHAPES, DEFAULT_COLLECT_SHAPE, LEVELS, MEDALLION_COLORS, type MedallionColor, type MedallionDef, PICTURE_H, PICTURE_W, SIGN_H, SIGN_W, type ArrowDef, type LessonDef, type LessonKind, type PictureDef, type SignDef, type ButtonDef, type TimerDef, type CollectShape, type CheckpointDef, type GateDef, type HazardDef, type LevelDef, type Motion, type PlatformDef, type StarDef, type CoinDef, MAX_COINS, type Vec, type WalldorfContact, type WindDef, type WindDir } from '@/umbrella/levels'
import { checkpointBox, coinBox, COIN_R, contactOf, createWorld, starBox, DEFAULT_TRIGGER_RADIUS, DEFAULT_TRIGGER_REACH, motionRad, poseMovers, step, triggerZone, TRIGGER_MARGIN, type Input, type World } from '@/umbrella/engine'
import { cameraFor, channelColor, drawCoin, render, type Camera } from '@/umbrella/renderer'
import { coinGrid, coinGridOf, coinGridSizeAt, coinsBounds, nextCoinGroup, resizeCoinGrid } from '@/umbrella/coinGrid'
import { arrowBox, pictureInset } from '@/umbrella/pictureArt'
import { addImage, IMAGE_ACCEPT, imageIdsOf, levelImage, looksLikeImage, uploadPending } from '@/umbrella/levelImages'
import { addSound, levelSoundBuffer, LEVEL_SOUND_SLOTS, SOUND_ACCEPT, SOUND_MAX_SECONDS, uploadPendingSounds, type LevelSoundSlot } from '@/umbrella/levelSounds'
import { playLevelBuffer } from '@/umbrella/audio'
import { WALLDORF_COLORS } from '@/umbrella/characters'
import CutsceneEditor from './CutsceneEditor.vue'
import { DEFAULT_TUNING, type Tuning } from '@/umbrella/tuning'
import { getState, removeState } from '@/use/useEpicState'
import { isLantern } from '@/umbrella/kite'
import { setWindStyle, windStyle } from '@/umbrella/windStyle'
import { MAX_TIME_LIMIT, parseTimeLimit } from '@/umbrella/timeStars'
import TotemIcon from '@/components/umbrella/TotemIcon.vue'
import { GUST_DEFAULT, GUST_MAX_BLOW, GUST_MAX_CALM, GUST_MAX_DELAY } from '@/umbrella/windGust'
import { PARALLAX_DEFAULT_SPEED, PARALLAX_DRIFT_MAX, PARALLAX_SPEED_MAX } from '@/umbrella/parallax'
import type { ParallaxLayer, ParallaxSlot } from '@/umbrella/levels'
import { CHEST_MAX, KEY_ANGLES, type ChestDef, type KeyAngle, type KeyDef } from '@/umbrella/levels'
import { CHEST_BONUS, CHEST_GOLD, chestBox, keyBox } from '@/umbrella/treasures'
import { LADDER_H, LADDER_POINTS, LADDER_W, MAX_LIVES, MAX_STOMPS, parseLives, stompsOf, type EnemyArmor, type LadderDef, type LadderPoint } from '@/umbrella/levels'
import { ladderLink, ladderLinkPairs, ladderRemoved, ladderWarpPoint, linkLadderPoints, oppositePoint, pointY, unlinkLadderPoint } from '@/umbrella/ladderWarp'
import { encodeLevel, shareLink } from '@/umbrella/levelCode'
import { countOutside, setWorldHeightFromTop } from '@/umbrella/levelShift'
import { deletePrefab, makePrefab, pastePrefab, prefabFromClipboard, prefabs, prefabSize, prefabToClipboard, savePrefab, translateMotion, type Prefab } from '@/umbrella/prefabs'
import { communityEnabled, getQuota, submitLevel } from '@/umbrella/community'
import ConfirmModal from '@/components/umbrella/ConfirmModal.vue'
import LanguageSelect from '@/components/umbrella/LanguageSelect.vue'
import {
  AUTHORED_LEVEL_IDS,
  campaignChapters,
  jamEntries,
  setJamTest,
  startChapterId,
  type Chapter,
  campaignEntries,
  campaignRemoved,
  campaignOrder,
  campaignOverrides,
  nextCustomId,
  slotTitle,
  saveCampaignOrder,
  type OrderEntry,
  clearCampaignOverride,
  fetchServerSave,
  fetchServerSaves,
  fetchServerVersion,
  fetchServerVersions,
  cloneLevel,
  customLevels,
  deleteCustomLevel,
  editorDraft,
  editorUnlocked,
  applyBucket,
  BUCKET_URL,
  bucketFromFile,
  bucketPassword,
  bucketStatus,
  levelFromFile,
  libraryToFile,
  setBucketPassword,
  syncBucket,
  saveEditorDraft,
  saveCampaignOverride,
  saveCustomLevel,
  testLevel,
  testLevelLabel
} from '@/umbrella/customLevels'
import { historyKey, localSave, localSaves, localVersion, localVersions, mergeSaves, mergeVersions, SAVE_LIMIT, type HistoryVersion, type SaveVersion } from '@/umbrella/levelHistory'

type Tool =
  | 'select' | 'platform' | 'cloud' | 'ladder' | 'finish' | 'spawn' | 'checkpoint' | 'button' | 'timer' | 'door' | 'star' | 'coin' | 'medallion' | 'gate' | 'room-trigger' | 'room-start' | 'sign' | 'sign-float' | 'arrow' | 'picture' | 'lesson'
  | 'key' | 'locked-door' | 'chest'
  | 'death-zone' | 'camera-wall'
  | 'wind-up' | 'wind-down' | 'wind-left' | 'wind-right' | 'super'
  | 'pillar' | 'mine' | 'fan' | 'spikes'

type Group = 'platforms' | 'winds' | 'hazards' | 'buttons' | 'timers' | 'checkpoints' | 'stars' | 'coins' | 'medallions' | 'gates' | 'signs' | 'arrows' | 'pictures' | 'lessons' | 'deathZones' | 'ladders' | 'keys' | 'chests'
/** Elements placed by a point (no size of their own): no resize knob. */
const POINT_GROUPS: Group[] = ['checkpoints', 'stars', 'coins', 'medallions', 'keys', 'chests']
type Entity = { group: Group; i: number }
/** `arm`: a swing's rest point (sets its arc angle and rope); `phase`: a circle's start pin. */
type HandleKey = 'a' | 'b' | 'center' | 'pivot' | 'arm' | 'phase' | 'turn' | 'rotate'
type Selection =
  | ({ type: 'entity' } & Entity)
  | { type: 'spawn' }
  | null
type Drag =
  | { mode: 'move'; start: Vec; snapshot: LevelDef; target: Selection }
  | { mode: 'resize'; target: Entity }
  /** A coin group's corner knob: rows and columns of coins come and go; `orig` is the group as the drag began. */
  | { mode: 'coinResize'; group: number; orig: Vec[]; snapshot: LevelDef; /** Coins to join into `group` at the first real change (picked again, not one whole group). */ pending: number[] | null }
  | { mode: 'handle'; target: Entity; key: HandleKey }
  | { mode: 'moveMany'; start: Vec; snapshot: LevelDef; targets: Selection[] }
  | { mode: 'marquee'; start: Vec; now: Vec; base: Selection[] }
  | { mode: 'create'; tool: Tool; start: Vec; now: Vec }
  | { mode: 'pan'; x: number; y: number }
  | null

/** A keyboard shortcut: the typed key (so letters follow the player's layout), plus modifiers. */
interface Keys { key: string; mod?: boolean; shift?: boolean; alt?: boolean }

/** The tool palette, grouped by purpose; every tool has a one-key shortcut. */
const TOOL_GROUPS: { id: string; tools: { id: Tool; icon: string; keys: Keys; /** The designer's only (the picture board stores its image on the levels bucket). */ designer?: boolean }[] }[] = [
  { id: 'layout', tools: [
    { id: 'select', icon: '⬚', keys: { key: 'v' } },
    { id: 'platform', icon: '▬', keys: { key: 'b' } },
    { id: 'cloud', icon: '☁', keys: { key: 'o' } },
    { id: 'ladder', icon: '☷', keys: { key: 'h' } },
    { id: 'finish', icon: '🏁', keys: { key: 'f' } },
    { id: 'spawn', icon: '☺', keys: { key: 's' } },
    { id: 'checkpoint', icon: '⚑', keys: { key: 'c' } },
    { id: 'death-zone', icon: '☠', keys: { key: 'd' } },
    { id: 'camera-wall', icon: '⛶', keys: { key: 'q' } },
    { id: 'picture', icon: '🖼', keys: { key: 'i' }, designer: true }
  ] },
  { id: 'currents', tools: [
    { id: 'wind-up', icon: '↑', keys: { key: '1' } },
    { id: 'wind-down', icon: '↓', keys: { key: '2' } },
    { id: 'wind-left', icon: '←', keys: { key: '3' } },
    { id: 'wind-right', icon: '→', keys: { key: '4' } },
    { id: 'super', icon: '⇈', keys: { key: '5' } }
  ] },
  // The Player Warp tool places the warp, then (as Player Warp exit) where the player comes out.
  { id: 'warps', tools: [
    { id: 'gate', icon: '⛩', keys: { key: 'g' } },
    { id: 'room-trigger', icon: '⇨', keys: { key: 'r', shift: true } }
  ] },
  { id: 'collectibles', tools: [
    { id: 'coin', icon: '◉', keys: { key: 'e' } },
    { id: 'star', icon: '★', keys: { key: 't' } },
    { id: 'medallion', icon: '🪙', keys: { key: 'u' } }
  ] },
  // Treasures (umbrella/treasures.ts): a key follows the player and opens a locked door; a chest pays out its gold.
  { id: 'treasures', tools: [
    { id: 'key', icon: '🔑', keys: { key: 'y' } },
    { id: 'locked-door', icon: '🔒', keys: { key: 'r' } },
    { id: 'chest', icon: '🧰', keys: { key: 'z' } }
  ] },
  { id: 'hazards', tools: [
    { id: 'pillar', icon: '▮', keys: { key: 'p' } },
    { id: 'mine', icon: '✹', keys: { key: 'm' } },
    { id: 'fan', icon: '✲', keys: { key: 'w' } },
    { id: 'spikes', icon: '▲', keys: { key: 'x' } }
  ] },
  { id: 'switches', tools: [
    { id: 'button', icon: '◉', keys: { key: 't' } },
    { id: 'timer', icon: '⏱', keys: { key: 'j' } },
    { id: 'door', icon: '🚪', keys: { key: 'l' } }
  ] }
]
/** Not in the palette: the Player Warp's second step (its tool switches to it), and the old boards, archived under
 *  Level → Old elements (levels that have them keep them; they can still be placed from there). */
const STEP_TOOLS: (typeof TOOL_GROUPS)[number]['tools'] = [
  { id: 'room-start', icon: '⇩', keys: { key: 's', shift: true } }
]
const ARCHIVED_TOOLS: (typeof TOOL_GROUPS)[number]['tools'] = [
  // The standalone arrow left the palette (Revision 25): levels that have arrows keep them.
  { id: 'arrow', icon: '⬇', keys: { key: 'a' } },
  { id: 'sign', icon: '🏮', keys: { key: 'n' } },
  { id: 'sign-float', icon: '🎐', keys: { key: 'n', shift: true } },
  { id: 'lesson', icon: '⌨', keys: { key: 'k' }, designer: true }
]
const TOOLS = [...TOOL_GROUPS.flatMap((g) => g.tools), ...STEP_TOOLS, ...ARCHIVED_TOOLS]

const SCREEN = { w: 1280, h: 720 }
/** `view`: the presets that scroll; the 2×/3× ones zoom out to show everything. */
const WORLD_PRESETS: { key: string; w: number; h: number; view?: { w: number; h: number } }[] = [
  { key: 'one', w: 1280, h: 720 },
  { key: 'wide2', w: 2560, h: 720, view: SCREEN },
  { key: 'wide3', w: 3840, h: 720, view: SCREEN },
  { key: 'tall2', w: 1280, h: 1440, view: SCREEN },
  { key: 'grid2', w: 2560, h: 1440, view: SCREEN },
  { key: 'zoom2', w: 2560, h: 1440 },
  { key: 'zoom3', w: 3840, h: 2160 }
]
/** Phone screens in CSS px for the mobile preview. */
const PHONE = { w: 390, h: 844 }
const MOTION_KINDS: Motion['kind'][] = ['static', 'line', 'circle', 'swing', 'lunge', 'arrive', 'follow']

const router = useRouter()
const { t, te, locale } = useI18n()
const tuning: Tuning = { ...DEFAULT_TUNING, ...getState<Partial<Tuning>>('umb_tuning_r4', {}) }

const blankLevel = (): LevelDef => ({
  id: 0,
  world: { w: 1280, h: 720 },
  spawn: { x: 160, y: 400 },
  platforms: [{ x: 60, y: 440, w: 200, h: 20 }, { x: 1020, y: 440, w: 200, h: 20, finish: true }],
  winds: [{ x: 270, y: 400, w: 740, h: 320, dir: 'up', speed: 260 }],
  hazards: []
})

const level = ref<LevelDef>(editorDraft.value ? cloneLevel(editorDraft.value.level) : blankLevel())
const levelName = ref(editorDraft.value?.name ?? t('umbrellaEditor.untitled'))
const tool = ref<Tool>('select')
const selection = ref<Selection>(null)
/** Several things selected at once (two or more). While it is in use `selection` is empty, so no single-item handles or properties show. */
const multi = ref<Selection[]>([])
// A replaced level (open, new, undo) makes the group's positions meaningless.
watch(() => level.value, () => { multi.value = []; openGroup.value = null })
/** Coins placed together (one drag of the Coin tool) share a group: a click on one selects them all. A double-click
 *  opens the group: then its coins show their own boxes and are picked one by one, until a click lands elsewhere. */
const openGroup = ref<number | null>(null)
watch(tool, () => { openGroup.value = null })
const coinGroupOf = (sel: Selection): number | undefined =>
  (sel?.type === 'entity' && sel.group === 'coins' ? level.value.coins?.[sel.i]?.group : undefined)
const groupMembers = (g: number): Selection[] =>
  (level.value.coins ?? []).flatMap((c, i) => (c.group === g ? [{ type: 'entity', group: 'coins', i } as Selection] : []))
/** What a click on `sel` picks: a coin of a closed group stands for its whole group. */
const widenSel = (sel: Selection): Selection[] => {
  const g = coinGroupOf(sel)
  if (g === undefined || g === openGroup.value) return sel ? [sel] : []
  return groupMembers(g)
}
/** The coin group that is selected whole right now (a closed group, nothing else with it), or undefined. */
const selectedCoinGroup = computed((): number | undefined => {
  void level.value.coins?.length
  const set = multi.value
  if (set.length < 2) return undefined
  const g = coinGroupOf(set[0]!)
  if (g === undefined || g === openGroup.value || !set.every((m) => coinGroupOf(m) === g)) return undefined
  return groupMembers(g).length === set.length ? g : undefined
})
/** The coins (indices) whose corner knob shows: a group selected whole; any two or more coins selected by themselves
 *  (rows and columns picked again later, by box or Shift, grouped or not); or the lone coin left of a group shrunk
 *  down to it (so it can grow again). Not for coins of a group open for picking single coins. */
const knobCoins = computed((): number[] | null => {
  void level.value.coins?.length
  const set = multi.value
  if (set.length >= 2) {
    if (!set.every((m) => m?.type === 'entity' && m.group === 'coins' && !!level.value.coins?.[m.i])) return null
    if (openGroup.value !== null && set.some((m) => coinGroupOf(m) === openGroup.value)) return null
    return set.map((m) => (m as Entity).i)
  }
  const g = coinGroupOf(selection.value)
  return g !== undefined && g !== openGroup.value ? [(selection.value as Entity).i] : null
})
/** The box around some coins as drawn, padded past them. */
const COIN_GROUP_PAD = 4
const coinIndexBox = (ix: readonly number[]) => coinsBounds(ix.flatMap((i) => level.value.coins?.[i] ?? []), COIN_R, COIN_GROUP_PAD)
const coinGroupBox = (g: number) => coinsBounds((level.value.coins ?? []).filter((c) => c.group === g), COIN_R, COIN_GROUP_PAD)
const pickSingleCoins = () => {
  const g = selectedCoinGroup.value
  if (g === undefined) return
  openGroup.value = g
  setSelectionSet([])
}
/** Touch has no Shift key: with this on, a tap adds to the selection and an empty drag draws the selection box. */
const multiMode = ref(false)
const sameSel = (a: Selection, b: Selection): boolean => !!a && !!b && a.type === b.type && (a.type === 'spawn' || (b.type === 'entity' && a.group === b.group && a.i === b.i))
/** Everything selected now, one thing or several. */
const currentSet = (): Selection[] => (multi.value.length > 1 ? [...multi.value] : selection.value ? [selection.value] : [])
/** Make `set` the selection: two or more become a group, one a normal selection. */
const setSelectionSet = (set: Selection[]) => {
  const uniq = set.filter((s, i) => !!s && set.findIndex((o) => sameSel(o, s)) === i)
  if (uniq.length >= 2) { multi.value = uniq; selection.value = null } else { multi.value = []; selection.value = uniq[0] ?? null }
}
const status = ref('')
const snap = ref(true)
const animate = ref(false)
const overwriteSlot = ref<number | ''>('')
const fileInput = ref<HTMLInputElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let drag: Drag = null
let previewT = 0

/** Shortcut hints in the keyboard's own words: "Strg" on German keyboards, ⌘ on a Mac. */
const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : navigator.language.toLowerCase().startsWith('de') ? 'Strg' : 'Ctrl'
const KEY_NAMES: Record<string, string> = {
  enter: '↵', delete: 'Del', backspace: '⌫', escape: 'Esc', '+': '+', '-': '−', '=': '=', '?': '?',
  arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→'
}
const fmtKeys = (k: Keys): string =>
  [k.mod && MOD_KEY, k.shift && 'Shift', k.alt && 'Alt', KEY_NAMES[k.key] ?? k.key.toUpperCase()].filter(Boolean).join('+')
/** Symbols like + and ? need Shift on many layouts: for them only the typed character counts. */
const matches = (k: Keys, e: KeyboardEvent): boolean => {
  const symbol = k.key.length === 1 && !/[a-z0-9]/.test(k.key)
  // With Alt held some layouts type a different character: compare the physical letter then.
  const typed = e.altKey && /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : e.key.toLowerCase()
  return typed === k.key && (e.ctrlKey || e.metaKey) === !!k.mod && e.altKey === !!k.alt && (symbol || e.shiftKey === !!k.shift)
}

const flash = (msg: string) => {
  status.value = msg
  window.setTimeout(() => { if (status.value === msg) status.value = '' }, 2500)
}

// ── Ladder warps (umbrella/ladderWarp.ts): one warp point per ladder, at its top, middle or foot. Dots sit beside the
//    selected ladder's three points: click one, then a dot on another ladder, to connect the two (both ways); click the
//    set dot again to take it away. On a ladder already connected, another of its dots moves the warp point there. ──
const warpPick = ref<{ ladder: number; point: LadderPoint } | null>(null)
/** The selected ladder's index, or -1. */
const selectedLadderIndex = computed(() => (selected.value?.group === 'ladders' ? selected.value.i : -1))
const selectedLadder = computed(() => (selected.value?.group === 'ladders' ? (selected.value.ent as LadderDef) : null))
/** Where a ladder's warp dots sit: on both sides, level with each point. */
const warpDotRadius = () => cssPx(coarse.value ? 13 : 8)
const warpDots = (i: number): { point: LadderPoint; x: number; y: number }[] => {
  const l = level.value.ladders?.[i]
  if (!l) return []
  const gap = warpDotRadius() * 1.8
  return LADDER_POINTS.flatMap((point) => [{ point, x: l.x - gap, y: pointY(l, point) }, { point, x: l.x + l.w + gap, y: pointY(l, point) }])
}
/** The ladders whose dots can be clicked now: while picking, every ladder; else the selected one. */
const warpDotLadders = (): number[] => {
  if (warpPick.value) return (level.value.ladders ?? []).map((_, i) => i)
  return selectedLadderIndex.value >= 0 ? [selectedLadderIndex.value] : []
}
const warpDotAt = (p: Vec): { ladder: number; point: LadderPoint } | null => {
  const r = warpDotRadius() * 1.3
  for (const ladder of warpDotLadders()) {
    for (const d of warpDots(ladder)) if (Math.hypot(p.x - d.x, p.y - d.y) <= r) return { ladder, point: d.point }
  }
  return null
}
/** A press on the canvas (select tool): handled here when it lands on a warp dot, or ends a pick. */
const onWarpDotPress = (p: Vec): boolean => {
  const dotHit = warpDotAt(p)
  const pick = warpPick.value
  if (pick) {
    warpPick.value = null
    if (!dotHit) return false
    // The same ladder: the same dot again cancels, another of its dots becomes the point being connected.
    if (dotHit.ladder === pick.ladder) {
      if (dotHit.point !== pick.point) warpPick.value = dotHit
      return true
    }
    if (linkLadderPoints(level.value, pick.ladder, pick.point, dotHit.ladder, dotHit.point)) flash(t('umbrellaEditor.ladderWarp.linked'))
    return true
  }
  if (!dotHit) return false
  const link = ladderLink(level.value, dotHit.ladder, dotHit.point)
  const set = ladderWarpPoint(level.value, dotHit.ladder)
  if (link) {
    unlinkLadderPoint(level.value, dotHit.ladder, dotHit.point)
    flash(t('umbrellaEditor.ladderWarp.unlinked'))
  } else if (set) {
    // Only one warp point at a time: it moves here, still leading where it led.
    moveWarpPoint(dotHit.ladder, dotHit.point)
  } else {
    warpPick.value = dotHit
    flash(t('umbrellaEditor.ladderWarp.pick'))
  }
  return true
}
/** Moves ladder `i`'s warp point to `point`, keeping its partner. */
const moveWarpPoint = (i: number, point: LadderPoint) => {
  const from = ladderWarpPoint(level.value, i)
  const to = from && ladderLink(level.value, i, from)
  if (!to) return
  if (linkLadderPoints(level.value, i, point, to.ladder, to.point)) flash(t('umbrellaEditor.ladderWarp.linked'))
}
/** The selected ladder's warp point in the inspector: the set one, or the one being connected. */
const warpPointValue = computed((): LadderPoint | '' => {
  const me = selectedLadderIndex.value
  if (me < 0) return ''
  return ladderWarpPoint(level.value, me) ?? (warpPick.value?.ladder === me ? warpPick.value.point : '')
})
const setWarpPoint = (v: string) => {
  const me = selectedLadderIndex.value
  if (me < 0) return
  const set = ladderWarpPoint(level.value, me)
  if (!v) {
    if (set) { unlinkLadderPoint(level.value, me, set); flash(t('umbrellaEditor.ladderWarp.unlinked')) }
    if (warpPick.value?.ladder === me) warpPick.value = null
    return
  }
  const point = v as LadderPoint
  if (set) { moveWarpPoint(me, point); return }
  warpPick.value = { ladder: me, point }
  flash(t('umbrellaEditor.ladderWarp.pick'))
}
/** The inspector's "Leads to": the other ladder's index, or '' (nowhere yet). */
const warpTargetValue = computed((): string => {
  const me = selectedLadderIndex.value
  const p = me >= 0 ? ladderWarpPoint(level.value, me) : undefined
  const link = p && ladderLink(level.value, me, p)
  return link ? String(link.ladder) : ''
})
/** Every other ladder, named with the warp point the connection would use there (its own, else the opposite one). */
const warpTargetOptions = computed(() => {
  const me = selectedLadderIndex.value
  const mine = warpPointValue.value || 'top'
  return (level.value.ladders ?? []).flatMap((_, i) => {
    if (i === me) return []
    const q = ladderWarpPoint(level.value, i) ?? oppositePoint(mine)
    return [{ value: String(i), label: t('umbrellaEditor.ladderWarp.option', { n: i + 1, point: t(`umbrellaEditor.ladderWarp.${q}`) }) }]
  })
})
const setWarpTarget = (v: string) => {
  const me = selectedLadderIndex.value
  const point = warpPointValue.value
  if (me < 0 || !point) return
  warpPick.value = null
  if (!v) { unlinkLadderPoint(level.value, me, point); flash(t('umbrellaEditor.ladderWarp.unlinked')); return }
  const j = Number(v)
  if (linkLadderPoints(level.value, me, point, j, ladderWarpPoint(level.value, j) ?? oppositePoint(point))) flash(t('umbrellaEditor.ladderWarp.linked'))
}
const setWarpFade = (on: boolean) => {
  const l = selectedLadder.value
  if (!l) return
  if (on) delete l.warpCut
  else l.warpCut = true
}

// Keep the draft, so a playtest round trip (or a reload of the route) resumes the edit.
watch([level, levelName], () => saveEditorDraft(levelName.value, level.value), { deep: true, immediate: true })

// ── Undo / redo: snapshots of the whole level, drags coalesced ──
const UNDO_LIMIT = 100
const COALESCE_MS = 350
const undoStack = ref<string[]>([])
const redoStack = ref<string[]>([])
let lastSnap = JSON.stringify(level.value)
let lastPush = 0
let restoring = false
watch(level, () => {
  const now = JSON.stringify(level.value)
  if (restoring || now === lastSnap) { lastSnap = now; restoring = false; return }
  if (Date.now() - lastPush > COALESCE_MS || drag === null) {
    undoStack.value = [...undoStack.value, lastSnap].slice(-UNDO_LIMIT)
    redoStack.value = []
  }
  lastPush = Date.now()
  lastSnap = now
}, { deep: true })
const restore = (snapJson: string) => {
  restoring = true
  level.value = JSON.parse(snapJson) as LevelDef
  selection.value = null
}
const undo = () => {
  const prev = undoStack.value[undoStack.value.length - 1]
  if (prev === undefined) return
  undoStack.value = undoStack.value.slice(0, -1)
  redoStack.value = [...redoStack.value, JSON.stringify(level.value)]
  restore(prev)
}
const redo = () => {
  const next = redoStack.value[redoStack.value.length - 1]
  if (next === undefined) return
  redoStack.value = redoStack.value.slice(0, -1)
  undoStack.value = [...undoStack.value, JSON.stringify(level.value)]
  restore(next)
}

// ── Geometry helpers ──
const listIn = (L: LevelDef, g: Group): (PlatformDef | WindDef | HazardDef | ButtonDef | TimerDef | CheckpointDef | StarDef | CoinDef | MedallionDef | GateDef | SignDef | ArrowDef | PictureDef | LessonDef | DeathZoneDef | KeyDef | ChestDef)[] =>
  g === 'platforms' ? L.platforms : g === 'winds' ? L.winds : g === 'hazards' ? (L.hazards ??= []) : g === 'buttons' ? (L.buttons ??= []) : g === 'timers' ? (L.timers ??= [])
    : g === 'medallions' ? (L.medallion ? [L.medallion] : []) : g === 'stars' ? (L.stars ??= []) : g === 'coins' ? (L.coins ??= []) : g === 'gates' ? (L.gates ??= []) : g === 'signs' ? (L.signs ??= []) : g === 'arrows' ? (L.arrows ??= []) : g === 'pictures' ? (L.pictures ??= []) : g === 'lessons' ? (L.lessons ??= []) : g === 'deathZones' ? (L.deathZones ??= []) : g === 'ladders' ? (L.ladders ??= []) : g === 'keys' ? (L.keys ??= []) : g === 'chests' ? (L.chests ??= []) : (L.checkpoints ??= [])
const listOf = (g: Group) => listIn(level.value, g)
const hazards = () => (level.value.hazards ??= [])
const entityOf = (e: Entity) => listOf(e.group)[e.i]
const motionOf = (e: Entity): Motion | undefined =>
  e.group === 'platforms' || e.group === 'hazards' ? (entityOf(e) as PlatformDef | HazardDef | undefined)?.motion : undefined
const snapV = (v: number, step = 10) => (snap.value ? Math.round(v / step) * step : Math.round(v))

/** The world as it plays at the preview time: movers posed, player at spawn. */
let world: World = createWorld(level.value, { w: tuning.playerWidth, h: tuning.playerHeight })
const rebuildWorld = () => {
  world = createWorld(level.value, { w: tuning.playerWidth, h: tuning.playerHeight })
  poseMovers(world, previewT, tuning)
}
/** A hazard's box as drawn: turned spikes by the box around the turned strip. */
const hazardRect = (h: HazardDef & { x: number; y: number }) => (h.kind === 'spikes' ? spikeBounds(h) : h)
/** Where an entity is drawn right now (movers follow their motion). */
const shownRect = (e: Entity): { x: number; y: number; w: number; h: number } =>
  e.group === 'winds' ? level.value.winds[e.i]!
    : e.group === 'platforms' ? world.platforms[e.i]!
      : e.group === 'hazards' ? hazardRect(world.hazards[e.i]!)
        : e.group === 'buttons' ? level.value.buttons![e.i]!
          : e.group === 'timers' ? level.value.timers![e.i]!
          : e.group === 'gates' ? level.value.gates![e.i]!
            : e.group === 'signs' ? level.value.signs![e.i]!
            : e.group === 'arrows' ? arrowBox(level.value.arrows![e.i]!)
            : e.group === 'pictures' ? level.value.pictures![e.i]!
            : e.group === 'lessons' ? level.value.lessons![e.i]!
            : e.group === 'deathZones' ? level.value.deathZones![e.i]!
            : e.group === 'ladders' ? level.value.ladders![e.i]!
            : e.group === 'stars' ? starBox(level.value.stars![e.i]!)
            : e.group === 'coins' ? coinBox(level.value.coins![e.i]!)
            : e.group === 'medallions' ? starBox(level.value.medallion!)
            : e.group === 'keys' ? keyBox(level.value.keys![e.i]!)
            : e.group === 'chests' ? chestBox(level.value.chests![e.i]!)
              : checkpointBox(level.value.checkpoints![e.i]!)

/** A swing's rest point (the middle of its arc) and a circle mover's start: the engine's pose at time 0. */
const swingRest = (m: Extract<Motion, { kind: 'swing' }>): Vec =>
  ({ x: m.pivot.x - Math.sin(motionRad(m.angle)) * m.radius, y: m.pivot.y + Math.cos(motionRad(m.angle)) * m.radius })
const circleStart = (m: Extract<Motion, { kind: 'circle' }>): Vec =>
  ({ x: m.center.x + Math.cos(motionRad(m.phase)) * m.radius, y: m.center.y + Math.sin(motionRad(m.phase)) * m.radius })
/** Degrees wrapped into [lo, lo + 360). */
const wrapDeg = (deg: number, lo = 0) => lo + ((((deg - lo) % 360) + 360) % 360)
/** The arm and the start pin are not stored points: a drag sets the angle / phase instead (see dragHandle). */
const handlesOf = (m: Motion): { key: HandleKey; v: Vec }[] => {
  if (m.kind === 'line' || m.kind === 'lunge' || m.kind === 'arrive') return [{ key: 'a', v: m.a }, { key: 'b', v: m.b }]
  if (m.kind === 'follow' && m.a && m.b) return [{ key: 'a', v: m.a }, { key: 'b', v: m.b }]
  if (m.kind === 'circle') return [{ key: 'center', v: m.center }, { key: 'phase', v: circleStart(m) }]
  if (m.kind === 'swing') return [{ key: 'pivot', v: m.pivot }, { key: 'arm', v: swingRest(m) }]
  return []
}
/** Drags a motion handle to `p`. The swing's arm turns the arc and sets the rope (like a
 *  line's end sets its direction and length); the circle's pin slides round to set the start. */
const dragHandle = (m: Motion, key: HandleKey, p: Vec) => {
  const snapDeg = (deg: number) => (snap.value ? Math.round(deg / 5) * 5 : Math.round(deg))
  if (m.kind === 'swing' && key === 'arm') {
    const dx = p.x - m.pivot.x, dy = p.y - m.pivot.y
    // Clockwise from straight down, the engine's convention.
    const angle = wrapDeg(snapDeg((Math.atan2(-dx, dy) * 180) / Math.PI), -180)
    if (angle) m.angle = angle
    else delete m.angle
    m.radius = Math.max(0, snapV(Math.hypot(dx, dy), 5))
    return
  }
  if (m.kind === 'circle' && key === 'phase') {
    if (Math.hypot(p.x - m.center.x, p.y - m.center.y) < 1) return
    const phase = wrapDeg(snapDeg((Math.atan2(p.y - m.center.y, p.x - m.center.x) * 180) / Math.PI))
    if (phase) m.phase = phase
    else delete m.phase
    return
  }
  const h = handlesOf(m).find((x) => x.key === key)
  if (h) { h.v.x = snapV(p.x); h.v.y = snapV(p.y) }
}

// ── Canvas mapping: the world fits the canvas with a margin for off-world movers ──
const MARGIN = 0.1
let view: Camera = { s: 1, ox: 0, oy: 0 }
/** Zoom on top of fit-to-canvas, and pan in device px. */
let zoom = 1
let pan = { x: 0, y: 0 }
const fitView = () => { zoom = 1; pan = { x: 0, y: 0 } }
/** Zooms to `next`, keeping the canvas point (client px) under the cursor / fingers in place. */
const zoomAt = (clientX: number, clientY: number, next: number) => {
  const el = canvasRef.value!
  const r = el.getBoundingClientRect()
  const dpr = el.width / r.width
  const mx = (clientX - r.left) * dpr
  const my = (clientY - r.top) * dpr
  next = Math.min(8, Math.max(0.5, next))
  const k = next / zoom
  const cx = el.width / 2, cy = el.height / 2
  pan = { x: (mx - cx) - ((mx - cx) - pan.x) * k, y: (my - cy) - ((my - cy) - pan.y) * k }
  zoom = next
}
const onWheel = (e: WheelEvent) => zoomAt(e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * 0.0015))
const toWorld = (e: PointerEvent): Vec => {
  const el = canvasRef.value!
  const r = el.getBoundingClientRect()
  const dpr = el.width / r.width
  return { x: ((e.clientX - r.left) * dpr - view.ox) / view.s, y: ((e.clientY - r.top) * dpr - view.oy) / view.s }
}
const inside = (p: Vec, r: { x: number; y: number; w: number; h: number }, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad

/** Finger input (touch / pen, or a touch-first device): knobs are drawn and grabbed at thumb size. */
const coarse = ref(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
/** CSS px to world units (the view scale is in device px, so the device ratio comes in). */
let viewDpr = 1
const cssPx = (n: number) => (n * viewDpr) / view.s
/** Drawn knob radius and grab radius, in CSS px. */
const handleRadius = () => cssPx(coarse.value ? 15 : 9)
const grabRadius = () => cssPx(coarse.value ? 30 : 12.6)
/** The resize knob: on the corner with a mouse; on a finger it sits just outside it, so the element's own body stays grabbable. */
const resizeOffset = () => (coarse.value ? cssPx(16) : 0)
const resizeKnob = (r: { x: number; y: number; w: number; h: number }): Vec => ({ x: r.x + r.w + resizeOffset(), y: r.y + r.h + resizeOffset() })
/** Where an arrow's turn handle sits: ahead of its tip, the way it points. */
const turnHandle = (a: ArrowDef): Vec => {
  const r = (((a.angle ?? ARROW_DEFAULT_ANGLE) % 360) * Math.PI) / 180
  const d = a.size / 2 + cssPx(coarse.value ? 44 : 24)
  return { x: a.x + Math.sin(r) * d, y: a.y - Math.cos(r) * d }
}

// ── Turned platforms: a platform or cloud can be turned about its centre (`angle`, degrees, clockwise) ──
/** The platform's turn in radians (0 for everything that does not turn). */
/** The record that carries the `angle` of a platform or picture board (the only things that turn about their centre). */
const turnable = (e: Entity): { angle?: number } | undefined => (e.group === 'platforms' ? level.value.platforms[e.i] : e.group === 'pictures' ? level.value.pictures?.[e.i] : undefined)
const turnOf = (e: Entity): number => (((turnable(e)?.angle ?? 0) % 360) * Math.PI) / 180
const centerOf = (r: { x: number; y: number; w: number; h: number }): Vec => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
const turnAbout = (p: Vec, c: Vec, a: number): Vec => ({ x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a), y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a) })
/** A world point in the entity's own upright frame (the identity for anything not turned). */
const localOf = (p: Vec, e: Entity): Vec => { const a = turnOf(e); return a ? turnAbout(p, centerOf(shownRect(e)), -a) : p }
/** Spikes turn too, but by their own `angle` (their box is the one around the turned strip, so turnOf leaves them be). */
const spikesOf = (e: Entity): HazardDef | undefined => {
  const h = e.group === 'hazards' ? level.value.hazards?.[e.i] : undefined
  return h?.kind === 'spikes' ? h : undefined
}
/** Platforms (not the finish pad), picture boards and spikes turn. */
const canTurn = (e: Entity): boolean => e.group === 'pictures' || !!spikesOf(e) || (e.group === 'platforms' && !level.value.platforms[e.i]?.finish)
/** The angle the rotation gizmo shows: degrees clockwise (spikes: where the points face, 0 = up). */
const gizmoDeg = (e: Entity): number => {
  const h = spikesOf(e)
  return h ? spikeAngle(h) : turnable(e)?.angle ?? 0
}
/** Where the gizmo's stalk starts: the middle of the top edge, turned with the thing (spikes: the tips' side of the strip). */
const gizmoBase = (e: Entity): Vec => {
  const r = shownRect(e)
  const h = spikesOf(e)
  if (!h) return turnAbout({ x: r.x + r.w / 2, y: r.y }, centerOf(r), turnOf(e))
  const a = (spikeAngle(h) * Math.PI) / 180
  const c = centerOf(r)
  return { x: c.x + Math.sin(a) * (h.h / 2), y: c.y - Math.cos(a) * (h.h / 2) }
}
/** The turn handle: above the middle of the top edge, turned with the platform (spikes: out past their tips). */
const rotateHandle = (e: Entity): Vec => {
  const r = shownRect(e)
  const h = spikesOf(e)
  if (h) {
    const a = (spikeAngle(h) * Math.PI) / 180
    const c = centerOf(r)
    const d = h.h / 2 + cssPx(coarse.value ? 46 : 28)
    return { x: c.x + Math.sin(a) * d, y: c.y - Math.cos(a) * d }
  }
  return turnAbout({ x: r.x + r.w / 2, y: r.y - cssPx(coarse.value ? 46 : 28) }, centerOf(r), turnOf(e))
}
/** The resize knob of an entity: its bottom-right corner, turned with it. */
const knobOf = (e: Entity): Vec => {
  const r = shownRect(e)
  const k = resizeKnob(r)
  const a = turnOf(e)
  return a ? turnAbout(k, centerOf(r), a) : k
}

const hitTest = (p: Vec): { sel: Selection; handle?: HandleKey; resize?: boolean; coinResize?: number[] } => {
  const kc = knobCoins.value
  const kbox = kc ? coinIndexBox(kc) : null
  if (kc && kbox) {
    const k = resizeKnob(kbox)
    if (Math.hypot(p.x - k.x, p.y - k.y) <= grabRadius()) return { sel: { type: 'entity', group: 'coins', i: kc[0]! }, coinResize: kc }
  }
  const cur = selection.value
  if (cur?.type === 'entity' && entityOf(cur)) {
    const r = shownRect(cur)
    const gr = grabRadius()
    if (cur.group === 'arrows' && Math.hypot(p.x - turnHandle(level.value.arrows![cur.i]!).x, p.y - turnHandle(level.value.arrows![cur.i]!).y) <= gr * 1.15) return { sel: cur, handle: 'turn' }
    if (!POINT_GROUPS.includes(cur.group)) {
      const k = knobOf(cur)
      if (Math.hypot(p.x - k.x, p.y - k.y) <= gr) return { sel: cur, resize: true }
    }
    if (canTurn(cur)) {
      const rh = rotateHandle(cur)
      if (Math.hypot(p.x - rh.x, p.y - rh.y) <= gr * 1.15) return { sel: cur, handle: 'rotate' }
    }
    const m = motionOf(cur)
    for (const h of m ? handlesOf(m) : []) if (Math.hypot(p.x - h.v.x, p.y - h.v.y) <= gr) return { sel: cur, handle: h.key }
  }
  const sp = level.value.spawn
  if (inside(p, { x: sp.x - tuning.playerWidth / 2, y: sp.y - tuning.playerHeight, w: tuning.playerWidth, h: tuning.playerHeight }, 4)) return { sel: { type: 'spawn' } }
  // Small things first: hazards, then platforms, then (big) winds. A finger tries the small ones with reach before the big ones.
  if (coarse.value) {
    const near = nearSmall(p)
    if (near) return { sel: near }
  }
  for (const group of ['medallions', 'keys', 'stars', 'coins', 'chests', 'checkpoints', 'buttons', 'timers', 'gates', 'arrows', 'hazards', 'ladders', 'platforms', 'deathZones', 'winds', 'signs', 'pictures', 'lessons'] as Group[]) {
    const list = listOf(group)
    for (let i = list.length - 1; i >= 0; i--) if (inside(localOf(p, { group, i }), shownRect({ group, i }), 3)) return { sel: { type: 'entity', group, i } }
  }
  return { sel: null }
}
/** Distance from `p` to a rect (0 inside). */
const distToRect = (p: Vec, r: { x: number; y: number; w: number; h: number }) =>
  Math.hypot(Math.max(r.x - p.x, 0, p.x - (r.x + r.w)), Math.max(r.y - p.y, 0, p.y - (r.y + r.h)))
/** A finger misses small things by a few px: when nothing was hit exactly (or only a big background piece), the nearest small
 *  item within a thumb's reach (the player, a mine, a star, a thin platform...) wins. */
const nearSmall = (p: Vec): Selection => {
  const reach = cssPx(22)
  let best: Selection = null
  let bestD = reach
  const sp = level.value.spawn
  const dSpawn = distToRect(p, { x: sp.x - tuning.playerWidth / 2, y: sp.y - tuning.playerHeight, w: tuning.playerWidth, h: tuning.playerHeight })
  if (dSpawn <= bestD) { best = { type: 'spawn' }; bestD = dSpawn }
  for (const group of ['medallions', 'keys', 'stars', 'coins', 'chests', 'checkpoints', 'buttons', 'timers', 'gates', 'arrows', 'hazards', 'ladders', 'platforms'] as Group[]) {
    const list = listOf(group)
    for (let i = list.length - 1; i >= 0; i--) {
      const d = distToRect(localOf(p, { group, i }), shownRect({ group, i }))
      if (d < bestD) { best = { type: 'entity', group, i }; bestD = d }
    }
  }
  return best
}

// ── Placing ──
/** The first channel no timer sends on yet (a new timer gets its own, so two doors do not open together). */
const usedChannelFree = (L: LevelDef): number => {
  const used = new Set((L.timers ?? []).map((m) => m.channel))
  for (let c = 1; c <= CHANNELS; c++) if (!used.has(c)) return c
  return 1
}
const coinLimitText = () => t('umbrellaEditor.coinLimit', { n: MAX_COINS })
const place = (t: Tool, a: Vec, b: Vec) => {
  const x = snapV(Math.min(a.x, b.x))
  const y = snapV(Math.min(a.y, b.y))
  const dragged = Math.abs(b.x - a.x) > 6 || Math.abs(b.y - a.y) > 6
  const w = (fallback: number) => (dragged ? Math.max(10, snapV(Math.abs(b.x - a.x))) : fallback)
  const h = (fallback: number) => (dragged ? Math.max(10, snapV(Math.abs(b.y - a.y))) : fallback)
  const L = level.value
  let sel: Selection = null
  let nextTool: Tool | null = null
  switch (t) {
    case 'platform':
    case 'cloud':
    case 'finish': {
      // One finish per level: placing a new one demotes the old.
      if (t === 'finish') L.platforms.forEach((p) => { delete p.finish })
      L.platforms.push({ x, y, w: w(200), h: h(t === 'cloud' ? 40 : 20), ...(t === 'finish' ? { finish: true } : {}), ...(t === 'cloud' ? { cloud: true } : {}) })
      sel = { type: 'entity', group: 'platforms', i: L.platforms.length - 1 }
      break
    }
    case 'spawn':
      L.spawn = { x: snapV(a.x), y: snapV(a.y) }
      sel = { type: 'spawn' }
      break
    case 'wind-up': case 'wind-down': case 'wind-left': case 'wind-right': case 'super': {
      const dir = (t === 'super' ? 'up' : t.slice(5)) as WindDir
      L.winds.push({ x, y, w: w(240), h: h(320), dir, speed: t === 'super' ? 760 : 260, ...(t === 'super' ? { super: true } : {}) })
      sel = { type: 'entity', group: 'winds', i: L.winds.length - 1 }
      break
    }
    case 'pillar': {
      const pw = 40, ph = 200
      hazards().push({ kind: 'pillar', x: snapV(a.x - pw / 2), y: snapV(a.y - ph / 2), w: pw, h: ph, contact: 'bounce' })
      sel = { type: 'entity', group: 'hazards', i: hazards().length - 1 }
      break
    }
    case 'mine': {
      const r = 26
      hazards().push({ kind: 'mine', x: snapV(a.x) - r, y: snapV(a.y) - r, w: r * 2, h: r * 2 })
      sel = { type: 'entity', group: 'hazards', i: hazards().length - 1 }
      break
    }
    case 'fan': {
      const s = 90
      hazards().push({ kind: 'fan', x: snapV(a.x - s / 2), y: snapV(a.y - s / 2), w: s, h: s })
      sel = { type: 'entity', group: 'hazards', i: hazards().length - 1 }
      break
    }
    case 'button': {
      // Its bottom on the click: drop it onto a platform's top edge.
      const list = (L.buttons ??= [])
      list.push({ x: snapV(a.x - 30), y: snapV(a.y) - 14, w: 60, h: 14, channel: 1 })
      sel = { type: 'entity', group: 'buttons', i: list.length - 1 }
      break
    }
    case 'door': {
      // Its foot on the click (the floor), standing up: wired to the first timer's channel when there is one.
      const ch = L.timers?.[0]?.channel ?? 1
      L.platforms.push({ x: snapV(a.x - 20), y: snapV(a.y) - 200, w: 40, h: 200, channel: ch, closing: true, door: true })
      sel = { type: 'entity', group: 'platforms', i: L.platforms.length - 1 }
      break
    }
    case 'timer': {
      // Centred on the click: the box is the zone the player touches (with "when touched") to start it.
      const list = (L.timers ??= [])
      list.push({ x: snapV(a.x - 40), y: snapV(a.y - 40), w: 80, h: 80, channel: usedChannelFree(L), duration: 10, onRelease: true })
      sel = { type: 'entity', group: 'timers', i: list.length - 1 }
      break
    }
    case 'star': {
      const list = (L.stars ??= [])
      list.push({ x: snapV(a.x), y: snapV(a.y), shape: collectShape.value })
      sel = { type: 'entity', group: 'stars', i: list.length - 1 }
      break
    }
    case 'coin': {
      // A click: one coin of its own. A drag: the box filled with a grid of coins, one group (selected whole).
      const list = (L.coins ??= [])
      const room = MAX_COINS - list.length
      if (room <= 0) { flash(coinLimitText()); break }
      const pts = dragged ? coinGrid(a, b, room, (v) => snapV(v)) : [{ x: snapV(a.x), y: snapV(a.y) }]
      // A second click on the same spot (a double-click) does not stack a coin on the first.
      if (pts.length === 1 && list.some((c) => Math.abs(c.x - pts[0]!.x) < 1 && Math.abs(c.y - pts[0]!.y) < 1)) break
      const group = pts.length > 1 ? nextCoinGroup(list) : undefined
      const first = list.length
      for (const q of pts) list.push(group === undefined ? { x: q.x, y: q.y } : { x: q.x, y: q.y, group })
      if (pts.length > 1) {
        setSelectionSet(pts.map((_, k) => ({ type: 'entity', group: 'coins', i: first + k })))
        return
      }
      sel = { type: 'entity', group: 'coins', i: first }
      break
    }
    case 'medallion': {
      // One per level: placing again moves it (keeping its colour).
      L.medallion = { x: snapV(a.x), y: snapV(a.y), color: L.medallion?.color ?? medallionColor.value }
      sel = { type: 'entity', group: 'medallions', i: 0 }
      break
    }
    case 'gate': {
      // Its bottom on the click: drop it onto a platform's top edge, like a Mario pipe.
      const list = (L.gates ??= [])
      const to = LEVELS.find((l) => l.id !== L.id)?.id ?? 0
      list.push({ x: snapV(a.x - 30), y: snapV(a.y) - 80, w: 60, h: 80, to })
      sel = { type: 'entity', group: 'gates', i: list.length - 1 }
      break
    }
    case 'room-trigger': {
      // A touch trigger (a box, drag to size it), then the tool moves on to its second player start.
      const list = (L.gates ??= [])
      const to = LEVELS.find((l) => l.id !== L.id)?.id ?? 0
      list.push(dragged ? { x, y, w: w(160), h: h(160), to, instant: true } : { x: snapV(a.x - 80), y: snapV(a.y - 80), w: 160, h: 160, to, instant: true })
      sel = { type: 'entity', group: 'gates', i: list.length - 1 }
      nextTool = 'room-start'
      break
    }
    case 'room-start': {
      // The room's second player start: feet on the click. Standing on a platform he arrives ready, in the air he falls in.
      // It serves the newest trigger that has none yet (placed without one, the editor lists it as a problem).
      const list = (L.gates ??= [])
      const from = [...list.keys()].reverse().find((i) => list[i]!.instant && list[i]!.link === undefined && !list.some((o) => o.link === i))
      const to = from === undefined ? (LEVELS.find((l) => l.id !== L.id)?.id ?? 0) : list[from]!.to
      list.push({ x: snapV(a.x - 30), y: snapV(a.y) - 80, w: 60, h: 80, to, instant: true })
      if (from !== undefined) list[from]!.link = list.length - 1
      sel = { type: 'entity', group: 'gates', i: list.length - 1 }
      nextTool = 'select'
      break
    }
    case 'sign': case 'sign-float': {
      // Centred on the click (its arrow then points at what is below).
      const list = (L.signs ??= [])
      list.push({ x: snapV(a.x - SIGN_W / 2), y: snapV(a.y - SIGN_H / 2), w: SIGN_W, h: SIGN_H, ...(t === 'sign-float' ? { kind: 'float' as const } : {}) })
      sel = { type: 'entity', group: 'signs', i: list.length - 1 }
      break
    }
    case 'arrow': {
      // Centred on the click, pointing down like the hint board's own.
      const list = (L.arrows ??= [])
      list.push({ x: snapV(a.x), y: snapV(a.y), size: ARROW_SIZE, angle: ARROW_DEFAULT_ANGLE })
      sel = { type: 'entity', group: 'arrows', i: list.length - 1 }
      break
    }
    case 'picture': {
      // An empty holder, centred on the click: drop an image on it (or into its properties) to fill it.
      const list = (L.pictures ??= [])
      list.push({ x: snapV(a.x - PICTURE_W / 2), y: snapV(a.y - PICTURE_H / 2), w: w(PICTURE_W), h: h(PICTURE_H) })
      if (dragged) { const p = list[list.length - 1]!; p.x = x; p.y = y }
      sel = { type: 'entity', group: 'pictures', i: list.length - 1 }
      break
    }
    case 'lesson': {
      // A controls board, centred on the click (or the box dragged): which lesson it shows is in its properties.
      const list = (L.lessons ??= [])
      list.push({ x: snapV(a.x - LESSON_W / 2), y: snapV(a.y - LESSON_H / 2), w: w(LESSON_W), h: h(LESSON_H), kind: lessonKind.value })
      if (dragged) { const p = list[list.length - 1]!; p.x = x; p.y = y }
      sel = { type: 'entity', group: 'lessons', i: list.length - 1 }
      break
    }
    case 'death-zone': {
      // A box (drag to size it; a click drops a wide one centred on it), usually below the screens the player sees.
      const list = (L.deathZones ??= [])
      list.push(dragged ? { x, y, w: w(400), h: h(160) } : { x: snapV(a.x - 200), y: snapV(a.y - 80), w: 400, h: 160 })
      sel = { type: 'entity', group: 'deathZones', i: list.length - 1 }
      break
    }
    case 'key': {
      // Centred on the click, lying flat; turn it in its properties.
      const list = (L.keys ??= [])
      list.push({ x: snapV(a.x), y: snapV(a.y) })
      sel = { type: 'entity', group: 'keys', i: list.length - 1 }
      break
    }
    case 'chest': {
      // Standing on the click (a platform's top), holding the default gold and bonus.
      const list = (L.chests ??= [])
      list.push({ x: snapV(a.x), y: snapV(a.y) })
      sel = { type: 'entity', group: 'chests', i: list.length - 1 }
      break
    }
    case 'locked-door': {
      // Its foot on the click (the floor), standing up; a drag gives it the box.
      L.platforms.push(dragged ? { x, y, w: w(40), h: h(160), lock: true } : { x: snapV(a.x - 20), y: snapV(a.y) - 160, w: 40, h: 160, lock: true })
      sel = { type: 'entity', group: 'platforms', i: L.platforms.length - 1 }
      break
    }
    case 'checkpoint': {
      const list = (L.checkpoints ??= [])
      list.push({ x: snapV(a.x), y: snapV(a.y) })
      sel = { type: 'entity', group: 'checkpoints', i: list.length - 1 }
      break
    }
    case 'ladder': {
      // A click stands a ladder on the spot (its foot there); a drag gives it the box.
      const list = (L.ladders ??= [])
      list.push(dragged ? { x, y, w: w(LADDER_W), h: h(LADDER_H) } : { x: snapV(a.x - LADDER_W / 2), y: snapV(a.y - LADDER_H), w: LADDER_W, h: LADDER_H })
      sel = { type: 'entity', group: 'ladders', i: list.length - 1 }
      break
    }
    case 'spikes':
      // Pointing up; the rotation ring (or the Rotation row) turns them in 15° steps.
      hazards().push({ kind: 'spikes', x, y, w: w(200), h: 26, angle: 0 })
      sel = { type: 'entity', group: 'hazards', i: hazards().length - 1 }
      break
  }
  selection.value = sel
  if (nextTool) tool.value = nextTool
}

const removeSelection = () => {
  if (multi.value.length > 1) {
    // Last index first, so the ones still to go keep their places (and a gate's links shift one by one).
    const doomed = multi.value.filter((s): s is Extract<Selection, { type: 'entity' }> => s?.type === 'entity').sort((a, b) => (a.group === b.group ? b.i - a.i : a.group < b.group ? -1 : 1))
    for (const s of doomed) removeOne(s)
    multi.value = []
    return
  }
  const s = selection.value
  if (s?.type !== 'entity') return
  removeOne(s)
  selection.value = null
}
const removeOne = (s: Entity) => {
  if (s.group === 'medallions') delete level.value.medallion
  else listOf(s.group).splice(s.i, 1)
  if (s.group === 'ladders') ladderRemoved(level.value, s.i)
  if (s.group === 'gates') {
    // Links are positions in the list: drop the ones to the removed gate, shift the later ones down.
    for (const g of level.value.gates ?? []) {
      if (g.link === undefined) continue
      if (g.link === s.i) delete g.link
      else if (g.link > s.i) g.link--
    }
  }
}

// ── Pointer ──
/** Fingers on the canvas: two of them pinch-zoom and pan, whatever the tool. */
const fingers = new Map<number, { x: number; y: number }>()
let pinch: { dist: number; mx: number; my: number } | null = null
const pinchState = () => {
  const [a, b] = [...fingers.values()]
  return { dist: Math.max(1, Math.hypot(a!.x - b!.x, a!.y - b!.y)), mx: (a!.x + b!.x) / 2, my: (a!.y + b!.y) / 2 }
}
/** Drops the drag in progress; a half-made move goes back to where it started (the pinch was meant, not the drag). */
const cancelDrag = () => {
  if (drag?.mode === 'move' || drag?.mode === 'moveMany' || drag?.mode === 'coinResize') {
    const back = JSON.stringify(drag.snapshot)
    if (back !== JSON.stringify(level.value)) {
      // Drag steps were coalesced into the undo stack: take the pre-drag step back off instead of leaving a no-op.
      if (undoStack.value[undoStack.value.length - 1] === back) undoStack.value = undoStack.value.slice(0, -1)
      restoring = true
      level.value = JSON.parse(back) as LevelDef
    }
  }
  drag = null
}
const onPointerDown = (e: PointerEvent) => {
  coarse.value = e.pointerType !== 'mouse'
  canvasRef.value?.setPointerCapture(e.pointerId)
  if (e.pointerType !== 'mouse') {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size === 2) { cancelDrag(); pinch = pinchState(); return }
    if (fingers.size > 2) return
  }
  const p = toWorld(e)
  if (e.button === 1 || (e.button === 0 && e.altKey)) {
    e.preventDefault()
    drag = { mode: 'pan', x: e.clientX, y: e.clientY }
    return
  }
  if (e.button === 2) {
    const hit = hitTest(p)
    // On a multi-selection (on one of its elements, or on empty ground beside it): its context menu.
    if (multi.value.length > 1 && (!hit.sel || hit.coinResize !== undefined || multi.value.some((o) => sameSel(o, hit.sel!)))) {
      openMenu.value = null
      // Kept on screen near the right and bottom edges.
      ctxMenu.value = { x: Math.min(e.clientX, window.innerWidth - 270), y: Math.min(e.clientY, window.innerHeight - 200) }
      return
    }
    if (hit.sel?.type === 'entity' && hit.coinResize === undefined) { selection.value = hit.sel; removeSelection() }
    return
  }
  if (tool.value === 'camera-wall') {
    // A click on a room edge (a dotted line of the screen grid) turns it into a camera wall, or back.
    const edge = edgeAt(p)
    if (edge && toggleWall(level.value, edge.dir, edge.col, edge.row)) hoverEdge.value = edge
    return
  }
  if (tool.value !== 'select') {
    drag = { mode: 'create', tool: tool.value, start: p, now: p }
    return
  }
  if (onWarpDotPress(p)) return
  const hit = hitTest(p)
  // A press anywhere but on the open coin group closes it.
  if (openGroup.value !== null && coinGroupOf(hit.sel) !== openGroup.value) openGroup.value = null
  // A coin group's corner knob: drag it to add or take away rows and columns.
  if (hit.coinResize !== undefined) {
    const snapshot = cloneLevel(level.value)
    const list = level.value.coins ?? []
    const picked = hit.coinResize.flatMap((i) => list[i] ?? [])
    // Coins that are not one whole group (picked again by box or Shift, loose or from several groups) become one now.
    const g0 = picked[0]?.group
    const whole = g0 !== undefined && picked.every((c) => c.group === g0) && list.filter((c) => c.group === g0).length === picked.length
    drag = { mode: 'coinResize', group: whole ? g0 : nextCoinGroup(list), orig: picked.map((c) => ({ x: c.x, y: c.y })), snapshot, pending: whole ? null : [...hit.coinResize] }
    return
  }
  // Shift / Ctrl / Cmd (or the multi-select mode on a touch screen) adds to the selection or takes from it
  // (a closed coin group goes in or out whole).
  if (e.shiftKey || e.ctrlKey || e.metaKey || multiMode.value) {
    if (hit.sel) {
      const set = currentSet()
      const picked = widenSel(hit.sel)
      if (picked.every((m) => set.some((o) => sameSel(o, m)))) setSelectionSet(set.filter((o) => !picked.some((m) => sameSel(o, m))))
      else setSelectionSet([...set, ...picked])
    } else drag = { mode: 'marquee', start: p, now: p, base: currentSet() }
    return
  }
  // A press on something already in the group keeps the group and drags all of it.
  if (multi.value.length > 1 && hit.sel && multi.value.some((o) => sameSel(o, hit.sel!))) {
    drag = { mode: 'moveMany', start: p, snapshot: cloneLevel(level.value), targets: [...multi.value] }
    return
  }
  multi.value = []
  // A coin of a closed group: the whole group is selected, and dragging moves it.
  const whole = widenSel(hit.sel)
  if (whole.length > 1) {
    setSelectionSet(whole)
    drag = { mode: 'moveMany', start: p, snapshot: cloneLevel(level.value), targets: [...multi.value] }
    return
  }
  // A mouse drag on empty ground draws a selection box (a finger there pans the view).
  if (!hit.sel && e.pointerType === 'mouse') { selection.value = null; drag = { mode: 'marquee', start: p, now: p, base: [] }; return }
  selection.value = hit.sel
  if (hit.sel?.type === 'entity' && hit.resize) drag = { mode: 'resize', target: hit.sel }
  else if (hit.sel?.type === 'entity' && hit.handle) drag = { mode: 'handle', target: hit.sel, key: hit.handle }
  else if (hit.sel) drag = { mode: 'move', start: p, snapshot: cloneLevel(level.value), target: hit.sel }
  // A finger on empty ground drags the view (a mouse has the wheel and the middle button for that).
  else if (e.pointerType !== 'mouse') drag = { mode: 'pan', x: e.clientX, y: e.clientY }
}

/** Puts one selected thing at its place in `snapshot` plus (dx, dy), a mover's whole path with it. */
const moveTarget = (t: Selection, snapshot: LevelDef, dx: number, dy: number) => {
  if (t?.type === 'spawn') {
    level.value.spawn = { x: snapshot.spawn.x + dx, y: snapshot.spawn.y + dy }
  } else if (t?.type === 'entity') {
    const orig = listIn(snapshot, t.group)[t.i]!
    const ent = entityOf(t)!
    ent.x = orig.x + dx
    ent.y = orig.y + dy
    const om = (orig as PlatformDef).motion
    if (om && om.kind !== 'static') {
      const m = JSON.parse(JSON.stringify(om)) as Motion
      translateMotion(m, dx, dy)
      ;(ent as PlatformDef).motion = m
    }
  }
}
/** Everything whose middle lies inside the box (a big current behind it is not swept up by touching it). */
const selectionBoxHits = (box: { x: number; y: number; w: number; h: number }): Selection[] => {
  const out: Selection[] = []
  const sp = level.value.spawn
  if (inside({ x: sp.x, y: sp.y - tuning.playerHeight / 2 }, box)) out.push({ type: 'spawn' })
  for (const group of ['platforms', 'winds', 'hazards', 'buttons', 'timers', 'checkpoints', 'stars', 'coins', 'medallions', 'gates', 'signs', 'arrows', 'pictures', 'lessons', 'deathZones', 'ladders', 'keys', 'chests'] as Group[]) {
    listOf(group).forEach((_, i) => {
      const r = shownRect({ group, i })
      if (inside({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, box)) out.push({ type: 'entity', group, i })
    })
  }
  return out
}
/** Grows or shrinks a coin group (as `orig` was when the drag began) to the cell under the knob at `p`. The group keeps
 *  its place in the coin list; it is selected whole again (or its lone coin, when shrunk to one). */
const resizeCoinGroupTo = (d: { group: number; orig: Vec[]; pending: number[] | null }, p: Vec) => {
  const { group: g, orig } = d
  const grid = coinGridOf(orig)
  if (!grid) return
  const { cols, rows } = coinGridSizeAt(grid.anchor, p, COIN_R + COIN_GROUP_PAD + resizeOffset())
  const L = level.value
  const list = L.coins ?? []
  // Coins picked again become one group only once the drag really changes them (a click on the knob changes nothing).
  if (d.pending) {
    const same = resizeCoinGrid(orig, cols, rows)
    if (same.length === orig.length && same.every((q) => orig.some((o) => o.x === q.x && o.y === q.y))) return
    for (const i of d.pending) { const c = list[i]; if (c) c.group = g }
    d.pending = null
  }
  const at = list.findIndex((c) => c.group === g)
  if (at < 0) return
  const others = list.filter((c) => c.group !== g)
  const room = MAX_COINS - others.length
  // A cell another coin already sits on (the rest of the group these rows were picked from, a neighbour) gets no second coin.
  const own = (q: Vec) => orig.some((o) => o.x === q.x && o.y === q.y)
  const want = resizeCoinGrid(orig, cols, rows).filter((q) => own(q) || !others.some((c) => Math.abs(c.x - q.x) < COIN_R && Math.abs(c.y - q.y) < COIN_R))
  // Past the coin limit the group's own coins stay and only new ones are left out.
  let spare = room - want.filter(own).length
  const pts = want.filter((q) => own(q) || spare-- > 0)
  const cur = list.filter((c) => c.group === g)
  if (cur.length === pts.length && cur.every((c, k) => c.x === pts[k]!.x && c.y === pts[k]!.y)) return
  if (want.length > room) flash(coinLimitText())
  const before = list.slice(0, at).filter((c) => c.group !== g).length
  L.coins = [...others.slice(0, before), ...pts.map((q) => ({ x: q.x, y: q.y, group: g })), ...others.slice(before)]
  setSelectionSet(pts.map((_, k) => ({ type: 'entity', group: 'coins', i: before + k })))
}
const onPointerMove = (e: PointerEvent) => {
  // Where a paste lands: under the mouse while it is over the level (kept in client px, so a later pan or zoom still counts).
  hoverClient = e.pointerType === 'mouse' ? { clientX: e.clientX, clientY: e.clientY } : null
  // A ladder's warp dots answer the mouse with a pointing hand (the GUI sketch); elsewhere the canvas keeps its own cursor.
  if (e.pointerType === 'mouse' && canvasRef.value) canvasRef.value.style.cursor = warpDotAt(toWorld(e)) ? 'pointer' : ''
  if (fingers.has(e.pointerId)) {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch && fingers.size >= 2) {
      const now = pinchState()
      const el = canvasRef.value!
      const dpr = el.width / el.getBoundingClientRect().width
      // Zoom about the fingers' midpoint, then follow the midpoint's own travel.
      zoomAt(now.mx, now.my, zoom * (now.dist / pinch.dist))
      pan = { x: pan.x + (now.mx - pinch.mx) * dpr, y: pan.y + (now.my - pinch.my) * dpr }
      pinch = now
      return
    }
  }
  if (tool.value === 'camera-wall' && !drag) {
    const edge = edgeAt(toWorld(e))
    const cur = hoverEdge.value
    if (edge?.dir !== cur?.dir || edge?.col !== cur?.col || edge?.row !== cur?.row) hoverEdge.value = edge
    return
  }
  if (!drag) return
  if (drag.mode === 'pan') {
    const el = canvasRef.value!
    const dpr = el.width / el.getBoundingClientRect().width
    pan = { x: pan.x + (e.clientX - drag.x) * dpr, y: pan.y + (e.clientY - drag.y) * dpr }
    drag.x = e.clientX
    drag.y = e.clientY
    return
  }
  const p = toWorld(e)
  if (drag.mode === 'create' || drag.mode === 'marquee') { drag.now = p; return }
  if (drag.mode === 'coinResize') { resizeCoinGroupTo(drag, p); return }
  if (drag.mode === 'moveMany') {
    const dx = snapV(p.x - drag.start.x)
    const dy = snapV(p.y - drag.start.y)
    for (const t of drag.targets) moveTarget(t, drag.snapshot, dx, dy)
    return
  }
  if (drag.mode === 'move') {
    const dx = snapV(p.x - drag.start.x)
    const dy = snapV(p.y - drag.start.y)
    moveTarget(drag.target, drag.snapshot, dx, dy)
    return
  }
  if (drag.mode === 'resize') {
    if (POINT_GROUPS.includes(drag.target.group)) return
    const ent = entityOf(drag.target)! as PlatformDef
    if (drag.target.group === 'arrows') {
      // An arrow is sized from its centre: the green corner sets half its side.
      const ar = level.value.arrows![drag.target.i]!
      ar.size = Math.max(20, snapV(2 * Math.max(p.x - ar.x - resizeOffset(), p.y - ar.y - resizeOffset())))
      return
    }
    const shown = shownRect(drag.target)
    // A turned platform is sized in its own frame: the pointer is turned back first.
    const lp = localOf(p, drag.target)
    const nw = Math.max(10, snapV(lp.x - resizeOffset() - shown.x))
    const nh = Math.max(10, snapV(lp.y - resizeOffset() - shown.y))
    const m = motionOf(drag.target)
    const moving = m && m.kind !== 'static'
    if ((ent as HazardDef).kind === 'spikes' && isTurned(ent as HazardDef)) {
      // Turned spikes: the handle sits on the strip's far end, so it stretches along the strip's own direction.
      const r = (spikeAngle(ent as HazardDef) * Math.PI) / 180
      const cx = ent.x + ent.w / 2, cy = ent.y + ent.h / 2
      const len = Math.max(10, snapV(Math.abs(2 * ((p.x - resizeOffset() - cx) * Math.cos(r) + (p.y - resizeOffset() - cy) * Math.sin(r)))))
      ent.x = cx - len / 2
      ent.w = len
    } else if ((ent as HazardDef).kind === 'mine' || (ent as HazardDef).kind === 'fan') {
      const d = Math.max(nw, nh)
      if (!moving) { const cx = ent.x + ent.w / 2, cy = ent.y + ent.h / 2; ent.x = cx - d / 2; ent.y = cy - d / 2 }
      ent.w = ent.h = d
    } else if (turnOf(drag.target)) {
      // The corner opposite the knob stays where it is on screen: the centre moves as the box grows.
      const a = turnOf(drag.target)
      const c0 = { x: ent.x + ent.w / 2, y: ent.y + ent.h / 2 }
      const fixed = turnAbout({ x: ent.x, y: ent.y }, c0, a)
      ent.w = nw
      ent.h = nh
      const half = turnAbout({ x: -nw / 2, y: -nh / 2 }, { x: 0, y: 0 }, a)
      ent.x = fixed.x - half.x - nw / 2
      ent.y = fixed.y - half.y - nh / 2
    } else {
      ent.w = nw
      ent.h = (ent as HazardDef).kind === 'spikes' ? ent.h : nh
    }
    return
  }
  if (drag.mode === 'handle') {
    if (drag.key === 'turn') {
      // The arrow points at the pointer; 15° steps while snapping.
      const ar = level.value.arrows?.[drag.target.i]
      if (ar) {
        const deg = (Math.atan2(p.x - ar.x, -(p.y - ar.y)) * 180) / Math.PI
        ar.angle = wrapDeg(snap.value ? Math.round(deg / 15) * 15 : Math.round(deg))
      }
      return
    }
    if (drag.key === 'rotate') {
      // The platform turns to face the pointer (straight up = 0°); 15° steps while snapping. Spikes point at it.
      const sp = spikesOf(drag.target)
      if (sp) {
        const c = centerOf(shownRect(drag.target))
        const deg = (Math.atan2(p.x - c.x, -(p.y - c.y)) * 180) / Math.PI
        setSpikesAngle(sp, snap.value ? Math.round(deg / 15) * 15 : Math.round(deg))
        return
      }
      const pf = turnable(drag.target)
      if (pf) {
        const c = centerOf(shownRect(drag.target))
        const deg = (Math.atan2(p.x - c.x, -(p.y - c.y)) * 180) / Math.PI
        setAngle(pf, snap.value ? Math.round(deg / 15) * 15 : Math.round(deg))
      }
      return
    }
    const m = motionOf(drag.target)
    if (m) dragHandle(m, drag.key, p)
  }
}

const onPointerUp = (e?: PointerEvent) => {
  const wasPinch = pinch !== null
  if (e) fingers.delete(e.pointerId)
  if (fingers.size < 2) pinch = null
  // The fingers of a pinch placed nothing: the one still down must lift and press again to act.
  if (wasPinch) { drag = null; return }
  if (drag?.mode === 'create' && e?.type !== 'pointercancel') place(drag.tool, drag.start, drag.now)
  if (drag?.mode === 'marquee' && e?.type !== 'pointercancel') {
    const a = drag.start, b = drag.now
    // A press that hardly moved just clicked empty ground: nothing to add.
    if (Math.hypot(b.x - a.x, b.y - a.y) > cssPx(4)) {
      setSelectionSet([...drag.base, ...selectionBoxHits({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) })])
    }
  }
  drag = null
}

const onDoubleClick = (e: MouseEvent) => {
  const hit = hitTest(toWorld(e as PointerEvent))
  if (hit.coinResize !== undefined) return // the group's corner knob, not a coin
  // A coin of a group: open the group, so its coins can be picked (and removed) one by one; this one is picked.
  const g = coinGroupOf(hit.sel)
  if (tool.value === 'select' && g !== undefined && groupMembers(g).length > 1) {
    openGroup.value = g
    setSelectionSet([hit.sel])
    return
  }
  if (!hit.sel) fitView()
}

// ── Keys ──
const isTyping = (el: EventTarget | null) => {
  const tag = (el as HTMLElement | null)?.tagName
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA'
}
const onKeyDown = (e: KeyboardEvent) => {
  if (orderOpen.value) { if (e.key === 'Escape') closeOrder(); return }
  if (overwriteAsk.value || prefabAsk.value) return // its own card handles Esc
  if (ctxMenu.value && e.key === 'Escape') { ctxMenu.value = null; return }
  if (warpPick.value && e.key === 'Escape') { warpPick.value = null; return }
  if (dialog.value) { if (e.key === 'Escape') dialog.value = null; return }
  if (openMenu.value && e.key === 'Escape') { openMenu.value = null; return }
  if (isTyping(e.target)) return
  if (cutsceneId.value) return // the cutscene mode has its own keys
  if (mobileView.value && playKey(e, true)) return
  for (const id of visibleCommands.value) {
    const c = commands[id]!
    // Copy / Cut / Paste keys stay the browser's own: they arrive as copy / cut / paste events (onClipboard).
    if (c.nativeKeys || !c.keys?.some((k) => matches(k, e))) continue
    e.preventDefault()
    openMenu.value = null
    if (!c.enabled || c.enabled()) c.run()
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const picked = TOOLS.find((x) => matches(x.keys, e) && (!x.designer || designer.value))
  if (picked) { e.preventDefault(); tool.value = picked.id; return }
  // Arrows nudge the selection a pixel (Shift: 10).
  const dirs: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }
  const d = dirs[e.key.toLowerCase()]
  if (d && (selection.value || multi.value.length > 1)) {
    e.preventDefault()
    const k = e.shiftKey ? 10 : 1
    moveSelection(d[0] * k, d[1] * k)
  }
}

/** Moves the selection (and a mover's whole path) by dx, dy. */
const moveSelection = (dx: number, dy: number) => {
  for (const s of currentSet()) moveOne(s, dx, dy)
}
const moveOne = (s: Selection, dx: number, dy: number) => {
  if (s?.type === 'spawn') { level.value.spawn.x += dx; level.value.spawn.y += dy; return }
  if (s?.type !== 'entity') return
  const ent = entityOf(s)
  if (!ent) return
  ent.x += dx
  ent.y += dy
  const m = motionOf(s)
  if (m && m.kind !== 'static') translateMotion(m, dx, dy)
}
/** A copy of the selection, a little down and to the right. */
const duplicateSelection = () => {
  const made: Selection[] = []
  // Copied coins of a group form a new group of their own.
  const regroup = new Map<number, number>()
  let freeGroup = nextCoinGroup(level.value.coins)
  for (const s of currentSet()) {
    if (s?.type !== 'entity') continue
    const ent = entityOf(s)
    if (!ent || s.group === 'medallions') continue
    const copy = JSON.parse(JSON.stringify(ent)) as PlatformDef
    delete copy.finish
    const cg = (copy as unknown as CoinDef).group
    if (s.group === 'coins' && cg !== undefined) {
      if (!regroup.has(cg)) regroup.set(cg, freeGroup++)
      ;(copy as unknown as CoinDef).group = regroup.get(cg)
    }
    const list = listOf(s.group) as unknown[]
    list.push(copy)
    made.push({ type: 'entity', group: s.group, i: list.length - 1 })
  }
  // The copies become the selection, a little down and to the right.
  setSelectionSet(made)
  for (const s of made) moveOne(s, 20, 20)
}

// ── Commands: one list drives the menus, the shortcuts and their hints ──
interface Command { keys?: Keys[]; run: () => void; enabled?: () => boolean; checked?: () => boolean; designer?: boolean; /** Its keys only show; the browser's own copy / cut / paste events act on them. */ nativeKeys?: boolean }
const hasEntity = () => selection.value?.type === 'entity' || multi.value.length > 1
const zoomBy = (k: number) => { zoom = Math.min(8, Math.max(0.5, zoom * k)) }
const commands: Record<string, Command> = {
  new: { keys: [{ key: 'n', alt: true }], run: () => onNew() },
  open: { keys: [{ key: 'o', mod: true }], run: () => openDialog('open') },
  save: { keys: [{ key: 's', mod: true }], run: () => onSave() },
  importLevel: { keys: [{ key: 'i', mod: true }], run: () => fileInput.value?.click() },
  exportLevel: { keys: [{ key: 'e', mod: true }], run: () => onExportLevel() },
  back: { run: () => onBack() },
  undo: { keys: [{ key: 'z', mod: true }], run: () => undo(), enabled: () => undoStack.value.length > 0 },
  redo: { keys: [{ key: 'y', mod: true }, { key: 'z', mod: true, shift: true }], run: () => redo(), enabled: () => redoStack.value.length > 0 },
  duplicate: { keys: [{ key: 'd', mod: true }], run: () => duplicateSelection(), enabled: hasEntity },
  copy: { keys: [{ key: 'c', mod: true }], nativeKeys: true, run: () => copyToClipboard(false), enabled: hasEntity },
  cut: { keys: [{ key: 'x', mod: true }], nativeKeys: true, run: () => copyToClipboard(true), enabled: hasEntity },
  paste: { keys: [{ key: 'v', mod: true }], nativeKeys: true, run: () => void pasteFromClipboard() },
  savePrefab: { run: () => askPrefabName(), enabled: hasEntity },
  delete: { keys: [{ key: 'delete' }, { key: 'backspace' }], run: () => removeSelection(), enabled: hasEntity },
  deselect: { keys: [{ key: 'escape' }], run: () => { selection.value = null; multi.value = []; openGroup.value = null; tool.value = 'select' } },
  multiSelect: { run: () => { multiMode.value = !multiMode.value }, checked: () => multiMode.value },
  fit: { keys: [{ key: '0' }], run: () => fitView() },
  zoomIn: { keys: [{ key: '+' }, { key: '=' }], run: () => zoomBy(1.25) },
  zoomOut: { keys: [{ key: '-' }], run: () => zoomBy(0.8) },
  snap: { keys: [{ key: 'g' }], run: () => { snap.value = !snap.value }, checked: () => snap.value },
  animate: { keys: [{ key: 'a', shift: true }], run: () => { animate.value = !animate.value }, checked: () => animate.value },
  mobile: { keys: [{ key: 'm', shift: true }], run: () => toggleMobileView(), checked: () => mobileView.value },
  fullscreen: { keys: [{ key: 'f', shift: true }], run: () => setFullscreen(!fs.value, true), checked: () => fs.value },
  // Lantern build: draw the currents as folded paper strips with arrows instead of gust streaks (this browser only).
  paperWind: { run: () => setWindStyle(windStyle.value === 'paper' ? 'gusts' : 'paper'), checked: () => windStyle.value === 'paper' },
  test: { keys: [{ key: 'enter' }], run: () => onTest() },
  prevLevel: { keys: [{ key: 'arrowleft', shift: true }], run: () => stepCampaign(-1) },
  nextLevel: { keys: [{ key: 'arrowright', shift: true }], run: () => stepCampaign(1) },
  share: { keys: [{ key: 'l', mod: true, shift: true }], run: () => void onShare() },
  submit: { keys: [{ key: 'u', mod: true, shift: true }], run: () => void openSubmit() },
  shortcuts: { keys: [{ key: '?' }], run: () => openDialog('keys') },
  // The designer's campaign tools ("cmonc"): English only, like the tuning panel.
  campaignOverwrite: { run: () => onOverwrite(), enabled: () => overwriteSlot.value !== '', designer: true },
  campaignReplace: { run: () => onReplaceSlot(), designer: true },
  campaignRevert: { run: () => onRevert(), enabled: () => overwriteSlot.value !== '' && !!campaignOverrides.value[overwriteSlot.value], designer: true },
  history: { run: () => void openHistory(), enabled: () => historyKeyNow() !== '', designer: true },
  reorder: { run: () => openOrder(), designer: true },
  sync: { run: () => void onSync(), enabled: () => !!BUCKET_URL && !syncing.value, designer: true },
  password: { run: () => onPasswordPrompt(), enabled: () => !!BUCKET_URL, designer: true },
  exportLibrary: { run: () => onExportLibrary(), designer: true },
  importLibrary: { run: () => fileInput.value?.click(), designer: true }
}
const DESIGNER_LABELS: Record<string, () => string> = {
  campaignOverwrite: () => overwriteSlot.value === '' ? 'Overwrite campaign level' : `Overwrite campaign level ${slotNumber(overwriteSlot.value)}`,
  campaignReplace: () => 'Replace another campaign level…',
  campaignRevert: () => 'Revert to the original',
  reorder: () => 'Reorder campaign…',
  history: () => 'History…',
  sync: () => '⇅ Sync levels bucket',
  password: () => 'Editor password…',
  exportLibrary: () => 'Export library (all levels)',
  importLibrary: () => 'Import library file…'
}
const cmdLabel = (id: string) => DESIGNER_LABELS[id]?.() ?? t(`umbrellaEditor.cmd.${id}`)
const designer = computed(() => editorUnlocked.value)
// The designer's editor (the "cmonc" tools) is English whatever the browser or the saved game language is: only
// English speakers use it. The community editor follows the player's language as before. The game's own language
// is put back when the designer mode ends or the editor closes (nothing is saved: only the live locale moves).
let playerLocale: string | null = null
const restoreLocale = () => {
  if (playerLocale === null) return
  locale.value = playerLocale
  applyLocaleDirection(playerLocale)
  playerLocale = null
}
watch(designer, (on) => {
  if (!on) return restoreLocale()
  if (playerLocale === null) playerLocale = locale.value
  locale.value = 'en'
  applyLocaleDirection('en')
}, { immediate: true })
const menus = computed(() => [
  { id: 'file', items: ['new', 'open', 'save', '-', 'importLevel', 'exportLevel', '-', 'back'] },
  { id: 'edit', items: ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'duplicate', 'savePrefab', 'delete', '-', 'multiSelect', 'deselect'] },
  { id: 'view', items: ['fullscreen', 'fit', 'zoomIn', 'zoomOut', '-', 'snap', 'animate', 'mobile', ...(isLantern ? ['-', 'paperWind'] : [])] },
  { id: 'level', items: ['test', 'prevLevel', 'nextLevel', ...(designer.value ? ['history'] : []), '-', 'share', ...(communityEnabled ? ['submit'] : []), '-', '>prefabs', '>old'] },
  ...(designer.value ? [{ id: 'campaign', items: ['campaignOverwrite', 'campaignReplace', 'campaignRevert', 'reorder', '-', 'sync', 'password', '-', 'exportLibrary', 'importLibrary'] }] : []),
  { id: 'help', items: ['shortcuts'] }
])
/** Commands reachable now: the designer's only after "cmonc", Submit only where the community exists. */
const visibleCommands = computed(() => Object.keys(commands).filter((id) =>
  (!commands[id]!.designer || designer.value) && (id !== 'submit' || communityEnabled) && (id !== 'paperWind' || isLantern)))
const cmdKeys = (id: string) => (commands[id]?.keys?.[0] ? fmtKeys(commands[id]!.keys![0]!) : '')
const cmdEnabled = (id: string) => commands[id]?.enabled?.() ?? true
const runCmd = (id: string) => {
  openMenu.value = null
  if (cmdEnabled(id)) commands[id]?.run()
}
// ── Full-screen drawing: just the level, with big quick buttons for a finger ──
const fs = ref(false)
const propsOpen = ref(false)
/** True while the browser's own fullscreen is ours: leaving it by Esc then also leaves this mode. */
let apiFullscreen = false
const setFullscreen = (on: boolean, userGesture = false) => {
  fs.value = on
  propsOpen.value = false
  openMenu.value = null
  if (on && mobileView.value) toggleMobileView()
  try {
    if (on && userGesture && document.fullscreenEnabled && !document.fullscreenElement) {
      apiFullscreen = true
      document.documentElement.requestFullscreen().catch(() => { apiFullscreen = false })
    } else if (!on && document.fullscreenElement) {
      apiFullscreen = false
      void document.exitFullscreen()
    }
  } catch { apiFullscreen = false }
}
const onFullscreenChange = () => {
  if (!document.fullscreenElement && apiFullscreen) { apiFullscreen = false; fs.value = false; propsOpen.value = false }
}
/** Select mode in one tap; tapping it again lets go of the selection. */
const quickSelect = () => {
  if (tool.value !== 'select') tool.value = 'select'
  else selection.value = null
}
const fsTools = computed(() => visibleToolGroups.value.flatMap((g) => g.tools))
const fsHint = computed(() => status.value || problems.value[0] || toolHint.value)

const openMenu = ref<string | null>(null)
const toggleMenu = (id: string) => { openMenu.value = openMenu.value === id ? null : id; oldOpen.value = false; prefabsOpen.value = false }
/** Level → Old elements: the archived tools, in a submenu that unfolds in the list. */
const oldOpen = ref(false)
const archivedTools = computed(() => ARCHIVED_TOOLS.filter((x) => !x.designer || designer.value))
const pickArchived = (id: Tool) => {
  tool.value = id
  openMenu.value = null
  oldOpen.value = false
}
/** Once a menu is open, pointing at another opens that one (like a desktop menu bar). */
const hoverMenu = (id: string) => { if (openMenu.value) openMenu.value = id }
const onDocPointer = (e: PointerEvent) => {
  if (openMenu.value && !(e.target as HTMLElement | null)?.closest('.menus')) openMenu.value = null
  if (ctxMenu.value && !(e.target as HTMLElement | null)?.closest('.ctx-menu')) ctxMenu.value = null
}

// ── Prefabs: a selection saved under a name, pasted as one collection into any level ──
/** The multi-selection's right-click menu, at these client px. */
const ctxMenu = ref<{ x: number; y: number } | null>(null)
const runCtx = (id: string) => {
  ctxMenu.value = null
  runCmd(id)
}
/** Level → Prefabs: the saved prefabs, in a submenu that unfolds in the list. */
const prefabsOpen = ref(false)
const prefabName = ref('')
const prefabNameInput = ref<HTMLInputElement | null>(null)
/** The selection's elements as prefab references (the player start is never part of a prefab). */
const selectedEntities = (): Entity[] => currentSet().flatMap((s) => (s?.type === 'entity' ? [{ group: s.group, i: s.i }] : []))
const askPrefabName = () => {
  if (!selectedEntities().length) return
  let n = prefabs.value.length + 1
  while (prefabs.value.some((p) => p.name === t('umbrellaEditor.prefabs.defaultName', { n }))) n++
  prefabName.value = t('umbrellaEditor.prefabs.defaultName', { n })
  openDialog('prefab')
  window.setTimeout(() => prefabNameInput.value?.select(), 0)
}
const onSavePrefab = () => {
  const name = prefabName.value.trim()
  if (!name) return
  const p = makePrefab(name, level.value, selectedEntities())
  dialog.value = null
  if (!p) return
  const replaced = savePrefab(p)
  flash(t(replaced ? 'umbrellaEditor.prefabs.replaced' : 'umbrellaEditor.prefabs.saved', { name }))
}
/** The mouse over the level canvas (client px), or null when it is elsewhere (a menu, a panel) or a finger is used. */
let hoverClient: { clientX: number; clientY: number } | null = null
const onCanvasLeave = () => { hoverClient = null }
/** Where a paste goes: under the mouse when it is over the level, else the middle of the view. */
const pastePoint = (): Vec => (hoverClient && canvasRef.value ? toWorld(hoverClient as PointerEvent) : viewCenter())
/** The middle of what the canvas shows now, in world units. */
const viewCenter = (): Vec => {
  const el = canvasRef.value
  if (!el) return { x: level.value.world.w / 2, y: level.value.world.h / 2 }
  return { x: (el.width / 2 - view.ox) / view.s, y: (el.height / 2 - view.oy) / view.s }
}
/** Pastes elements into the middle of the view; they become the selection, ready to drag. */
const pasteElements = (p: Prefab, done: string) => {
  openMenu.value = null
  prefabsOpen.value = false
  tool.value = 'select'
  const res = pastePrefab(level.value, p, pastePoint(), (v) => snapV(v))
  setSelectionSet(res.made.map((m) => ({ type: 'entity', ...m })))
  flash(res.coinsSkipped ? coinLimitText() : res.medallionSkipped ? t('umbrellaEditor.prefabs.medallionSkipped') : done)
}
const pastePrefabNow = (p: Prefab) => pasteElements(p, t('umbrellaEditor.prefabs.pasted', { name: p.name }))

// ── Clipboard: the selection as text, pasted into any level (another tab or browser too) ──
/** The last copy made here: Edit → Paste falls back to it when the browser will not let the page read the clipboard. */
let lastCopy: string | null = null
/** The selection in clipboard form, or null when nothing (but the player start) is selected. */
const selectionText = (): string | null => {
  const p = makePrefab('clipboard', level.value, selectedEntities())
  return p && prefabToClipboard(p)
}
const copiedText = (n: number) => t('umbrellaEditor.clipboard.copied', { n, key: fmtKeys({ key: 'v', mod: true }) })
/** Edit → Copy / Cut (and the right-click menu): through the async clipboard API. */
const copyToClipboard = (cut: boolean) => {
  const text = selectionText()
  if (!text) return
  const n = selectedEntities().length
  lastCopy = text
  void navigator.clipboard?.writeText(text).catch(() => { /* kept in lastCopy: Paste here still works */ })
  if (cut) removeSelection()
  flash(copiedText(n))
}
const pasteText = (text: string | null | undefined): boolean => {
  const p = prefabFromClipboard(text)
  if (!p) return false
  pasteElements(p, t('umbrellaEditor.clipboard.pasted', { n: prefabSize(p) }))
  return true
}
/** Edit → Paste: reads the clipboard if the browser allows it, else the last copy made here. */
const pasteFromClipboard = async () => {
  let text: string | null = null
  try { text = (await navigator.clipboard?.readText()) ?? null } catch { /* denied or unsupported */ }
  if (pasteText(text) || pasteText(lastCopy)) return
  flash(t('umbrellaEditor.clipboard.nothing', { key: fmtKeys({ key: 'c', mod: true }) }))
}
/** The keyboard (and the browser's own Edit menu): copy / cut / paste events, which need no permission. */
const clipboardBusy = (e: ClipboardEvent) =>
  isTyping(e.target) || isTyping(document.activeElement) || !!dialog.value || orderOpen.value || !!cutsceneId.value || mobileView.value || !!prefabAsk.value || overwriteAsk.value
const onCopyOrCut = (e: ClipboardEvent) => {
  if (clipboardBusy(e) || !hasEntity()) return
  const text = selectionText()
  if (!text || !e.clipboardData) return
  e.preventDefault()
  e.clipboardData.setData('text/plain', text)
  lastCopy = text
  const n = selectedEntities().length
  if (e.type === 'cut') removeSelection()
  flash(copiedText(n))
}
const onPasteEvent = (e: ClipboardEvent) => {
  if (clipboardBusy(e)) return
  e.preventDefault()
  if (!pasteText(e.clipboardData?.getData('text/plain'))) flash(t('umbrellaEditor.clipboard.notElements'))
}
/** The prefab whose deletion is being asked about. */
const prefabAsk = ref<Prefab | null>(null)
const askDeletePrefab = (p: Prefab) => {
  openMenu.value = null
  prefabsOpen.value = false
  prefabAsk.value = p
}
const confirmDeletePrefab = () => {
  if (prefabAsk.value) deletePrefab(prefabAsk.value.id)
  prefabAsk.value = null
}

// ── Dialogs ──
const dialog = ref<null | 'open' | 'share' | 'submit' | 'keys' | 'history' | 'prefab'>(null)
const openTab = ref<'mine' | 'campaign'>('mine')
const openDialog = (d: 'open' | 'share' | 'submit' | 'keys' | 'history' | 'prefab') => { openMenu.value = null; dialog.value = d }

// ── Properties panel ──
const selected = computed(() => {
  void level.value
  const s = selection.value
  if (s?.type !== 'entity') return null
  const ent = entityOf(s)
  return ent ? { ...s, ent } : null
})
/** Things with a hitbox rectangle the designer can pull in or push out (`inset`). */
const INSET_GROUPS: Group[] = ['platforms', 'winds', 'hazards', 'buttons', 'timers', 'gates']
const selectedInset = computed(() => (selected.value && INSET_GROUPS.includes(selected.value.group) ? (selected.value.ent as unknown as { inset?: number }) : null))
/** Set the collision inset (px, negative allowed: a hitbox bigger than the drawing); 0 removes it. */
const setInset = (v: number) => {
  const e = selectedInset.value
  if (!e) return
  const k = Math.max(-200, Math.min(200, Math.round(Number.isFinite(v) ? v : 0)))
  if (k) e.inset = k
  else delete e.inset
}
const selectedPlatform = computed(() => (selected.value?.group === 'platforms' ? (selected.value.ent as PlatformDef) : null))
const selectedWind = computed(() => (selected.value?.group === 'winds' ? (selected.value.ent as WindDef) : null))
const selectedHazard = computed(() => (selected.value?.group === 'hazards' ? (selected.value.ent as HazardDef) : null))
/** Spikes: set the points' direction (degrees, clockwise from up); the older up/down setting gives way to it. */
const setSpikesAngle = (h: HazardDef, deg: number) => {
  if (!Number.isFinite(deg)) return
  h.angle = ((Math.round(deg) % 360) + 360) % 360
  delete h.facing
}
const setSpikeAngle = (deg: number) => {
  const h = selectedHazard.value
  if (h) setSpikesAngle(h, deg)
}
/** Spikes turn in 15° steps on the slider (the number box takes any angle). */
const SPIKE_STEP = 15
// ── Stomps: a deadly Walldorf's armour and how many stomps it takes ──
const setArmor = (h: HazardDef, v: string) => {
  if (v === 'spiked' || v === 'plated') h.armor = v as EnemyArmor
  else delete h.armor
}
const setStomps = (h: HazardDef, v: number) => {
  const n = stompsOf({ stomps: v })
  if (n > 1) h.stomps = n
  else delete h.stomps
}
const SPIKE_TURNS = [{ deg: 0, glyph: '↑', dir: 'up' }, { deg: 90, glyph: '→', dir: 'right' }, { deg: 180, glyph: '↓', dir: 'down' }, { deg: 270, glyph: '←', dir: 'left' }] as const
const selectedMover = computed(() => selectedPlatform.value ?? selectedHazard.value)

// ── Standalone arrows ──
const selectedArrow = computed(() => (selected.value?.group === 'arrows' ? (selected.value.ent as ArrowDef) : null))
/** Where the arrow points: degrees clockwise from up (180: down, like the hint board's own). */
const setArrowAngle = (deg: number) => {
  const a = selectedArrow.value
  if (a && Number.isFinite(deg)) a.angle = wrapDeg(Math.round(deg))
}

// ── Picture boards: the designer's image holders (their images live on the levels bucket, levelImages.ts) ──
// The designer's tools are English, like the rest of the campaign tools.
const PICTURE_HINT = 'Click to place an empty picture board (or drag a box), then drop an image file onto it — or onto the canvas to make a board from it. The image is saved on the server with the level.'
const PICTURE_PAD = 14
// ── Controls boards: the animated how-to-play lessons (lessonArt.ts); designer only, English like the picture board ──
const LESSON_HINT = 'Click to place a controls board (or drag a box), then pick its lesson: steering, the umbrella opening by itself when the player steps off, or the open / close control. Touch players see the finger and the button, keyboard players the keys in their own letters.'
const LESSON_NAMES: Record<LessonKind, string> = { move: 'Move (steering)', auto: 'Auto-open when stepping off', toggle: 'Open / close the umbrella' }
const lessonKind = ref<LessonKind>('move')
const selectedLesson = computed(() => (selected.value?.group === 'lessons' ? (selected.value.ent as LessonDef) : null))
const setLessonKind = (k: LessonKind) => {
  const l = selectedLesson.value
  if (!l) return
  l.kind = k
  lessonKind.value = k
}
// ── Sound effects: an uploaded .ogg replaces the built-in sound of a game event on this level (designer) ──
const SOUND_LABELS: Record<LevelSoundSlot, string> = {
  open: 'Umbrella opens', close: 'Umbrella closes', land: 'Landing', win: 'Reaching the finish', splat: 'Splat', hit: 'Hit by a hazard',
  out: 'Falling out of bounds', break: 'Umbrella breaks', button: 'Button pressed', checkpoint: 'Checkpoint', star: 'Collectible',
  medallion: 'Medallion', puff: 'Cloud melting', gate: 'Bonus Room entered'
}
const soundSlots = LEVEL_SOUND_SLOTS
const soundBusy = ref<LevelSoundSlot | null>(null)
const soundPicker = ref<HTMLInputElement | null>(null)
let soundPickSlot: LevelSoundSlot | null = null
const pickSound = (slot: LevelSoundSlot) => { soundPickSlot = slot; soundPicker.value?.click() }
const onSoundFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const slot = soundPickSlot
  if (!file || !slot || !designer.value || soundBusy.value) return
  soundBusy.value = slot
  try {
    const snd = await addSound(file)
    level.value.sounds = { ...(level.value.sounds ?? {}), [slot]: snd.id }
    flash(snd.uploaded ? 'Sound saved on the server' : 'Sound kept in this browser — it uploads on the next sync (needs the editor password)')
  } catch (err) {
    const why = (err as Error).message
    flash(why === 'type' ? 'Only .ogg sound files can be used' : why === 'size' ? 'That sound file is too big (250 kB at most)' : why === 'long' ? `That sound is too long (${SOUND_MAX_SECONDS} s at most)` : 'Could not read that sound file')
  } finally {
    soundBusy.value = null
  }
}
const removeSound = (slot: LevelSoundSlot) => {
  const next = { ...(level.value.sounds ?? {}) }
  delete next[slot]
  if (Object.keys(next).length) level.value.sounds = next
  else delete level.value.sounds
}
const previewSound = (slot: LevelSoundSlot) => {
  const buf = levelSoundBuffer(level.value.sounds?.[slot])
  if (buf) playLevelBuffer(buf, 0)
  else flash('Loading the sound… try again in a moment')
}
// ── Parallax layers (umbrella/parallax.ts): one repeating image per layer, uploaded to the levels bucket like a picture
//    board's (designer). Listed front to back: FG1, the level itself, BG1, BG2, BG3. ──
const LAYER_ROWS: (ParallaxSlot | 'player')[] = ['fg1', 'player', 'bg1', 'bg2', 'bg3']
/** The longest side a layer image is stored at, tried in turn until it fits the bucket's size limit. */
const LAYER_SIDES = [1920, 1440, 960]
const layerBusy = ref<ParallaxSlot | null>(null)
const layerPicker = ref<HTMLInputElement | null>(null)
let layerPickSlot: ParallaxSlot | null = null
const layerOf = (slot: ParallaxSlot): ParallaxLayer | undefined => level.value.layers?.[slot]
const editLayer = (slot: ParallaxSlot): ParallaxLayer => ((level.value.layers ??= {})[slot] ??= {})
const pickLayer = (slot: ParallaxSlot) => { layerPickSlot = slot; layerPicker.value?.click() }
const onLayerFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const slot = layerPickSlot
  if (!file || !slot || !designer.value || layerBusy.value) return
  layerBusy.value = slot
  try {
    let img: Awaited<ReturnType<typeof addImage>> | null = null
    for (const side of LAYER_SIDES) {
      try { img = await addImage(file, side); break } catch (err) { if ((err as Error).message !== 'size' || side === LAYER_SIDES[LAYER_SIDES.length - 1]) throw err }
    }
    editLayer(slot).image = img!.id
    flash(t(img!.uploaded ? 'umbrellaEditor.layers.saved' : 'umbrellaEditor.layers.kept'))
  } catch {
    flash(t('umbrellaEditor.layers.failed'))
  } finally {
    layerBusy.value = null
  }
}
const removeLayer = (slot: ParallaxSlot) => {
  const all = level.value.layers
  if (!all) return
  delete all[slot]
  if (!Object.keys(all).length) delete level.value.layers
}
/** Sets one setting of a layer; a blank or default value is not stored. */
const setLayer = <K extends keyof ParallaxLayer>(slot: ParallaxSlot, key: K, v: ParallaxLayer[K] | undefined) => {
  const l = editLayer(slot)
  if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) delete l[key]
  else l[key] = v
}
const layerNum = (v: string, lo: number, hi: number): number | undefined => {
  if (v.trim() === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : undefined
}
const selectedPicture = computed(() => (selected.value?.group === 'pictures' ? (selected.value.ent as PictureDef) : null))
const pictureBusy = ref(false)
const dropHot = ref(false)
const imagePicker = ref<HTMLInputElement | null>(null)
const imageFileOf = (dt: DataTransfer | null): File | null => [...(dt?.files ?? [])].find(looksLikeImage) ?? null
/** Puts a dropped image on picture `i`, or on a new board centred at `at`. */
const attachImage = async (file: File, to: { i: number } | { at: Vec }) => {
  if (!designer.value || pictureBusy.value) return
  pictureBusy.value = true
  try {
    const img = await addImage(file)
    const list = (level.value.pictures ??= [])
    let i: number
    if ('i' in to && list[to.i]) {
      i = to.i
      const p = list[i]!
      p.image = img.id
      // The same width, the height of the new image's shape.
      const pad = pictureInset(p)
      p.h = Math.max(20, Math.round(((p.w - pad * 2) * img.h) / img.w + pad * 2))
    } else {
      const at = 'at' in to ? to.at : { x: level.value.world.w / 2, y: level.value.world.h / 2 }
      const w = 240
      const h = Math.min(400, Math.round(((w - PICTURE_PAD * 2) * img.h) / img.w + PICTURE_PAD * 2))
      list.push({ x: snapV(at.x - w / 2), y: snapV(at.y - h / 2), w, h, image: img.id })
      i = list.length - 1
    }
    selection.value = { type: 'entity', group: 'pictures', i }
    flash(img.uploaded ? 'Image saved on the server' : 'Image kept in this browser — it uploads on the next sync (needs the editor password)')
  } catch (e) {
    const why = (e as Error).message
    flash(why === 'type' ? 'That file is not a picture' : why === 'size' ? 'That image is still too big after shrinking' : 'Could not read that image')
  } finally {
    pictureBusy.value = false
  }
}
const onCanvasDragOver = (e: DragEvent) => {
  if (designer.value && Array.from(e.dataTransfer?.types ?? []).includes('Files')) e.preventDefault()
}
const onCanvasDrop = (e: DragEvent) => {
  const file = imageFileOf(e.dataTransfer)
  if (!file || !designer.value) return
  const p = toWorld(e as unknown as PointerEvent)
  const hit = hitTest(p).sel
  void attachImage(file, hit?.type === 'entity' && hit.group === 'pictures' ? { i: hit.i } : { at: p })
}
const onZoneDrop = (e: DragEvent) => {
  dropHot.value = false
  const file = imageFileOf(e.dataTransfer)
  const s = selection.value
  if (file && s?.type === 'entity' && s.group === 'pictures') void attachImage(file, { i: s.i })
}
const onPictureFile = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const s = selection.value
  if (file && s?.type === 'entity' && s.group === 'pictures') void attachImage(file, { i: s.i })
}
/** Hang a board from two ropes (they sway in the wind) or let it stand; off is the default and is not stored. */
const setRopes = (on: boolean) => {
  const b = selectedPicture.value ?? selectedLesson.value
  if (!b) return
  if (on) b.ropes = true
  else delete b.ropes
}
const setPictureFrame = (on: boolean) => {
  const p = selectedPicture.value
  if (!p) return
  if (on) delete p.frame
  else p.frame = false
}
const fitPicture = () => {
  const p = selectedPicture.value
  const img = levelImage(p?.image)
  if (!p || !img || !img.width) return
  const pad = pictureInset(p)
  p.h = Math.max(20, Math.round(((p.w - pad * 2) * img.height) / img.width + pad * 2))
}
/** "No padding": the image fills the whole board (the board takes the image's shape at its width). Off: the default padding. */
const setNoPadding = (on: boolean) => {
  const p = selectedPicture.value
  if (!p) return
  if (on) p.pad = 0
  else delete p.pad
  fitPicture()
}
/** The padding size, kept inside what the board can hold; the board keeps the image's shape. */
const setPadding = (v: number) => {
  const p = selectedPicture.value
  if (!p || !Number.isFinite(v)) return
  p.pad = Math.max(1, Math.min(PICTURE_PAD_MAX, Math.round(v)))
  fitPicture()
}
const removePictureImage = () => {
  const p = selectedPicture.value
  if (p) delete p.image
}
/** The palette: the designer's tools only for the designer. */
const visibleToolGroups = computed(() => TOOL_GROUPS.map((g) => ({ ...g, tools: g.tools.filter((x) => !x.designer || designer.value) })))
const toolLabel = (id: Tool) => (id === 'picture' ? 'Picture board' : id === 'lesson' ? 'Controls board' : t(`umbrellaEditor.tool.${id}`))
const toolHint = computed(() => (tool.value === 'picture' ? PICTURE_HINT : tool.value === 'lesson' ? LESSON_HINT : t(`umbrellaEditor.toolHint.${tool.value}`)))
const selectedMotion = computed(() => selectedMover.value?.motion)
const motionKind = computed(() => selectedMotion.value?.kind ?? 'static')

const setMotionKind = (kind: Motion['kind']) => {
  const ent = selectedMover.value
  if (!ent || !selected.value) return
  const r = shownRect(selected.value)
  const c = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) }
  if (kind === 'static') {
    ent.x = r.x
    ent.y = r.y
    delete ent.motion
    return
  }
  const isEnemy = selected.value.group === 'hazards'
  const motions: Record<Exclude<Motion['kind'], 'static'>, Motion> = {
    line: { kind: 'line', a: c, b: { x: c.x + 240, y: c.y }, period: 4 },
    circle: { kind: 'circle', center: { x: c.x - 120, y: c.y }, radius: 120, period: 6 },
    swing: { kind: 'swing', pivot: { x: c.x, y: c.y - 220 }, radius: 220, amplitude: 0.8, period: 4 },
    lunge: { kind: 'lunge', a: c, b: { x: c.x - (isEnemy ? 320 : 200), y: c.y }, period: 3.2 },
    arrive: { kind: 'arrive', a: { x: c.x + 400, y: c.y }, b: c, delay: 1.5, duration: 2 },
    follow: { kind: 'follow', speed: 90 }
  }
  ent.motion = motions[kind]
}
/** `deg`: an angle in degrees, also typed into a number box; unset reads as `def` (0). */
const MOTION_FIELDS: Record<string, { key: string; label: string; min: number; max: number; step: number; def?: number; triggerOnly?: boolean; zone?: 'rect' | 'circle'; i18n?: string; deg?: boolean; cycleOnly?: boolean }[]> = {
  // `phase` on every repeating motion: where in its cycle it starts (so where it spawns).
  line: [{ key: 'period', label: 'Period (s)', min: 0.3, max: 20, step: 0.1 }, { key: 'phase', label: 'Start (°)', min: 0, max: 355, step: 5, def: 0, deg: true }],
  circle: [
    { key: 'period', label: 'Period (s)', min: 0.3, max: 20, step: 0.1 },
    { key: 'radius', label: 'Radius', min: 0, max: 800, step: 5 },
    { key: 'phase', label: 'Start (°)', min: 0, max: 355, step: 5, def: 0, deg: true }
  ],
  swing: [
    { key: 'period', label: 'Period (s)', min: 0.3, max: 20, step: 0.1 },
    { key: 'amplitude', label: 'Swing (rad)', min: 0, max: 3, step: 0.05 },
    { key: 'radius', label: 'Rope length', min: 0, max: 900, step: 5 },
    { key: 'angle', label: 'Arc angle (°)', min: -180, max: 180, step: 5, def: 0, deg: true },
    { key: 'phase', label: 'Start (°)', min: 0, max: 355, step: 5, def: 0, deg: true }
  ],
  lunge: [
    { key: 'period', label: 'Period (s)', min: 0.3, max: 10, step: 0.05 },
    { key: 'speed', label: 'Lunge speed ×', min: 0.25, max: 4, step: 0.05, def: 1 },
    { key: 'phase', label: 'Start (°)', min: 0, max: 355, step: 5, def: 0, deg: true, cycleOnly: true },
    { key: 'reach', label: 'Zone length', min: 40, max: 1200, step: 10, def: DEFAULT_TRIGGER_REACH, triggerOnly: true, zone: 'rect' },
    { key: 'zoneWidth', label: 'Zone width', min: 40, max: 1200, step: 10, def: 160, triggerOnly: true, zone: 'rect' },
    { key: 'radius', label: 'Trigger radius', min: 40, max: 1200, step: 10, def: DEFAULT_TRIGGER_RADIUS, triggerOnly: true, zone: 'circle' }
  ],
  arrive: [{ key: 'delay', label: 'Delay (s)', min: 0, max: 10, step: 0.1 }, { key: 'duration', label: 'Glide (s)', min: 0.1, max: 10, step: 0.1 }],
  follow: [{ key: 'speed', i18n: 'followSpeed', label: 'Speed', min: 10, max: 800, step: 5 }]
}
const motionFields = computed(() => (MOTION_FIELDS[motionKind.value] ?? []).filter((f) => {
  // A triggered lunge waits at rest for the player: it has no cycle to start part-way through.
  if (f.cycleOnly) return !(selectedMotion.value?.kind === 'lunge' && selectedMotion.value.trigger)
  if (!f.triggerOnly) return true
  const m = selectedMotion.value
  if (m?.kind !== 'lunge' || !m.trigger) return false
  return f.zone === 'rect' ? m.reach !== undefined : m.reach === undefined
}))
// Older levels carry a circular trigger; one click turns it into the Thwomp rectangle.
const triggerIsCircle = computed(() => selectedMotion.value?.kind === 'lunge' && !!selectedMotion.value.trigger && selectedMotion.value.reach === undefined)
const makeZoneRect = () => {
  const m = selectedMotion.value
  if (m?.kind !== 'lunge') return
  delete m.radius
  m.reach = DEFAULT_TRIGGER_REACH
  const ent = selectedMover.value
  if (ent) m.zoneWidth = ent.h + TRIGGER_MARGIN * 2
}
const fieldValue = (key: string, def?: number) => (selectedMotion.value as Record<string, number> | undefined)?.[key] ?? def
// Following the player is for enemies; platforms keep the timed motions.
const motionKinds = computed(() => MOTION_KINDS.filter((k) => k !== 'follow' || selected.value?.group === 'hazards'))
type FollowMode = 'both' | 'x' | 'y' | 'path'
const FOLLOW_MODES: FollowMode[] = ['both', 'x', 'y', 'path']
const followMode = computed<FollowMode>(() => {
  const m = selectedMotion.value
  if (m?.kind !== 'follow') return 'both'
  return m.a && m.b ? 'path' : m.axis ?? 'both'
})
/** Free, one axis, or a path (two handles) the follower slides along to block Pweeg. */
const setFollowMode = (mode: FollowMode) => {
  const m = selectedMotion.value
  if (m?.kind !== 'follow' || !selected.value) return
  delete m.a
  delete m.b
  delete m.axis
  if (mode === 'x' || mode === 'y') m.axis = mode
  else if (mode === 'path') {
    const r = shownRect(selected.value)
    const c = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) }
    m.a = { x: c.x, y: c.y - 200 }
    m.b = { x: c.x, y: c.y + 200 }
  }
}
const setLevelFlag = (key: 'fixedScreen' | 'verticalCamera' | 'screenTransitions', on: boolean) => {
  if (on) level.value[key] = true
  else delete level.value[key]
  if (key === 'screenTransitions' && on) { delete level.value.fixedScreen; delete level.value.verticalCamera }
}
/** Auto Open (on unless the level turns it off): stepping off a ledge opens the umbrella by itself. */
const setAutoOpen = (on: boolean) => {
  if (on) delete level.value.noAutoOpen
  else level.value.noAutoOpen = true
}
const setSpawnOpen = (on: boolean) => {
  if (on) level.value.spawnOpen = true
  else delete level.value.spawnOpen
}
const setTrigger = (on: boolean) => {
  const m = selectedMotion.value
  if (m?.kind !== 'lunge') return
  if (on) { m.trigger = true; if (m.radius === undefined) m.reach ??= DEFAULT_TRIGGER_REACH }
  else { delete m.trigger; delete m.radius; delete m.reach; delete m.zoneWidth }
}
const setMotionField = (key: string, v: number) => {
  const m = selectedMotion.value as Record<string, unknown> | undefined
  if (m && Number.isFinite(v)) m[key] = v
}
/** An angle field: a typed value outside the slider wraps round; 0 (the default) is left out of the level. */
const setMotionDeg = (f: { key: string; min: number; max: number }, v: number) => {
  const m = selectedMotion.value as Record<string, unknown> | undefined
  if (!m || !Number.isFinite(v)) return
  const deg = v < f.min || v > f.max ? wrapDeg(v, f.min) : v
  if (deg) m[f.key] = deg
  else delete m[f.key]
}
const fieldLabel = (f: { key: string; label: string; i18n?: string }) => {
  const k = `umbrellaEditor.motionField.${f.i18n ?? f.key}`
  return te(k) ? t(k) : f.label
}
const setRect = (key: 'x' | 'y' | 'w' | 'h', v: number) => {
  const ent = selected.value?.ent
  if (!ent || !Number.isFinite(v)) return
  ;(ent as unknown as Record<string, number>)[key] = key === 'w' || key === 'h' ? Math.max(1, v) : v
}
const presetIndex = computed(() => WORLD_PRESETS.findIndex((p) =>
  p.w === level.value.world.w && p.h === level.value.world.h &&
  (p.view?.w ?? 0) === (level.value.view?.w ?? 0) && (p.view?.h ?? 0) === (level.value.view?.h ?? 0)))
const setWorldPreset = (i: number) => {
  const p = WORLD_PRESETS[i]
  if (!p) return
  // A taller (or shorter) world gains (or loses) its height at the top: the layout stays where it was.
  setWorldHeightFromTop(level.value, p.h, p.view?.h ?? level.value.view?.h ?? SCREEN.h)
  level.value.world = { w: p.w, h: p.h }
  if (p.view) level.value.view = { ...p.view }
  else delete level.value.view
  fitView()
}
const setWorldSize = (key: 'w' | 'h', v: number) => {
  if (!Number.isFinite(v) || v < 100) return
  if (key === 'h') setWorldHeightFromTop(level.value, v, screenSize.value.h)
  else level.value.world.w = Math.round(v)
}
/** How many screens a world is across and down, for any number: a screen is the level's own view size (1280 × 720 unless set). */
const MAX_SCREENS = 50
const screenSize = computed(() => level.value.view ?? SCREEN)
const screensX = computed(() => Math.max(1, Math.round(level.value.world.w / screenSize.value.w)))
const screensY = computed(() => Math.max(1, Math.round(level.value.world.h / screenSize.value.h)))
const setScreens = (axis: 'x' | 'y', v: number) => {
  if (!Number.isFinite(v)) return
  const n = Math.max(1, Math.min(MAX_SCREENS, Math.floor(v)))
  const s = screenSize.value
  if (axis === 'x') level.value.world.w = n * s.w
  // Rows come and go at the top: everything moves down (or up) one screen per row, so the layout stays where it was.
  else setWorldHeightFromTop(level.value, n * s.h, s.h)
  // More than one screen scrolls with the player.
  if (!level.value.view && (screensX.value > 1 || screensY.value > 1)) level.value.view = { ...SCREEN }
  fitView()
}
const scrolls = computed(() => !!level.value.view)
/** The level's time limit in seconds; 0 (or less) removes it. */
const setTimeLimit = (v: number) => {
  const limit = parseTimeLimit(v)
  if (limit) level.value.timeLimit = limit
  else {
    delete level.value.timeLimit
    delete level.value.timeLimitJamOnly
  }
}
/** The time limit only in the game-jam build (itch.io): everywhere else the level is untimed. */
const setTimeLimitJamOnly = (on: boolean) => {
  if (on) level.value.timeLimitJamOnly = true
  else delete level.value.timeLimitJamOnly
}
/** Life points per attempt; 1 (the default) is not stored. */
const setLives = (v: number) => {
  const lives = parseLives(v)
  if (lives) level.value.lives = lives
  else delete level.value.lives
}
const setScrolls = (on: boolean) => {
  if (on) level.value.view = { ...SCREEN }
  else delete level.value.view
}
const setFinish = (on: boolean) => {
  const p = selectedPlatform.value
  if (!p) return
  if (on) { level.value.platforms.forEach((x) => { delete x.finish }); p.finish = true }
  else delete p.finish
}
/** A Walldorf's touch. Solid keeps the older `harmless` field, so levels that use it read the same. */
const setContact = (h: HazardDef, c: WalldorfContact) => {
  delete h.harmless
  delete h.contact
  if (c === 'solid') h.harmless = true
  else if (c === 'bounce') h.contact = 'bounce'
  if (c !== 'bounce') delete h.bounce
}
/** Turn a platform to `deg` (-180..180, clockwise); 0 removes the field. */
const setAngle = (pf: { angle?: number }, deg: number) => {
  const d = Math.round(wrapDeg(Number.isFinite(deg) ? deg : 0, -180) * 10) / 10
  if (Math.abs(d) < 0.05 || Math.abs(Math.abs(d) - 360) < 0.05) delete pf.angle
  else {
    pf.angle = d
    // A turned platform collides by its slanted faces: it can no longer be one-way or drop-through.
    delete (pf as PlatformDef).oneWay
    delete (pf as PlatformDef).dropThrough
  }
}
const setFlag = (ent: object, key: 'super' | 'harmless' | 'closing' | 'visible' | 'onCollision' | 'onRelease' | 'whenOff' | 'switchMotion' | 'once' | 'cloud' | 'outline' | 'vanish' | 'camouflage' | 'oneWay' | 'dropThrough' | 'instant' | 'arriveOpen' | 'cut' | 'slippery' | 'lock', on: boolean) => {
  const o = ent as Record<string, unknown>
  if (on) o[key] = true
  else delete o[key]
}

// ── Switches: platforms and currents on a button channel ──
const setChannel = (ent: PlatformDef | WindDef, v: string) => {
  if (v === '') { delete ent.channel; delete (ent as PlatformDef).closing; delete (ent as PlatformDef).door; delete (ent as PlatformDef).whenOff; delete (ent as PlatformDef).switchMotion; delete (ent as WindDef).switched; return }
  ent.channel = Number(v)
  if ('dir' in ent) ent.switched ??= { speed: 0 }
}
const setSwitchedDir = (w: WindDef, v: string) => {
  w.switched ??= {}
  if (v === '') delete w.switched.dir
  else w.switched.dir = v as WindDir
}
/** Periodic gusts on a current: on starts it with the default cycle, off takes it away. */
const setGust = (w: WindDef, on: boolean) => {
  if (on) w.gust = { ...GUST_DEFAULT }
  else delete w.gust
}
/** One of a gust's times (s), kept in range; a blank start delay is not stored. */
const setGustTime = (w: WindDef, key: 'blow' | 'calm' | 'delay', v: string) => {
  if (!w.gust) return
  const n = Number(v)
  if (key === 'delay') {
    if (!v.trim() || !Number.isFinite(n) || n <= 0) delete w.gust.delay
    else w.gust.delay = Math.min(GUST_MAX_DELAY, n)
    return
  }
  if (!Number.isFinite(n)) return
  w.gust[key] = key === 'blow' ? Math.max(0.1, Math.min(GUST_MAX_BLOW, n)) : Math.max(0, Math.min(GUST_MAX_CALM, n))
}
const setSwitchedSpeed = (w: WindDef, v: string) => {
  w.switched ??= {}
  const n = Number(v)
  if (v === '' || !Number.isFinite(n)) delete w.switched.speed
  else w.switched.speed = Math.max(0, n)
}
const setButtonMode = (b: ButtonDef, timed: boolean) => {
  if (timed) b.duration ??= 5
  else delete b.duration
}
const selectedTimer = computed(() => (selected.value?.group === 'timers' ? (selected.value.ent as TimerDef) : null))
/** The button channels a timer can be started by (not the one it sends on itself). */
const timerTriggerChannels = computed(() => Array.from({ length: CHANNELS }, (_, i) => i + 1).filter((c) => c !== selectedTimer.value?.channel))
const setTimerTrigger = (m: TimerDef, v: string) => {
  if (v === '') delete m.trigger
  else m.trigger = Number(v)
}
/** A countdown door: it shuts by lowering, so it neither moves nor is a cloud / finish / vanishing one. */
const setClosing = (p: PlatformDef, on: boolean) => {
  setFlag(p, 'closing', on)
  if (on) { delete p.motion; delete p.switchMotion; delete p.whenOff; delete p.angle }
  rebuildWorld()
}
const selectedButton = computed(() => (selected.value?.group === 'buttons' ? (selected.value.ent as ButtonDef) : null))
// ── Timed Door cutscene (umbrella/doorCutscene.ts): a timed button's or a timer's own times ──
/** Does this trigger open a countdown door (a door on its channel)? Only then does it play a cutscene. */
const opensDoor = (channel: number): boolean => level.value.platforms.some((p) => p.closing && p.channel === channel)
const setCutsceneOn = (owner: ButtonDef | TimerDef, on: boolean) => {
  const c = { ...(owner.cutscene ?? {}) }
  if (on) delete c.off
  else c.off = true
  if (Object.keys(c).length) owner.cutscene = c
  else delete owner.cutscene
}
/** One of the cutscene's times (s); empty sets it back to the default. */
const setCutsceneTime = (owner: ButtonDef | TimerDef, key: 'pan' | 'hold' | 'open', v: string) => {
  const c = { ...(owner.cutscene ?? {}) }
  const n = Number(v)
  if (v === '' || !Number.isFinite(n) || n < 0) delete c[key]
  else c[key] = Math.min(DOOR_CUTSCENE_MAX, Math.round(n * 100) / 100)
  if (Object.keys(c).length) owner.cutscene = c
  else delete owner.cutscene
}
const cutsceneOwner = computed((): ButtonDef | TimerDef | null => {
  const b = selectedButton.value
  if (b) return b.duration && opensDoor(b.channel) ? b : null
  const m = selectedTimer.value
  return m && opensDoor(m.channel) ? m : null
})

// ── Camera walls (umbrella/cameraWalls.ts): the camera-wall tool lights the room edge under the pointer; a click toggles it ──
type Edge = { dir: 'v' | 'h'; col: number; row: number }
const CAMERA_SIDE_GLYPH = { left: '◧', top: '⬒', right: '◨', bottom: '⬓' } as const
const hoverEdge = ref<Edge | null>(null)
watch(tool, (tl) => { if (tl !== 'camera-wall') hoverEdge.value = null })
/** The inner room edge nearest the pointer, within a grab's reach, or null. */
const edgeAt = (p: Vec): Edge | null => {
  const g = roomGrid(level.value)
  if (!g) return null
  const reach = grabRadius()
  const col = Math.round(p.x / g.vw)
  const row = Math.round(p.y / g.vh)
  const dx = Math.abs(p.x - col * g.vw)
  const dy = Math.abs(p.y - row * g.vh)
  const inX = p.x >= 0 && p.x <= level.value.world.w
  const inY = p.y >= 0 && p.y <= level.value.world.h
  const v = col > 0 && col < g.cols && dx <= reach && inY ? { dir: 'v' as const, col, row: Math.min(g.rows - 1, Math.max(0, Math.floor(p.y / g.vh))), d: dx } : null
  const h = row > 0 && row < g.rows && dy <= reach && inX ? { dir: 'h' as const, col: Math.min(g.cols - 1, Math.max(0, Math.floor(p.x / g.vw))), row, d: dy } : null
  const best = v && h ? (v.d <= h.d ? v : h) : v ?? h
  return best ? { dir: best.dir, col: best.col, row: best.row } : null
}
/** An edge's line in world units. */
const edgeLine = (e: Edge, g: RoomGrid): [Vec, Vec] =>
  e.dir === 'v'
    ? [{ x: e.col * g.vw, y: e.row * g.vh }, { x: e.col * g.vw, y: Math.min(level.value.world.h, (e.row + 1) * g.vh) }]
    : [{ x: e.col * g.vw, y: e.row * g.vh }, { x: Math.min(level.value.world.w, (e.col + 1) * g.vw), y: e.row * g.vh }]
/** The rooms of the grid with their four edges, for the inspector's table (outer edges: null, the world stops the camera there). */
const cameraRooms = computed(() => {
  void level.value.cameraWalls?.length
  const g = roomGrid(level.value)
  if (!g) return []
  const out: { col: number; row: number; sides: { key: 'left' | 'top' | 'right' | 'bottom'; edge: Edge | null; on: boolean }[] }[] = []
  for (let row = 0; row < g.rows; row++) {
    for (let col = 0; col < g.cols; col++) {
      const edges: [('left' | 'top' | 'right' | 'bottom'), Edge | null][] = [
        ['left', col > 0 ? { dir: 'v', col, row } : null],
        ['top', row > 0 ? { dir: 'h', col, row } : null],
        ['right', col + 1 < g.cols ? { dir: 'v', col: col + 1, row } : null],
        ['bottom', row + 1 < g.rows ? { dir: 'h', col, row: row + 1 } : null]
      ]
      out.push({ col, row, sides: edges.map(([key, edge]) => ({ key, edge, on: !!edge && hasWall(level.value.cameraWalls, edge.dir, edge.col, edge.row) })) })
    }
  }
  return out
})
const toggleRoomSide = (e: Edge | null) => { if (e) toggleWall(level.value, e.dir, e.col, e.row) }
const clearCameraWalls = () => { delete level.value.cameraWalls }
// A wall that no longer sits on an inner room edge (the world or the screen size changed) is dropped.
watch(() => [level.value.world.w, level.value.world.h, level.value.view?.w, level.value.view?.h], () => pruneWalls(level.value))
/** The look of the next collectible placed; picking a look for a selected one also makes it the default. */
const collectShape = ref<CollectShape>(DEFAULT_COLLECT_SHAPE)
const selectedStar = computed(() => (selected.value?.group === 'stars' ? (selected.value.ent as StarDef) : null))
const setShape = (st: StarDef, shape: CollectShape) => {
  st.shape = shape
  collectShape.value = shape
}
/** The colour of the next medallion placed; picking one for the placed medallion also makes it the default. */
const medallionColor = ref<MedallionColor>('red')
const selectedMedallion = computed(() => (selected.value?.group === 'medallions' ? (selected.value.ent as MedallionDef) : null))
const setMedallionColor = (m: MedallionDef, color: MedallionColor) => {
  m.color = color
  medallionColor.value = color
}
/** A removable cloud blocks nothing (it may be turned); it is never one-way or drop-through. */
const setVanish = (p: PlatformDef, on: boolean) => {
  setFlag(p, 'vanish', on)
  if (on) { delete p.oneWay; delete p.dropThrough }
  else { delete p.camouflage; delete p.returnAfter }
  rebuildWorld()
}
/** Seconds after the player has left a removable cloud when it comes back; empty / 0: never. */
const setReturnAfter = (p: PlatformDef, v: string) => {
  const n = Number(v)
  if (v === '' || !Number.isFinite(n) || n <= 0) delete p.returnAfter
  else p.returnAfter = Math.min(600, Math.round(n * 10) / 10)
  rebuildWorld()
}
/** One-way / drop-through ledges: plain upright platforms (no finish, door, turn or removable cloud). */
const canLedge = (p: PlatformDef): boolean => !p.finish && !p.vanish && !p.door && !p.closing && !p.angle
const setLedge = (p: PlatformDef, key: 'oneWay' | 'dropThrough', on: boolean) => {
  setFlag(p, key, on)
  rebuildWorld()
}
const selectedGate = computed(() => (selected.value?.group === 'gates' ? (selected.value.ent as GateDef) : null))
const selectedCheckpoint = computed(() => (selected.value?.group === 'checkpoints' ? (selected.value.ent as CheckpointDef) : null))
const selectedKey = computed(() => (selected.value?.group === 'keys' ? (selected.value.ent as KeyDef) : null))
const selectedChest = computed(() => (selected.value?.group === 'chests' ? (selected.value.ent as ChestDef) : null))
const setKeyAngle = (k: KeyDef, v: number) => {
  if (v) k.angle = v as KeyAngle
  else delete k.angle
}
/** A chest's gold or bonus: blank (or the default) keeps the default. */
const setChestAmount = (c: ChestDef, key: 'gold' | 'bonus', v: string) => {
  const n = Math.round(Number(v))
  const def = key === 'gold' ? CHEST_GOLD : CHEST_BONUS
  if (v.trim() === '' || !Number.isFinite(n) || n === def) delete c[key]
  else c[key] = Math.max(0, Math.min(CHEST_MAX, n))
}
const rectKeys = computed(() => (selected.value && (POINT_GROUPS.includes(selected.value.group) || selected.value.group === 'arrows') ? (['x', 'y'] as const) : (['x', 'y', 'w', 'h'] as const)))
const selectedKind = computed(() => {
  const s = selected.value
  if (!s) return ''
  if (s.group === 'hazards') return (s.ent as HazardDef).kind
  if (s.group === 'winds') return (s.ent as WindDef).super ? 'super' : 'wind'
  if (s.group === 'platforms') return (s.ent as PlatformDef).finish ? 'finish' : (s.ent as PlatformDef).door ? 'door' : (s.ent as PlatformDef).lock ? 'lockedDoor' : (s.ent as PlatformDef).cloud ? 'cloud' : 'platform'
  if (s.group === 'keys') return 'key'
  if (s.group === 'chests') return 'chest'
  return s.group === 'buttons' ? 'button' : s.group === 'timers' ? 'timer' : s.group === 'gates' ? 'gate' : s.group === 'signs' ? ((s.ent as SignDef).kind === 'float' ? 'sign-float' : 'sign') : s.group === 'arrows' ? 'arrow' : s.group === 'pictures' ? 'picture' : s.group === 'lessons' ? 'lesson' : s.group === 'deathZones' ? 'deathZone' : s.group === 'ladders' ? 'ladder' : s.group === 'stars' ? 'star' : s.group === 'coins' ? 'coin' : s.group === 'medallions' ? 'medallion' : 'checkpoint'
})
/** The campaign levels a gate can lead to, for its dropdown. */
/** The other gates of this level a selected gate can lead out of. */
const gateLinkOptions = computed(() => (level.value.gates ?? []).map((g, i) => ({ g, i })).filter((o) => o.g !== selectedGate.value))
/** The "Leads to" choice: `g<N>` = gate N of this level, `l<id>` = a campaign level. */
const setGateTarget = (v: string) => {
  const g = selectedGate.value
  if (!g) return
  if (v.startsWith('g')) g.link = Number(v.slice(1))
  else { delete g.link; g.to = Number(v.slice(1)) }
}
/** A room trigger needs a second player start, where he arrives: ticking one on a gate nothing leads to makes that arrival gate beside it (drag it to the spot). */
const setInstant = (g: GateDef, on: boolean) => {
  setFlag(g, 'instant', on)
  if (!on) { delete g.arriveOpen; delete g.channel; delete g.cut; delete g.visible; return }
  const list = (level.value.gates ??= [])
  if (g.link !== undefined || list.some((o) => o.link === list.indexOf(g))) return
  list.push({ x: Math.min(g.x + g.w + 60, level.value.world.w - g.w), y: g.y, w: g.w, h: g.h, to: g.to, instant: true })
  g.link = list.length - 1
}
/** A Player Warp fired by a button channel ('' : by touching its box). */
const setWarpChannel = (g: GateDef, v: string) => {
  const n = Number(v)
  if (v === '' || !Number.isFinite(n)) delete g.channel
  else g.channel = n
}
const gateTargets = computed(() => { void campaignOrder.value; return LEVELS.map((l, i) => ({ id: l.id, label: t('umbrella.level', { n: i + 1 }) })) })

// ── Checks shown under the canvas, so a broken level is visible before testing ──
const problems = computed(() => {
  const L = level.value
  const out: string[] = []
  if (!L.platforms.some((p) => p.finish)) out.push(t('umbrellaEditor.problem.noFinish'))
  const sp = L.spawn
  if (sp.x < 0 || sp.y < 0 || sp.x > L.world.w || sp.y > L.world.h) out.push(t('umbrellaEditor.problem.spawnOutside'))
  const outside = countOutside(L) - (sp.x < 0 || sp.y < 0 || sp.x > L.world.w || sp.y > L.world.h ? 1 : 0)
  if (outside > 0) out.push(t('umbrellaEditor.problem.elementsOutside', { n: outside }))
  if (L.view && L.view.w >= L.world.w && L.view.h >= L.world.h) out.push(t('umbrellaEditor.problem.noScroll'))
  const used = new Set([...(L.buttons ?? []), ...(L.timers ?? [])].map((b) => b.channel))
  const switched = [...L.platforms, ...L.winds].some((x) => x.channel !== undefined && !used.has(x.channel))
  if (switched) out.push(t('umbrellaEditor.problem.noButton'))
  const gates = L.gates ?? []
  if (gates.some((g, i) => g.instant && g.link === undefined && !gates.some((o) => o.link === i))) out.push(t('umbrellaEditor.problem.roomTriggerNoArrival'))
  if (gates.some((g) => g.instant) && !L.screenTransitions && !L.cameraWalls?.length && L.view && (L.view.w < L.world.w || L.view.h < L.world.h)) out.push(t('umbrellaEditor.problem.roomTriggerNoRooms'))
  return out
})

// ── Library / campaign / files ──
const libraryNames = computed(() => Object.keys(customLevels.value).sort())
const campaignOptions = computed(() => {
  void campaignOrder.value // LEVELS is rebuilt in place when the order changes
  const names = new Map(campaignEntries().map((e) => [e.id, e.name ?? (e.custom && `★ ${e.custom}`)]))
  return LEVELS.map((l, i) => ({ id: l.id, label: `${t('umbrella.level', { n: i + 1 })}${names.get(l.id) ? ` · ${names.get(l.id)}` : ''}${designer.value && campaignOverrides.value[l.id] ? ' (edited)' : ''}` }))
})
const slotNumber = (id: number) => LEVELS.findIndex((l) => l.id === id) + 1

// ── Reorder dialog: the campaign as chapters of levels in one list (a chapter is a header row; a level
//    dragged past one moves into that chapter), saved levels to drag in, and the game-jam chapter ──
type OrderRow = { kind: 'chapter'; id: string; name: string; subtitle: string } | { kind: 'level'; e: OrderEntry }
const orderOpen = ref(false)
const orderRows = ref<OrderRow[]>([])
/** The draft's levels in play order. */
const orderDraft = computed(() => orderRows.value.flatMap((r) => (r.kind === 'level' ? [r.e] : [])))
/** The chapter a new player starts with, and the jam chapter (itch.io build only). */
const startDraft = ref('')
const jamDraft = ref<OrderEntry[]>([])
const jamNameDraft = ref('')
const jamSubtitleDraft = ref('')
/** What is being dragged: a row of the list (its index) or a saved level (its name). */
const dragging = ref<{ row: number } | { lib: string } | null>(null)
const dropAt = ref<number | null>(null)
const jamDropOver = ref(false)
/** The authored levels' ids in authored order, for "Original level N" and Reset. */
const AUTHORED_IDS = AUTHORED_LEVEL_IDS
/** Where the slot comes from: an authored level's original number, or the saved level added. */
const orderOrigin = (e: OrderEntry) =>
  e.custom ? `★ ${e.custom}` : `Original level ${AUTHORED_IDS.indexOf(e.id) + 1}${campaignOverrides.value[e.id] ? ' (edited)' : ''}`
const orderLabel = (e: OrderEntry) => e.name ?? orderOrigin(e)
/** A level row's campaign number (levels only), and a chapter row's place among the chapters. */
const levelNumber = (i: number) => orderRows.value.slice(0, i + 1).filter((r) => r.kind === 'level').length
const chapterNumber = (i: number) => orderRows.value.slice(0, i + 1).filter((r) => r.kind === 'chapter').length
const chapterTitle = (r: OrderRow, i: number) => (r.kind === 'chapter' && r.name) || `Chapter ${chapterNumber(i)}`
/** Where the chapter starting at row `i` ends (the next chapter row, or the end). */
const blockEnd = (i: number) => {
  let j = i + 1
  while (j < orderRows.value.length && orderRows.value[j]!.kind === 'level') j++
  return j
}
const chapterSize = (i: number) => blockEnd(i) - i - 1
const isLastChapter = (i: number) => blockEnd(i) >= orderRows.value.length
// Rename: a level by its mechanic or theme instead of its number; a chapter (its name or the
// subtitle on its chapter card); the jam chapter.
const renaming = ref<number | 'jam' | null>(null)
const renameField = ref<'name' | 'subtitle'>('name')
const renameDraft = ref('')
const startRename = (i: number | 'jam', field: 'name' | 'subtitle' = 'name') => {
  renaming.value = i
  renameField.value = field
  const r = i === 'jam' ? null : orderRows.value[i]
  renameDraft.value = i === 'jam'
    ? (field === 'subtitle' ? jamSubtitleDraft.value : jamNameDraft.value)
    : r?.kind === 'chapter' ? r[field] : r?.e.name ?? ''
}
const commitRename = () => {
  const sub = renameField.value === 'subtitle'
  const v = renameDraft.value.trim().slice(0, sub ? 60 : 40)
  const at = renaming.value
  const r = at === null || at === 'jam' ? null : orderRows.value[at]
  if (at === 'jam') { if (sub) jamSubtitleDraft.value = v; else jamNameDraft.value = v }
  else if (r?.kind === 'chapter') r[renameField.value] = v
  else if (r) {
    if (v) r.e.name = v
    else delete r.e.name
  }
  renaming.value = null
}
const orderPool = computed(() => libraryNames.value.filter((n) => !orderDraft.value.some((e) => e.custom === n)))
const orderKey = () => JSON.stringify([
  orderRows.value.map((r) => (r.kind === 'chapter' ? ['c', r.id, r.name, r.subtitle] : [r.e.id, r.e.custom, r.e.name ?? ''])),
  startDraft.value,
  jamDraft.value.map((e) => [e.id, e.custom]),
  jamNameDraft.value,
  jamSubtitleDraft.value
])
/** Authored levels deleted in this dialog (kept apart so Cancel and Reset can undo it). */
const orderRemoved = ref<number[]>([])
let openedKey = ''
const orderChanged = computed(() => orderKey() !== openedKey || orderRemoved.value.join() !== campaignRemoved().join())

const openOrder = () => {
  const byId = new Map(campaignEntries().map((e) => [e.id, e]))
  orderRows.value = campaignChapters().flatMap((c): OrderRow[] => [
    { kind: 'chapter', id: c.id, name: c.name ?? '', subtitle: c.subtitle ?? '' },
    ...c.levels.map((id): OrderRow => ({ kind: 'level', e: { ...byId.get(id)! } }))
  ])
  startDraft.value = startChapterId()
  jamDraft.value = jamEntries()
  jamNameDraft.value = campaignOrder.value?.jamName ?? ''
  jamSubtitleDraft.value = campaignOrder.value?.jamSubtitle ?? ''
  orderRemoved.value = campaignRemoved()
  dragging.value = null
  dropAt.value = null
  renaming.value = null
  openedKey = orderKey()
  orderOpen.value = true
}
const closeOrder = () => {
  if (orderChanged.value && !window.confirm('Discard the new order?')) return
  orderOpen.value = false
}
/** A fresh id for a saved level joining the campaign or the jam chapter. */
const freshId = () => nextCustomId([...orderDraft.value.map((e) => e.id), ...jamDraft.value.map((e) => e.id)])
const addToOrder = (name: string, at = orderRows.value.length) => {
  const l = customLevels.value[name]
  if (!l) return
  const id = freshId()
  orderRows.value.splice(Math.max(1, at), 0, { kind: 'level', e: { id, custom: name, level: { ...cloneLevel(l), id } } })
}
/** Moves row `from` so it lands before what is now at `to` (to = length: the end). A level never
 *  lands above the first chapter. */
const moveInOrder = (from: number, to: number) => {
  const list = orderRows.value
  if (to < 0 || to > list.length) return
  const [r] = list.splice(from, 1)
  let at = to > from ? to - 1 : to
  if (r!.kind === 'level' && at === 0) at = 1
  list.splice(at, 0, r!)
}
/** Moves a whole chapter (its row and its levels) above the previous one or below the next one. */
const moveChapter = (i: number, d: -1 | 1) => {
  const list = orderRows.value
  const end = blockEnd(i)
  if (d < 0) {
    let p = i - 1
    while (p >= 0 && list[p]!.kind !== 'chapter') p--
    if (p < 0) return
    list.splice(p, 0, ...list.splice(i, end - i))
  } else {
    if (end >= list.length) return
    const nextEnd = blockEnd(end)
    const block = list.splice(i, end - i)
    list.splice(nextEnd - block.length, 0, ...block)
  }
}
const addChapter = () => {
  const n = Math.max(0, ...orderRows.value.map((r) => (r.kind === 'chapter' ? Number(/^c(\d+)$/.exec(r.id)?.[1] ?? 0) : 0))) + 1
  orderRows.value.push({ kind: 'chapter', id: `c${n}`, name: '', subtitle: '' })
}
/** Deletes a chapter: its levels join the previous chapter (the next one, for the first). */
const deleteChapter = (i: number) => {
  const list = orderRows.value
  const r = list[i]
  if (r?.kind !== 'chapter') return
  if (list.filter((x) => x.kind === 'chapter').length <= 1) { flash('The campaign needs at least one chapter'); return }
  const n = chapterSize(i)
  if (!window.confirm(`Delete the chapter "${chapterTitle(r, i)}"?${n ? `\n\nIts ${n} level${n === 1 ? '' : 's'} join${n === 1 ? 's' : ''} the ${i === 0 ? 'next' : 'previous'} chapter.` : ''}`)) return
  list.splice(i, 1)
  if (i === 0) {
    // The first row must be a chapter: the next chapter takes the deleted one's levels at its start.
    const k = list.findIndex((x) => x.kind === 'chapter')
    list.unshift(...list.splice(k, 1))
  }
  if (startDraft.value === r.id) startDraft.value = (list[0] as { id: string }).id
  renaming.value = null
}
const removeFromOrder = (i: number) => { orderRows.value.splice(i, 1) }
/** Deletes a level from the campaign after a confirm; an authored one is remembered so it does not come back. */
const deleteFromOrder = (i: number) => {
  const r = orderRows.value[i]
  if (r?.kind !== 'level') return
  const e = r.e
  if (orderDraft.value.length <= 1) { flash('The campaign needs at least one level'); return }
  const note = e.custom
    ? 'It is also deleted from your saved levels right away (that part cannot be undone).'
    : 'It is gone for good once you press Save order; Cancel or Reset to original brings it back.'
  if (!window.confirm(`Delete "${orderLabel(e)}" (slot ${levelNumber(i)}) from the campaign?

${note}`)) return
  orderRows.value.splice(i, 1)
  // A jam entry pointing at it would point at nothing.
  jamDraft.value = jamDraft.value.filter((j) => j.id !== e.id || !!j.level)
  if (e.custom) deleteCustomLevel(e.custom)
  else orderRemoved.value = [...orderRemoved.value, e.id].sort((a, b) => a - b)
  renaming.value = null
}
const onOrderDragOver = (e: DragEvent, i: number) => {
  if (!dragging.value) return
  e.preventDefault()
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  dropAt.value = e.clientY < r.top + r.height / 2 ? i : i + 1
}
const onOrderDrop = () => {
  const d = dragging.value
  const at = dropAt.value ?? orderRows.value.length
  if (d && 'row' in d) moveInOrder(d.row, at)
  else if (d) addToOrder(d.lib, at)
  dragging.value = null
  dropAt.value = null
}

// The game-jam chapter: campaign levels by reference (they stay where they are), saved levels as a snapshot.
const inJam = (id: number) => jamDraft.value.some((j) => j.id === id && !j.level)
const addToJam = (e: OrderEntry) => {
  if (inJam(e.id)) { flash('Already in the Playtest Build'); return }
  jamDraft.value.push({ id: e.id })
}
const addSavedToJam = (name: string) => {
  const l = customLevels.value[name]
  if (!l) return
  const id = freshId()
  jamDraft.value.push({ id, custom: name, level: { ...cloneLevel(l), id } })
}
const jamLabel = (j: OrderEntry) => {
  if (j.level) return `★ ${j.custom}`
  const n = orderDraft.value.findIndex((e) => e.id === j.id)
  return n < 0 ? `Level ${j.id}` : `Level ${n + 1} · ${orderLabel(orderDraft.value[n]!)}`
}
const moveJam = (i: number, d: -1 | 1) => {
  const list = jamDraft.value
  if (i + d < 0 || i + d >= list.length) return
  list.splice(i + d, 0, ...list.splice(i, 1))
}
const onJamDrop = () => {
  const d = dragging.value
  if (d && 'row' in d) {
    const r = orderRows.value[d.row]
    if (r?.kind === 'level') addToJam(r.e)
  } else if (d) addSavedToJam(d.lib)
  dragging.value = null
  dropAt.value = null
  jamDropOver.value = false
}

const draftChapters = (): Chapter[] => {
  const out: Chapter[] = []
  for (const r of orderRows.value) {
    if (r.kind === 'chapter') out.push({ id: r.id, ...(r.name ? { name: r.name } : {}), ...(r.subtitle ? { subtitle: r.subtitle } : {}), levels: [] })
    else out[out.length - 1]!.levels.push(r.e.id)
  }
  return out
}
const onOrderSave = () => {
  saveCampaignOrder(orderDraft.value, Date.now(), orderRemoved.value, {
    chapters: draftChapters(),
    start: startDraft.value,
    jam: jamDraft.value,
    jamName: jamNameDraft.value || undefined,
    jamSubtitle: jamSubtitleDraft.value || undefined
  })
  orderOpen.value = false
  flash(`Campaign order saved · ${draftChapters().length} chapters · ${orderDraft.value.length} levels`)
}
/** Plays the jam chapter as the itch.io build will (saving the dialog first). */
const testJam = () => {
  if (!jamDraft.value.length) { flash('Add levels to the Playtest Build first'); return }
  if (orderChanged.value) onOrderSave()
  orderOpen.value = false
  // Every test from here starts the round fresh at its first level, as a new player would
  // (the scene otherwise resumes the last jam test's saved place, e.g. level 2).
  removeState('umb_level_jam')
  removeState('umb_cleared_jam')
  setJamTest(true)
  void router.push('/')
}
const onOrderReset = () => {
  orderRows.value = [{ kind: 'chapter', id: 'c1', name: '', subtitle: '' }, ...AUTHORED_IDS.map((id): OrderRow => ({ kind: 'level', e: { id } }))]
  startDraft.value = 'c1'
  orderRemoved.value = []
}

const loadIntoEditor = (l: LevelDef, name: string) => {
  level.value = cloneLevel(l)
  levelName.value = name
  selection.value = null
  previewT = 0
}
/** Which level the canvas holds, for the level dropdown: `c:<id>` campaign, `s:<name>` saved, '' draft/new. */
const currentPick = ref('')
/** Cutscene mode: the id being edited (designer tools), null = the level editor. */
const cutsceneId = ref<string | null>(null)
const onPickLevel = (v: string) => {
  if (v.startsWith('x:')) { cutsceneId.value = v.slice(2); currentPick.value = v; return }
  cutsceneId.value = null
  if (v.startsWith('c:')) openCampaign(+v.slice(2))
  else if (v.startsWith('s:')) openSaved(v.slice(2))
  currentPick.value = v
}
/** Shift+←/→: the previous / next campaign level (wraps), from the one open now. */
const stepCampaign = (d: number) => {
  const n = LEVELS.length
  const at = currentPick.value.startsWith('c:') ? LEVELS.findIndex((l) => l.id === +currentPick.value.slice(2)) : -1
  const i = at < 0 ? (d > 0 ? 0 : n - 1) : (at + d + n) % n
  onPickLevel(`c:${LEVELS[i]!.id}`)
}
const onNew = () => { currentPick.value = ''; loadIntoEditor(blankLevel(), t('umbrellaEditor.untitled')); overwriteSlot.value = ''; flash(t('umbrellaEditor.msg.newLevel')) }
/** Asks before a save or overwrite takes a picture board's image out of the level: the stored version has images this one
 *  no longer uses (a removed image, a deleted board), and the save would push that loss to everyone. Designer tools are English. */
const confirmDroppedImages = (previous: LevelDef | undefined, what: string): boolean => {
  if (!previous) return true
  const keep = new Set(imageIdsOf(level.value))
  const lost = imageIdsOf(previous).filter((id) => !keep.has(id))
  if (!lost.length) return true
  return window.confirm(`${what} would drop ${lost.length} picture board image${lost.length === 1 ? '' : 's'} that the stored version has (a removed image or a deleted board). Save anyway?`)
}
const onSave = () => {
  const name = levelName.value.trim() || t('umbrellaEditor.untitled')
  if (!confirmDroppedImages(customLevels.value[name], `Saving "${name}"`)) return
  levelName.value = name
  saveCustomLevel(name, level.value)
  flash(t('umbrellaEditor.msg.saved', { name }))
}
const openSaved = (name: string) => {
  const l = customLevels.value[name]
  if (!l) return
  loadIntoEditor(l, name)
  overwriteSlot.value = ''
  dialog.value = null
  flash(t('umbrellaEditor.msg.opened', { name }))
}
const deleteSaved = (name: string) => {
  if (!window.confirm(t('umbrellaEditor.confirmDelete', { name }))) return
  deleteCustomLevel(name)
  flash(t('umbrellaEditor.msg.deleted', { name }))
}
const openCampaign = (id: number) => {
  const l = LEVELS.find((x) => x.id === id)
  if (!l) return
  const n = slotNumber(id)
  // A player's copy is theirs: it gets a name of its own and never touches the campaign.
  loadIntoEditor(l, designer.value ? slotTitle(id) ?? `level-${n}` : t('umbrellaEditor.campaignCopy', { n }))
  overwriteSlot.value = designer.value ? id : ''
  dialog.value = null
  flash(t('umbrellaEditor.msg.openedCampaign', { n }))
}
const onOverwrite = () => {
  const id = overwriteSlot.value
  if (id === '') return
  const n = slotNumber(id)
  if (!window.confirm(`Replace campaign level ${n} with this edit? (Revert restores the original.)`)) return
  if (!confirmDroppedImages(LEVELS.find((x) => x.id === id), `Replacing campaign level ${n}`)) return
  saveCampaignOverride(id, level.value)
  flash(`Campaign level ${n} replaced`)
}
const onReplaceSlot = () => {
  const n = Number(window.prompt(`Replace which campaign level (1–${LEVELS.length})?`, ''))
  const l = Number.isInteger(n) ? LEVELS[n - 1] : undefined
  if (!l) return
  overwriteSlot.value = l.id
  onOverwrite()
}
// ── History: one version per level per day (this browser's copy + the server's), the designer's way back from an overwrite ──
/** The history key of the level on the canvas: the campaign slot it overwrites, else the saved level of its name; '' when it has none. */
const historyKeyNow = (): string => {
  if (overwriteSlot.value !== '') return historyKey('campaign', overwriteSlot.value)
  const name = levelName.value.trim()
  return name && customLevels.value[name] ? historyKey('library', name) : ''
}
const historyOf = ref('')
const historyRows = ref<HistoryVersion[]>([])
/** The last 50 saves (every save), beside the one-per-day list. */
const saveRows = ref<SaveVersion[]>([])
const historyTab = ref<'days' | 'saves'>('days')
const historyBusy = ref(false)
const historyNote = ref('')
const historyLabel = computed(() => (historyOf.value.startsWith('c:') ? `Campaign level ${slotNumber(Number(historyOf.value.slice(2)))}` : `"${historyOf.value.slice(2)}"`))
const openHistory = async () => {
  const key = historyKeyNow()
  if (!key) return
  historyOf.value = key
  historyRows.value = localVersions(key)
  saveRows.value = localSaves(key)
  historyTab.value = 'days'
  historyNote.value = ''
  openDialog('history')
  if (!BUCKET_URL) return
  historyBusy.value = true
  try {
    const [days, saves] = await Promise.all([fetchServerVersions(key), fetchServerSaves(key)])
    if (historyOf.value === key) {
      historyRows.value = mergeVersions(days, localVersions(key))
      saveRows.value = mergeSaves(saves, localSaves(key))
    }
  } catch (e) {
    historyNote.value = `Server history not read: ${(e as Error).message}. Showing this browser's versions.`
  } finally {
    historyBusy.value = false
  }
}
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const historyWhen = (v: HistoryVersion) => `${v.day} · ${clock(v.editedAt)}`
const saveWhen = (v: SaveVersion) => `${new Date(v.editedAt).toLocaleDateString()} · ${clock(v.editedAt)}`
/** Loads a kept version into the editor as an unsaved edit (Ctrl+Z goes back): Overwrite / Save keeps it. */
const loadKept = async (what: string, fromServer: () => Promise<LevelDef | null>, fromHere: () => LevelDef | null, server: boolean) => {
  const key = historyOf.value
  if (historyBusy.value || key !== historyKeyNow()) return
  historyBusy.value = true
  let l: LevelDef | null = null
  try {
    l = server ? await fromServer() : fromHere()
  } catch (e) {
    historyNote.value = `Could not read the server's version: ${(e as Error).message}`
  }
  l ??= fromHere() // offline or gone from the server: this browser's copy
  historyBusy.value = false
  if (!l) { historyNote.value ||= 'That version could not be read.'; return }
  loadIntoEditor(l, levelName.value)
  dialog.value = null
  flash(`Loaded the version of ${what} — ${overwriteSlot.value !== '' ? 'Overwrite' : 'Save'} keeps it, Ctrl+Z undoes`)
}
const loadVersion = (v: HistoryVersion) =>
  loadKept(historyWhen(v), () => fetchServerVersion(historyOf.value, v.day), () => localVersion(historyOf.value, v.day), v.source === 'server')
const loadSave = (v: SaveVersion) =>
  loadKept(saveWhen(v), () => fetchServerSave(historyOf.value, v.editedAt), () => localSave(historyOf.value, v.editedAt), v.source === 'server')
const onRevert = () => {
  const id = overwriteSlot.value
  if (id === '' || !campaignOverrides.value[id]) return
  clearCampaignOverride(id)
  flash('Campaign level restored to the original')
}
const download = (fileName: string, data: unknown) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = fileName
  a.click()
  URL.revokeObjectURL(a.href)
}
const fileSafe = (s: string) => s.trim().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'level'
/** The open level as a .json file (what Import reads back). */
const onExportLevel = () => {
  const name = levelName.value.trim() || t('umbrellaEditor.untitled')
  download(`umbrella-${fileSafe(name)}.json`, { game: 'umbrella', kind: 'level', version: 1, name, level: cloneLevel(level.value) })
  flash(t('umbrellaEditor.msg.exported', { name }))
}
/** Every saved level, edited campaign slot and deletion in one file — the designer's
 *  fallback when the levels bucket is unreachable. */
const onExportLibrary = () => {
  const n = libraryNames.value.length
  const c = Object.keys(campaignOverrides.value).length
  download(`umbrella-levels-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`, libraryToFile())
  flash(`Exported ${n} saved level${n === 1 ? '' : 's'} and ${c} edited campaign level${c === 1 ? '' : 's'}`)
}
const onImportFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const data: unknown = JSON.parse(await file.text())
    // Library files touch the campaign: the designer's only.
    const bucket = designer.value ? bucketFromFile(data) : null
    if (bucket) {
      // Newest wins, same as a sync: pull first so the file cannot undo a newer bucket edit.
      await syncBucket()
      const changed = applyBucket(bucket)
      if (changed) await syncBucket()
      const total = Object.keys(bucket.campaign ?? {}).length + Object.keys(bucket.library ?? {}).length
      flash(`Imported ${changed} of ${total} level${total === 1 ? '' : 's'} (the rest are older than the copies here)`)
      return
    }
    const one = levelFromFile(data)
    if (!one) { flash(t('umbrellaEditor.msg.noLevelInFile')); return }
    loadIntoEditor(one.level, one.name)
    overwriteSlot.value = ''
    flash(t('umbrellaEditor.msg.imported', { name: one.name }))
  } catch {
    flash(t('umbrellaEditor.msg.fileBroken'))
  }
}
const syncing = ref(false)
const onSync = async () => {
  syncing.value = true
  await syncBucket()
  void uploadPendingSounds()
  const up = await uploadPending()
  syncing.value = false
  const imgs = up.sent ? ` · ${up.sent} image${up.sent === 1 ? '' : 's'} uploaded` : up.left ? ` · ${up.left} image${up.left === 1 ? '' : 's'} still waiting for the password` : ''
  if (bucketStatus.value) flash(bucketStatus.value.text + imgs)
}
const onPasswordPrompt = () => {
  const pw = window.prompt('Editor password (kept in this browser only):', bucketPassword.value)
  if (pw === null) return
  setBucketPassword(pw)
  void onSync()
}

// ── Share link ──
const shareUrl = ref('')
const shareCopied = ref(false)
const onShare = async () => {
  const name = levelName.value.trim() || t('umbrellaEditor.untitled')
  shareUrl.value = shareLink(await encodeLevel(level.value, name))
  shareCopied.value = false
  openDialog('share')
  await copyShare()
}
const copyShare = async () => {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    shareCopied.value = true
  } catch {
    shareCopied.value = false // the link stays selectable in the dialog
  }
}

// ── Submit to the community ──
const AUTHOR_KEY = 'umb_author'
const author = ref((() => { try { return localStorage.getItem(AUTHOR_KEY) ?? '' } catch { return '' } })())
const quota = ref<{ used: number; limit: number; resetAt: number | null } | null>(null)
const submitState = ref<'idle' | 'sending' | 'done' | 'updated' | 'limit' | 'taken' | 'error'>('idle')
/** The player already submitted this name and author: waiting for their OK to overwrite it. */
const overwriteAsk = ref(false)
const submitLeft = computed(() => (quota.value ? Math.max(0, quota.value.limit - quota.value.used) : null))
const openSubmit = async () => {
  if (!communityEnabled) return
  submitState.value = 'idle'
  openDialog('submit')
  quota.value = await getQuota().catch(() => null)
}
const onSubmit = async (overwrite = false) => {
  const name = levelName.value.trim()
  if (!name || problems.value.length) return
  try { localStorage.setItem(AUTHOR_KEY, author.value.trim()) } catch { /* private mode */ }
  submitState.value = 'sending'
  overwriteAsk.value = false
  // A submitted level is also the player's own: kept in their library.
  saveCustomLevel(name, level.value)
  const res = await submitLevel({ name, author: author.value.trim(), code: await encodeLevel(level.value, name) }, overwrite)
  if (res.ok && res.overwritten) {
    submitState.value = 'updated'
  } else if (res.ok) {
    submitState.value = 'done'
    if (quota.value) quota.value = { ...quota.value, used: quota.value.used + 1 }
  } else if (res.reason === 'exists') {
    // Same name and author as one of theirs already in the list: only an explicit OK replaces it.
    submitState.value = 'idle'
    overwriteAsk.value = true
  } else if (res.reason === 'taken') {
    submitState.value = 'taken'
  } else if (res.reason === 'weekly-limit') {
    submitState.value = 'limit'
    quota.value = { limit: quota.value?.limit ?? 5, used: res.used, resetAt: res.resetAt }
  } else submitState.value = 'error'
}
const resetDate = computed(() => (quota.value?.resetAt ? new Date(quota.value.resetAt).toLocaleDateString() : ''))

const onTest = () => {
  testLevel.value = cloneLevel(level.value)
  // The test HUD names what is tested: a campaign slot by its number (and name), else the level's own name.
  const id = currentPick.value.startsWith('c:') ? +currentPick.value.slice(2) : null
  testLevelLabel.value = id !== null && slotNumber(id) > 0
    ? `${t('umbrella.level', { n: slotNumber(id) })}${slotTitle(id) ? ` · ${slotTitle(id)}` : ''}`
    : levelName.value.trim() || t('umbrellaEditor.untitled')
  void router.push('/')
}
const onBack = () => {
  testLevel.value = null
  void router.push('/')
}

// ── Drawing ──
const strokeRect = (ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, color: string, dash: number[] = []) => {
  ctx.setLineDash(dash)
  ctx.strokeStyle = color
  ctx.strokeRect(r.x, r.y, r.w, r.h)
  ctx.setLineDash([])
}
const dot = (ctx: CanvasRenderingContext2D, v: Vec, r: number, fill: string) => {
  ctx.beginPath()
  ctx.arc(v.x, v.y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = '#000'
  ctx.stroke()
}

let raf = 0
let last = 0
const paint = (now: number) => {
  raf = requestAnimationFrame(paint)
  const el = canvasRef.value
  if (!el) return
  const dtReal = Math.min(0.1, (now - (last || now)) / 1000)
  last = now
  if (mobileView.value) {
    stepPlay(dtReal)
    // One shared camera centre: only the first phone advances its smoothing.
    paintPhone(portraitRef.value, dtReal)
    paintPhone(landscapeRef.value, 0)
    return
  }
  if (animate.value && !drag) previewT += dtReal
  const dpr = window.devicePixelRatio || 1
  const cw = Math.round(el.clientWidth * dpr)
  const ch = Math.round(el.clientHeight * dpr)
  if (el.width !== cw || el.height !== ch) { el.width = cw; el.height = ch }
  const ctx = el.getContext('2d')
  if (!ctx || cw === 0 || ch === 0) return

  rebuildWorld()
  viewDpr = dpr
  const L = level.value
  // Fit the world plus a margin, then the wheel zoom and the pan on top.
  const s = Math.min(cw / (L.world.w * (1 + 2 * MARGIN)), ch / (L.world.h * (1 + 2 * MARGIN))) * zoom
  view = { s, ox: (cw - L.world.w * s) / 2 + pan.x, oy: (ch - L.world.h * s) / 2 + pan.y }
  render(ctx, world, { finish: t('umbrella.finish') }, tuning, 0, view, { showHidden: true })

  // Overlay in world space.
  ctx.setTransform(s, 0, 0, s, view.ox, view.oy)
  ctx.lineWidth = 1.5 / s
  // Scrolling level: the screen grid, and the screen the camera starts on.
  if (L.view) {
    ctx.strokeStyle = 'rgba(160,200,255,0.18)'
    ctx.setLineDash([12 / s, 10 / s])
    ctx.beginPath()
    for (let x = L.view.w; x < L.world.w; x += L.view.w) { ctx.moveTo(x, 0); ctx.lineTo(x, L.world.h) }
    for (let y = L.view.h; y < L.world.h; y += L.view.h) { ctx.moveTo(0, y); ctx.lineTo(L.world.w, y) }
    ctx.stroke()
    ctx.setLineDash([])
    const start = startScreen(L)
    strokeRect(ctx, start, 'rgba(120,200,255,0.8)', [10 / s, 6 / s])
    ctx.fillStyle = 'rgba(120,200,255,0.9)'
    ctx.font = `${12 / s}px system-ui, sans-serif`
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText(t('umbrellaEditor.startScreen'), start.x + 6 / s, start.y + 6 / s)
  }
  // Camera walls: green over the room edges they sit on; the edge under the pointer (camera-wall tool) lights up green,
  // and a wall under it is drawn bold.
  const grid = roomGrid(L)
  if (grid) {
    const hov = tool.value === 'camera-wall' ? hoverEdge.value : null
    const line = (e: Edge, width: number, color: string) => {
      const [a, b] = edgeLine(e, grid)
      ctx.strokeStyle = color
      ctx.lineWidth = width / s
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }
    for (const wall of L.cameraWalls ?? []) {
      const hot = !!hov && hov.dir === wall.dir && hov.col === wall.col && hov.row === wall.row
      line(wall, hot ? 9 : 4, hot ? '#4ade80' : 'rgba(74,222,128,0.9)')
    }
    if (hov && !hasWall(L.cameraWalls, hov.dir, hov.col, hov.row)) line(hov, 3, 'rgba(74,222,128,0.75)')
    ctx.lineWidth = 1.5 / s
  }
  // A camouflaged removable cloud looks like any cloud: the editor marks it with a dashed outline so it is not lost.
  for (const p of world.platforms) if (p.vanish && p.camouflage) strokeRect(ctx, p, 'rgba(255,170,60,0.85)', [5 / s, 4 / s])
  // Off-world things (a lunge resting off-screen) still need an outline to grab.
  for (const group of ['platforms', 'winds', 'hazards', 'buttons', 'timers', 'checkpoints', 'stars', 'coins', 'medallions', 'gates', 'signs', 'arrows', 'pictures', 'lessons', 'deathZones', 'ladders', 'keys', 'chests'] as Group[]) {
    listOf(group).forEach((_, i) => {
      const r = shownRect({ group, i })
      const off = r.x < 0 || r.y < 0 || r.x + r.w > L.world.w || r.y + r.h > L.world.h
      if (off) strokeRect(ctx, r, 'rgba(255,255,255,0.45)', [6 / s, 4 / s])
    })
  }
  strokeRect(ctx, { x: 0, y: 0, w: L.world.w, h: L.world.h }, 'rgba(255,255,255,0.25)')

  // Motion paths of every mover, faintly; the selected one bright with handles.
  const sel = selection.value
  for (const group of ['platforms', 'hazards'] as Group[]) {
    listOf(group).forEach((_, i) => {
      const m = motionOf({ group, i })
      if (!m || m.kind === 'static') return
      const isSel = sel?.type === 'entity' && sel.group === group && sel.i === i
      ctx.strokeStyle = isSel ? 'rgba(255,220,90,0.9)' : 'rgba(255,220,90,0.3)'
      ctx.setLineDash([8 / s, 6 / s])
      ctx.beginPath()
      if (m.kind === 'follow' && m.a && m.b) { ctx.moveTo(m.a.x, m.a.y); ctx.lineTo(m.b.x, m.b.y) }
      else if (m.kind === 'line' || m.kind === 'lunge' || m.kind === 'arrive') { ctx.moveTo(m.a.x, m.a.y); ctx.lineTo(m.b.x, m.b.y) }
      else if (m.kind === 'circle') ctx.arc(m.center.x, m.center.y, m.radius, 0, Math.PI * 2)
      else if (m.kind === 'swing') {
        // Straight down is π/2 on the canvas; the arc's angle turns it clockwise like the engine.
        const mid = Math.PI / 2 + motionRad(m.angle)
        ctx.moveTo(m.pivot.x, m.pivot.y)
        ctx.arc(m.pivot.x, m.pivot.y, m.radius, mid - m.amplitude, mid + m.amplitude)
        ctx.closePath()
      }
      ctx.stroke()
      ctx.setLineDash([])
      if (isSel && m.kind === 'circle') {
        // The start pin's spoke, so the pin reads as a clock hand.
        const p = circleStart(m)
        ctx.strokeStyle = 'rgba(125,211,252,0.9)'
        ctx.beginPath()
        ctx.moveTo(m.center.x, m.center.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
      if (m.kind === 'lunge' && m.trigger) {
        // The trigger zone, around the rest point.
        ctx.strokeStyle = isSel ? 'rgba(255,90,95,0.85)' : 'rgba(255,90,95,0.35)'
        ctx.fillStyle = 'rgba(255,90,95,0.06)'
        ctx.setLineDash([6 / s, 6 / s])
        ctx.beginPath()
        const ent = entityOf({ group, i }) as PlatformDef | HazardDef | undefined
        if (m.reach !== undefined && ent) {
          const z = triggerZone(m, ent.w, ent.h)
          ctx.rect(z.x, z.y, z.w, z.h)
        } else ctx.arc(m.a.x, m.a.y, m.radius ?? DEFAULT_TRIGGER_RADIUS, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (isSel) for (const h of handlesOf(m)) dot(ctx, h.v, handleRadius(), h.key === 'b' || h.key === 'arm' ? '#ffb347' : h.key === 'phase' ? '#7dd3fc' : '#ffe066')
    })
  }

  // Ladder warps: a dashed line between every pair of linked points (bright when it touches the selected ladder), then
  // the clickable dots: green when linked, hollow when not; the one picked first glows gold.
  {
    const ladders = L.ladders ?? []
    const selL = selectedLadderIndex.value
    for (const { a, b } of ladderLinkPairs(L)) {
      const la = ladders[a.ladder]!
      const lb = ladders[b.ladder]!
      const hot = a.ladder === selL || b.ladder === selL
      ctx.strokeStyle = hot ? 'rgba(74,222,128,0.95)' : 'rgba(74,222,128,0.35)'
      ctx.lineWidth = (hot ? 3 : 2) / s
      ctx.setLineDash([10 / s, 7 / s])
      ctx.beginPath()
      ctx.moveTo(la.x + la.w / 2, pointY(la, a.point))
      ctx.lineTo(lb.x + lb.w / 2, pointY(lb, b.point))
      ctx.stroke()
      ctx.setLineDash([])
    }
    const hov = hoverClient ? warpDotAt(toWorld(hoverClient as PointerEvent)) : null
    const r = warpDotRadius()
    for (const i of warpDotLadders()) {
      for (const d of warpDots(i)) {
        const linked = !!ladderLink(L, i, d.point)
        const picked = warpPick.value?.ladder === i && warpPick.value.point === d.point
        const isHov = hov?.ladder === i && hov.point === d.point
        ctx.lineWidth = 2 / s
        ctx.beginPath()
        ctx.arc(d.x, d.y, isHov ? r * 1.25 : r, 0, Math.PI * 2)
        ctx.fillStyle = picked ? '#facc15' : linked ? '#4ade80' : isHov ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.85)'
        ctx.fill()
        ctx.strokeStyle = picked || linked ? '#0f172a' : '#f8fafc'
        ctx.stroke()
        if (linked && !picked) {
          // A tiny chain link: the point leads somewhere.
          ctx.strokeStyle = '#0f172a'
          ctx.lineWidth = 1.6 / s
          ctx.beginPath()
          ctx.moveTo(d.x - r * 0.45, d.y)
          ctx.lineTo(d.x + r * 0.45, d.y)
          ctx.stroke()
        }
      }
    }
    ctx.lineWidth = 1.5 / s
  }
  // A coin group selected whole: one box around the group, not a box per coin.
  const wholeGroup = selectedCoinGroup.value
  if (wholeGroup !== undefined) {
    const box = coinGroupBox(wholeGroup)
    if (box) strokeRect(ctx, box, '#4ade80')
  }
  // The coins' corner knob (a whole group, coins picked again by box or Shift, the lone coin of a group shrunk to one):
  // drag it for more or fewer rows and columns. Coins picked again get their outer box too.
  const knobIx = knobCoins.value
  const knobBox = knobIx ? coinIndexBox(knobIx) : null
  if (knobBox && wholeGroup === undefined && knobIx!.length > 1) strokeRect(ctx, knobBox, '#4ade80')
  if (knobBox) {
    const k = resizeKnob(knobBox)
    const hs = handleRadius()
    ctx.fillStyle = '#4ade80'
    if (coarse.value) {
      ctx.strokeStyle = '#4ade80'
      ctx.beginPath()
      ctx.moveTo(knobBox.x + knobBox.w, knobBox.y + knobBox.h)
      ctx.lineTo(k.x, k.y)
      ctx.stroke()
    }
    ctx.fillRect(k.x - hs, k.y - hs, hs * 2, hs * 2)
    if (coarse.value) { ctx.strokeStyle = '#000'; ctx.strokeRect(k.x - hs, k.y - hs, hs * 2, hs * 2) }
  }
  // The open coin group (double-clicked): a dashed gold box around it and each coin's own box, to pick them one by one.
  if (openGroup.value !== null) {
    const members = (L.coins ?? []).filter((c) => c.group === openGroup.value)
    const box = coinsBounds(members, COIN_R, 8)
    if (box) strokeRect(ctx, box, 'rgba(250,204,21,0.9)', [8 / s, 5 / s])
    for (const c of members) strokeRect(ctx, coinBox(c), 'rgba(255,255,255,0.7)', [3 / s, 3 / s])
  }
  // A group: every member outlined (no single-item handles while there are several).
  for (const m of multi.value) {
    if (wholeGroup !== undefined) break
    if (m?.type === 'entity' && entityOf(m)) {
      const r = shownRect(m)
      const c = centerOf(r)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(turnOf(m))
      strokeRect(ctx, { x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h }, '#4ade80')
      ctx.restore()
    } else if (m?.type === 'spawn') {
      const sp = L.spawn
      strokeRect(ctx, { x: sp.x - tuning.playerWidth / 2, y: sp.y - tuning.playerHeight, w: tuning.playerWidth, h: tuning.playerHeight }, '#4ade80')
    }
  }

  if (sel?.type === 'entity' && entityOf(sel)) {
    const r = shownRect(sel)
    const turn = turnOf(sel)
    if (turn) {
      // A turned platform: its outline is turned about the centre with it.
      const c = centerOf(r)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(turn)
      strokeRect(ctx, { x: -r.w / 2, y: -r.h / 2, w: r.w, h: r.h }, '#4ade80')
      ctx.restore()
    } else strokeRect(ctx, r, '#4ade80')
    // The hitbox when it is not the drawing: a dashed outline, pulled in (or pushed out) by the inset.
    const inset = (selectedInset.value?.inset ?? 0)
    if (inset && INSET_GROUPS.includes(sel.group)) {
      const c = centerOf(r)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(turn)
      strokeRect(ctx, { x: -r.w / 2 + inset, y: -r.h / 2 + inset, w: Math.max(2, r.w - 2 * inset), h: Math.max(2, r.h - 2 * inset) }, '#38bdf8', [5 / s, 4 / s])
      ctx.restore()
    }
    ctx.fillStyle = '#4ade80'
    const hs = handleRadius()
    if (canTurn(sel)) {
      // The rotation gizmo: a stalk up from the middle of the top edge to a ring, and the angle beside it.
      const rh = rotateHandle(sel)
      const top = gizmoBase(sel)
      ctx.strokeStyle = '#7dd3fc'
      ctx.beginPath()
      ctx.moveTo(top.x, top.y)
      ctx.lineTo(rh.x, rh.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(rh.x, rh.y, hs, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(125,211,252,0.25)'
      ctx.fill()
      ctx.lineWidth = Math.max(1, cssPx(2))
      ctx.stroke()
      ctx.lineWidth = 1
      const deg = Math.round((gizmoDeg(sel) + Number.EPSILON) * 10) / 10
      ctx.fillStyle = '#e8f6ff'
      ctx.font = `600 ${cssPx(12)}px system-ui, sans-serif`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(`${deg}°`, rh.x + hs + cssPx(6), rh.y)
      ctx.fillStyle = '#4ade80'
    }
    if (sel.group !== 'checkpoints' && sel.group !== 'coins' && sel.group !== 'keys' && sel.group !== 'chests') {
      const k = knobOf(sel)
      if (coarse.value) {
        // On a finger the knob stands off the corner on a short stalk.
        ctx.strokeStyle = '#4ade80'
        ctx.beginPath()
        const corner = turn ? turnAbout({ x: r.x + r.w, y: r.y + r.h }, centerOf(r), turn) : { x: r.x + r.w, y: r.y + r.h }
        ctx.moveTo(corner.x, corner.y)
        ctx.lineTo(k.x, k.y)
        ctx.stroke()
      }
      ctx.fillRect(k.x - hs, k.y - hs, hs * 2, hs * 2)
      if (coarse.value) { ctx.strokeStyle = '#000'; ctx.strokeRect(k.x - hs, k.y - hs, hs * 2, hs * 2) }
    }
    if (sel.group === 'arrows') {
      const ar = L.arrows![sel.i]!
      const hp = turnHandle(ar)
      ctx.strokeStyle = '#4ade80'
      ctx.beginPath()
      ctx.moveTo(ar.x, ar.y)
      ctx.lineTo(hp.x, hp.y)
      ctx.stroke()
      dot(ctx, hp, handleRadius(), '#7dd3fc')
    }
  } else if (sel?.type === 'spawn') {
    const sp = L.spawn
    strokeRect(ctx, { x: sp.x - tuning.playerWidth / 2, y: sp.y - tuning.playerHeight, w: tuning.playerWidth, h: tuning.playerHeight }, '#4ade80')
  }

  if (drag?.mode === 'marquee') {
    const a = drag.start, b = drag.now
    ctx.fillStyle = 'rgba(96,165,250,0.12)'
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y))
    strokeRect(ctx, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, '#60a5fa', [6 / s, 4 / s])
  }
  if (drag?.mode === 'create') {
    const a = drag.start, b = drag.now
    strokeRect(ctx, { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }, '#60a5fa', [6 / s, 4 / s])
    // The Coin tool: the coins the drag will place, as outlines.
    if (drag.tool === 'coin' && (Math.abs(b.x - a.x) > 6 || Math.abs(b.y - a.y) > 6)) {
      for (const q of coinGrid(a, b, Math.max(0, MAX_COINS - (L.coins?.length ?? 0)), (v) => snapV(v))) drawCoin(ctx, q, 0, true)
    }
  }
}
/** The screen a scrolling level opens on: one view centred on the spawn, kept inside the world. */
const startScreen = (L: LevelDef) => {
  const v = L.view ?? L.world
  const clamp = (c: number, size: number, world: number) => Math.max(0, Math.min(world - size, c - size / 2))
  return { x: clamp(L.spawn.x, v.w, L.world.w), y: clamp(L.spawn.y - tuning.playerHeight / 2, v.h, L.world.h), w: Math.min(v.w, L.world.w), h: Math.min(v.h, L.world.h) }
}

// ── Mobile view: one live playtest drawn on a portrait and a landscape phone at once ──
const mobileView = ref(false)
const portraitRef = ref<HTMLCanvasElement | null>(null)
const landscapeRef = ref<HTMLCanvasElement | null>(null)
const DT = 1 / 120
let play: World | null = null
let playAcc = 0
const playHeld = { left: false, right: false, up: false, down: false }
let playToggle = false
const restartPlay = () => {
  play = createWorld(cloneLevel(level.value), { w: tuning.playerWidth, h: tuning.playerHeight })
  playAcc = 0
}
const toggleMobileView = () => {
  mobileView.value = !mobileView.value
  playHeld.left = playHeld.right = playHeld.up = playHeld.down = false
  if (mobileView.value) { selection.value = null; restartPlay() } else play = null
}
// Editing the level while previewing restarts the playtest with the change.
watch(level, () => { if (mobileView.value) restartPlay() }, { deep: true })
/** The game's controls, while the mobile preview is up. True when the key was the game's. */
const playKey = (e: KeyboardEvent, down: boolean): boolean => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') playHeld.left = down
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') playHeld.right = down
  else if (e.code === 'ArrowUp' || e.code === 'KeyW') playHeld.up = down
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') playHeld.down = down
  else if (e.code === 'Space') { if (down && !e.repeat) playToggle = true }
  else if (e.code === 'KeyR') { if (down) restartPlay() }
  else return false
  e.preventDefault()
  return true
}
const onKeyUp = (e: KeyboardEvent) => { if (mobileView.value) playKey(e, false) }
/** A tap on either phone is the game's one button. */
const onPhoneTap = () => { playToggle = true }
// The game's touch controls, drawn on each phone: one shared joystick state.
const STICK_RANGE = 22
const STICK_DEAD = 6
const stickDir = ref(0)
const knobX = ref(0)
let stickId = -1
let stickOrigin = 0
const onStickDown = (e: PointerEvent) => {
  stickId = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  stickOrigin = r.left + r.width / 2
  onStickMove(e)
}
const onStickMove = (e: PointerEvent) => {
  if (e.pointerId !== stickId) return
  const dx = Math.max(-STICK_RANGE, Math.min(STICK_RANGE, e.clientX - stickOrigin))
  knobX.value = dx
  stickDir.value = Math.abs(dx) < STICK_DEAD ? 0 : Math.sign(dx)
}
const onStickUp = (e: PointerEvent) => {
  if (e.pointerId !== stickId) return
  stickId = -1
  knobX.value = 0
  stickDir.value = 0
}
const umbrellaPressed = ref(false)
const onUmbrellaDown = (e: PointerEvent) => {
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  playToggle = true
  umbrellaPressed.value = true
}
const stepPlay = (dtReal: number) => {
  if (!play) return
  playAcc += dtReal
  while (playAcc >= DT) {
    playAcc -= DT
    const input: Input = { left: playHeld.left || stickDir.value < 0, right: playHeld.right || stickDir.value > 0, toggle: playToggle, up: playHeld.up, down: playHeld.down }
    playToggle = false
    step(play, input, DT, tuning)
    // Like the game's test mode: any ending restarts the level.
    if (play.phase === 'out' || (play.phase === 'splat' && play.phaseTime >= tuning.splatReset)) {
      const cp = play.checkpoint
      if (cp >= 0) play = createWorld(cloneLevel(level.value), { w: tuning.playerWidth, h: tuning.playerHeight }, cp)
      else restartPlay()
      return
    }
    if (play.phase === 'win' && play.phaseTime >= tuning.winHold) {
      restartPlay()
      return
    }
  }
}
const paintPhone = (el: HTMLCanvasElement | null, dt: number) => {
  if (!el || !play) return
  const dpr = window.devicePixelRatio || 1
  const cw = Math.round(el.clientWidth * dpr)
  const ch = Math.round(el.clientHeight * dpr)
  if (el.width !== cw || el.height !== ch) { el.width = cw; el.height = ch }
  const ctx = el.getContext('2d')
  if (ctx && cw > 0 && ch > 0) render(ctx, play, { finish: t('umbrella.finish') }, tuning, dt, cameraFor(play, cw, ch, dt))
}

onMounted(() => {
  // The designer's editor always starts from the bucket's newest levels (the game pulled once at boot).
  if (designer.value) { void syncBucket(); void uploadPending(); void uploadPendingSounds() }
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('copy', onCopyOrCut)
  document.addEventListener('cut', onCopyOrCut)
  document.addEventListener('paste', onPasteEvent)
  window.addEventListener('keyup', onKeyUp)
  document.addEventListener('fullscreenchange', onFullscreenChange)
  // Phones and small tablets start in the full-screen view: the panels leave no room for the level there.
  if (coarse.value && window.innerWidth < 1100) setFullscreen(true)
  raf = requestAnimationFrame(paint)
})
onUnmounted(() => {
  restoreLocale()
  window.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('copy', onCopyOrCut)
  document.removeEventListener('cut', onCopyOrCut)
  document.removeEventListener('paste', onPasteEvent)
  window.removeEventListener('keyup', onKeyUp)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  if (document.fullscreenElement && apiFullscreen) void document.exitFullscreen()
  cancelAnimationFrame(raf)
})
</script>

<template>
  <div class="editor" :class="{ fs, touch: coarse, 'props-open': propsOpen }" @pointerdown.capture="onDocPointer">
    <header class="topbar">
      <div class="brand">☂ <span>{{ t('umbrellaEditor.title') }}</span><em v-if="designer" class="badge">designer</em></div>
      <nav class="menus" role="menubar">
        <div v-for="m in menus" :key="m.id" class="menu">
          <button
            class="menu-btn"
            :class="{ open: openMenu === m.id }"
            role="menuitem"
            aria-haspopup="true"
            :aria-expanded="openMenu === m.id"
            @click="toggleMenu(m.id)"
            @pointerenter="hoverMenu(m.id)"
          >{{ m.id === 'campaign' ? 'Campaign' : t(`umbrellaEditor.menu.${m.id}`) }}</button>
          <div v-if="openMenu === m.id" class="menu-list" role="menu">
            <template v-for="(id, i) in m.items" :key="`${m.id}-${i}`">
              <div v-if="id === '-'" class="menu-sep" role="separator" />
              <template v-else-if="id === '>prefabs'">
                <button class="menu-item" role="menuitem" aria-haspopup="true" :aria-expanded="prefabsOpen" @click="prefabsOpen = !prefabsOpen">
                  <span class="menu-check" />
                  <span class="menu-label">{{ t('umbrellaEditor.menu.prefabs') }}</span>
                  <span class="menu-sub">{{ prefabsOpen ? '▾' : '▸' }}</span>
                </button>
                <template v-if="prefabsOpen">
                  <div v-for="pf in prefabs" :key="pf.id" class="menu-row sub">
                    <button class="menu-item" role="menuitem" :title="t('umbrellaEditor.prefabs.pasteHint')" @click="pastePrefabNow(pf)">
                      <span class="menu-check" />
                      <span class="menu-label">⧉ {{ pf.name }}</span>
                      <span class="menu-count">{{ prefabSize(pf) }}</span>
                    </button>
                    <button class="menu-trash" :aria-label="t('umbrellaEditor.prefabs.deleteAria', { name: pf.name })" :title="t('umbrellaEditor.prefabs.deleteAria', { name: pf.name })" @click.stop="askDeletePrefab(pf)">🗑</button>
                  </div>
                  <div v-if="!prefabs.length" class="menu-empty">{{ t('umbrellaEditor.prefabs.empty') }}</div>
                </template>
              </template>
              <template v-else-if="id === '>old'">
                <button class="menu-item" role="menuitem" aria-haspopup="true" :aria-expanded="oldOpen" @click="oldOpen = !oldOpen">
                  <span class="menu-check" />
                  <span class="menu-label">{{ t('umbrellaEditor.menu.oldElements') }}</span>
                  <span class="menu-sub">{{ oldOpen ? '▾' : '▸' }}</span>
                </button>
                <template v-if="oldOpen">
                  <button v-for="tl in archivedTools" :key="tl.id" class="menu-item sub" role="menuitem" @click="pickArchived(tl.id)">
                    <span class="menu-check">{{ tool === tl.id ? '✓' : '' }}</span>
                    <span class="menu-label">{{ tl.icon }} {{ toolLabel(tl.id) }}</span>
                    <kbd>{{ fmtKeys(tl.keys) }}</kbd>
                  </button>
                </template>
              </template>
              <button v-else class="menu-item" role="menuitem" :disabled="!cmdEnabled(id)" @click="runCmd(id)">
                <span class="menu-check">{{ commands[id]?.checked?.() ? '✓' : '' }}</span>
                <span class="menu-label">{{ cmdLabel(id) }}</span>
                <kbd v-if="cmdKeys(id)">{{ cmdKeys(id) }}</kbd>
              </button>
            </template>
          </div>
        </div>
      </nav>
      <select class="field level-pick" :value="currentPick" :aria-label="t('umbrella.selectLevel')" @change="onPickLevel(($event.target as HTMLSelectElement).value)">
        <option value="" disabled>{{ t('umbrella.selectLevel') }}</option>
        <optgroup :label="t('umbrellaEditor.campaignLevels')">
          <option v-for="c in campaignOptions" :key="c.id" :value="`c:${c.id}`">{{ c.label }}</option>
        </optgroup>
        <optgroup v-if="designer" label="Cutscenes">
          <option value="x:intro">🎬 Intro</option>
        </optgroup>
        <optgroup v-if="libraryNames.length" :label="t('umbrellaEditor.myLevels')">
          <option v-for="n in libraryNames" :key="n" :value="`s:${n}`">{{ n }}</option>
        </optgroup>
      </select>
      <button v-if="designer" class="btn" @click="runCmd('reorder')">⇅ Reorder</button>
      <input v-model="levelName" class="field name" :placeholder="t('umbrellaEditor.namePlaceholder')" :aria-label="t('umbrellaEditor.namePlaceholder')" />
      <div class="quick">
        <button class="btn" :disabled="!cmdEnabled('undo')" :title="cmdLabel('undo')" @click="runCmd('undo')">↶ <kbd>{{ cmdKeys('undo') }}</kbd></button>
        <button class="btn" :disabled="!cmdEnabled('redo')" :title="cmdLabel('redo')" @click="runCmd('redo')">↷ <kbd>{{ cmdKeys('redo') }}</kbd></button>
        <button class="btn green" @click="runCmd('save')">💾 {{ t('umbrellaEditor.cmd.save') }} <kbd>{{ cmdKeys('save') }}</kbd></button>
        <button class="btn blue" @click="runCmd('share')">🔗 {{ t('umbrellaEditor.share') }} <kbd>{{ cmdKeys('share') }}</kbd></button>
        <button v-if="communityEnabled" class="btn indigo" @click="runCmd('submit')">🌐 {{ t('umbrellaEditor.submitShort') }} <kbd>{{ cmdKeys('submit') }}</kbd></button>
        <button class="btn yellow" @click="runCmd('test')">▶ {{ t('umbrellaEditor.cmd.test') }} <kbd>{{ cmdKeys('test') }}</kbd></button>
        <button class="btn" @click="runCmd('fullscreen')">⛶ {{ cmdLabel('fullscreen') }}</button>
      </div>
      <span class="grow" />
      <span v-if="designer && BUCKET_URL && bucketStatus" class="sync" :class="{ bad: !bucketStatus.ok }" role="status">{{ bucketStatus.ok ? '✓' : '⚠' }} {{ bucketStatus.text }}</span>
      <LanguageSelect compact />
      <button class="btn" @click="runCmd('back')">✕ {{ t('umbrellaEditor.cmd.back') }}</button>
      <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onImportFile" />
    </header>

    <div v-if="cutsceneId" class="body cs-body">
      <CutsceneEditor :id="cutsceneId" @close="cutsceneId = null" />
    </div>
    <div v-else class="body">
      <aside class="panel tools" :aria-label="t('umbrellaEditor.toolsTitle')">
        <section v-for="g in visibleToolGroups" :key="g.id" class="tool-group">
          <div class="head">{{ t(`umbrellaEditor.toolGroup.${g.id}`) }}</div>
          <button
            v-for="tl in g.tools"
            :key="tl.id"
            class="tool"
            :class="{ on: tool === tl.id }"
            :aria-pressed="tool === tl.id"
            @click="tool = tl.id"
          >
            <span class="tool-icon">{{ tl.icon }}</span>
            <span class="tool-label">{{ toolLabel(tl.id) }}</span>
            <kbd>{{ fmtKeys(tl.keys) }}</kbd>
          </button>
        </section>
        <p class="hint">{{ toolHint }}</p>
        <p class="hint">{{ coarse ? t('umbrellaEditor.fingerHint') : t('umbrellaEditor.canvasHint') }}</p>
      </aside>

      <main class="stage">
        <template v-if="fs && !mobileView">
          <div class="fs-top">
            <button class="fs-btn" :aria-label="cmdLabel('fullscreen')" :title="cmdLabel('fullscreen')" @click="runCmd('fullscreen')">⤡</button>
            <button class="fs-btn green" :aria-label="cmdLabel('save')" :title="cmdLabel('save')" @click="runCmd('save')">💾</button>
            <button class="fs-btn yellow" :aria-label="cmdLabel('test')" :title="cmdLabel('test')" @click="runCmd('test')">▶</button>
          </div>
          <div class="fs-left">
            <button class="fs-btn" :class="{ on: tool === 'select' }" :aria-pressed="tool === 'select'" :aria-label="toolLabel('select')" :title="toolLabel('select')" @click="quickSelect">⬚</button>
            <button class="fs-btn" :class="{ on: multiMode }" :aria-pressed="multiMode" :aria-label="cmdLabel('multiSelect')" :title="cmdLabel('multiSelect')" @click="runCmd('multiSelect')">▣</button>
            <button class="fs-btn" :disabled="!cmdEnabled('undo')" :aria-label="cmdLabel('undo')" :title="cmdLabel('undo')" @click="runCmd('undo')">↶</button>
            <button class="fs-btn" :disabled="!cmdEnabled('redo')" :aria-label="cmdLabel('redo')" :title="cmdLabel('redo')" @click="runCmd('redo')">↷</button>
            <button class="fs-btn red" :disabled="!cmdEnabled('delete')" :aria-label="cmdLabel('delete')" :title="cmdLabel('delete')" @click="runCmd('delete')">🗑</button>
          </div>
          <div class="fs-right">
            <button class="fs-btn" :aria-label="cmdLabel('zoomIn')" :title="cmdLabel('zoomIn')" @click="runCmd('zoomIn')">＋</button>
            <button class="fs-btn" :aria-label="cmdLabel('zoomOut')" :title="cmdLabel('zoomOut')" @click="runCmd('zoomOut')">−</button>
            <button class="fs-btn" :aria-label="cmdLabel('fit')" :title="cmdLabel('fit')" @click="runCmd('fit')">⌖</button>
            <button class="fs-btn" :class="{ on: propsOpen }" :aria-pressed="propsOpen" :aria-label="t('umbrellaEditor.properties')" :title="t('umbrellaEditor.properties')" @click="propsOpen = !propsOpen">⚙</button>
          </div>
          <div class="fs-bottom">
            <p class="fs-hint">{{ fsHint }}</p>
            <div class="fs-tools" role="toolbar" :aria-label="t('umbrellaEditor.toolsTitle')">
              <button
                v-for="tl in fsTools"
                :key="tl.id"
                class="fs-tool"
                :class="{ on: tool === tl.id }"
                :aria-pressed="tool === tl.id"
                :aria-label="toolLabel(tl.id)"
                :title="toolLabel(tl.id)"
                @click="tool = tl.id"
              >{{ tl.icon }}</button>
            </div>
          </div>
        </template>
        <div v-if="mobileView" class="phones">
          <div class="phone portrait" :style="{ aspectRatio: `${PHONE.w} / ${PHONE.h}` }">
            <canvas ref="portraitRef" class="phone-canvas" @pointerdown="onPhoneTap" />
            <div class="stick" @pointerdown.stop="onStickDown" @pointermove="onStickMove" @pointerup="onStickUp" @pointercancel="onStickUp">
              <span class="stick-arrow left">‹</span>
              <span class="stick-arrow right">›</span>
              <span class="stick-knob" :style="{ transform: `translateX(${knobX}px)` }" />
            </div>
            <button class="umbrella-btn" :class="{ pressed: umbrellaPressed }" :aria-label="t('umbrella.umbrellaButton')" @pointerdown.stop="onUmbrellaDown" @pointerup="umbrellaPressed = false" @pointercancel="umbrellaPressed = false">☂</button>
            <span class="phone-label">{{ t('umbrellaEditor.portrait') }} {{ PHONE.w }}×{{ PHONE.h }}</span>
          </div>
          <div class="phone landscape" :style="{ aspectRatio: `${PHONE.h} / ${PHONE.w}` }">
            <canvas ref="landscapeRef" class="phone-canvas" @pointerdown="onPhoneTap" />
            <div class="stick" @pointerdown.stop="onStickDown" @pointermove="onStickMove" @pointerup="onStickUp" @pointercancel="onStickUp">
              <span class="stick-arrow left">‹</span>
              <span class="stick-arrow right">›</span>
              <span class="stick-knob" :style="{ transform: `translateX(${knobX}px)` }" />
            </div>
            <button class="umbrella-btn" :class="{ pressed: umbrellaPressed }" :aria-label="t('umbrella.umbrellaButton')" @pointerdown.stop="onUmbrellaDown" @pointerup="umbrellaPressed = false" @pointercancel="umbrellaPressed = false">☂</button>
            <span class="phone-label">{{ t('umbrellaEditor.landscape') }} {{ PHONE.h }}×{{ PHONE.w }}</span>
          </div>
        </div>
        <canvas
          v-show="!mobileView"
          ref="canvasRef"
          class="canvas"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @pointerleave="onCanvasLeave"
          @contextmenu.prevent
          @wheel.prevent="onWheel"
          @dblclick="onDoubleClick"
          @dragover="onCanvasDragOver"
          @drop.prevent="onCanvasDrop"
        />
        <div class="foot">
          <span v-if="mobileView" class="status">{{ t('umbrellaEditor.mobileHint') }}</span>
          <span v-for="p in problems" :key="p" class="warn">⚠ {{ p }}</span>
          <span v-if="status" class="status">{{ status }}</span>
        </div>
      </main>

      <aside class="panel props">
        <button v-if="fs" class="btn drawer-close" @click="propsOpen = false">✕ {{ t('umbrellaEditor.properties') }}</button>
        <div class="head">{{ t('umbrellaEditor.levelTitle') }}</div>
        <label class="row col">{{ t('umbrellaEditor.prop.world') }}
          <select class="field" :value="presetIndex" @change="setWorldPreset(+($event.target as HTMLSelectElement).value)">
            <option :value="-1" disabled>{{ t('umbrellaEditor.world.custom') }}</option>
            <option v-for="(p, i) in WORLD_PRESETS" :key="p.key" :value="i">{{ t(`umbrellaEditor.world.${p.key}`) }}</option>
          </select>
        </label>
 <div class="pair">
          <label class="row">{{ t('umbrellaEditor.prop.screensX') }} <input class="field num" type="number" min="1" :max="MAX_SCREENS" step="1" :value="screensX" @change="setScreens('x', +($event.target as HTMLInputElement).value)" /></label>
          <label class="row">{{ t('umbrellaEditor.prop.screensY') }} <input class="field num" type="number" min="1" :max="MAX_SCREENS" step="1" :value="screensY" @change="setScreens('y', +($event.target as HTMLInputElement).value)" /></label>
        </div>
        <div class="pair">
          <label class="row">{{ t('umbrellaEditor.prop.worldW') }} <input class="field num" type="number" min="100" step="10" :value="level.world.w" @change="setWorldSize('w', +($event.target as HTMLInputElement).value)" /></label>
          <label class="row">{{ t('umbrellaEditor.prop.worldH') }} <input class="field num" type="number" min="100" step="10" :value="level.world.h" @change="setWorldSize('h', +($event.target as HTMLInputElement).value)" /></label>
        </div>
        <label class="check"><input type="checkbox" :checked="scrolls" @change="setScrolls(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.scrolls') }}</label>
        <div v-if="level.view" class="pair">
          <label class="row">{{ t('umbrellaEditor.prop.screenW') }} <input v-model.number="level.view.w" class="field num" type="number" min="100" step="10" /></label>
          <label class="row">{{ t('umbrellaEditor.prop.screenH') }} <input v-model.number="level.view.h" class="field num" type="number" min="100" step="10" /></label>
        </div>
        <p class="hint">{{ t(level.view ? 'umbrellaEditor.scrollHint' : 'umbrellaEditor.wholeHint') }}</p>
        <label class="check" :title="t('umbrellaEditor.autoOpenHint')"><input type="checkbox" :checked="!level.noAutoOpen" @change="setAutoOpen(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.autoOpen') }}</label>
        <label class="check" :class="{ off: !scrolls }" :title="t('umbrellaEditor.screenTransitionsHint')"><input type="checkbox" :disabled="!scrolls" :checked="!!level.screenTransitions" @change="setLevelFlag('screenTransitions', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.screenTransitions') }}</label>
        <label class="check" :class="{ off: !!level.screenTransitions }" :title="t('umbrellaEditor.fixedScreenHint')"><input type="checkbox" :disabled="!!level.screenTransitions" :checked="!!level.verticalCamera" @change="setLevelFlag('verticalCamera', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.verticalCamera') }}</label>
        <p class="hint">{{ t('umbrellaEditor.screenTransitionsHint') }}</p>
        <template v-if="cameraRooms.length">
          <div class="head">{{ t('umbrellaEditor.cameraTitle') }}</div>
          <p class="hint">{{ t('umbrellaEditor.cameraHint') }}</p>
          <div v-for="r in cameraRooms" :key="`${r.col}:${r.row}`" class="row cam-room">
            <span class="cam-name">{{ t('umbrellaEditor.cameraRoom', { c: r.col + 1, r: r.row + 1 }) }}</span>
            <button
              v-for="sd in r.sides"
              :key="sd.key"
              type="button"
              class="mini cam-side"
              :class="{ on: sd.on }"
              :disabled="!sd.edge"
              :aria-pressed="sd.on"
              :title="t(`umbrellaEditor.cameraSide.${sd.key}`)"
              :aria-label="`${t('umbrellaEditor.cameraRoom', { c: r.col + 1, r: r.row + 1 })}: ${t(`umbrellaEditor.cameraSide.${sd.key}`)}`"
              @click="toggleRoomSide(sd.edge)"
            >{{ CAMERA_SIDE_GLYPH[sd.key] }}</button>
          </div>
          <div v-if="level.cameraWalls?.length" class="row actions">
            <button class="btn" @click="clearCameraWalls">{{ t('umbrellaEditor.cameraClear') }}</button>
          </div>
        </template>
        <label class="row"><TotemIcon :size="18" /> {{ t('umbrellaEditor.prop.lives') }} <input class="field num" type="number" min="1" :max="MAX_LIVES" step="1" :value="level.lives ?? 1" @change="setLives(+($event.target as HTMLInputElement).value)" /></label>
        <p class="hint">{{ t('umbrellaEditor.livesHint') }}</p>
        <label class="row">{{ t('umbrellaEditor.prop.timeLimit') }} <input class="field num" type="number" min="0" :max="MAX_TIME_LIMIT" step="1" :value="level.timeLimit ?? 0" @change="setTimeLimit(+($event.target as HTMLInputElement).value)" /></label>
        <label class="check" :class="{ off: !level.timeLimit }"><input type="checkbox" :disabled="!level.timeLimit" :checked="!!level.timeLimitJamOnly" @change="setTimeLimitJamOnly(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.timeLimitJamOnly') }}</label>
        <p class="hint">{{ t('umbrellaEditor.timeLimitHint') }}</p>

        <template v-if="designer">
          <div class="head">Sound effects</div>
          <p class="hint">Upload an .ogg file (up to {{ SOUND_MAX_SECONDS }} s) to replace the built-in sound of a game event on this level.</p>
          <div v-for="slot in soundSlots" :key="slot" class="row sfx-row">
            <span class="sfx-name">{{ SOUND_LABELS[slot] }}</span>
            <button class="mini" :disabled="soundBusy !== null" @click="pickSound(slot)">{{ soundBusy === slot ? 'Saving…' : level.sounds?.[slot] ? 'Replace' : 'Upload' }}</button>
            <button v-if="level.sounds?.[slot]" class="mini" :aria-label="`Play ${SOUND_LABELS[slot]}`" @click="previewSound(slot)">▶</button>
            <button v-if="level.sounds?.[slot]" class="mini danger" :aria-label="`Remove ${SOUND_LABELS[slot]}`" @click="removeSound(slot)">✕</button>
          </div>
          <input ref="soundPicker" type="file" :accept="SOUND_ACCEPT" hidden @change="onSoundFile" />

          <div class="head">{{ t('umbrellaEditor.layers.title') }}</div>
          <p class="hint">{{ t('umbrellaEditor.layers.hint') }}</p>
          <div v-for="row in LAYER_ROWS" :key="row" class="layer-box" :class="{ player: row === 'player' }">
            <template v-if="row === 'player'">
              <div class="row"><b>{{ t('umbrellaEditor.layers.player') }}</b></div>
            </template>
            <template v-else>
              <div class="row">
                <b>{{ t(`umbrellaEditor.layers.${row}`) }}</b>
                <button class="mini" :disabled="layerBusy !== null" @click="pickLayer(row)">{{ layerBusy === row ? t('umbrellaEditor.layers.saving') : layerOf(row)?.image ? t('umbrellaEditor.layers.replace') : t('umbrellaEditor.layers.choose') }}</button>
                <button v-if="layerOf(row)" class="mini danger" :aria-label="`${t('umbrellaEditor.layers.remove')} · ${t(`umbrellaEditor.layers.${row}`)}`" @click="removeLayer(row)">✕</button>
              </div>
              <template v-if="layerOf(row)?.image">
                <label class="row">{{ t('umbrellaEditor.layers.speed') }}
                  <input class="rot-slider" type="range" min="0" :max="PARALLAX_SPEED_MAX" step="0.05" :value="layerOf(row)!.speed ?? PARALLAX_DEFAULT_SPEED[row]" @input="setLayer(row, 'speed', +($event.target as HTMLInputElement).value)" />
                  <span class="menu-count">{{ (layerOf(row)!.speed ?? PARALLAX_DEFAULT_SPEED[row]).toFixed(2) }}×</span>
                </label>
                <label class="row">{{ t('umbrellaEditor.layers.follows') }}
                  <select class="field" :value="layerOf(row)!.axis ?? 'both'" @change="setLayer(row, 'axis', ($event.target as HTMLSelectElement).value === 'both' ? undefined : (($event.target as HTMLSelectElement).value as 'x' | 'y'))">
                    <option value="both">{{ t('umbrellaEditor.layers.axisBoth') }}</option>
                    <option value="x">{{ t('umbrellaEditor.layers.axisX') }}</option>
                    <option value="y">{{ t('umbrellaEditor.layers.axisY') }}</option>
                  </select>
                </label>
                <label class="row">{{ t('umbrellaEditor.layers.drift') }}
                  <input class="field num" type="number" min="0" :max="PARALLAX_DRIFT_MAX" step="5" :value="layerOf(row)!.drift ?? 0" @change="setLayer(row, 'drift', layerNum(($event.target as HTMLInputElement).value, 0, PARALLAX_DRIFT_MAX) || undefined)" />
                  <select class="field" :aria-label="t('umbrellaEditor.layers.direction')" :value="layerOf(row)!.driftDir ?? 'left'" @change="setLayer(row, 'driftDir', ($event.target as HTMLSelectElement).value as 'left')">
                    <option v-for="d in ['left', 'right', 'up', 'down']" :key="d" :value="d">{{ t(`umbrellaEditor.layers.${d}`) }}</option>
                  </select>
                </label>
                <label class="row">{{ t('umbrellaEditor.layers.size') }}
                  <input class="field num" type="number" min="0.1" max="10" step="0.1" :value="layerOf(row)!.scale ?? 1" @change="setLayer(row, 'scale', layerNum(($event.target as HTMLInputElement).value, 0.1, 10))" />
                </label>
                <label class="row">{{ t('umbrellaEditor.layers.offset') }}
                  <input class="field num" type="number" step="10" :value="layerOf(row)!.offsetY ?? 0" @change="setLayer(row, 'offsetY', layerNum(($event.target as HTMLInputElement).value, -100000, 100000) || undefined)" />
                </label>
                <label class="row">{{ t('umbrellaEditor.layers.opacity') }}
                  <input class="rot-slider" type="range" min="0" max="1" step="0.05" :value="layerOf(row)!.opacity ?? 1" @input="setLayer(row, 'opacity', +($event.target as HTMLInputElement).value === 1 ? undefined : +($event.target as HTMLInputElement).value)" />
                </label>
                <label class="check"><input type="checkbox" :checked="!!layerOf(row)!.repeatY" @change="setLayer(row, 'repeatY', ($event.target as HTMLInputElement).checked || undefined)" /> {{ t('umbrellaEditor.layers.repeatY') }}</label>
                <label class="check"><input type="checkbox" :checked="!!layerOf(row)!.hidden" @change="setLayer(row, 'hidden', ($event.target as HTMLInputElement).checked || undefined)" /> {{ t('umbrellaEditor.layers.hidden') }}</label>
              </template>
            </template>
          </div>
          <input ref="layerPicker" type="file" :accept="IMAGE_ACCEPT" hidden @change="onLayerFile" />
        </template>

        <div class="head">{{ t('umbrellaEditor.selectionTitle') }}</div>
        <template v-if="multi.length > 1">
          <template v-if="selectedCoinGroup !== undefined">
            <div class="kind">{{ t('umbrellaEditor.coinGroup', { n: multi.length }) }}</div>
            <p class="hint">{{ t('umbrellaEditor.coinGroupHint') }}</p>
            <p class="hint">{{ t('umbrellaEditor.coinGroupResize') }}</p>
            <div class="row actions">
              <button class="btn" @click="pickSingleCoins">⬚ {{ t('umbrellaEditor.coinGroupOpen') }}</button>
            </div>
          </template>
          <template v-else>
            <div class="kind">{{ t('umbrellaEditor.multiSelected', { n: multi.length }) }}</div>
            <p class="hint">{{ t('umbrellaEditor.multiHint') }}</p>
            <p v-if="knobCoins" class="hint">{{ t('umbrellaEditor.coinGroupResize') }}</p>
          </template>
          <div class="row actions">
            <button class="btn" @click="runCmd('duplicate')">⧉ {{ t('umbrellaEditor.cmd.duplicate') }} <kbd>{{ cmdKeys('duplicate') }}</kbd></button>
            <button class="btn red" @click="runCmd('delete')">🗑 {{ t('umbrellaEditor.cmd.delete') }} <kbd>{{ cmdKeys('delete') }}</kbd></button>
          </div>
        </template>
        <p v-else-if="!selected" class="hint">{{ t(selection?.type === 'spawn' ? 'umbrellaEditor.spawnSelected' : openGroup !== null ? 'umbrellaEditor.coinGroupPicking' : 'umbrellaEditor.nothingSelected') }}</p>
        <p v-if="selected?.group === 'coins' && openGroup !== null" class="hint">{{ t('umbrellaEditor.coinGroupPicking') }}</p>
        <template v-if="selection?.type === 'spawn'">
          <div class="pair">
            <label class="row">x <input v-model.number="level.spawn.x" class="field num" type="number" /></label>
            <label class="row">y <input v-model.number="level.spawn.y" class="field num" type="number" /></label>
          </div>
          <label class="check" :title="t('umbrellaEditor.spawnOpenHint')">
            <input type="checkbox" :checked="!!level.spawnOpen" @change="setSpawnOpen(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.spawnOpen') }}
          </label>
        </template>
        <template v-if="selected">
          <div class="kind">{{ selectedKind === 'picture' ? 'Picture board' : selectedKind === 'lesson' ? 'Controls board' : selectedGate?.instant ? t(`umbrellaEditor.tool.${selectedGate.link !== undefined ? 'room-trigger' : 'room-start'}`) : t(`umbrellaEditor.kind.${selectedKind}`) }}</div>
          <div class="pair">
            <label v-for="k in rectKeys" :key="k" class="row">{{ k }}
              <input class="field num" type="number" :value="Math.round((selected.ent as unknown as Record<string, number>)[k]!)" @change="setRect(k, +($event.target as HTMLInputElement).value)" />
            </label>
          </div>

          <div v-if="selectedInset" class="row rot" :title="t('umbrellaEditor.prop.insetHint')">
            <span>{{ t('umbrellaEditor.prop.inset') }}</span>
            <input class="rot-slider" type="range" min="-60" max="60" step="1" :value="selectedInset.inset ?? 0" @input="setInset(+($event.target as HTMLInputElement).value)" />
            <input class="field num" type="number" min="-200" max="200" step="1" :aria-label="t('umbrellaEditor.prop.inset')" :value="selectedInset.inset ?? 0" @change="setInset(+($event.target as HTMLInputElement).value)" />
          </div>

          <template v-if="selectedPlatform">
            <label class="check"><input type="checkbox" :checked="!!selectedPlatform.finish" @change="setFinish(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.finish') }}</label>
            <label v-if="!selectedPlatform.finish" class="check"><input type="checkbox" :checked="!!selectedPlatform.cloud" @change="setFlag(selectedPlatform, 'cloud', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.tool.cloud') }}</label>
            <label v-if="selectedPlatform.cloud && !selectedPlatform.finish" class="check" :title="t('umbrellaEditor.prop.vanishHint')"><input type="checkbox" :checked="!!selectedPlatform.vanish" @change="setVanish(selectedPlatform, ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.vanish') }}</label>
            <label v-if="selectedPlatform.vanish" class="check"><input type="checkbox" :checked="!!selectedPlatform.camouflage" @change="setFlag(selectedPlatform, 'camouflage', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.camouflage') }}</label>
            <p v-if="selectedPlatform.vanish" class="hint">{{ t('umbrellaEditor.prop.vanishHint') }}</p>
            <label v-if="selectedPlatform.vanish" class="row" :title="t('umbrellaEditor.prop.returnAfterHint')">{{ t('umbrellaEditor.prop.returnAfter') }}
              <input class="field num" type="number" min="0" max="600" step="0.5" :value="selectedPlatform.returnAfter ?? ''" placeholder="0" @change="setReturnAfter(selectedPlatform, ($event.target as HTMLInputElement).value)" />
            </label>
            <template v-if="canLedge(selectedPlatform)">
              <label class="check" :title="t('umbrellaEditor.prop.oneWayHint')"><input type="checkbox" :checked="!!selectedPlatform.oneWay" @change="setLedge(selectedPlatform, 'oneWay', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.oneWay') }}</label>
              <label class="check" :title="t('umbrellaEditor.prop.dropThroughHint')"><input type="checkbox" :checked="!!selectedPlatform.dropThrough" @change="setLedge(selectedPlatform, 'dropThrough', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.dropThrough') }}</label>
            </template>
            <div v-if="!selectedPlatform.finish" class="row rot">
              <span>{{ t('umbrellaEditor.prop.rotation') }}</span>
              <input class="rot-slider" type="range" min="-180" max="180" step="1" :value="selectedPlatform.angle ?? 0" @input="setAngle(selectedPlatform, +($event.target as HTMLInputElement).value)" />
              <input class="field num" type="number" min="-180" max="180" step="1" :value="selectedPlatform.angle ?? 0" @change="setAngle(selectedPlatform, +($event.target as HTMLInputElement).value)" />
              <button type="button" class="rot-reset" :aria-label="t('umbrellaEditor.prop.rotationReset')" :title="t('umbrellaEditor.prop.rotationReset')" @click="setAngle(selectedPlatform, 0)">0°</button>
            </div>
            <label v-if="!selectedPlatform.finish && !selectedPlatform.cloud" class="check" :title="t('umbrellaEditor.prop.lockHint')"><input type="checkbox" :checked="!!selectedPlatform.lock" @change="setFlag(selectedPlatform, 'lock', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.lock') }}</label>
            <p v-if="selectedPlatform.lock && !selectedPlatform.finish" class="hint">{{ t('umbrellaEditor.prop.lockHint') }}</p>
            <label v-if="!selectedPlatform.finish" class="check" :title="t('umbrellaEditor.prop.slipperyHint')"><input type="checkbox" :checked="!!selectedPlatform.slippery" @change="setFlag(selectedPlatform, 'slippery', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.slippery') }}</label>
            <p v-if="selectedPlatform.slippery && !selectedPlatform.finish" class="hint">{{ t('umbrellaEditor.prop.slipperyHint') }}</p>
            <label v-if="selectedPlatform.cloud && !selectedPlatform.finish" class="check"><input type="checkbox" :checked="!!selectedPlatform.outline" @change="setFlag(selectedPlatform, 'outline', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.cloudOutline') }}</label>
          </template>

          <template v-if="selectedKey">
            <p class="hint">{{ t('umbrellaEditor.prop.keyHint') }}</p>
            <label class="row">{{ t('umbrellaEditor.prop.rotation') }}
              <select class="field" :value="selectedKey.angle ?? 0" @change="setKeyAngle(selectedKey, +($event.target as HTMLSelectElement).value)">
                <option v-for="a in KEY_ANGLES" :key="a" :value="a">{{ a }}°</option>
              </select>
            </label>
          </template>
          <template v-if="selectedChest">
            <p class="hint">{{ t('umbrellaEditor.prop.chestHint') }}</p>
            <label class="row">{{ t('umbrellaEditor.prop.chestGold') }}
              <input class="field num" type="number" min="0" :max="CHEST_MAX" step="100" :value="selectedChest.gold ?? CHEST_GOLD" @change="setChestAmount(selectedChest, 'gold', ($event.target as HTMLInputElement).value)" />
            </label>
            <label class="row">{{ t('umbrellaEditor.prop.chestBonus') }}
              <input class="field num" type="number" min="0" :max="CHEST_MAX" step="50" :value="selectedChest.bonus ?? CHEST_BONUS" @change="setChestAmount(selectedChest, 'bonus', ($event.target as HTMLInputElement).value)" />
            </label>
          </template>
          <template v-if="selectedLadder">
            <div class="head">{{ t('umbrellaEditor.ladderWarp.title') }}</div>
            <p class="hint">{{ t('umbrellaEditor.ladderWarp.hint') }}</p>
            <label class="row">{{ t('umbrellaEditor.ladderWarp.placement') }}
              <select class="field" :value="warpPointValue" @change="setWarpPoint(($event.target as HTMLSelectElement).value)">
                <option value="">{{ t('umbrellaEditor.ladderWarp.none') }}</option>
                <option v-for="pt in LADDER_POINTS" :key="pt" :value="pt">{{ t(`umbrellaEditor.ladderWarp.${pt}`) }}</option>
              </select>
            </label>
            <label v-if="warpPointValue" class="row">{{ t('umbrellaEditor.ladderWarp.leadsTo') }}
              <select class="field" :value="warpTargetValue" @change="setWarpTarget(($event.target as HTMLSelectElement).value)">
                <option value="">{{ t('umbrellaEditor.ladderWarp.none') }}</option>
                <option v-for="o in warpTargetOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </label>
            <label v-if="selectedLadder.warps" class="check"><input type="checkbox" :checked="!selectedLadder.warpCut" @change="setWarpFade(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.warpFade') }}</label>
          </template>

          <template v-if="selectedWind">
            <label class="row">{{ t('umbrellaEditor.prop.direction') }}
              <select v-model="selectedWind.dir" class="field">
                <option v-for="d in (['up', 'down', 'left', 'right'] as const)" :key="d" :value="d">{{ t(`umbrellaEditor.dir.${d}`) }}</option>
              </select>
            </label>
            <label class="row">{{ t('umbrellaEditor.prop.speed') }} <input v-model.number="selectedWind.speed" class="field num" type="number" min="0" step="10" /></label>
            <input v-model.number="selectedWind.speed" type="range" min="0" max="1500" step="10" :aria-label="t('umbrellaEditor.prop.speed')" />
            <label class="check"><input type="checkbox" :checked="!!selectedWind.super" @change="setFlag(selectedWind, 'super', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.kind.super') }}</label>
            <label class="check"><input type="checkbox" :checked="!!selectedWind.gust" @change="setGust(selectedWind, ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.gust') }}</label>
            <template v-if="selectedWind.gust">
              <label class="row">{{ t('umbrellaEditor.prop.gustBlow') }}
                <input class="field num" type="number" min="0.1" :max="GUST_MAX_BLOW" step="0.1" :value="selectedWind.gust.blow" @change="setGustTime(selectedWind, 'blow', ($event.target as HTMLInputElement).value)" />
              </label>
              <label class="row">{{ t('umbrellaEditor.prop.gustCalm') }}
                <input class="field num" type="number" min="0" :max="GUST_MAX_CALM" step="0.1" :value="selectedWind.gust.calm" @change="setGustTime(selectedWind, 'calm', ($event.target as HTMLInputElement).value)" />
              </label>
              <label class="row">{{ t('umbrellaEditor.prop.gustDelay') }}
                <input class="field num" type="number" min="0" :max="GUST_MAX_DELAY" step="0.1" :value="selectedWind.gust.delay ?? 0" @change="setGustTime(selectedWind, 'delay', ($event.target as HTMLInputElement).value)" />
              </label>
              <p class="hint">{{ t('umbrellaEditor.gustHint') }}</p>
            </template>
          </template>

          <template v-if="selectedPlatform || selectedWind">
            <div class="head">{{ t('umbrellaEditor.switchTitle') }}</div>
            <label class="row">{{ t('umbrellaEditor.prop.switchedBy') }}
              <select class="field" :value="(selectedPlatform ?? selectedWind)!.channel ?? ''" @change="setChannel((selectedPlatform ?? selectedWind)!, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ t('umbrellaEditor.prop.noSwitch') }}</option>
                <option v-for="c in CHANNELS" :key="c" :value="c" :style="{ color: channelColor(c) }">● {{ t('umbrellaEditor.prop.channel', { n: c }) }}</option>
              </select>
            </label>
            <template v-if="selectedPlatform && selectedPlatform.channel !== undefined">
              <label v-if="!selectedPlatform.finish && !selectedPlatform.cloud" class="check"><input type="checkbox" :checked="!!selectedPlatform.closing" @change="setClosing(selectedPlatform, ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.closingDoor') }}</label>
              <p v-if="selectedPlatform.closing" class="hint">{{ t('umbrellaEditor.closingHint') }}</p>
              <label v-if="!selectedPlatform.closing" class="row">{{ t('umbrellaEditor.prop.switchEffect') }}
                <select class="field" :value="selectedPlatform.switchMotion ? 'motion' : 'presence'" @change="setFlag(selectedPlatform, 'switchMotion', ($event.target as HTMLSelectElement).value === 'motion')">
                  <option value="presence">{{ t('umbrellaEditor.prop.effectPresence') }}</option>
                  <option value="motion">{{ t('umbrellaEditor.prop.effectMotion') }}</option>
                </select>
              </label>
              <label v-if="!selectedPlatform.closing" class="row">{{ t(selectedPlatform.switchMotion ? 'umbrellaEditor.prop.platformMoves' : 'umbrellaEditor.prop.platformShows') }}
                <select class="field" :value="selectedPlatform.whenOff ? 'off' : 'on'" @change="setFlag(selectedPlatform, 'whenOff', ($event.target as HTMLSelectElement).value === 'off')">
                  <option value="on">{{ t('umbrellaEditor.prop.whileOn') }}</option>
                  <option value="off">{{ t('umbrellaEditor.prop.whileOff') }}</option>
                </select>
              </label>
            </template>
            <template v-if="selectedWind && selectedWind.channel !== undefined">
              <p class="hint">{{ t('umbrellaEditor.switchedWindHint') }}</p>
              <label class="row">{{ t('umbrellaEditor.prop.direction') }}
                <select class="field" :value="selectedWind.switched?.dir ?? ''" @change="setSwitchedDir(selectedWind, ($event.target as HTMLSelectElement).value)">
                  <option value="">{{ t('umbrellaEditor.prop.same') }}</option>
                  <option v-for="d in (['up', 'down', 'left', 'right'] as const)" :key="d" :value="d">{{ t(`umbrellaEditor.dir.${d}`) }}</option>
                </select>
              </label>
              <label class="row">{{ t('umbrellaEditor.prop.speed') }}
                <input class="field num" type="number" min="0" step="10" :placeholder="t('umbrellaEditor.prop.same')" :value="selectedWind.switched?.speed ?? ''" @change="setSwitchedSpeed(selectedWind, ($event.target as HTMLInputElement).value)" />
              </label>
              <p class="hint">{{ t('umbrellaEditor.speedZeroHint') }}</p>
            </template>
          </template>

          <template v-if="selectedStar">
            <label class="row">{{ t('umbrellaEditor.prop.shape') }}
              <select class="field" :value="selectedStar.shape ?? DEFAULT_COLLECT_SHAPE" @change="setShape(selectedStar, ($event.target as HTMLSelectElement).value as CollectShape)">
                <option v-for="sh in COLLECT_SHAPES" :key="sh" :value="sh">{{ t(`umbrellaEditor.shape.${sh}`) }}</option>
              </select>
            </label>
          </template>
          <template v-if="selectedMedallion">
            <label class="row">{{ t('umbrellaEditor.prop.medallionColor') }}
              <select class="field" :value="selectedMedallion.color" @change="setMedallionColor(selectedMedallion, ($event.target as HTMLSelectElement).value as MedallionColor)">
                <option v-for="c in MEDALLION_COLORS" :key="c" :value="c">{{ t(`umbrella.medallion.${c}`) }}</option>
              </select>
            </label>
          </template>
          <template v-if="selectedGate">
            <label class="row">{{ t('umbrellaEditor.prop.gateTo') }}
              <select :value="selectedGate.link !== undefined ? `g${selectedGate.link}` : `l${selectedGate.to}`" class="field" @change="setGateTarget(($event.target as HTMLSelectElement).value)">
                <option v-for="o in gateLinkOptions" :key="`g${o.i}`" :value="`g${o.i}`">{{ t('umbrellaEditor.prop.gateLinkN', { n: o.i + 1 }) }}</option>
                <option v-for="g in gateTargets" :key="`l${g.id}`" :value="`l${g.id}`">{{ g.label }}</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" :checked="!!selectedGate.instant" @change="setInstant(selectedGate, ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.gateInstant') }}</label>
            <template v-if="selectedGate.instant && selectedGate.link !== undefined">
              <label class="row">{{ t('umbrellaEditor.prop.warpTrigger') }}
                <select class="field" :value="selectedGate.channel ?? ''" @change="setWarpChannel(selectedGate, ($event.target as HTMLSelectElement).value)">
                  <option value="">{{ t('umbrellaEditor.prop.warpTouch') }}</option>
                  <option v-for="c in CHANNELS" :key="c" :value="c" :style="{ color: channelColor(c) }">● {{ t('umbrellaEditor.prop.channel', { n: c }) }}</option>
                </select>
              </label>
              <label class="check"><input type="checkbox" :checked="!selectedGate.cut" @change="setFlag(selectedGate, 'cut', !($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.warpFade') }}</label>
              <label class="check"><input type="checkbox" :checked="!!selectedGate.arriveOpen" @change="setFlag(selectedGate, 'arriveOpen', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.gateArriveOpen') }}</label>
              <label class="check"><input type="checkbox" :checked="!!selectedGate.visible" @change="setFlag(selectedGate, 'visible', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.timerVisible') }}</label>
            </template>
            <p class="hint">{{ t(selectedGate.instant ? 'umbrellaEditor.gateInstantHint' : 'umbrellaEditor.gateHint') }}</p>
          </template>
          <template v-if="selectedTimer">
            <label class="row">{{ t('umbrellaEditor.prop.timerSends') }}
              <select v-model.number="selectedTimer.channel" class="field">
                <option v-for="c in CHANNELS" :key="c" :value="c" :style="{ color: channelColor(c) }">● {{ t('umbrellaEditor.prop.channel', { n: c }) }}</option>
              </select>
            </label>
            <label class="row">{{ t('umbrellaEditor.prop.timerSeconds') }}
              <input v-model.number="selectedTimer.duration" class="field num" type="number" min="1" step="1" />
            </label>
            <label class="row">{{ t('umbrellaEditor.prop.timerStartedBy') }}
              <select class="field" :value="selectedTimer.trigger ?? ''" @change="setTimerTrigger(selectedTimer, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ t('umbrellaEditor.prop.timerNoButton') }}</option>
                <option v-for="c in timerTriggerChannels" :key="c" :value="c" :style="{ color: channelColor(c) }">● {{ t('umbrellaEditor.prop.channel', { n: c }) }}</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" :checked="!!selectedTimer.onCollision" @change="setFlag(selectedTimer, 'onCollision', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.timerOnCollision') }}</label>
            <label class="check"><input type="checkbox" :checked="!!selectedTimer.onRelease" @change="setFlag(selectedTimer, 'onRelease', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.timerOnRelease') }}</label>
            <label class="check"><input type="checkbox" :checked="!!selectedTimer.visible" @change="setFlag(selectedTimer, 'visible', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.timerVisible') }}</label>
            <p class="hint">{{ t('umbrellaEditor.timerHint', { s: selectedTimer.duration }) }}</p>
          </template>
          <template v-if="selectedButton">
            <label class="row">{{ t('umbrellaEditor.prop.channelLabel') }}
              <select v-model.number="selectedButton.channel" class="field">
                <option v-for="c in CHANNELS" :key="c" :value="c" :style="{ color: channelColor(c) }">● {{ t('umbrellaEditor.prop.channel', { n: c }) }}</option>
              </select>
            </label>
            <label class="row">{{ t('umbrellaEditor.prop.mode') }}
              <select class="field" :value="selectedButton.duration ? 'timed' : 'toggle'" @change="setButtonMode(selectedButton, ($event.target as HTMLSelectElement).value === 'timed')">
                <option value="toggle">{{ t('umbrellaEditor.prop.toggle') }}</option>
                <option value="timed">{{ t('umbrellaEditor.prop.timed') }}</option>
              </select>
            </label>
            <label v-if="selectedButton.duration" class="row">{{ t('umbrellaEditor.prop.seconds') }}
              <input v-model.number="selectedButton.duration" class="field num" type="number" min="0.5" step="0.5" />
            </label>
            <label class="check"><input type="checkbox" :checked="!!selectedButton.once" @change="setFlag(selectedButton, 'once', ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.once') }}</label>
            <p class="hint">{{ t(selectedButton.duration ? 'umbrellaEditor.timedHint' : 'umbrellaEditor.toggleHint', { s: selectedButton.duration ?? 0 }) }}</p>
          </template>
          <template v-if="cutsceneOwner">
            <div class="head">{{ t('umbrellaEditor.cutsceneTitle') }}</div>
            <label class="check"><input type="checkbox" :checked="!cutsceneOwner.cutscene?.off" @change="setCutsceneOn(cutsceneOwner, ($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.cutsceneOn') }}</label>
            <template v-if="!cutsceneOwner.cutscene?.off">
              <label v-for="k in (['pan', 'hold', 'open'] as const)" :key="k" class="row">{{ t(`umbrellaEditor.prop.cutscene_${k}`) }}
                <input class="field num" type="number" min="0" :max="DOOR_CUTSCENE_MAX" step="0.1" :placeholder="String(DOOR_CUTSCENE_DEFAULTS[k])" :value="cutsceneOwner.cutscene?.[k] ?? ''" @change="setCutsceneTime(cutsceneOwner, k, ($event.target as HTMLInputElement).value)" />
              </label>
            </template>
            <p class="hint">{{ t('umbrellaEditor.cutsceneHint') }}</p>
          </template>
          <template v-if="selected.group === 'deathZones'">
            <p class="hint">{{ t('umbrellaEditor.deathZoneHint') }}</p>
          </template>

          <template v-if="selectedCheckpoint">
            <p class="hint">{{ t('umbrellaEditor.checkpointHint') }}</p>
          </template>

          <template v-if="selectedArrow">
            <label class="row">{{ t('umbrellaEditor.prop.points') }}
              <span class="spike-turn">
                <button v-for="d in SPIKE_TURNS" :key="d.deg" class="mini" :class="{ on: (selectedArrow.angle ?? ARROW_DEFAULT_ANGLE) === d.deg }" :title="t(`umbrellaEditor.dir.${d.dir}`)" :aria-label="t(`umbrellaEditor.dir.${d.dir}`)" @click="setArrowAngle(d.deg)">{{ d.glyph }}</button>
                <input type="number" class="field" step="1" :aria-label="t('umbrellaEditor.prop.angle')" :value="selectedArrow.angle ?? ARROW_DEFAULT_ANGLE" @change="setArrowAngle(+($event.target as HTMLInputElement).value)" />°
              </span>
            </label>
            <label class="row col">
              <span>{{ t('umbrellaEditor.prop.size') }}: {{ selectedArrow.size }}</span>
              <input type="range" min="20" max="400" step="5" :value="selectedArrow.size" @input="selectedArrow.size = +($event.target as HTMLInputElement).value" />
            </label>
          </template>

          <template v-if="selectedLesson">
            <label class="row col">Lesson
              <select class="field" :value="selectedLesson.kind" @change="setLessonKind(($event.target as HTMLSelectElement).value as LessonKind)">
                <option v-for="k in LESSON_KINDS" :key="k" :value="k">{{ LESSON_NAMES[k] }}</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" :checked="selectedLesson.ropes === true" @change="setRopes(($event.target as HTMLInputElement).checked)" /> Hang from ropes (sways in the wind)</label>
            <p class="hint">An animated lesson, standing or (with the switch above) hung from two ropes. Touch players see the finger on the infinity line and the umbrella button; keyboard players see their own keys (arrows and letters, the umbrella key). Place the three in a row in level 1: move, then auto-open, then open / close.</p>
          </template>

          <template v-if="selectedPicture">
            <div
              class="img-drop"
              :class="{ hot: dropHot, busy: pictureBusy }"
              role="button"
              tabindex="0"
              @dragover.prevent="dropHot = true"
              @dragleave="dropHot = false"
              @drop.prevent="onZoneDrop"
              @click="imagePicker?.click()"
              @keydown.enter.prevent="imagePicker?.click()"
            >
              <span v-if="pictureBusy">Saving the image…</span>
              <span v-else-if="selectedPicture.image">Drop another image to replace it, or click to choose one</span>
              <span v-else>Drop an image here, or click to choose one</span>
            </div>
            <input ref="imagePicker" type="file" :accept="IMAGE_ACCEPT" hidden @change="onPictureFile" />
            <div class="row rot">
              <span>{{ t('umbrellaEditor.prop.rotation') }}</span>
              <input class="rot-slider" type="range" min="-180" max="180" step="1" :value="selectedPicture.angle ?? 0" @input="setAngle(selectedPicture, +($event.target as HTMLInputElement).value)" />
              <input class="field num" type="number" min="-180" max="180" step="1" :value="selectedPicture.angle ?? 0" @change="setAngle(selectedPicture, +($event.target as HTMLInputElement).value)" />
              <button type="button" class="rot-reset" :aria-label="t('umbrellaEditor.prop.rotationReset')" :title="t('umbrellaEditor.prop.rotationReset')" @click="setAngle(selectedPicture, 0)">0°</button>
            </div>
            <label class="check"><input type="checkbox" :checked="selectedPicture.ropes === true" @change="setRopes(($event.target as HTMLInputElement).checked)" /> Hang from ropes (sways in the wind)</label>
            <label class="check"><input type="checkbox" :checked="selectedPicture.frame !== false" @change="setPictureFrame(($event.target as HTMLInputElement).checked)" /> Paper board around the image</label>
            <template v-if="selectedPicture.frame !== false">
              <label class="check"><input type="checkbox" :checked="selectedPicture.pad === 0" @change="setNoPadding(($event.target as HTMLInputElement).checked)" /> No padding: the image fills the board</label>
              <label v-if="selectedPicture.pad !== 0" class="row col">
                <span>Padding: {{ Math.round(pictureInset(selectedPicture)) }}</span>
                <input type="range" min="1" :max="PICTURE_PAD_MAX" step="1" :value="pictureInset(selectedPicture)" @input="setPadding(+($event.target as HTMLInputElement).value)" />
              </label>
            </template>
            <div class="pair">
              <button class="mini" :disabled="!selectedPicture.image" @click="fitPicture">Fit board to image</button>
              <button class="mini danger" :disabled="!selectedPicture.image" @click="removePictureImage">Remove image</button>
            </div>
            <p class="hint">The image is shrunk to a small WebP and stored on the levels bucket; the level keeps only its name. It reaches builds when levels are pulled.</p>
          </template>

          <template v-if="selectedHazard">
            <template v-if="selectedHazard.kind === 'pillar'">
              <label class="row">{{ t('umbrellaEditor.prop.touch') }}
                <select class="field" :value="contactOf(selectedHazard)" @change="setContact(selectedHazard, ($event.target as HTMLSelectElement).value as WalldorfContact)">
                  <option value="deadly" :style="{ color: WALLDORF_COLORS.deadly }">● {{ t('umbrellaEditor.prop.touchDeadly') }}</option>
                  <option value="solid" :style="{ color: WALLDORF_COLORS.solid }">● {{ t('umbrellaEditor.prop.touchSolid') }}</option>
                  <option value="bounce" :style="{ color: WALLDORF_COLORS.bounce }">● {{ t('umbrellaEditor.prop.touchBounce') }}</option>
                </select>
              </label>
              <p class="hint">{{ t(`umbrellaEditor.touchHint.${contactOf(selectedHazard)}`) }}</p>
              <label v-if="contactOf(selectedHazard) === 'bounce'" class="row col">
                <span>{{ t('umbrellaEditor.prop.bounce') }}: {{ selectedHazard.bounce ?? tuning.walldorfBounce }}</span>
                <input type="range" min="50" max="2000" step="10" :value="selectedHazard.bounce ?? tuning.walldorfBounce" @input="selectedHazard.bounce = +($event.target as HTMLInputElement).value" />
              </label>
              <template v-if="contactOf(selectedHazard) === 'deadly'">
                <label class="row">{{ t('umbrellaEditor.prop.armor') }}
                  <select class="field armor-select" :value="selectedHazard.armor ?? 'none'" @change="setArmor(selectedHazard, ($event.target as HTMLSelectElement).value)">
                    <option value="none">{{ t('umbrellaEditor.prop.armorNone') }}</option>
                    <option value="spiked">{{ t('umbrellaEditor.prop.armorSpiked') }}</option>
                    <option value="plated">{{ t('umbrellaEditor.prop.armorPlated') }}</option>
                  </select>
                </label>
                <label v-if="!selectedHazard.armor" class="row" :title="t('umbrellaEditor.prop.stompsHint')">{{ t('umbrellaEditor.prop.stomps') }}
                  <input class="field num" type="number" min="1" :max="MAX_STOMPS" step="1" :value="stompsOf(selectedHazard)" @change="setStomps(selectedHazard, +($event.target as HTMLInputElement).value)" />
                </label>
                <p v-if="!selectedHazard.armor" class="hint">{{ t('umbrellaEditor.prop.stompsHint') }}</p>
              </template>
            </template>
            <template v-if="selectedHazard.kind === 'spikes'">
              <div class="row rot">
                <span>{{ t('umbrellaEditor.prop.rotation') }}</span>
                <input class="rot-slider" type="range" min="0" :max="360 - SPIKE_STEP" :step="SPIKE_STEP" :aria-label="t('umbrellaEditor.prop.rotation')" :value="Math.round(spikeAngle(selectedHazard) / SPIKE_STEP) * SPIKE_STEP % 360" @input="setSpikeAngle(+($event.target as HTMLInputElement).value)" />
                <input class="field num" type="number" min="0" max="359" step="1" :aria-label="t('umbrellaEditor.prop.angle')" :value="spikeAngle(selectedHazard)" @change="setSpikeAngle(+($event.target as HTMLInputElement).value)" />
              </div>
              <label class="row">{{ t('umbrellaEditor.prop.points') }}
                <span class="spike-turn">
                  <button v-for="d in SPIKE_TURNS" :key="d.deg" class="mini" :class="{ on: spikeAngle(selectedHazard) === d.deg }" :title="t(`umbrellaEditor.dir.${d.dir}`)" :aria-label="t(`umbrellaEditor.dir.${d.dir}`)" @click="setSpikeAngle(d.deg)">{{ d.glyph }}</button>
                </span>
              </label>
            </template>
          </template>

          <template v-if="selectedMover">
            <div class="head">{{ t('umbrellaEditor.motionTitle') }}</div>
            <select class="field" :value="motionKind" :aria-label="t('umbrellaEditor.motionTitle')" @change="setMotionKind(($event.target as HTMLSelectElement).value as Motion['kind'])">
              <option v-for="k in motionKinds" :key="k" :value="k">{{ t(`umbrellaEditor.motion.${k}`) }}</option>
            </select>
            <label v-for="f in motionFields" :key="f.key" class="row col">
              <span v-if="f.deg" class="row">{{ fieldLabel(f) }}
                <input class="field num" type="number" :step="f.step" :value="fieldValue(f.key, f.def)" @change="setMotionDeg(f, +($event.target as HTMLInputElement).value)" />
              </span>
              <span v-else>{{ fieldLabel(f) }}: {{ fieldValue(f.key, f.def) }}</span>
              <input type="range" :min="f.min" :max="f.max" :step="f.step" :value="fieldValue(f.key, f.def)" @input="f.deg ? setMotionDeg(f, +($event.target as HTMLInputElement).value) : setMotionField(f.key, +($event.target as HTMLInputElement).value)" />
            </label>
            <label v-if="selectedMotion?.kind === 'lunge'" class="check" :title="t('umbrellaEditor.triggerHint')">
              <input type="checkbox" :checked="!!selectedMotion.trigger" @change="setTrigger(($event.target as HTMLInputElement).checked)" /> {{ t('umbrellaEditor.prop.trigger') }}
            </label>
            <button v-if="triggerIsCircle" type="button" class="btn" @click="makeZoneRect">{{ t('umbrellaEditor.zoneToRect') }}</button>
            <template v-if="selectedMotion?.kind === 'follow'">
              <label class="row">{{ t('umbrellaEditor.prop.followMode') }}
                <select class="field" :value="followMode" @change="setFollowMode(($event.target as HTMLSelectElement).value as FollowMode)">
                  <option v-for="f in FOLLOW_MODES" :key="f" :value="f">{{ t(`umbrellaEditor.followMode.${f}`) }}</option>
                </select>
              </label>
              <p class="hint">{{ t(`umbrellaEditor.followHint.${followMode}`) }}</p>
            </template>
            <p v-if="motionKind !== 'static' && (selectedMotion?.kind !== 'follow' || followMode === 'path')" class="hint">{{ t('umbrellaEditor.pathHint') }}</p>
          </template>
          <div class="row actions">
            <button class="btn" @click="runCmd('duplicate')">⧉ {{ t('umbrellaEditor.cmd.duplicate') }} <kbd>{{ cmdKeys('duplicate') }}</kbd></button>
            <button class="btn red" @click="runCmd('delete')">🗑 {{ t('umbrellaEditor.cmd.delete') }} <kbd>{{ cmdKeys('delete') }}</kbd></button>
          </div>
        </template>
      </aside>
    </div>

    <!-- Open: the player's saved levels and the campaign (a campaign level opens as a copy). -->
    <div v-if="dialog === 'open'" class="modal-back" @pointerdown.self="dialog = null">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="t('umbrellaEditor.cmd.open')">
        <div class="row"><b>{{ t('umbrellaEditor.cmd.open') }}</b><button class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <div class="tabs" role="tablist">
          <button role="tab" class="tab" :class="{ on: openTab === 'mine' }" :aria-selected="openTab === 'mine'" @click="openTab = 'mine'">{{ t('umbrellaEditor.myLevels') }}</button>
          <button role="tab" class="tab" :class="{ on: openTab === 'campaign' }" :aria-selected="openTab === 'campaign'" @click="openTab = 'campaign'">{{ t('umbrellaEditor.campaignLevels') }}</button>
        </div>
        <ul v-if="openTab === 'mine'" class="pick-list">
          <li v-for="n in libraryNames" :key="n" class="pick-row">
            <span class="order-name">{{ n }}</span>
            <button class="btn blue" @click="openSaved(n)">{{ t('umbrellaEditor.openBtn') }}</button>
            <button class="btn red" :aria-label="t('umbrellaEditor.deleteBtn', { name: n })" @click="deleteSaved(n)">🗑</button>
          </li>
          <li v-if="!libraryNames.length" class="hint">{{ t('umbrellaEditor.noSaved') }}</li>
        </ul>
        <ul v-else class="pick-list">
          <li v-for="c in campaignOptions" :key="c.id" class="pick-row">
            <span class="order-name">{{ c.label }}</span>
            <button class="btn blue" @click="openCampaign(c.id)">{{ t('umbrellaEditor.openBtn') }}</button>
          </li>
        </ul>
        <p v-if="openTab === 'campaign' && !designer" class="hint">{{ t('umbrellaEditor.campaignCopyHint') }}</p>
      </div>
    </div>

    <!-- History: the versions kept of the open level, one per day (designer tools are English). -->
    <div v-if="dialog === 'history'" class="modal-back" @pointerdown.self="dialog = null">
      <div class="modal narrow" role="dialog" aria-modal="true" aria-label="History">
        <div class="row"><b>History · {{ historyLabel }}</b><button class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <div class="tabs" role="tablist">
          <button role="tab" class="tab" :class="{ on: historyTab === 'days' }" :aria-selected="historyTab === 'days'" @click="historyTab = 'days'">One per day</button>
          <button role="tab" class="tab" :class="{ on: historyTab === 'saves' }" :aria-selected="historyTab === 'saves'" @click="historyTab = 'saves'">Last {{ SAVE_LIMIT }} saves</button>
        </div>
        <p class="hint">{{ historyTab === 'days' ? 'One version per day, the latest edit of that day.' : `Every save, the last ${SAVE_LIMIT} of this level.` }} Loading one opens it in the editor; nothing is replaced until you save or overwrite.</p>
        <p v-if="historyNote" class="warn">⚠ {{ historyNote }}</p>
        <ul v-if="historyTab === 'days'" class="pick-list">
          <li v-for="v in historyRows" :key="v.day" class="pick-row">
            <span class="order-name">{{ historyWhen(v) }} <small>{{ v.source === 'server' ? 'server' : 'this browser' }}</small></span>
            <button class="btn blue" :disabled="historyBusy" @click="loadVersion(v)">Load</button>
          </li>
          <li v-if="historyBusy && !historyRows.length" class="hint">Reading the history…</li>
          <li v-else-if="!historyRows.length" class="hint">No older versions yet: they are kept from the next edit on.</li>
        </ul>
        <ul v-else class="pick-list">
          <li v-for="v in saveRows" :key="v.editedAt" class="pick-row">
            <span class="order-name">{{ saveWhen(v) }} <small>{{ v.source === 'server' ? 'server' : 'this browser' }}</small></span>
            <button class="btn blue" :disabled="historyBusy" @click="loadSave(v)">Load</button>
          </li>
          <li v-if="historyBusy && !saveRows.length" class="hint">Reading the history…</li>
          <li v-else-if="!saveRows.length" class="hint">No saves kept yet: they are kept from the next save on.</li>
        </ul>
      </div>
    </div>

    <div v-if="dialog === 'share'" class="modal-back" @pointerdown.self="dialog = null">
      <div class="modal narrow" role="dialog" aria-modal="true" :aria-label="t('umbrellaEditor.shareTitle')">
        <div class="row"><b>{{ t('umbrellaEditor.shareTitle') }}</b><button class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <p class="hint">{{ t('umbrellaEditor.shareHint') }}</p>
        <p v-if="problems.length" class="warn">⚠ {{ problems[0] }}</p>
        <input class="field link" readonly :value="shareUrl" :aria-label="t('umbrellaEditor.shareTitle')" @focus="($event.target as HTMLInputElement).select()" />
        <div class="row">
          <span class="status">{{ shareCopied ? t('umbrellaEditor.copied') : '' }}</span>
          <button class="btn blue" @click="copyShare">📋 {{ t('umbrellaEditor.copyLink') }}</button>
        </div>
      </div>
    </div>

    <div v-if="dialog === 'submit'" class="modal-back" @pointerdown.self="dialog = null">
      <div class="modal narrow" role="dialog" aria-modal="true" :aria-label="t('umbrellaEditor.submitTitle')">
        <div class="row"><b>{{ t('umbrellaEditor.submitTitle') }}</b><button class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <p class="rule">{{ t('umbrellaEditor.submitRule', { n: quota?.limit ?? 5 }) }}</p>
        <p v-if="submitLeft !== null" class="hint">{{ t('umbrellaEditor.submitLeft', { n: submitLeft }) }}</p>
        <p v-if="submitLeft === 0" class="hint">{{ t('umbrellaEditor.submitOverwriteHint') }}</p>
        <label class="row col">{{ t('umbrellaEditor.levelName') }} <input v-model="levelName" class="field" maxlength="40" /></label>
        <label class="row col">{{ t('umbrellaEditor.authorName') }} <input v-model="author" class="field" maxlength="24" :placeholder="t('umbrellaEditor.authorPlaceholder')" /></label>
        <p v-for="p in problems" :key="p" class="warn">⚠ {{ p }}</p>
        <p v-if="submitState === 'done'" class="ok">✓ {{ t('umbrellaEditor.submitDone') }}</p>
        <p v-else-if="submitState === 'updated'" class="ok">✓ {{ t('umbrellaEditor.submitUpdated') }}</p>
        <p v-else-if="submitState === 'taken'" class="warn">⚠ {{ t('umbrellaEditor.submitTaken') }}</p>
        <p v-else-if="submitState === 'limit'" class="warn">⚠ {{ t('umbrellaEditor.submitLimit', { date: resetDate }) }}</p>
        <p v-else-if="submitState === 'error'" class="warn">⚠ {{ t('umbrellaEditor.submitError') }}</p>
        <div class="row">
          <span class="grow" />
          <button
            class="btn green"
            :disabled="submitState === 'sending' || submitState === 'done' || submitState === 'updated' || !levelName.trim() || problems.length > 0"
            @click="onSubmit()"
          >🌐 {{ t(submitState === 'sending' ? 'umbrellaEditor.submitting' : 'umbrellaEditor.submitBtn') }}</button>
        </div>
      </div>
    </div>

 <ConfirmModal
      v-if="prefabAsk"
      icon="🗑"
      danger
      :title="t('umbrellaEditor.prefabs.deleteTitle')"
      :message="t('umbrellaEditor.prefabs.deleteText', { name: prefabAsk.name })"
      :facts="[{ label: t('umbrellaEditor.prefabs.elements'), value: String(prefabSize(prefabAsk)) }]"
      :confirm-label="t('umbrellaEditor.cmd.delete')"
      :cancel-label="t('cancel')"
      @confirm="confirmDeletePrefab"
      @cancel="prefabAsk = null"
    />

    <div v-if="ctxMenu" class="menu-list ctx-menu" role="menu" :style="{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }" @contextmenu.prevent>
      <button class="menu-item" role="menuitem" @click="runCtx('copy')">
        <span class="menu-check" />
        <span class="menu-label">{{ cmdLabel('copy') }}</span>
        <kbd>{{ cmdKeys('copy') }}</kbd>
      </button>
      <button class="menu-item" role="menuitem" @click="runCtx('cut')">
        <span class="menu-check" />
        <span class="menu-label">{{ cmdLabel('cut') }}</span>
        <kbd>{{ cmdKeys('cut') }}</kbd>
      </button>
      <button class="menu-item" role="menuitem" @click="runCtx('savePrefab')">
        <span class="menu-check">⧉</span>
        <span class="menu-label">{{ cmdLabel('savePrefab') }}</span>
      </button>
      <button class="menu-item" role="menuitem" @click="runCtx('duplicate')">
        <span class="menu-check" />
        <span class="menu-label">{{ cmdLabel('duplicate') }}</span>
        <kbd>{{ cmdKeys('duplicate') }}</kbd>
      </button>
      <div class="menu-sep" role="separator" />
      <button class="menu-item" role="menuitem" @click="runCtx('delete')">
        <span class="menu-check" />
        <span class="menu-label">{{ cmdLabel('delete') }}</span>
        <kbd>{{ cmdKeys('delete') }}</kbd>
      </button>
    </div>

    <div v-if="dialog === 'prefab'" class="modal-back" @pointerdown.self="dialog = null">
      <form class="modal narrow" role="dialog" aria-modal="true" :aria-label="t('umbrellaEditor.prefabs.title')" @submit.prevent="onSavePrefab">
        <div class="row"><b>{{ t('umbrellaEditor.prefabs.title') }}</b><button type="button" class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <label class="row col">{{ t('umbrellaEditor.prefabs.nameLabel') }}
          <input ref="prefabNameInput" v-model="prefabName" class="field" maxlength="60" @keydown.esc.prevent="dialog = null" />
        </label>
        <p class="hint">{{ t('umbrellaEditor.prefabs.saveHint', { n: selectedEntities().length }) }}</p>
        <div class="row">
          <span class="grow" />
          <button type="button" class="btn" @click="dialog = null">{{ t('cancel') }}</button>
          <button type="submit" class="btn green" :disabled="!prefabName.trim()">⧉ {{ t('umbrellaEditor.cmd.save') }}</button>
        </div>
      </form>
    </div>

 <ConfirmModal
      v-if="overwriteAsk"
      icon="↻"
      :title="t('umbrellaEditor.overwriteTitle')"
      :message="t('umbrellaEditor.overwriteText')"
      :facts="[{ label: t('umbrellaEditor.levelName'), value: levelName.trim() }, { label: t('umbrellaEditor.authorName'), value: author.trim() || t('umbrellaEditor.anonymous') }]"
      :confirm-label="t('umbrellaEditor.overwriteConfirm')"
      :cancel-label="t('umbrellaEditor.overwriteCancel')"
      @confirm="onSubmit(true)"
      @cancel="overwriteAsk = false"
    />

    <div v-if="dialog === 'keys'" class="modal-back" @pointerdown.self="dialog = null">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="t('umbrellaEditor.cmd.shortcuts')">
        <div class="row"><b>{{ t('umbrellaEditor.cmd.shortcuts') }}</b><button class="btn" :aria-label="t('umbrella.close')" @click="dialog = null">✕ <kbd>Esc</kbd></button></div>
        <div class="keys-grid">
          <section v-for="m in menus" :key="m.id">
            <div class="head">{{ m.id === 'campaign' ? 'Campaign' : t(`umbrellaEditor.menu.${m.id}`) }}</div>
            <template v-for="id in m.items" :key="id">
              <div v-if="id !== '-' && cmdKeys(id)" class="key-row"><span>{{ cmdLabel(id) }}</span><kbd>{{ cmdKeys(id) }}</kbd></div>
            </template>
          </section>
          <section>
            <div class="head">{{ t('umbrellaEditor.toolsTitle') }}</div>
            <div v-for="tl in TOOLS.filter((x) => !x.designer || designer)" :key="tl.id" class="key-row"><span>{{ toolLabel(tl.id) }}</span><kbd>{{ fmtKeys(tl.keys) }}</kbd></div>
            <div class="key-row"><span>{{ t('umbrellaEditor.nudge') }}</span><kbd>← ↑ → ↓</kbd></div>
          </section>
        </div>
      </div>
    </div>

    <div v-if="orderOpen" class="modal-back" @pointerdown.self="closeOrder">
      <div class="modal" role="dialog" aria-modal="true" aria-label="Campaign order">
        <div class="row">
          <div class="kind">Campaign order</div>
          <button class="btn" title="Close (Esc)" @click="closeOrder">✕ <kbd>Esc</kbd></button>
        </div>
        <p class="hint">Drag a level to its new position (or use ▲ ▼) — past a chapter row it moves into that chapter; ✎ names a level by its mechanic or theme. Chapters: ✎ rename, ▲ ▼ move the whole chapter, 🗑 delete it (its levels join the chapter before it), ☆ Start makes it the chapter a new player begins with. Drag a saved level from the right into the list to add it to the campaign; ✕ takes it out again; 🗑 deletes a level (asks first). 🎮 puts a level into the Playtest Build (one per round), which only the itch.io build plays.</p>
        <div class="order-cols">
          <ol class="order-list" @dragover.prevent @drop="onOrderDrop">
            <template v-for="(r, i) in orderRows" :key="r.kind === 'chapter' ? `ch:${r.id}` : r.e.id">
              <li
                v-if="r.kind === 'chapter'"
                class="order-row chapter-row"
                :class="{ before: dropAt === i, start: startDraft === r.id }"
                @dragover="onOrderDragOver($event, i)"
              >
                <input
                  v-if="renaming === i"
                  v-model="renameDraft"
                  class="field order-rename"
                  :maxlength="renameField === 'subtitle' ? 60 : 40"
                  :placeholder="renameField === 'subtitle' ? 'Subtitle on the chapter card, e.g. Into the storm' : `Chapter ${chapterNumber(i)}`"
                  :aria-label="renameField === 'subtitle' ? 'Chapter subtitle' : 'Chapter name'"
                  @keydown.enter.prevent="commitRename"
                  @keydown.escape.stop.prevent="renaming = null"
                  @blur="commitRename"
                  @vue:mounted="({ el }: { el: HTMLInputElement }) => el.focus()"
                />
                <span v-else class="order-name chapter-name" @dblclick="startRename(i)">
                  {{ chapterTitle(r, i) }}<small class="order-origin"> · {{ chapterSize(i) }} level{{ chapterSize(i) === 1 ? '' : 's' }}</small>
                  <small v-if="r.subtitle" class="chapter-sub" @dblclick.stop="startRename(i, 'subtitle')">“{{ r.subtitle }}”</small>
                </span>
                <button class="mini start-btn" :class="{ on: startDraft === r.id }" title="The game starts with this chapter" @click="startDraft = r.id">{{ startDraft === r.id ? '★' : '☆' }} Start</button>
                <button v-if="renaming !== i" class="mini" title="Rename the chapter (or double-click its name)" @click="startRename(i)">✎</button>
                <button v-if="renaming !== i" class="mini" :class="{ on: !!r.subtitle }" title="Subtitle on the chapter card (shown under “Chapter N” when its first level starts)" @click="startRename(i, 'subtitle')">💬</button>
                <button class="mini" :disabled="i === 0" title="Move the chapter up" @click="moveChapter(i, -1)">▲</button>
                <button class="mini" :disabled="isLastChapter(i)" title="Move the chapter down" @click="moveChapter(i, 1)">▼</button>
                <button class="mini danger" title="Delete the chapter (its levels stay in the campaign)" aria-label="Delete chapter" @click="deleteChapter(i)">🗑</button>
              </li>
              <li
                v-else
                class="order-row"
                :class="{ custom: !!r.e.custom, before: dropAt === i, after: dropAt === i + 1 && i === orderRows.length - 1, lifted: !!dragging && 'row' in dragging && dragging.row === i }"
                :draggable="renaming !== i"
                @dragstart="dragging = { row: i }"
                @dragend="dragging = null; dropAt = null"
                @dragover="onOrderDragOver($event, i)"
              >
                <span class="order-num">{{ levelNumber(i) }}</span>
                <input
                  v-if="renaming === i"
                  v-model="renameDraft"
                  class="field order-rename"
                  maxlength="40"
                  placeholder="Mechanic or theme, e.g. Wind tunnel"
                  aria-label="Level name"
                  @keydown.enter.prevent="commitRename"
                  @keydown.escape.stop.prevent="renaming = null"
                  @blur="commitRename"
                  @vue:mounted="({ el }: { el: HTMLInputElement }) => el.focus()"
                />
                <span v-else class="order-name" :title="orderOrigin(r.e)" @dblclick="startRename(i)">
                  {{ orderLabel(r.e) }}<small v-if="r.e.name" class="order-origin"> · {{ orderOrigin(r.e) }}</small>
                </span>
                <button v-if="renaming !== i" class="mini" title="Rename (or double-click the name)" @click="startRename(i)">✎</button>
                <button class="mini" :class="{ on: inJam(r.e.id) }" :title="inJam(r.e.id) ? 'In the Playtest Build' : 'Add to the Playtest Build'" @click="addToJam(r.e)">🎮</button>
                <button class="mini" :disabled="i === 1" title="Move up" @click="moveInOrder(i, i - 1)">▲</button>
                <button class="mini" :disabled="i === orderRows.length - 1" title="Move down" @click="moveInOrder(i, i + 2)">▼</button>
                <button v-if="r.e.custom" class="mini" title="Take out of the campaign (stays in Saved levels)" @click="removeFromOrder(i)">✕</button>
                <button class="mini danger" title="Delete this level from the campaign" aria-label="Delete level" @click="deleteFromOrder(i)">🗑</button>
              </li>
            </template>
            <li class="order-add"><button class="btn" title="A new, empty chapter at the end" @click="addChapter">＋ Chapter</button></li>
          </ol>
          <div class="order-pool">
            <div class="head jam-head">
              <input
                v-if="renaming === 'jam'"
                v-model="renameDraft"
                class="field order-rename"
                :maxlength="renameField === 'subtitle' ? 60 : 40"
                :placeholder="renameField === 'subtitle' ? 'Subtitle on the chapter card' : 'Playtest Build'"
                :aria-label="renameField === 'subtitle' ? 'Playtest Build subtitle' : 'Playtest Build name'"
                @keydown.enter.prevent="commitRename"
                @keydown.escape.stop.prevent="renaming = null"
                @blur="commitRename"
                @vue:mounted="({ el }: { el: HTMLInputElement }) => el.focus()"
              />
              <span v-else class="order-name" @dblclick="startRename('jam')">🎮 {{ jamNameDraft || 'Playtest Build' }} <small class="order-origin">· this round's itch.io build</small></span>
              <button v-if="renaming !== 'jam'" class="mini" title="Name this round (e.g. Round 3)" @click="startRename('jam')">✎</button>
              <button v-if="renaming !== 'jam'" class="mini" :class="{ on: !!jamSubtitleDraft }" :title="jamSubtitleDraft ? `Card subtitle: ${jamSubtitleDraft}` : 'Subtitle on the chapter card'" @click="startRename('jam', 'subtitle')">💬</button>
            </div>
            <div
              class="jam-list"
              :class="{ over: jamDropOver }"
              @dragover.prevent="jamDropOver = !!dragging"
              @dragleave="jamDropOver = false"
              @drop.stop="onJamDrop"
            >
              <div v-for="(j, k) in jamDraft" :key="j.id" class="order-row" :class="{ custom: !!j.level }">
                <span class="order-num">{{ k + 1 }}</span>
                <span class="order-name" :title="jamLabel(j)">{{ jamLabel(j) }}</span>
                <button class="mini" :disabled="k === 0" title="Move up" @click="moveJam(k, -1)">▲</button>
                <button class="mini" :disabled="k === jamDraft.length - 1" title="Move down" @click="moveJam(k, 1)">▼</button>
                <button class="mini" title="Take out of the Playtest Build" @click="jamDraft.splice(k, 1)">✕</button>
              </div>
              <p v-if="!jamDraft.length" class="hint">Drag campaign or saved levels here (or press 🎮): the levels the next playtest round ships. Only the itch.io build plays them; name it per round.</p>
            </div>
            <button class="btn" :disabled="!jamDraft.length" title="Play the Playtest Build as the itch.io build will (saves first)" @click="testJam">▶ Test Playtest Build</button>
            <div class="head">Saved levels</div>
            <div
              v-for="n in orderPool"
              :key="n"
              class="order-row custom"
              draggable="true"
              @dragstart="dragging = { lib: n }"
              @dragend="dragging = null; dropAt = null"
            >
              <span class="order-name">★ {{ n }}</span>
              <button class="mini" title="Add at the end of the campaign" @click="addToOrder(n)">+</button>
              <button class="mini" title="Add to the Playtest Build" @click="addSavedToJam(n)">🎮</button>
              <button class="mini danger" title="Delete this saved level" aria-label="Delete saved level" @click="deleteSaved(n)">🗑</button>
            </div>
            <p v-if="!orderPool.length" class="hint">No saved levels left to add — Save one first.</p>
          </div>
        </div>
        <div class="row">
          <button class="btn" title="The authored order in one chapter, without added levels (the Playtest Build stays)" @click="onOrderReset">Reset to original</button>
          <span class="grow" />
          <button class="btn" @click="closeOrder">Cancel</button>
          <button class="btn green" :disabled="!orderChanged" @click="onOrderSave">Save order</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.editor, .editor * {
  font-family: system-ui, sans-serif !important;
  font-variant: normal !important;
}
.editor {
  --ink: #e8ecf5;
  --muted: rgba(232, 236, 245, 0.62);
  --line: rgba(255, 255, 255, 0.12);
  --panel: #141a26;
  --raised: #1c2433;
  --accent: #34d399;
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #0b0f17;
  color: var(--ink);
  font: 13px system-ui, sans-serif;
  user-select: none;
}
.topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: linear-gradient(#1a2130, #141a26);
  border-bottom: 1px solid var(--line);
  position: relative;
  z-index: 20;
}
.level-pick { max-width: 190px; }
.brand { display: flex; align-items: center; gap: 6px; font-weight: 800; font-size: 15px; letter-spacing: 0.02em; margin-right: 4px; }
.badge { font-style: normal; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 99px; background: #eab308; color: #000; }
.menus { display: flex; gap: 2px; }
.menu { position: relative; }
.menu-btn {
  padding: 5px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.menu-btn:hover, .menu-btn.open { background: rgba(255, 255, 255, 0.1); }
.menu-list {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 260px;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--raised);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  /* Above the toolbar's buttons and their shortcut chips (kbd opacity makes its own layer). */
  z-index: 100;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.menu-item:hover:not(:disabled) { background: #2563eb; }
.menu-item:disabled { opacity: 0.4; cursor: default; }
.menu-check { width: 12px; color: var(--accent); }
.menu-label { flex: 1; }
.menu-sep { height: 1px; margin: 4px 6px; background: var(--line); }
.menu-sub { opacity: 0.7; }
.menu-item.sub { padding-left: 22px; }
.menu-row { display: flex; align-items: center; gap: 2px; }
.menu-row.sub { padding-left: 14px; }
.menu-count { min-width: 1.6em; padding: 0 5px; border-radius: 8px; background: rgba(255, 255, 255, 0.12); font-size: 11px; text-align: center; }
.menu-trash { flex: none; padding: 5px 7px; border: 0; border-radius: 5px; background: transparent; color: var(--ink); font: inherit; cursor: pointer; }
.menu-trash:hover { background: #b91c1c; }
.menu-empty { max-width: 260px; padding: 6px 8px 6px 22px; color: var(--ink); opacity: 0.65; font-size: 12px; }
/* The multi-selection's right-click menu: placed at the pointer. */
.layer-box { border: 1px solid rgba(160, 200, 255, 0.18); border-radius: 6px; padding: 4px 8px; margin: 4px 0; }
.layer-box.player { border-style: dashed; opacity: 0.75; }
.layer-box .row { gap: 6px; }
.layer-box .row > b { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.layer-box .mini { white-space: nowrap; }
.ctx-menu { position: fixed; z-index: 120; }
.quick { display: flex; flex-wrap: wrap; gap: 6px; }
.body { flex: 1; min-height: 0; display: flex; }
.panel {
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--panel);
}
.tools { width: 210px; border-right: 1px solid var(--line); }
.props { width: 250px; border-left: 1px solid var(--line); }
.tool-group { display: flex; flex-direction: column; gap: 2px; }
.stage { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.canvas { flex: 1; min-height: 0; width: 100%; display: block; touch-action: none; }
.foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 6px 10px;
  min-height: 30px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}
.warn { color: #fbbf24; margin: 0; }
.ok { color: var(--accent); margin: 0; }
.rule { margin: 0; padding: 8px 10px; border-radius: 6px; background: rgba(37, 99, 235, 0.18); border: 1px solid rgba(96, 165, 250, 0.4); }
.status { color: var(--muted); }
.head {
  margin-top: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.kind { font-weight: 700; font-size: 14px; }
.hint { margin: 4px 0; font-size: 11px; color: var(--muted); line-height: 1.45; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.row.col { flex-direction: column; align-items: stretch; }
.row.actions { margin-top: 8px; justify-content: flex-start; flex-wrap: wrap; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; }
.cam-room { gap: 4px; }
.cam-room .cam-name { flex: 1; min-width: 0; }
.cam-side { min-width: 28px; }
.cam-side.on { background: #16a34a; border-color: #4ade80; color: #fff; }
.pair .row { min-width: 0; }
.pair .field.num { width: 100%; min-width: 0; }
.check { display: flex; align-items: center; gap: 6px; }
.rot { gap: 6px; }
.rot-slider { flex: 1; min-width: 60px; }
/* Long armour names (German, Russian…) shrink the dropdown to the panel instead of pushing past its edge. */
.armor-select { min-width: 0; flex: 1 1 0; max-width: 70%; text-overflow: ellipsis; }
.rot .field.num { width: 56px; }
.rot-reset { padding: 2px 6px; cursor: pointer; }
.sfx-row { display: flex; align-items: center; gap: 6px; }
.sfx-name { flex: 1; min-width: 0; }
.check.off { opacity: 0.45; }
.sync { font-size: 12px; color: #6ee7b7; max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sync.bad { color: #fbbf24; }
.field {
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.45);
  color: var(--ink);
  font: inherit;
}
.field:focus { outline: 2px solid #3b82f6; outline-offset: 0; }
.field.name { width: 170px; }
.field.num { width: 72px; }
.field.link { width: 100%; font-size: 12px; user-select: all; }
.btn {
  padding: 5px 10px;
  border: 0;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  color: var(--ink);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.btn:hover:not(:disabled) { filter: brightness(1.2); }
.btn:disabled { opacity: 0.45; cursor: default; }
.btn.green { background: #059669; font-weight: 700; }
.btn.blue { background: #2563eb; }
.btn.red { background: #b91c1c; }
.btn.indigo { background: #4f46e5; }
.btn.orange { background: #ea580c; font-weight: 700; }
.btn.yellow { background: #eab308; color: #000; font-weight: 700; }
.btn.yellow kbd { border-color: rgba(0, 0, 0, 0.35); }
.tool {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.tool:hover { background: rgba(255, 255, 255, 0.07); }
.tool.on { background: rgba(52, 211, 153, 0.16); border-color: rgba(52, 211, 153, 0.6); font-weight: 700; }
.tool-icon { width: 18px; text-align: center; }
.tool-label { flex: 1; }
kbd {
  margin-left: 4px;
  padding: 0 5px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-bottom-width: 2px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 600;
  opacity: 0.85;
  white-space: nowrap;
}
.phones {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 16px;
}
.phone {
  position: relative;
  max-height: 100%;
  border: 10px solid #222838;
  border-radius: 22px;
  background: #000;
  overflow: hidden;
}
/* Portrait sized by height, landscape by the width left over. */
.phone.portrait { height: 100%; }
.phone.landscape { flex: 1; max-width: 70%; }
.phone-canvas { display: block; width: 100%; height: 100%; touch-action: none; }
/* The game's touch controls at half size, as they sit on a phone. */
.stick,
.umbrella-btn {
  position: absolute;
  bottom: 12px;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}
.stick {
  left: 12px;
  width: 75px;
  height: 36px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.08);
  cursor: ew-resize;
}
.stick-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  font-size: 16px;
  opacity: 0.45;
  pointer-events: none;
}
.stick-arrow.left { left: 6px; }
.stick-arrow.right { right: 6px; }
.stick-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  pointer-events: none;
}
.umbrella-btn {
  right: 12px;
  width: 46px;
  height: 46px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.umbrella-btn.pressed { background: rgba(255, 255, 255, 0.4); }
.phone-label {
  position: absolute;
  left: 8px;
  top: 6px;
  font-size: 11px;
  opacity: 0.6;
  pointer-events: none;
}
.modal-back {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.6);
}
.modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(720px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--raised);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
}
.modal.narrow { width: min(480px, 100%); }
.tabs { display: flex; gap: 4px; }
.tab { padding: 6px 12px; border: 0; border-radius: 6px; background: rgba(255, 255, 255, 0.06); color: var(--ink); font: inherit; cursor: pointer; }
.tab.on { background: #2563eb; font-weight: 700; }
.pick-list { margin: 0; padding: 0; list-style: none; max-height: 55vh; overflow-y: auto; }
.pick-row { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 6px; }
.pick-row:hover { background: rgba(255, 255, 255, 0.05); }
.keys-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 4px 18px; }
.key-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 2px 0; }
.order-cols { display: flex; gap: 10px; min-height: 0; }
.order-list, .order-pool {
  margin: 0;
  padding: 4px;
  list-style: none;
  overflow-y: auto;
  max-height: calc(100vh - 220px);
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.35);
}
.order-list { flex: 3; }
.order-pool { flex: 2; }
.order-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  margin: 2px 0;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  border-bottom: 2px solid transparent;
  cursor: grab;
}
.order-row.custom { background: rgba(79, 70, 229, 0.3); }
.order-row.before { border-top-color: #eab308; }
.order-row.after { border-bottom-color: #eab308; }
.order-row.lifted { opacity: 0.4; }
.order-num { width: 24px; text-align: right; font-weight: 700; opacity: 0.7; }
.order-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.order-origin { opacity: 0.55; }
.order-rename { flex: 1; min-width: 0; }
.order-row.chapter-row {
  margin-top: 8px;
  background: rgba(234, 179, 8, 0.16);
  border-left: 3px solid rgba(234, 179, 8, 0.6);
  cursor: default;
}
.order-row.chapter-row:first-child { margin-top: 2px; }
.order-row.chapter-row.start { border-left-color: #eab308; }
.chapter-name { font-weight: 700; }
.chapter-sub { display: block; font-weight: 400; font-style: italic; opacity: 0.7; }
.mini.start-btn { white-space: nowrap; }
.img-drop {
  display: grid;
  place-items: center;
  min-height: 74px;
  padding: 10px;
  text-align: center;
  font-size: 12px;
  line-height: 1.35;
  border: 2px dashed rgba(255, 255, 255, 0.28);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.04);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.img-drop:hover, .img-drop:focus-visible { border-color: rgba(74, 222, 128, 0.7); }
.img-drop.hot { border-color: #4ade80; background: rgba(74, 222, 128, 0.14); }
.img-drop.busy { opacity: 0.6; cursor: progress; }
.mini.on { background: rgba(234, 179, 8, 0.45); }
.order-add { list-style: none; padding: 6px 2px 2px; }
.jam-head { display: flex; align-items: center; gap: 6px; }
.jam-list {
  min-height: 48px;
  margin: 4px 0 6px;
  padding: 2px;
  border: 1px dashed rgba(255, 255, 255, 0.25);
  border-radius: 6px;
}
.jam-list.over { border-color: #eab308; background: rgba(234, 179, 8, 0.12); }
.mini {
  padding: 0 6px;
  border: 0;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  font: inherit;
  cursor: pointer;
}
.mini:disabled { opacity: 0.3; cursor: default; }
.mini.danger:hover { background: rgba(255, 90, 95, 0.35); }
.grow { flex: 1; }
@media (max-width: 900px) {
  .tools { width: 170px; }
  .props { width: 210px; }
  .tool-label { font-size: 12px; }
}

/* ── Finger-sized controls: every button, field and menu row gets a 44px target on a touch device ── */
.drawer-close { display: none; }
.editor.touch .btn,
.editor.touch .menu-btn { min-height: 44px; padding: 8px 14px; }
.editor.touch .menu-item { min-height: 46px; padding: 10px 12px; }
.editor.touch .tool { min-height: 46px; padding: 8px 10px; }
.editor.touch .field { min-height: 42px; font-size: 16px; padding: 6px 10px; }
.editor.touch .field.num { width: 84px; }
.editor.touch .mini { min-width: 40px; min-height: 40px; font-size: 15px; }
.editor.touch .check { min-height: 40px; gap: 10px; }
.editor.touch .check input { width: 22px; height: 22px; }
.editor.touch kbd { display: none; }
.editor.touch .tools { width: 220px; }
.editor.touch .props { width: 280px; }
.editor.touch .hint { font-size: 12px; }
.editor.touch .stage, .editor.touch .canvas { -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }

/* ── Full-screen drawing: the level fills the screen; quick buttons float on top ── */
.stage { position: relative; }
.body { position: relative; }
.editor.fs .topbar,
.editor.fs .tools,
.editor.fs .foot,
.editor.fs .props { display: none; }
.editor.fs.props-open .props {
  display: flex;
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  width: min(92vw, 340px);
  padding-right: max(10px, env(safe-area-inset-right));
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.55);
  -webkit-overflow-scrolling: touch;
}
.editor.fs.props-open .drawer-close { display: block; flex: none; }
.fs-top, .fs-left, .fs-right, .fs-bottom { position: absolute; z-index: 10; display: flex; gap: 8px; pointer-events: none; }
.fs-top > *, .fs-left > *, .fs-right > *, .fs-bottom > * { pointer-events: auto; }
.fs-top { top: max(8px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); }
.fs-left { top: calc(max(8px, env(safe-area-inset-top)) + 64px); left: max(8px, env(safe-area-inset-left)); flex-direction: column; }
.fs-right { top: max(8px, env(safe-area-inset-top)); right: max(8px, env(safe-area-inset-right)); flex-direction: column; }
.fs-bottom {
  left: max(8px, env(safe-area-inset-left));
  right: max(8px, env(safe-area-inset-right));
  bottom: max(8px, env(safe-area-inset-bottom));
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.fs-btn, .fs-tool {
  width: 56px;
  height: 56px;
  flex: none;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 14px;
  background: rgba(20, 26, 38, 0.86);
  color: var(--ink);
  font-size: 26px;
  line-height: 1;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  cursor: pointer;
  backdrop-filter: blur(6px);
}
.fs-btn:active:not(:disabled), .fs-tool:active { filter: brightness(1.4); }
.fs-btn:disabled { opacity: 0.35; }
.fs-btn.on, .fs-tool.on { background: rgba(52, 211, 153, 0.9); border-color: #34d399; color: #04130c; }
.fs-btn.green { background: rgba(5, 150, 105, 0.92); }
.fs-btn.yellow { background: rgba(234, 179, 8, 0.95); color: #000; }
.fs-btn.red { background: rgba(185, 28, 28, 0.9); }
.fs-btn.red:disabled { background: rgba(20, 26, 38, 0.86); }
.fs-hint {
  margin: 0;
  max-width: 100%;
  padding: 4px 12px;
  border-radius: 99px;
  background: rgba(20, 26, 38, 0.8);
  color: var(--ink);
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.fs-tools {
  display: flex;
  gap: 8px;
  max-width: 100%;
  padding: 2px 2px 4px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
}
.fs-tools::-webkit-scrollbar { display: none; }
.fs-tool { width: 54px; height: 54px; }
/* A short landscape phone: smaller keys so four columns of them still fit. */
@media (max-height: 480px) {
  .fs-btn { width: 48px; height: 48px; font-size: 22px; }
  .fs-tool { width: 46px; height: 46px; font-size: 22px; }
  .fs-left { top: calc(max(8px, env(safe-area-inset-top)) + 56px); gap: 6px; }
  .fs-right { gap: 6px; }
}
</style>

<!-- The cutscene mode renders in a child component: scoped rules do not reach it, so they are repeated here under .cs-body. -->
<style>
.editor .cs-body .topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: linear-gradient(#1a2130, #141a26);
  border-bottom: 1px solid var(--line);
  position: relative;
  z-index: 20;
}
.editor .cs-body .level-pick { max-width: 190px; }
.editor .cs-body .brand { display: flex; align-items: center; gap: 6px; font-weight: 800; font-size: 15px; letter-spacing: 0.02em; margin-right: 4px; }
.editor .cs-body .badge { font-style: normal; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 99px; background: #eab308; color: #000; }
.editor .cs-body .menus { display: flex; gap: 2px; }
.editor .cs-body .menu { position: relative; }
.editor .cs-body .menu-btn {
  padding: 5px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.editor .cs-body .menu-btn:hover, .editor .cs-body .menu-btn.open { background: rgba(255, 255, 255, 0.1); }
.editor .cs-body .menu-list {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 260px;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--raised);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
  /* Above the toolbar's buttons and their shortcut chips (kbd opacity makes its own layer). */
  z-index: 100;
}
.editor .cs-body .menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.editor .cs-body .menu-item:hover:not(:disabled) { background: #2563eb; }
.editor .cs-body .menu-item:disabled { opacity: 0.4; cursor: default; }
.editor .cs-body .menu-check { width: 12px; color: var(--accent); }
.editor .cs-body .menu-label { flex: 1; }
.editor .cs-body .menu-sep { height: 1px; margin: 4px 6px; background: var(--line); }
.editor .cs-body .quick { display: flex; flex-wrap: wrap; gap: 6px; }
.editor .cs-body .body { flex: 1; min-height: 0; display: flex; }
.editor .cs-body .panel {
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--panel);
}
.editor .cs-body .tools { width: 210px; border-right: 1px solid var(--line); }
.editor .cs-body .props { width: 250px; border-left: 1px solid var(--line); }
.editor .cs-body .tool-group { display: flex; flex-direction: column; gap: 2px; }
.editor .cs-body .stage { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.editor .cs-body .canvas { flex: 1; min-height: 0; width: 100%; display: block; touch-action: none; }
.editor .cs-body .foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding: 6px 10px;
  min-height: 30px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}
.editor .cs-body .warn { color: #fbbf24; margin: 0; }
.editor .cs-body .ok { color: var(--accent); margin: 0; }
.editor .cs-body .rule { margin: 0; padding: 8px 10px; border-radius: 6px; background: rgba(37, 99, 235, 0.18); border: 1px solid rgba(96, 165, 250, 0.4); }
.editor .cs-body .status { color: var(--muted); }
.editor .cs-body .head {
  margin-top: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.editor .cs-body .kind { font-weight: 700; font-size: 14px; }
.editor .cs-body .hint { margin: 4px 0; font-size: 11px; color: var(--muted); line-height: 1.45; }
.editor .cs-body .row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.editor .cs-body .row.col { flex-direction: column; align-items: stretch; }
.editor .cs-body .row.actions { margin-top: 8px; justify-content: flex-start; flex-wrap: wrap; }
.editor .cs-body .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; }
.editor .cs-body .pair .row { min-width: 0; }
.editor .cs-body .pair .field.num { width: 100%; min-width: 0; }
.editor .cs-body .check { display: flex; align-items: center; gap: 6px; }
.editor .cs-body .sync { font-size: 12px; color: #6ee7b7; max-width: 340px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.editor .cs-body .sync.bad { color: #fbbf24; }
.editor .cs-body .field {
  padding: 4px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.45);
  color: var(--ink);
  font: inherit;
}
.editor .cs-body .field:focus { outline: 2px solid #3b82f6; outline-offset: 0; }
.editor .cs-body .field.name { width: 170px; }
.editor .cs-body .field.num { width: 72px; }
.editor .cs-body .field.link { width: 100%; font-size: 12px; user-select: all; }
.editor .cs-body .btn {
  padding: 5px 10px;
  border: 0;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  color: var(--ink);
  font: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.editor .cs-body .btn:hover:not(:disabled) { filter: brightness(1.2); }
.editor .cs-body .btn:disabled { opacity: 0.45; cursor: default; }
.editor .cs-body .btn.green { background: #059669; font-weight: 700; }
.editor .cs-body .btn.blue { background: #2563eb; }
.editor .cs-body .btn.red { background: #b91c1c; }
.editor .cs-body .btn.indigo { background: #4f46e5; }
.editor .cs-body .btn.orange { background: #ea580c; font-weight: 700; }
.editor .cs-body .btn.yellow { background: #eab308; color: #000; font-weight: 700; }
.editor .cs-body .btn.yellow kbd { border-color: rgba(0, 0, 0, 0.35); }
.editor .cs-body .tool {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.editor .cs-body .tool:hover { background: rgba(255, 255, 255, 0.07); }
.editor .cs-body .tool.on { background: rgba(52, 211, 153, 0.16); border-color: rgba(52, 211, 153, 0.6); font-weight: 700; }
.editor .cs-body .tool-icon { width: 18px; text-align: center; }
.editor .cs-body .tool-label { flex: 1; }
.editor .cs-body kbd {
  margin-left: 4px;
  padding: 0 5px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-bottom-width: 2px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 600;
  opacity: 0.85;
  white-space: nowrap;
}
.editor .cs-body .phones {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 16px;
}
.editor .cs-body .phone {
  position: relative;
  max-height: 100%;
  border: 10px solid #222838;
  border-radius: 22px;
  background: #000;
  overflow: hidden;
}
.editor .cs-body /* Portrait sized by height, .editor .cs-body landscape by the width left over. */
.phone.portrait { height: 100%; }
.editor .cs-body .phone.landscape { flex: 1; max-width: 70%; }
.editor .cs-body .phone-canvas { display: block; width: 100%; height: 100%; touch-action: none; }
.editor .cs-body /* The game's touch controls at half size, .editor .cs-body as they sit on a phone. */
.stick, .editor .cs-body .umbrella-btn {
  position: absolute;
  bottom: 12px;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}
.editor .cs-body .stick {
  left: 12px;
  width: 75px;
  height: 36px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(255, 255, 255, 0.08);
  cursor: ew-resize;
}
.editor .cs-body .stick-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  font-size: 16px;
  opacity: 0.45;
  pointer-events: none;
}
.editor .cs-body .stick-arrow.left { left: 6px; }
.editor .cs-body .stick-arrow.right { right: 6px; }
.editor .cs-body .stick-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 28px;
  height: 28px;
  margin: -14px 0 0 -14px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  pointer-events: none;
}
.editor .cs-body .umbrella-btn {
  right: 12px;
  width: 46px;
  height: 46px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.editor .cs-body .umbrella-btn.pressed { background: rgba(255, 255, 255, 0.4); }
.editor .cs-body .phone-label {
  position: absolute;
  left: 8px;
  top: 6px;
  font-size: 11px;
  opacity: 0.6;
  pointer-events: none;
}
.editor .cs-body .modal-back {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.6);
}
.editor .cs-body .modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(720px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--raised);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
}
.editor .cs-body .modal.narrow { width: min(480px, 100%); }
.editor .cs-body .tabs { display: flex; gap: 4px; }
.editor .cs-body .tab { padding: 6px 12px; border: 0; border-radius: 6px; background: rgba(255, 255, 255, 0.06); color: var(--ink); font: inherit; cursor: pointer; }
.editor .cs-body .tab.on { background: #2563eb; font-weight: 700; }
.editor .cs-body .pick-list { margin: 0; padding: 0; list-style: none; max-height: 55vh; overflow-y: auto; }
.editor .cs-body .pick-row { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 6px; }
.editor .cs-body .pick-row:hover { background: rgba(255, 255, 255, 0.05); }
.editor .cs-body .keys-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 4px 18px; }
.editor .cs-body .key-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 2px 0; }
.editor .cs-body .order-cols { display: flex; gap: 10px; min-height: 0; }
.editor .cs-body .order-list, .editor .cs-body .order-pool {
  margin: 0;
  padding: 4px;
  list-style: none;
  overflow-y: auto;
  max-height: calc(100vh - 220px);
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.35);
}
.editor .cs-body .order-list { flex: 3; }
.editor .cs-body .order-pool { flex: 2; }
.editor .cs-body .order-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  margin: 2px 0;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  border-top: 2px solid transparent;
  border-bottom: 2px solid transparent;
  cursor: grab;
}
.editor .cs-body .order-row.custom { background: rgba(79, 70, 229, 0.3); }
.editor .cs-body .order-row.before { border-top-color: #eab308; }
.editor .cs-body .order-row.after { border-bottom-color: #eab308; }
.editor .cs-body .order-row.lifted { opacity: 0.4; }
.editor .cs-body .order-num { width: 24px; text-align: right; font-weight: 700; opacity: 0.7; }
.editor .cs-body .order-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.editor .cs-body .order-origin { opacity: 0.55; }
.editor .cs-body .order-rename { flex: 1; min-width: 0; }
.editor .cs-body .mini {
  padding: 0 6px;
  border: 0;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  font: inherit;
  cursor: pointer;
}
.editor .cs-body .mini:disabled { opacity: 0.3; cursor: default; }
.editor .cs-body .grow { flex: 1; }
</style>
