import { describe, expect, it } from 'vitest'
import { createWorld, step } from '@/umbrella/engine'
import { MAX_COINS, type LevelDef } from '@/umbrella/levels'
import { DEFAULT_TUNING } from '@/umbrella/tuning'
import { parseLevel } from '@/umbrella/customLevels'
import { addToWallet, clampWallet, formatWallet, WALLET_MAX } from '@/umbrella/coinWallet'
import { COIN_GAP, coinGrid, coinGridOf, coinGridSizeAt, coinsBounds, nextCoinGroup, resizeCoinGrid } from '@/umbrella/coinGrid'

const none = { left: false, right: false, toggle: false }
const size = { w: DEFAULT_TUNING.playerWidth, h: DEFAULT_TUNING.playerHeight }
const base: LevelDef = { id: 1, world: { w: 1280, h: 720 }, spawn: { x: 300, y: 500 }, winds: [], hazards: [], platforms: [{ x: 100, y: 500, w: 500, h: 20 }] }

describe('common coins in play', () => {
  it('are taken on touch, one event per coin, and kept across a checkpoint revive', () => {
    const level = { ...base, coins: [{ x: 296, y: 480 }, { x: 306, y: 482 }, { x: 900, y: 200 }] }
    const w = createWorld(level, size)
    const heard: string[] = []
    for (let i = 0; i < 30; i++) heard.push(...step(w, none, 1 / 60, DEFAULT_TUNING))
    expect(heard.filter((e) => e === 'coin')).toHaveLength(2)
    expect(w.coinsGot).toEqual([true, true, false])
    // A checkpoint revive passes them on; a fresh world (a restart) brings them all back.
    expect(createWorld(level, size, -1, { coinsGot: w.coinsGot }).coinsGot).toEqual([true, true, false])
    expect(createWorld(level, size).coinsGot).toEqual([false, false, false])
  })
})

describe('shared levels with coins', () => {
  it('keep valid coins and refuse broken or oversized lists', () => {
    expect(parseLevel({ ...base, coins: [{ x: 10, y: 20 }, { x: 50, y: 20, group: 3 }] })?.coins).toEqual([{ x: 10, y: 20 }, { x: 50, y: 20, group: 3 }])
    expect(parseLevel({ ...base, coins: [{ x: 'a', y: 20 }] })).toBeNull()
    expect(parseLevel({ ...base, coins: [{ x: 1, y: 2, group: 'g' }] })).toBeNull()
    expect(parseLevel({ ...base, coins: Array.from({ length: MAX_COINS + 1 }, (_, i) => ({ x: i, y: 0 })) })).toBeNull()
  })
})

describe('the coin wallet', () => {
  it('counts 0…999,999 and never past it', () => {
    expect(addToWallet(0, 3)).toBe(3)
    expect(addToWallet(WALLET_MAX - 1, 5)).toBe(WALLET_MAX)
    expect(addToWallet(10, -4)).toBe(10)
    expect(clampWallet(-7)).toBe(0)
    expect(clampWallet('12')).toBe(0)
    expect(clampWallet(Number.NaN)).toBe(0)
    expect(clampWallet(12.9)).toBe(12)
  })
  it('groups digits in the player\'s language', () => {
    expect(formatWallet(999999, 'en')).toBe('999,999')
    expect(formatWallet(12345, 'de')).toBe('12.345')
    expect(formatWallet(5, 'ar')).toBe('5')
  })
})

describe('the Coin tool layouts', () => {
  it('a drag fills the box with a centred grid, a thin box gives one row', () => {
    const row = coinGrid({ x: 100, y: 100 }, { x: 100 + 3 * COIN_GAP, y: 105 })
    expect(row).toHaveLength(4)
    expect(row.every((p) => p.y === row[0]!.y)).toBe(true)
    expect(coinGrid({ x: 0, y: 0 }, { x: 2 * COIN_GAP, y: 2 * COIN_GAP })).toHaveLength(9)
    expect(coinGrid({ x: 0, y: 0 }, { x: 10 * COIN_GAP, y: 10 * COIN_GAP }, 5)).toHaveLength(5)
    // Dragged the other way round: the same coins.
    expect(coinGrid({ x: 80, y: 80 }, { x: 0, y: 0 })).toEqual(coinGrid({ x: 0, y: 0 }, { x: 80, y: 80 }))
  })
  it('new groups take a number no coin uses, and a group has one box', () => {
    expect(nextCoinGroup(undefined)).toBe(1)
    expect(nextCoinGroup([{ x: 0, y: 0 }, { x: 0, y: 0, group: 4 }, { x: 0, y: 0, group: 2 }])).toBe(5)
    expect(coinsBounds([{ x: 10, y: 10 }, { x: 50, y: 30 }], 11)).toEqual({ x: -1, y: -1, w: 62, h: 42 })
    expect(coinsBounds([], 11)).toBeNull()
  })
})

describe('resizing a placed coin group by its corner knob', () => {
  const G = COIN_GAP
  const grid = coinGrid({ x: 100, y: 100 }, { x: 100 + 2 * G, y: 100 + G }) // 3 × 2

  it('reads the group as a grid from its top-left coin', () => {
    expect(coinGridOf(grid)).toEqual({ anchor: { x: 100, y: 100 }, cols: 3, rows: 2 })
    expect(coinGridOf([])).toBeNull()
  })

  it('the knob asks for the cell nearest the pointer, never less than one coin', () => {
    const a = { x: 100, y: 100 }
    expect(coinGridSizeAt(a, { x: 100 + 4 * G + 15, y: 100 + G + 15 }, 15)).toEqual({ cols: 5, rows: 2 })
    expect(coinGridSizeAt(a, { x: 100 + 4 * G + 15 + G * 0.4, y: 100 + 15 }, 15)).toEqual({ cols: 5, rows: 1 })
    expect(coinGridSizeAt(a, { x: 0, y: 0 }, 15)).toEqual({ cols: 1, rows: 1 })
  })

  it('growing adds the newly covered cells; shrinking drops what falls outside', () => {
    const big = resizeCoinGrid(grid, 4, 3)
    expect(big).toHaveLength(12)
    expect(big).toEqual(coinGrid({ x: 100, y: 100 }, { x: 100 + 3 * G, y: 100 + 2 * G }))
    expect(resizeCoinGrid(grid, 2, 1)).toEqual([{ x: 100, y: 100 }, { x: 100 + G, y: 100 }])
    expect(resizeCoinGrid(grid, 1, 1)).toEqual([{ x: 100, y: 100 }])
  })

  it('keeps holes picked out of the group and coins nudged off the grid', () => {
    // The middle of the top row removed, and the last coin nudged 6 px.
    const shaped = [grid[0]!, grid[2]!, grid[3]!, grid[4]!, { x: grid[5]!.x + 6, y: grid[5]!.y }]
    const out = resizeCoinGrid(shaped, 4, 2)
    expect(out).toHaveLength(7)
    expect(out).not.toContainEqual({ x: 100 + G, y: 100 })
    expect(out).toContainEqual({ x: 100 + 2 * G + 6, y: 100 + G })
    expect(out).toContainEqual({ x: 100 + 3 * G, y: 100 })
  })

  it('stops at the coin limit', () => {
    expect(resizeCoinGrid(grid, 10, 10, 20)).toHaveLength(20)
  })
})
