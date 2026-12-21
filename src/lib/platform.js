import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

export const DEFAULT_PUBLIC_WEB_ORIGIN = 'https://flash1.cc.cd'

const FlashNative = registerPlugin('FlashNative')

export function isNativeApp() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.())
  } catch {
    return false
  }
}

export function isNativeAndroid() {
  try {
    return isNativeApp() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

export function getPublicWebOrigin() {
  const raw = String(
    import.meta.env?.VITE_PUBLIC_WEB_ORIGIN || DEFAULT_PUBLIC_WEB_ORIGIN,
  ).trim()
  return (raw || DEFAULT_PUBLIC_WEB_ORIGIN).replace(/\/+$/, '')
}

/**
 * Resolves `/api/...` routes:
 * - Web / Vite dev / Vercel preview & prod -> returns same-origin relative path (`/api/...`)
 * - Native Android APK (`https://localhost`) -> prepends canonical HTTPS backend origin
 */
export function apiUrl(path) {
  const clean = String(path || '')
  if (!clean) return clean
  if (/^https?:\/\//i.test(clean)) return clean
  const normalized = clean.startsWith('/') ? clean : `/${clean}`
  if (!isNativeApp()) return normalized
  return `${getPublicWebOrigin()}${normalized}`
}

/**
 * Builds a shareable HTTPS link that never leaks `https://localhost` or `capacitor://localhost`
 * when sharing from inside the native Android WebView.
 */
export function publicShareUrl(pathOrUrl = '') {
  const webOrigin = getPublicWebOrigin()
  const input = String(pathOrUrl || '').trim()

  if (input) {
    if (/^(https?:|capacitor:)\/\//i.test(input)) {
      try {
        const u = new URL(input)
        if (
          u.hostname === 'localhost' ||
          u.hostname === '127.0.0.1' ||
          u.protocol === 'capacitor:'
        ) {
          return `${webOrigin}${u.pathname || '/'}${u.search || ''}${u.hash || ''}`
        }
        return input
      } catch {
        // Fall through
      }
    }
    const rel = input.startsWith('/') ? input : `/${input}`
    if (isNativeApp() || typeof window === 'undefined' || !window.location?.origin) {
      return `${webOrigin}${rel}`
    }
    return `${window.location.origin}${rel}`
  }

  if (typeof window === 'undefined') return `${webOrigin}/`
  const suffix = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`
  if (isNativeApp()) {
    return `${webOrigin}${suffix}`
  }
  return `${window.location.origin}${suffix}`
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const res = String(reader.result || '')
      const comma = res.indexOf(',')
      resolve(comma >= 0 ? res.slice(comma + 1) : res)
    }
    reader.onerror = () => reject(new Error('Failed to encode file'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Native-aware text / link share helper using Android's system Share Sheet when running natively.
 */
export async function shareNativeOrWeb({ title = '', text = '', url = '' }) {
  const safeUrl = url ? publicShareUrl(url) : ''
  if (isNativeApp()) {
    await Share.share({
      ...(title ? { title } : {}),
      ...(text ? { text } : {}),
      ...(safeUrl ? { url: safeUrl } : {}),
      dialogTitle: title || 'Share from Flash',
    })
    return 'shared'
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    await navigator.share({
      ...(title ? { title } : {}),
      ...(text ? { text } : {}),
      ...(safeUrl ? { url: safeUrl } : {}),
    })
    return 'shared'
  }
  return 'unsupported'
}

/**
 * Writes a PNG Blob into Android's Cache directory and launches the native Android Share Sheet
 * so WhatsApp, Instagram, Telegram, and Save-to-Gallery work reliably inside WebView.
 */
export async function shareNativePngBlob({ blob, fileName, title = '', text = '' }) {
  if (!isNativeApp() || !blob) return false
  const safeName =
    String(fileName || 'flash-card.png').replace(/[^a-zA-Z0-9._-]/g, '-') || 'flash-card.png'
  const base64Data = await blobToBase64(blob)
  const written = await Filesystem.writeFile({
    path: safeName,
    data: base64Data,
    directory: Directory.Cache,
  })
  if (!written?.uri) return false
  await Share.share({
    ...(title ? { title } : {}),
    ...(text ? { text } : {}),
    files: [written.uri],
    dialogTitle: title || 'Share Playing XI',
  })
  return true
}

/**
 * Syncs followed teams, leagues, and canonical API base URL to Android SharedPreferences
 * and immediately refreshes any pinned Jetpack Glance Home-Screen Widgets.
 */
export async function syncNativeWidgets({ favTeams = [], favLeagues = [] } = {}) {
  if (!isNativeAndroid()) return
  try {
    await FlashNative.syncWidgetPrefs({
      favTeams: Array.isArray(favTeams) ? favTeams.slice(0, 24) : [],
      favLeagues: Array.isArray(favLeagues) ? favLeagues.slice(0, 16) : [],
      apiBaseUrl: getPublicWebOrigin(),
    })
  } catch {
    // Ignore when bridge unavailable
  }
}

/**
 * Starts the user-initiated Android Live Activity (ForegroundService + Android 16 Promoted Live Update
 * or Android 8-15 Rich Ongoing Scoreboard Notification).
 */
export async function startNativeLiveActivity(payload) {
  if (!isNativeAndroid() || !payload?.id) return { tracking: false }
  return FlashNative.startLiveTracking({
    ...payload,
    apiBaseUrl: getPublicWebOrigin(),
  })
}

export async function stopNativeLiveActivity() {
  if (!isNativeAndroid()) return { tracking: false }
  return FlashNative.stopLiveTracking()
}

export async function getNativeLiveActivityState() {
  if (!isNativeAndroid()) return { tracking: false, id: null, kind: null }
  try {
    return await FlashNative.getLiveTrackingState()
  } catch {
    return { tracking: false, id: null, kind: null }
  }
}
