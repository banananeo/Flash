import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = import.meta.env.SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 15,
        },
      },
    })
  : null

const ID_KEY = 'flash_auction_manager_id_v1'
const SECRET_KEY = 'flash_auction_manager_secret_v1'
const NAME_KEY = 'flash_auction_display_name_v1'
const ROOM_KEY = 'flash_auction_last_room_v1'
export const ROOM_INACTIVITY_TTL_MS = 30 * 60 * 1000 // 30 minutes

function randomHex(bytes = 16) {
  try {
    const arr = new Uint8Array(bytes)
    crypto.getRandomValues(arr)
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`
  }
}

export function getAuctionIdentity() {
  try {
    let managerId = localStorage.getItem(ID_KEY)
    let managerSecret = localStorage.getItem(SECRET_KEY)
    if (!managerId) {
      managerId = `mgr_${randomHex(8)}`
      localStorage.setItem(ID_KEY, managerId)
    }
    if (!managerSecret) {
      managerSecret = randomHex(24)
      localStorage.setItem(SECRET_KEY, managerSecret)
    }
    return { managerId, managerSecret }
  } catch {
    return { managerId: `mgr_${randomHex(8)}`, managerSecret: randomHex(24) }
  }
}

export function loadSavedDisplayName() {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}

export function saveDisplayName(name) {
  try {
    localStorage.setItem(NAME_KEY, String(name || '').trim())
  } catch {
    /* ignore */
  }
}

export function loadSavedRoomCode() {
  try {
    const raw = localStorage.getItem(ROOM_KEY)
    if (!raw) return ''
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw)
      const code = String(parsed?.code || '').trim().toUpperCase()
      const savedAtMs = Number(parsed?.savedAtMs) || 0
      if (!/^[A-Z0-9]{6}$/.test(code) || !savedAtMs || Date.now() - savedAtMs >= ROOM_INACTIVITY_TTL_MS) {
        localStorage.removeItem(ROOM_KEY)
        return ''
      }
      return code
    }
    const legacy = raw.trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(legacy)) return legacy
    localStorage.removeItem(ROOM_KEY)
  } catch {
    /* ignore */
  }
  return ''
}

export function saveRoomCode(code) {
  try {
    const clean = String(code || '').trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(clean)) {
      localStorage.setItem(ROOM_KEY, JSON.stringify({ code: clean, savedAtMs: Date.now() }))
    } else {
      localStorage.removeItem(ROOM_KEY)
    }
  } catch {
    /* ignore */
  }
}
