import { registerSW } from 'virtual:pwa-register'
import { isNativeApp } from './platform'

const RELOAD_GUARD_KEY = 'flash-deploy-reload-ts'
const RELOAD_COOLDOWN_MS = 15_000
const UPDATE_THROTTLE_MS = 60_000
const PERIODIC_CHECK_MS = 15 * 60_000

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '')
  const name = String(err?.name || '')
  return (
    name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Unable to preload CSS/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  )
}

export function reloadOnceForUpdate() {
  if (typeof window === 'undefined') return false
  try {
    const now = Date.now()
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0)
    if (last && now - last < RELOAD_COOLDOWN_MS) return false
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(now))
  } catch {
    // sessionStorage unavailable (strict private browsing) — allow single reload
  }
  window.location.reload()
  return true
}

let initialized = false

export function initPwaUpdater() {
  if (initialized || typeof window === 'undefined' || isNativeApp()) return
  initialized = true

  // Recover automatically if a new Vercel deploy replaced lazy-loaded chunk hashes mid-session
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    reloadOnceForUpdate()
  })

  registerSW({
    immediate: true,
    onNeedReload() {
      reloadOnceForUpdate()
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      let lastCheck = Date.now()

      const checkForUpdate = (bypassThrottle = false) => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        const now = Date.now()
        if (!bypassThrottle && now - lastCheck < UPDATE_THROTTLE_MS) return
        lastCheck = now
        registration.update().catch(() => {})
      }

      // Check for Vercel deploys whenever a mobile PWA or backgrounded tab returns to foreground
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate(false)
        }
      })

      window.addEventListener('online', () => {
        checkForUpdate(true)
      })

      setInterval(() => {
        if (document.visibilityState === 'visible') {
          checkForUpdate(false)
        }
      }, PERIODIC_CHECK_MS)
    },
  })
}
