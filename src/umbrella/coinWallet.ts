// ─── The coin wallet: the player's wealth counter ────────────────────────
//
// Every common coin picked up on a campaign level adds one, on every run of the level (coins come back when the level
// starts over; a checkpoint revive keeps the ones taken). The count is global, not per chapter or per level, and saved
// in the one save blob (useEpicState), so cloud saves carry it. It stops at WALLET_MAX. Design note: the wallet is the
// player's wealth, and what it holds is meant to say which ending the game reaches.
//
// Editor tests, player levels and community levels do not pay into it (anyone can build a level full of coins): there
// the HUD counts on top of the wallet for the visit only.

import { ref, watch } from 'vue'
import { getState, setState } from '@/use/useEpicState'
import { saveDataVersion } from '@/use/useSaveStatus'

export const WALLET_MAX = 999_999
export const WALLET_KEY = 'umb_coins'

/** A saved count made safe: a whole number in 0…WALLET_MAX (anything else reads as 0). */
export const clampWallet = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(WALLET_MAX, Math.floor(n))) : 0

/** The wallet after `n` more coins (never past the top). */
export const addToWallet = (current: number, n: number): number => clampWallet(clampWallet(current) + Math.max(0, Math.floor(n)))

/** The count as the HUD shows it: grouped digits in the player's language ("12,345", "12.345"), Latin digits like the rest of the HUD. */
export const formatWallet = (n: number, locale: string): string => {
  try {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0, numberingSystem: 'latn' } as Intl.NumberFormatOptions).format(clampWallet(n))
  } catch {
    return String(clampWallet(n))
  }
}

/** The saved wallet, live. */
export const wallet = ref(clampWallet(getState<number>(WALLET_KEY, 0)))
// A cloud save that lands after boot (the save pipeline bumps saveDataVersion once the blob holds it) brings its wallet.
watch(saveDataVersion, () => { wallet.value = clampWallet(getState<number>(WALLET_KEY, 0)) })

/** Pays `n` coins into the wallet and saves it. */
export const bankCoins = (n: number): void => {
  if (n <= 0) return
  const next = addToWallet(wallet.value, n)
  if (next === wallet.value) return
  wallet.value = next
  setState(WALLET_KEY, next)
}
