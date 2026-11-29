import { create } from 'zustand'
import {
  fetchDriverStandings,
  fetchTeamStandings,
  fetchSchedule,
  deriveNextRace,
  fetchRoundResults,
  fetchRoundQualifying,
  fetchF1Telemetry,
} from '../lib/f1'
import {
  MOCK_F1_DRIVERS,
  MOCK_F1_TEAMS,
  MOCK_F1_SEASON,
  MOCK_F1_ROUND,
  MOCK_F1_SCHEDULE,
  MOCK_F1_RESULTS,
  MOCK_F1_QUALI,
} from '../data/mockF1'

// F1 section (Jolpica + ESPN real-time fallback): standings + schedule +
// per-round race/qualifying results + pit wall telemetry.
// status: mock | loading | live | error — failures keep last-good (or fallback)
// data visible with an explanatory banner.

let f1StandingsSeq = 0
let f1RoundSeq = 0
let f1TelemSeq = 0

export const useF1Store = create((set, get) => ({
  status: 'mock',
  error: null,
  driverStandings: MOCK_F1_DRIVERS,
  teamStandings: MOCK_F1_TEAMS,
  season: MOCK_F1_SEASON,
  round: MOCK_F1_ROUND,
  source: 'mock', // mock | live

  // ---- schedule + next race ----
  schedule: MOCK_F1_SCHEDULE,
  nextRace: deriveNextRace(MOCK_F1_SCHEDULE),

  // ---- per-round session results ----
  resultsRound: '', // e.g. '21' — '' means not loaded yet (never 'last')
  raceResults: MOCK_F1_RESULTS,
  qualiResults: MOCK_F1_QUALI,
  resultsLoading: false,
  pendingRound: null, // latest round requested while a fetch is in flight

  // ---- live & post-session telemetry (F1 SignalR + ESPN F1 + OpenF1) ----
  telemetry: null,
  telemetryLoading: false,
  telemetrySyncing: false,
  telemetrySession: '', // '' = auto (live or latest completed session)
  telemetryError: null,

  fetchTelemetry: async (sessionCode, { force = false, silent = false } = {}) => {
    const code = String(sessionCode ?? get().telemetrySession ?? '').toUpperCase()
    const mySeq = ++f1TelemSeq
    const hasExisting = Boolean(get().telemetry?.drivers?.length)
    set({
      telemetryLoading: silent && hasExisting ? false : true,
      telemetrySyncing: true,
      ...(silent ? {} : { telemetryError: null }),
      ...(sessionCode !== undefined ? { telemetrySession: code } : {}),
    })
    try {
      const data = await fetchF1Telemetry(code, { force })
      if (mySeq !== f1TelemSeq) return
      set({
        telemetry: data,
        telemetryLoading: false,
        telemetrySyncing: false,
        telemetrySession: data?.activeSession?.code || code,
        telemetryError: null,
      })
    } catch (e) {
      if (mySeq !== f1TelemSeq) return
      set((st) => ({
        telemetryLoading: false,
        telemetrySyncing: false,
        telemetryError: silent && st.telemetry ? null : e?.message || 'Telemetry unavailable right now',
      }))
    }
  },

  fetchF1: async ({ force = false } = {}) => {
    if (!force && get().status === 'loading') return
    const mySeq = ++f1StandingsSeq
    set({ status: get().source === 'live' ? 'live' : 'loading', error: null })
    try {
      // allSettled: one failing table must not discard the other's success
      const [dRes, tRes] = await Promise.allSettled([
        fetchDriverStandings({ force }),
        fetchTeamStandings({ force }),
      ])
      if (mySeq !== f1StandingsSeq) return
      const d = dRes.status === 'fulfilled' ? dRes.value : null
      const t = tRes.status === 'fulfilled' ? tRes.value : null
      if (!d?.rows?.length && !t?.rows?.length) {
        throw new Error('F1 unreachable — showing last data')
      }
      set((st) => ({
        status: 'live',
        error: null,
        source: 'live',
        driverStandings: d?.rows?.length ? d.rows : st.driverStandings,
        teamStandings: t?.rows?.length ? t.rows : st.teamStandings,
        season: d?.season || t?.season || st.season,
        round: d?.round || t?.round || st.round,
      }))
    } catch (e) {
      if (mySeq !== f1StandingsSeq) return
      set({
        status: get().source === 'live' ? 'live' : 'mock',
        error: e?.message || 'F1 unreachable — showing last data',
      })
    }
  },

  retryNow: () => {
    set({ status: get().source === 'live' ? 'live' : 'mock' })
    get().fetchF1({ force: true })
    get().fetchSchedule({ force: true })
    get().fetchRound(undefined, { force: true })
  },

  fetchSchedule: async ({ force = false } = {}) => {
    try {
      const s = await fetchSchedule({ force })
      if (s.races.length) {
        set((st) => ({
          schedule: s.races,
          nextRace: deriveNextRace(s.races),
          season: s.season || st.season,
          source: 'live',
        }))
      }
    } catch {
      set((st) => ({ nextRace: st.nextRace ?? deriveNextRace(st.schedule) }))
    }
  },

  // Load race + qualifying for one round (default: latest completed round).
  fetchRound: async (round, { force = false } = {}) => {
    const r = String(round || get().resultsRound || 'last')
    if (get().resultsLoading && !force) {
      set({ pendingRound: r })
      return
    }
    const mySeq = ++f1RoundSeq
    const numericReq = /^\d+$/.test(r) ? r : ''
    set((st) => ({
      resultsLoading: true,
      pendingRound: null,
      ...(numericReq ? { resultsRound: numericReq } : st.resultsRound ? {} : {}),
    }))
    try {
      let [race, quali] = await Promise.all([
        fetchRoundResults(r, { force }),
        fetchRoundQualifying(r, { force }),
      ])
      if (mySeq !== f1RoundSeq) return

      // On Saturday post-qualifying when r === 'last', race ('last') is the previous GP
      // while quali ('last') may already be the new weekend's qualifying. Keep both tabs
      // aligned to the same Grand Prix round.
      if (r === 'last' && race.round && quali.round && race.round !== quali.round) {
        try {
          const syncedQuali = await fetchRoundQualifying(race.round, { force })
          if (mySeq !== f1RoundSeq) return
          if (syncedQuali?.rows?.length) quali = syncedQuali
        } catch {
          // ignore — handled below
        }
      }

      const resolved = race.round || quali.round || numericReq
      const schedHit = (get().schedule || []).find((sr) => String(sr.round) === String(resolved))

      set((st) => {
        const fallbackMeta = {
          season: race.season || quali.season || st.season,
          round: resolved || st.resultsRound,
          raceName: race.raceName || quali.raceName || schedHit?.name || '',
          circuit: race.circuit || quali.circuit || schedHit?.circuit || '',
        }

        const nextRaceResults = race.rows.length
          ? race
          : resolved && String(st.raceResults?.round) !== String(resolved)
            ? { ...fallbackMeta, rows: [] }
            : st.raceResults

        const nextQualiResults = quali.rows.length
          ? quali
          : resolved && String(st.qualiResults?.round) !== String(resolved)
            ? { ...fallbackMeta, rows: [] }
            : st.qualiResults

        return {
          resultsLoading: false,
          resultsRound: resolved || st.resultsRound,
          raceResults: nextRaceResults,
          qualiResults: nextQualiResults,
          source: 'live',
        }
      })
    } catch {
      if (mySeq !== f1RoundSeq) return
      set({ resultsLoading: false })
    }
    const p = get().pendingRound
    if (p) {
      set({ pendingRound: null })
      get().fetchRound(p)
    }
  },
}))
