// ─── Browser fullscreen for the game page ─────────────────────────────────────
//
// Offered only where it can work and is missing: a browser tab that may go
// fullscreen. Hidden in the native app, in an installed (standalone) PWA, and
// where the API is refused (iPhone Safari, a portal iframe without
// allow="fullscreen" — those portals bring their own button).

import { onBeforeUnmount, onMounted, ref } from 'vue'
import { isNative } from '@/use/useUser'

type Doc = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => Promise<void> }
type El = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }

const doc = (): Doc | null => (typeof document === 'undefined' ? null : (document as Doc))
const currentElement = () => { const d = doc(); return d ? d.fullscreenElement ?? d.webkitFullscreenElement ?? null : null }

export const fullscreenAvailable = (): boolean => {
  const d = doc()
  if (!d || isNative) return false
  try { if (window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches) return false } catch { /* old browsers */ }
  return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled)
}

export const useFullscreen = () => {
  const available = ref(fullscreenAvailable())
  const active = ref(!!currentElement())
  const sync = () => { active.value = !!currentElement() }

  /** Must run inside the click: browsers grant fullscreen only to a user gesture. */
  const toggle = () => {
    const d = doc()
    if (!d) return
    try {
      if (currentElement()) void (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.())?.catch?.(() => {})
      else {
        const el = d.documentElement as El
        const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()
        void p?.catch?.(() => {})
      }
    } catch { /* refused: the button just does nothing */ }
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    sync()
  })
  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', sync)
    document.removeEventListener('webkitfullscreenchange', sync)
  })
  return { available, active, toggle }
}
