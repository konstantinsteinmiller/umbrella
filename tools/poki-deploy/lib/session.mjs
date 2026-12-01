// The Poki for Developers session of the deploy tool's own Chrome profile: its access token, for the plain-HTTP APIs.
import { spawn } from 'node:child_process'
import { DEFAULT_PROFILE, findChrome } from './chrome.mjs'

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// ── token ────────────────────────────────────────────────────────────────────
const portAlive = async (port) => {
  try { return (await fetch(`http://127.0.0.1:${port}/json/version`)).ok } catch { return false }
}

const evaluate = (wsUrl, expression) => new Promise((resolve, reject) => {
  const ws = new WebSocket(wsUrl)
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }))
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) { ws.close(); resolve(m.result?.result?.value) } }
  ws.onerror = reject
})

export const readToken = async ({ team, gameId }) => {
  // A deploy:poki Chrome already open on the profile holds its lock; borrow it.
  let port = 9333, child = null
  if (!(await portAlive(port))) {
    port = 9300 + Math.floor(Math.random() * 600)
    child = spawn(findChrome(), [
      '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${DEFAULT_PROFILE}`,
      '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank',
    ], { stdio: 'ignore' })
    for (let i = 0; i < 80 && !(await portAlive(port)); i++) await sleep(250)
    if (!(await portAlive(port))) {
      child.kill()
      throw new Error(`Chrome would not start on ${DEFAULT_PROFILE}. Is a window of that profile open without a debugging port? Close it and rerun.`)
    }
  }
  try {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?https://app.poki.dev/${team}/games/${gameId}/playtests`,{ method: 'PUT' })).json()
    const expr = `(() => { try { const s = JSON.parse(localStorage['state/persistedSession']).state
      return s.accessToken && s.expires > Date.now() + 5000 ? s.accessToken : '' } catch { return '' } })()`
    for (let i = 0; i < 60; i++) {
      await sleep(500)
      const token = await evaluate(t.webSocketDebuggerUrl, expr).catch(() => '')
      if (token) {
        await fetch(`http://127.0.0.1:${port}/json/close/${t.id}`).catch(() => {})
        return token
      }
    }
    throw new Error('No Poki session in the deploy profile. Sign in once: run `pnpm deploy:poki` (or open app.poki.dev in that profile) and log in with Google.')
  } finally {
    if (child) { child.kill(); await sleep(500) }
  }
}
