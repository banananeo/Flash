import { create } from 'zustand'
import {
  getAuctionIdentity,
  isSupabaseConfigured,
  loadSavedDisplayName,
  loadSavedRoomCode,
  saveDisplayName,
  saveRoomCode,
  supabase,
} from '../lib/supabaseClient'
import {
  IPL_2027_AUCTION_PLAYERS,
  IPL_2027_PLAYER_BY_ID,
} from '../data/ipl2027AuctionPlayers'
import { buildAiRetentionsForRoom } from '../data/ipl2027OfficialRetentions'
import {
  getEffectiveAuctionPool,
  getNextBidLakh,
} from '../lib/auctionEngine'
import {
  buildGeminiLotPayload,
  buildGeminiRtmPayload,
  decideAiRtmAction,
  pickAiBidder,
} from '../lib/auctionAi'
import { apiUrl } from '../lib/platform'

let activeChannel = null
let activeChannelSubscribed = false
let activeRoomCodeSub = ''
let resolvingLotKey = ''
let aiTickTimer = null
let expiryTickTimer = null

// Hybrid Gemini AI client cache & circuit breaker (driver-only, cleared on room leave)
const geminiLotPlans = new Map() // lotKey -> { status: 'pending'|'done', ceilings: null|Record<string,number> }
const geminiRtmPlans = new Map() // rtmKey -> { status: 'pending'|'done', decision: null|object }
let geminiCooldownUntilMs = 0
let lastAiActionGateKey = ''

async function callAuctionAiEndpoint(payload, timeoutMs = 2600) {
  if (!payload || Date.now() < geminiCooldownUntilMs) return null
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(apiUrl('/api/auction-ai'), {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) return null
    const data = await res.json()
    if (data?.provider === 'fallback') {
      if (data.reason === 'not_configured') {
        geminiCooldownUntilMs = Date.now() + 5 * 60_000
      } else if (data.reason === 'rate_limited') {
        geminiCooldownUntilMs = Date.now() + 60_000
      }
      return null
    }
    return data
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function prefetchGeminiLotPlan(lotKey, roomState, player, remainingPool) {
  if (!lotKey || geminiLotPlans.has(lotKey) || Date.now() < geminiCooldownUntilMs) return
  const payload = buildGeminiLotPayload(roomState, player, remainingPool)
  if (!payload) return
  geminiLotPlans.set(lotKey, { status: 'pending', ceilings: null })
  // Keep cache bounded
  if (geminiLotPlans.size > 16) {
    const oldest = geminiLotPlans.keys().next().value
    if (oldest) geminiLotPlans.delete(oldest)
  }
  callAuctionAiEndpoint(payload, 2600).then((data) => {
    geminiLotPlans.set(lotKey, {
      status: 'done',
      ceilings: data?.provider === 'gemini' && data.ceilings ? data.ceilings : null,
    })
  })
}

function prefetchGeminiRtmDecision(rtmKey, roomState, player, remainingPool) {
  if (!rtmKey || geminiRtmPlans.has(rtmKey) || Date.now() < geminiCooldownUntilMs) return
  const payload = buildGeminiRtmPayload(roomState, player, remainingPool)
  if (!payload) return
  geminiRtmPlans.set(rtmKey, { status: 'pending', decision: null })
  if (geminiRtmPlans.size > 16) {
    const oldest = geminiRtmPlans.keys().next().value
    if (oldest) geminiRtmPlans.delete(oldest)
  }
  callAuctionAiEndpoint(payload, 2400).then((data) => {
    geminiRtmPlans.set(rtmKey, {
      status: 'done',
      decision: data?.provider === 'gemini' && data.decision ? data.decision : null,
    })
  })
}

function mapRpcError(err) {
  const msg = String(err?.message || err || '')
  if (msg.includes('ROOM_NOT_FOUND')) return 'Room code not found or already closed.'
  if (msg.includes('ROOM_EXPIRED')) return 'This room expired after 30 minutes of inactivity.'
  if (msg.includes('ROOM_COMPLETED')) return 'This auction has already ended.'
  if (msg.includes('FRANCHISE_TAKEN')) return 'That franchise was just claimed by another manager.'
  if (msg.includes('AUCTION_ALREADY_STARTED')) return 'This room has already started the auction.'
  if (msg.includes('STALE_BID') || msg.includes('LOT_CHANGED')) return 'Outbid — try again at the new price.'
  if (msg.includes('ALREADY_LEADING')) return 'You are already the highest bidder.'
  if (msg.includes('INSUFFICIENT_PURSE')) return 'Not enough purse left.'
  if (msg.includes('PURSE_RESERVE_GUARD')) return 'Keep ₹30 L per slot to reach 18 players.'
  if (msg.includes('SQUAD_FULL')) return 'Your 25-player squad is full.'
  if (msg.includes('OVERSEAS_LIMIT')) return 'Max 8 overseas players reached.'
  if (msg.includes('HOST_ONLY')) return 'Only the host can do this.'
  if (msg.includes('LOT_EXPIRED')) return 'Time expired on this lot.'
  if (msg.includes('RTM_IN_PROGRESS')) return 'Bidding paused during RTM.'
  if (msg.includes('RTM_WRONG_TEAM')) return 'Only the RTM team can do this.'
  if (msg.includes('RTM_INVALID_PHASE')) return 'This RTM step has already moved on.'
  if (msg.includes('NO_RTM_REMAINING')) return 'No RTM cards left.'
  if (msg.includes('INVALID_FINAL_BID')) return 'Enter a bid at or above the current bid.'
  if (msg.includes('XI_OVERSEAS_LIMIT')) return 'Playing XI can have at most 4 overseas players.'
  if (msg.includes('INVALID_PLAYING_XI')) return 'Playing XI can have at most 11 players.'
  if (msg.includes('PLAYER_NOT_IN_SQUAD')) return 'Only players in your squad can be added to your Playing XI.'
  return msg || 'Something went wrong. Please try again.'
}

function toLotPlayerPayload(p) {
  if (!p) return null
  return {
    id: p.id,
    name: p.name,
    roleCode: p.roleCode,
    country: p.country,
    overseas: p.overseas,
    previousTeam: p.previousTeam || null,
    reservePriceLakh: p.reservePriceLakh,
  }
}

function deriveStepForRoom(room, managerId, currentStep) {
  if (!room) return 'welcome'
  if (room.status === 'live' || room.status === 'paused') return 'live'
  if (room.status === 'completed') return 'completed'
  const mgr = room.state?.managers?.[managerId]
  if (!mgr?.franchise) return 'team'
  if (!mgr?.isReady) return 'retain'
  if (currentStep === 'team' || currentStep === 'retain') return currentStep
  return 'ready'
}

function cleanupSubscriptions() {
  if (aiTickTimer) {
    clearTimeout(aiTickTimer)
    aiTickTimer = null
  }
  if (expiryTickTimer) {
    clearInterval(expiryTickTimer)
    expiryTickTimer = null
  }
  if (activeChannel && supabase) {
    try {
      supabase.removeChannel(activeChannel)
    } catch {
      /* ignore */
    }
  }
  activeChannel = null
  activeChannelSubscribed = false
  activeRoomCodeSub = ''
  resolvingLotKey = ''
  lastAiActionGateKey = ''
  geminiLotPlans.clear()
  geminiRtmPlans.clear()
}

function syncRoomUrl(code) {
  try {
    const url = new URL(window.location.href)
    if (code) {
      url.searchParams.set('view', 'auction')
      url.searchParams.set('room', code)
    } else {
      url.searchParams.delete('room')
    }
    window.history.replaceState({}, '', url.toString())
  } catch {
    /* ignore */
  }
}

export const useAuctionStore = create((set, get) => {
  const identity = getAuctionIdentity()

  const broadcastRoom = (room, serverNowMs) => {
    if (!activeChannel || !room) return
    try {
      if (activeChannelSubscribed) {
        activeChannel.send({
          type: 'broadcast',
          event: 'room_sync',
          payload: { room, serverNowMs },
        })
      } else if (typeof activeChannel.httpSend === 'function') {
        void activeChannel.httpSend('room_sync', { room, serverNowMs })
      }
    } catch {
      /* ignore */
    }
  }

  const applyRoomSnapshot = (nextRoom, serverNowMs, { forceStep } = {}) => {
    if (!nextRoom?.code) return
    const prev = get().room
    if (prev && prev.code === nextRoom.code && Number(nextRoom.version) < Number(prev.version)) {
      return
    }
    const clockOffsetMs =
      typeof serverNowMs === 'number' && Number.isFinite(serverNowMs)
        ? serverNowMs - Date.now()
        : get().clockOffsetMs
    const curStep = get().step
    const nextStep =
      forceStep ||
      (curStep === 'joining'
        ? 'joining'
        : deriveStepForRoom(nextRoom, identity.managerId, curStep))

    const isEnded = nextRoom.status === 'completed'
    if (isEnded) {
      saveRoomCode('')
      syncRoomUrl('')
    } else {
      saveRoomCode(nextRoom.code)
    }

    set({
      room: nextRoom,
      clockOffsetMs,
      step: nextStep,
      savedRoomCode: isEnded ? '' : nextRoom.code,
      savedRoomVerified: !isEnded,
    })
  }

  const isDriverClient = () => {
    const { room, connectedManagerIds } = get()
    if (!room?.state) return false
    const hostId = room.state.hostManagerId
    if (!connectedManagerIds.length) return hostId === identity.managerId
    if (connectedManagerIds.includes(hostId)) {
      return hostId === identity.managerId
    }
    const sorted = [...connectedManagerIds].sort()
    return sorted[0] === identity.managerId
  }

  const scheduleAutomation = () => {
    if (aiTickTimer) {
      clearTimeout(aiTickTimer)
      aiTickTimer = null
    }
    if (expiryTickTimer) {
      clearInterval(expiryTickTimer)
      expiryTickTimer = null
    }

    // 1. Expiry watcher (runs on driver immediately, or any client after 1.5s grace)
    expiryTickTimer = setInterval(() => {
      const state = get()
      const room = state.room
      if (!room || room.status !== 'live') return
      const lot = room.state?.currentLot
      if (!lot?.expiresAtMs) return

      const nowServer = Date.now() + state.clockOffsetMs
      const overdueMs = nowServer - Number(lot.expiresAtMs)
      const driver = isDriverClient()
      if ((driver && overdueMs >= 150) || (!driver && overdueMs >= 1800)) {
        const phaseKey = lot.phase || 'NORMAL_BIDDING'
        const key = `${room.code}:${lot.lotNumber}:${phaseKey}`
        if (resolvingLotKey === key) return
        resolvingLotKey = key
        state.resolveCurrentLot({ forceSkip: false }).finally(() => {
          setTimeout(() => {
            if (resolvingLotKey === key) resolvingLotKey = ''
          }, 1200)
        })
      }
    }, 350)

    // 2. Hybrid AI rival bidder & RTM controller (driver-only, dynamic human-like pacing)
    const runAiLoop = () => {
      aiTickTimer = setTimeout(async () => {
        const state = get()
        const room = state.room
        if (!room) return
        if (room.status === 'live' && room.state?.aiFillEnabled && isDriverClient()) {
          const lot = room.state?.currentLot
          if (lot?.playerId && lot?.expiresAtMs) {
            const nowServer = Date.now() + state.clockOffsetMs
            const totalClockMs = (Number(room.state?.bidClockSec) || 15) * 1000
            const remMs = Number(lot.expiresAtMs) - nowServer
            const elapsedMs = Math.max(0, totalClockMs - remMs)
            const phase = lot.phase || 'NORMAL_BIDDING'
            const player = IPL_2027_PLAYER_BY_ID.get(lot.playerId)

            if (player) {
              const effectivePool = getEffectiveAuctionPool(room.state, IPL_2027_AUCTION_PLAYERS)
              const remainingPool = effectivePool.slice(Number(lot.lotNumber) || 1)
              const lotKey = `${room.code}:${lot.lotNumber}`

              if (phase === 'NORMAL_BIDDING') {
                // Trigger once-per-lot Gemini strategy analysis immediately when lot opens
                prefetchGeminiLotPlan(lotKey, room.state, player, remainingPool)

                if (remMs > 1800 && elapsedMs >= 1050) {
                  const cached = geminiLotPlans.get(lotKey)
                  // Allow brief window for Gemini opening-lot plan to arrive while still in early clock
                  const waitingForGemini = cached?.status === 'pending' && elapsedMs < 2450
                  if (!waitingForGemini) {
                    const decision = pickAiBidder(room.state, player, lot.lotNumber, {
                      remainingPool,
                      geminiCeilings: cached?.ceilings || null,
                    })
                    if (decision) {
                      const targetElapsed = Math.max(
                        1100,
                        Math.min(totalClockMs - 2200, decision.delayMs || 1800),
                      )
                      const gateKey = `${lotKey}:b${lot.bidCount || 0}`
                      if (elapsedMs >= targetElapsed && lastAiActionGateKey !== gateKey) {
                        lastAiActionGateKey = gateKey
                        try {
                          await state.placeBid({ aiFranchise: decision.franchise, silent: true })
                        } catch {
                          /* ignore race conflicts */
                        }
                      }
                    }
                  }
                }
              } else if (remMs > 1200) {
                // RTM_AVAILABLE / FINAL_BIDDER_CHANCE / FINAL_RTM_DECISION
                const rtmKey = `${lotKey}:${phase}`
                prefetchGeminiRtmDecision(rtmKey, room.state, player, remainingPool)

                const cachedRtm = geminiRtmPlans.get(rtmKey)
                const waitingForGeminiRtm = cachedRtm?.status === 'pending' && elapsedMs < 2600
                if (!waitingForGeminiRtm) {
                  const rtmDecision = decideAiRtmAction(room.state, player, {
                    remainingPool,
                    geminiRtm: cachedRtm?.decision || null,
                  })
                  if (rtmDecision) {
                    const targetElapsed = Math.max(
                      1600,
                      Math.min(totalClockMs - 2000, rtmDecision.delayMs || 2600),
                    )
                    if (elapsedMs >= targetElapsed && lastAiActionGateKey !== rtmKey) {
                      lastAiActionGateKey = rtmKey
                      try {
                        await state.performRtmAction({ ...rtmDecision, silent: true })
                      } catch {
                        /* ignore race conflicts */
                      }
                    }
                  }
                }
              }
            }
          }
        }
        if (activeRoomCodeSub === room.code) {
          runAiLoop()
        }
      }, 360)
    }
    runAiLoop()
  }

  const subscribeToRoom = (code) => {
    if (!supabase || !code) return
    if (activeRoomCodeSub === code && activeChannel) return
    cleanupSubscriptions()
    activeRoomCodeSub = code

    // Remove any stale channel with the same topic (e.g. after HMR or rapid rejoin)
    try {
      const topic = `realtime:auction:${code}`
      for (const existing of supabase.getChannels?.() || []) {
        if (existing?.topic === topic) {
          supabase.removeChannel(existing)
        }
      }
    } catch {
      /* ignore */
    }

    const ch = supabase.channel(`auction:${code}`, {
      config: {
        broadcast: { self: false },
        presence: { key: identity.managerId },
      },
    })

    ch.on('broadcast', { event: 'room_sync' }, ({ payload }) => {
      if (payload?.room) {
        applyRoomSnapshot(payload.room, payload.serverNowMs)
      }
    })

    ch.on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'auction_rooms',
        filter: `code=eq.${code}`,
      },
      (payload) => {
        if (payload?.new) {
          applyRoomSnapshot(payload.new)
        }
      },
    )

    ch.on('presence', { event: 'sync' }, () => {
      const presState = ch.presenceState()
      const ids = Object.keys(presState || {})
      set({ connectedManagerIds: ids })
    })

    ch.subscribe(async (status) => {
      activeChannelSubscribed = status === 'SUBSCRIBED'
      if (status === 'SUBSCRIBED') {
        try {
          await ch.track({
            managerId: identity.managerId,
            displayName: get().displayName || 'Manager',
            onlineAt: Date.now(),
          })
        } catch {
          /* ignore */
        }
      }
    })

    activeChannel = ch
    scheduleAutomation()
  }

  return {
    identity,
    displayName: loadSavedDisplayName(),
    savedRoomCode: loadSavedRoomCode(),
    savedRoomVerified: false,
    room: null,
    step: 'welcome', // welcome | joining | team | retain | ready | live | completed
    joiningMeta: null,
    clockOffsetMs: 0,
    connectedManagerIds: [],
    busy: false,
    error: null,
    squadsSheetOpen: false,
    squadsSheetTab: 'squads', // squads | pool

    setDisplayName: (val) => {
      set({ displayName: val })
      saveDisplayName(val)
    },

    clearError: () => set({ error: null }),

    setStep: (step) => set({ step }),

    openSquadsSheet: (tab = 'squads') =>
      set({ squadsSheetOpen: true, squadsSheetTab: tab }),

    closeSquadsSheet: () => set({ squadsSheetOpen: false }),

    clearSavedRoom: () => {
      saveRoomCode('')
      syncRoomUrl('')
      set({ savedRoomCode: '', savedRoomVerified: false })
    },

    verifySavedRoom: async () => {
      const code = get().savedRoomCode
      if (!code || !isSupabaseConfigured || !supabase) {
        set({ savedRoomVerified: false })
        return false
      }
      try {
        const { data, error } = await supabase.rpc('check_auction_room_active', {
          p_code: code,
        })
        if (error || !data?.active) {
          saveRoomCode('')
          syncRoomUrl('')
          set({ savedRoomCode: '', savedRoomVerified: false })
          return false
        }
        saveRoomCode(code)
        set({ savedRoomCode: code, savedRoomVerified: true })
        return true
      } catch {
        set({ savedRoomVerified: false })
        return false
      }
    },

    leaveRoom: () => {
      cleanupSubscriptions()
      saveRoomCode('')
      syncRoomUrl('')
      set({
        room: null,
        step: 'welcome',
        joiningMeta: null,
        connectedManagerIds: [],
        savedRoomCode: '',
        savedRoomVerified: false,
        error: null,
        squadsSheetOpen: false,
      })
    },

    finishAndDeleteRoom: async () => {
      const room = get().room
      if (supabase && room?.code && room?.state?.hostManagerId === identity.managerId) {
        try {
          await supabase.rpc('delete_auction_room', {
            p_code: room.code,
            p_manager_id: identity.managerId,
            p_secret: identity.managerSecret,
          })
        } catch {
          /* ignore — pg_cron cleans up any completed room automatically */
        }
      }
      get().leaveRoom()
    },

    // Screen 01 -> 02 -> 03: Host a new room
    createRoom: async ({ roomName, displayName }) => {
      if (!isSupabaseConfigured || !supabase) {
        set({ error: 'Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY.' })
        return false
      }
      const cleanDisplay = String(displayName ?? get().displayName ?? '').trim()
      const cleanRoom = String(roomName ?? '').trim()
      if (!cleanDisplay) {
        set({ error: 'Enter your name.' })
        return false
      }
      if (!cleanRoom) {
        set({ error: 'Enter a room name.' })
        return false
      }
      saveDisplayName(cleanDisplay)

      set({
        displayName: cleanDisplay,
        busy: true,
        error: null,
        step: 'joining',
        joiningMeta: {
          roomName: cleanRoom,
          code: '••••••',
          existingCount: 0,
          statusLeft: 'Creating room',
          statusRight: 'Setting up…',
          progress: 34,
        },
      })

      try {
        const { data, error } = await supabase.rpc('create_auction_room', {
          p_name: cleanRoom,
          p_manager_id: identity.managerId,
          p_display_name: cleanDisplay,
          p_secret: identity.managerSecret,
          p_ai_fill: true,
        })
        if (error) throw error

        const room = data?.room
        const serverNowMs = data?.serverNowMs
        if (!room?.code) throw new Error('Failed to create room')

        syncRoomUrl(room.code)
        subscribeToRoom(room.code)
        applyRoomSnapshot(room, serverNowMs, { forceStep: 'joining' })

        set({
          joiningMeta: {
            roomName: room.name,
            code: room.code,
            existingCount: Object.keys(room.state?.managers || {}).length,
            statusLeft: 'Room ready',
            statusRight: 'Loading teams…',
            progress: 78,
          },
        })

        await new Promise((r) => setTimeout(r, 850))
        const latest = get().room || room
        set({
          busy: false,
          joiningMeta: null,
          step: deriveStepForRoom(latest, identity.managerId, 'team'),
        })
        return true
      } catch (err) {
        cleanupSubscriptions()
        const rawMsg = String(err?.message || err || '')
        const isGone =
          rawMsg.includes('ROOM_NOT_FOUND') ||
          rawMsg.includes('ROOM_EXPIRED') ||
          rawMsg.includes('ROOM_COMPLETED')
        if (isGone) {
          saveRoomCode('')
          syncRoomUrl('')
        }
        set({
          busy: false,
          step: 'welcome',
          joiningMeta: null,
          ...(isGone ? { savedRoomCode: '', savedRoomVerified: false } : {}),
          error: mapRpcError(err),
        })
        return false
      }
    },

    // Screen 01 -> 02 -> (03 / 04 / 05 / 06): Join or reconnect via 6-char room code
    joinRoom: async ({ code, displayName, silentSplash = false }) => {
      if (!isSupabaseConfigured || !supabase) {
        set({ error: 'Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY.' })
        return false
      }
      const cleanCode = String(code || '').trim().toUpperCase()
      if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
        set({ error: 'Enter a 6-character room code.' })
        return false
      }
      const cleanDisplay = String(displayName ?? get().displayName ?? '').trim()
      if (!cleanDisplay) {
        set({ error: 'Enter your name.' })
        return false
      }
      saveDisplayName(cleanDisplay)

      set({
        displayName: cleanDisplay,
        busy: true,
        error: null,
        step: 'joining',
        joiningMeta: {
          roomName: 'Auction room',
          code: cleanCode,
          existingCount: 0,
          statusLeft: 'Verifying code',
          statusRight: 'Connecting…',
          progress: 38,
        },
      })

      try {
        const { data, error } = await supabase.rpc('join_auction_room', {
          p_code: cleanCode,
          p_manager_id: identity.managerId,
          p_display_name: cleanDisplay,
          p_secret: identity.managerSecret,
        })
        if (error) throw error

        const room = data?.room
        const serverNowMs = data?.serverNowMs
        if (!room?.code) throw new Error('ROOM_NOT_FOUND')

        syncRoomUrl(room.code)
        subscribeToRoom(room.code)
        applyRoomSnapshot(room, serverNowMs, { forceStep: 'joining' })
        broadcastRoom(room, serverNowMs)

        const mgrCount = Object.keys(room.state?.managers || {}).length
        set({
          joiningMeta: {
            roomName: room.name,
            code: room.code,
            existingCount: Math.max(0, mgrCount - 1),
            statusLeft: 'Room ready',
            statusRight: 'Loading teams…',
            progress: 76,
          },
        })

        await new Promise((r) => setTimeout(r, silentSplash ? 420 : 900))
        const latest = get().room || room
        set({
          busy: false,
          joiningMeta: null,
          step: deriveStepForRoom(latest, identity.managerId, null),
        })
        return true
      } catch (err) {
        cleanupSubscriptions()
        const rawMsg = String(err?.message || err || '')
        const isGone =
          rawMsg.includes('ROOM_NOT_FOUND') ||
          rawMsg.includes('ROOM_EXPIRED') ||
          rawMsg.includes('ROOM_COMPLETED')
        if (isGone) {
          saveRoomCode('')
          syncRoomUrl('')
        }
        set({
          busy: false,
          step: 'welcome',
          joiningMeta: null,
          ...(isGone ? { savedRoomCode: '', savedRoomVerified: false } : {}),
          error: mapRpcError(err),
        })
        return false
      }
    },

    // Screen 03 -> 04: Lock a franchise
    claimFranchise: async (franchiseCode) => {
      const room = get().room
      if (!supabase || !room?.code) return false
      set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('claim_auction_franchise', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_franchise: franchiseCode,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs, { forceStep: 'retain' })
        broadcastRoom(data.room, data.serverNowMs)
        set({ busy: false })
        return true
      } catch (err) {
        set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },

    // Screen 04 -> 05: Confirm retentions (0–6 players)
    confirmRetentions: async (retainedPlayers) => {
      const room = get().room
      if (!supabase || !room?.code) return false
      set({ busy: true, error: null })
      try {
        const payload = (retainedPlayers || []).map((p) => ({
          id: p.id,
          name: p.name,
          shortName: p.shortName || p.name,
          roleCode: p.roleCode,
          country: p.country,
          overseas: Boolean(p.overseas),
          feeLakh: Number(p.feeLakh) || 0,
        }))
        const { data, error } = await supabase.rpc('confirm_auction_retentions', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_retentions: payload,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs, { forceStep: 'ready' })
        broadcastRoom(data.room, data.serverNowMs)
        set({ busy: false })
        return true
      } catch (err) {
        set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },

    // Screen 05: Toggle AI fill for unclaimed seats (Host only)
    toggleAiFill: async (enabled) => {
      const room = get().room
      if (!supabase || !room?.code) return false
      try {
        const { data, error } = await supabase.rpc('host_auction_control', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_action: 'toggle_ai',
          p_payload: { enabled: Boolean(enabled) },
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        return true
      } catch (err) {
        set({ error: mapRpcError(err) })
        return false
      }
    },

    // Screen 05 -> 06: Host launches live auction with AI official 2027 retentions & Lot 001
    startAuction: async () => {
      const room = get().room
      if (!supabase || !room?.code) return false
      const aiFill = Boolean(room.state?.aiFillEnabled)
      const aiRetentions = aiFill ? buildAiRetentionsForRoom(room.state?.seats) : {}
      const mergedSeats = { ...(room.state?.seats || {}) }
      if (aiFill) {
        for (const [code, list] of Object.entries(aiRetentions)) {
          if (!mergedSeats[code]) {
            mergedSeats[code] = { franchise: code, isAi: true, retentions: list }
          }
        }
      }
      const pool = getEffectiveAuctionPool({ seats: mergedSeats }, IPL_2027_AUCTION_PLAYERS)
      const firstPlayer = pool[0]
      set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('start_auction_room', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_first_player: toLotPlayerPayload(firstPlayer),
          p_ai_fill: aiFill,
          p_ai_retentions: aiRetentions,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs, { forceStep: 'live' })
        broadcastRoom(data.room, data.serverNowMs)
        set({ busy: false })
        return true
      } catch (err) {
        set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },

    // Screen 06: Place a human or AI bid atomically
    placeBid: async ({ aiFranchise = null, silent = false } = {}) => {
      const room = get().room
      const lot = room?.state?.currentLot
      if (!supabase || !room?.code || !lot) return false

      const nextBidLakh = getNextBidLakh(lot.currentBidLakh, lot.reservePriceLakh)
      if (!silent) set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('place_auction_bid', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_lot_number: lot.lotNumber,
          p_bid_lakh: nextBidLakh,
          p_ai_franchise: aiFranchise,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        if (!silent) set({ busy: false })
        return true
      } catch (err) {
        if (!silent) {
          set({ busy: false, error: mapRpcError(err) })
        }
        return false
      }
    },

    // Screen 06: Perform atomic RTM action (use_rtm | decline_rtm | submit_final_bid | match_rtm | decline_final_rtm)
    performRtmAction: async ({ action, revisedBidLakh = null, aiFranchise = null, silent = false } = {}) => {
      const room = get().room
      const lot = room?.state?.currentLot
      if (!supabase || !room?.code || !lot) return false

      const pool = getEffectiveAuctionPool(room.state, IPL_2027_AUCTION_PLAYERS)
      const nextPlayer = pool[Number(lot.lotNumber)] || null
      if (!silent) set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('auction_rtm_action', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_lot_number: lot.lotNumber,
          p_action: action,
          p_revised_bid_lakh: revisedBidLakh != null ? Math.round(Number(revisedBidLakh)) : null,
          p_next_player: toLotPlayerPayload(nextPlayer),
          p_ai_franchise: aiFranchise,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        if (!silent) set({ busy: false })
        return true
      } catch (err) {
        if (!silent) {
          set({ busy: false, error: mapRpcError(err) })
        }
        return false
      }
    },

    // Screen 06: Resolve expired lot or Host Skip Lot -> advance to next player in effective pool
    resolveCurrentLot: async ({ forceSkip = false } = {}) => {
      const room = get().room
      const lot = room?.state?.currentLot
      if (!supabase || !room?.code || !lot) return false

      const pool = getEffectiveAuctionPool(room.state, IPL_2027_AUCTION_PLAYERS)
      const nextIndex = Number(lot.lotNumber) // lotNumber is 1-based; array index lotNumber is the next player
      const nextPlayer = pool[nextIndex] || null
      if (forceSkip) set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('resolve_auction_lot', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_lot_number: lot.lotNumber,
          p_next_player: toLotPlayerPayload(nextPlayer),
          p_force_skip: Boolean(forceSkip),
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        if (forceSkip) set({ busy: false })
        return true
      } catch (err) {
        if (forceSkip) set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },

    // Screen 06: Host Pause / Resume / End
    hostControl: async (action) => {
      const room = get().room
      if (!supabase || !room?.code) return false
      set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('host_auction_control', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_action: action,
          p_payload: {},
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        set({ busy: false })
        return true
      } catch (err) {
        set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },

    // Completed Summary: Save manager's Playing XI to the room
    savePlayingXI: async ({ playerIds, captainId, viceCaptainId, impactPlayerId }) => {
      const room = get().room
      if (!supabase || !room?.code) return false
      set({ busy: true, error: null })
      try {
        const { data, error } = await supabase.rpc('save_auction_playing_xi', {
          p_code: room.code,
          p_manager_id: identity.managerId,
          p_secret: identity.managerSecret,
          p_player_ids: Array.isArray(playerIds) ? playerIds.slice(0, 11) : [],
          p_captain_id: captainId || null,
          p_vice_captain_id: viceCaptainId || null,
          p_impact_id: impactPlayerId || null,
        })
        if (error) throw error
        applyRoomSnapshot(data.room, data.serverNowMs)
        broadcastRoom(data.room, data.serverNowMs)
        set({ busy: false })
        return true
      } catch (err) {
        set({ busy: false, error: mapRpcError(err) })
        return false
      }
    },
  }
})
