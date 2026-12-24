/**
 * Level editor prefabs: a set of level elements saved under a name (right-click a multi-selection →
 * "Save as prefab…") and pasted as one collection into any level (Level → Prefabs → a prefab), centred on
 * the middle of the view. Kept in this browser's save, next to the level library.
 *
 * A prefab keeps its elements at the coordinates they had, plus the box around them; a paste moves them all
 * by one (grid-snapped) offset, so they keep their spacing and their grid alignment. Moving paths go along.
 * Links inside the prefab survive (a Player Warp to a gate that is in it too); links out of it are dropped.
 * Coin groups get fresh group numbers in the target level; the level medallion is pasted only into a level
 * that has none; the player start is never part of a prefab.
 */
import { ref } from 'vue'
import { getState, setState } from '@/use/useEpicState'
import { MAX_COINS, type CoinDef, type GateDef, type LevelDef, type Motion, type Vec } from './levels'
import { nextCoinGroup } from './coinGrid'

export const PREFAB_GROUPS = ['platforms', 'winds', 'hazards', 'buttons', 'timers', 'checkpoints', 'stars', 'coins', 'medallions', 'gates', 'signs', 'arrows', 'pictures', 'lessons', 'deathZones', 'ladders'] as const
export type PrefabGroup = (typeof PREFAB_GROUPS)[number]
export interface PrefabRef { group: PrefabGroup; i: number }
type Item = { x: number; y: number; w?: number; h?: number; motion?: Motion } & Record<string, unknown>

export interface Prefab {
  id: string
  name: string
  createdAt: number
  /** The box around the elements, at the coordinates they were saved at. */
  bounds: { x: number; y: number; w: number; h: number }
  /** Per group, the elements; a gate's `link` is an index into this prefab's own gates. */
  items: Partial<Record<PrefabGroup, Item[]>>
}

const PREFABS_KEY = 'umb_editor_prefabs'
const parse = (v: unknown): Prefab[] =>
  Array.isArray(v) ? v.filter((p): p is Prefab => !!p && typeof (p as Prefab).name === 'string' && !!(p as Prefab).items && !!(p as Prefab).bounds) : []

/** The saved prefabs, newest first. */
export const prefabs = ref<Prefab[]>(parse(getState<unknown>(PREFABS_KEY, [])))
const persist = () => setState(PREFABS_KEY, prefabs.value)

/** The level's list for a group (the single medallion as a list of one or none). */
const listIn = (L: LevelDef, g: PrefabGroup): Item[] =>
  (g === 'medallions' ? (L.medallion ? [L.medallion] : []) : ((L as unknown as Record<string, Item[] | undefined>)[g] ?? [])) as Item[]

export const translateMotion = (m: Motion, dx: number, dy: number) => {
  const mv = (v: Vec) => { v.x += dx; v.y += dy }
  if (m.kind === 'line' || m.kind === 'lunge' || m.kind === 'arrive') { mv(m.a); mv(m.b) }
  else if (m.kind === 'follow' && m.a && m.b) { mv(m.a); mv(m.b) }
  else if (m.kind === 'circle') mv(m.center)
  else if (m.kind === 'swing') mv(m.pivot)
}

/** The box around some items (points count as points; an arrow's x, y is its middle). */
const boundsOf = (items: Item[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const it of items) {
    const w = typeof it.w === 'number' ? it.w : 0
    const h = typeof it.h === 'number' ? it.h : 0
    x0 = Math.min(x0, it.x); y0 = Math.min(y0, it.y)
    x1 = Math.max(x1, it.x + w); y1 = Math.max(y1, it.y + h)
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 }
}

/** Builds a prefab from the elements `refs` of `level` (nothing is stored yet). Null when there is nothing to keep. */
export const makePrefab = (name: string, level: LevelDef, refs: readonly PrefabRef[]): Prefab | null => {
  const items: Partial<Record<PrefabGroup, Item[]>> = {}
  // Gates: the prefab's own index for each level index, so links inside the set can be kept.
  const gateIndex = new Map<number, number>()
  const sorted = [...refs].sort((a, b) => (a.group === b.group ? a.i - b.i : 0))
  for (const r of sorted) {
    const src = listIn(level, r.group)[r.i]
    if (!src) continue
    const list = (items[r.group] ??= [])
    if (r.group === 'gates') gateIndex.set(r.i, list.length)
    list.push(JSON.parse(JSON.stringify(src)) as Item)
  }
  for (const g of (items.gates ?? []) as unknown as GateDef[]) {
    if (g.link === undefined) continue
    const local = gateIndex.get(g.link)
    if (local === undefined) delete g.link
    else g.link = local
  }
  // One medallion per level at most.
  if (items.medallions && items.medallions.length > 1) items.medallions = items.medallions.slice(0, 1)
  const all = Object.values(items).flat() as Item[]
  if (!all.length) return null
  return { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name: name.trim(), createdAt: Date.now(), bounds: boundsOf(all), items }
}

/** How many elements a prefab holds. */
export const prefabSize = (p: Prefab) => Object.values(p.items).reduce((n, l) => n + (l?.length ?? 0), 0)

/** Stores `p`; one of the same name is replaced (returns true then). */
export const savePrefab = (p: Prefab): boolean => {
  const same = prefabs.value.some((o) => o.name === p.name)
  prefabs.value = [p, ...prefabs.value.filter((o) => o.name !== p.name)]
  persist()
  return same
}

export const deletePrefab = (id: string) => {
  prefabs.value = prefabs.value.filter((p) => p.id !== id)
  persist()
}

export interface PasteResult {
  /** The new elements in the level, to become the selection. */
  made: PrefabRef[]
  /** Coins left out because the level reached its coin limit. */
  coinsSkipped: number
  /** True when the prefab's medallion was left out (the level already has one). */
  medallionSkipped: boolean
}

/** Pastes `p` into `level` with its middle on `center`; `snap` rounds the offset (keeps the grid). */
export const pastePrefab = (level: LevelDef, p: Prefab, center: Vec, snap: (v: number) => number = Math.round): PasteResult => {
  const dx = snap(center.x - (p.bounds.x + p.bounds.w / 2))
  const dy = snap(center.y - (p.bounds.y + p.bounds.h / 2))
  const made: PrefabRef[] = []
  let coinsSkipped = 0
  let medallionSkipped = false
  const moved = (src: Item): Item => {
    const it = JSON.parse(JSON.stringify(src)) as Item
    it.x += dx
    it.y += dy
    if (it.motion && it.motion.kind !== 'static') translateMotion(it.motion, dx, dy)
    return it
  }
  const L = level as unknown as Record<string, Item[] | undefined>
  for (const g of PREFAB_GROUPS) {
    const src = p.items[g]
    if (!src?.length) continue
    if (g === 'medallions') {
      if (level.medallion) { medallionSkipped = true; continue }
      level.medallion = moved(src[0]!) as unknown as LevelDef['medallion']
      made.push({ group: g, i: 0 })
      continue
    }
    const list = (L[g] ??= [])
    const base = list.length
    if (g === 'coins') {
      const regroup = new Map<number, number>()
      let free = nextCoinGroup(list as unknown as CoinDef[])
      for (const c of src) {
        if (list.length >= MAX_COINS) { coinsSkipped++; continue }
        const copy = moved(c) as unknown as CoinDef
        if (copy.group !== undefined) {
          if (!regroup.has(copy.group)) regroup.set(copy.group, free++)
          copy.group = regroup.get(copy.group)
        }
        list.push(copy as unknown as Item)
        made.push({ group: g, i: list.length - 1 })
      }
      continue
    }
    for (const it of src) {
      const copy = moved(it)
      if (g === 'gates' && typeof copy.link === 'number') copy.link += base
      list.push(copy)
      made.push({ group: g, i: list.length - 1 })
    }
  }
  return { made, coinsSkipped, medallionSkipped }
}
