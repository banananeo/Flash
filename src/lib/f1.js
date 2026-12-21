// Jolpica F1 (Ergast-compatible) → championship standings.
// Free, no key. Verified live 2026-09-13: season 2026, round 14,
// top-5 ANT 267 / RUS 201 / HAM 191 / NOR 171 / LEC 155.
// Docs: https://github.com/jolpica/jolpica-f1
//
// Same-origin only: api.jolpi.ca sends no CORS headers, so the browser
// calls /api/f1standings?kind= — Vite proxy in dev, api/f1standings.js
// (single file, query-routed) on Vercel. Never call api.jolpi.ca directly.

import { apiUrl } from './platform'

export class F1RateError extends Error { }
export class F1HttpError extends Error {
  constructor(status, message) {
    super(message || (status ? `F1 error ${status}` : 'F1 request failed'));
    this.status = status;
  }
}

const inflightSameOrigin = new Map()

async function fetchSameOrigin(path, { timeoutMs = 15000 } = {}) {
  if (inflightSameOrigin.has(path)) return inflightSameOrigin.get(path)
  const job = (async () => {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), timeoutMs)
    let res
    try {
      res = await fetch(apiUrl(path), { signal: ctl.signal })
    } catch (e) {
      if (e?.name === 'AbortError') throw new F1HttpError(0, 'F1 request timed out')
      throw new F1HttpError(0, 'Network blocked — check connection / ad-blocker / VPN')
    } finally {
      clearTimeout(t)
    }
    if (res.status === 429) throw new F1RateError('F1 rate limit hit — backing off')
    if (!res.ok) throw new F1HttpError(res.status)
    try {
      return await res.json()
    } catch {
      throw new F1HttpError(res.status, 'F1 sent a bad response')
    }
  })().finally(() => {
    inflightSameOrigin.delete(path)
  })
  inflightSameOrigin.set(path, job)
  return job
}

// Jolpica carries no team colours → static map (2026 grid incl. Audi,
// Cadillac, Racing Bulls). Hexes without '#'.
export const TEAM_COLOURS = {
  mercedes: '27F4D2',
  ferrari: 'E8002D',
  mclaren: 'FF8000',
  red_bull: '3671C6',
  williams: '64C4FF',
  aston_martin: '229971',
  alpine: 'FF87BC',
  haas: 'B6BABD',
  audi: 'A6A6A6',
  rb: '6692FF',
  cadillac: 'D4AF37',
}

const colourFor = (constructorId, fallback = '666666') =>
  TEAM_COLOURS[constructorId] || fallback

function tableOf(json) {
  const lists = json?.MRData?.StandingsTable?.StandingsLists || []
  const first = lists[0] || {}
  return {
    season: String(json?.MRData?.StandingsTable?.season || ''),
    round: String(first.round || json?.MRData?.StandingsTable?.round || ''),
    list: first,
  }
}

// Row: { pos, num, name, acro, team, colour, points, wins, gap, races }
export function normalizeDriverStandings(json) {
  if (json?.normalized && Array.isArray(json.rows)) {
    const rows = json.rows
      .map((r) => ({ ...r, races: Array.isArray(r.races) ? r.races : [] }))
      .sort((a, b) => a.pos - b.pos)
    const leader = rows.length ? rows[0].points : 0
    for (const r of rows) r.gap = leader - r.points
    return { season: String(json.season || ''), round: String(json.round || ''), rows }
  }
  const { season, round, list } = tableOf(json)
  const rows = (list.DriverStandings || []).map((s) => {
    const d = s?.Driver || {}
    const c = s?.Constructors?.[0] || {}
    const acro = String(d.code || '').toUpperCase()
    return {
      pos: Number(s?.position) || 99,
      num: String(d.permanentNumber || ''),
      name: `${d.givenName || ''} ${d.familyName || ''}`.trim() || 'Unknown',
      acro: acro || '???',
      team: c.name || '',
      colour: colourFor(c.constructorId),
      points: Number(s?.points) || 0,
      wins: Number(s?.wins) || 0,
      gap: 0,
      races: [],
    }
  })
  rows.sort((a, b) => a.pos - b.pos)
  const leader = rows.length ? rows[0].points : 0
  for (const r of rows) r.gap = leader - r.points
  return { season, round, rows }
}

// Row: { pos, team, colour, points, wins, gap, races }
export function normalizeTeamStandings(json) {
  if (json?.normalized && Array.isArray(json.rows)) {
    const rows = json.rows
      .map((r) => ({ ...r, races: Array.isArray(r.races) ? r.races : [] }))
      .sort((a, b) => a.pos - b.pos)
    const leader = rows.length ? rows[0].points : 0
    for (const r of rows) r.gap = leader - r.points
    return { season: String(json.season || ''), round: String(json.round || ''), rows }
  }
  const { season, round, list } = tableOf(json)
  const rows = (list.ConstructorStandings || []).map((s) => {
    const c = s?.Constructor || {}
    return {
      pos: Number(s?.position) || 99,
      team: c.name || 'Unknown',
      colour: colourFor(c.constructorId),
      points: Number(s?.points) || 0,
      wins: Number(s?.wins) || 0,
      gap: 0,
      races: [],
    }
  })
  rows.sort((a, b) => a.pos - b.pos)
  const leader = rows.length ? rows[0].points : 0
  for (const r of rows) r.gap = leader - r.points
  return { season, round, rows }
}

const mem = { drivers: null, driversTs: 0, teams: null, teamsTs: 0 }
const STANDINGS_TTL = 60 * 1000 // refresh quickly after race finishes

export async function fetchDriverStandings({ force = false } = {}) {
  if (!force && mem.drivers && Date.now() - mem.driversTs < STANDINGS_TTL) return mem.drivers
  const qs = force ? '&force=1' : ''
  const out = normalizeDriverStandings(await fetchSameOrigin(`/api/f1standings?kind=drivers${qs}`))
  if (out.rows.length) {
    mem.drivers = out
    mem.driversTs = Date.now()
  }
  return out
}

export async function fetchTeamStandings({ force = false } = {}) {
  if (!force && mem.teams && Date.now() - mem.teamsTs < STANDINGS_TTL) return mem.teams
  const qs = force ? '&force=1' : ''
  const out = normalizeTeamStandings(await fetchSameOrigin(`/api/f1standings?kind=constructors${qs}`))
  if (out.rows.length) {
    mem.teams = out
    mem.teamsTs = Date.now()
  }
  return out
}

// ---------- schedule / next race / strict IST formatting ----------

export const F1_IST_TZ = 'Asia/Kolkata'

const istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: F1_IST_TZ,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

const istDatePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: F1_IST_TZ,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const istMonthLongFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: F1_IST_TZ,
  month: 'long',
})

// Formats clock time strictly in Asia/Kolkata as "6:30 PM IST" (never "+4", "+5:30", or "GMT+5:30")
export function formatF1TimeIST(dateInput, { hasTime = true } = {}) {
  if (!hasTime || !dateInput) return 'TBA'
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (!Number.isFinite(d.getTime())) return 'TBA'
  const formatted = istTimeFormatter
    .format(d)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase())
  return `${formatted} IST`
}

// Extracts calendar parts strictly in Asia/Kolkata (IST)
export function formatF1DatePartsIST(dateInput) {
  if (!dateInput) return null
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (!Number.isFinite(d.getTime())) return null
  const map = {}
  for (const part of istDatePartsFormatter.formatToParts(d)) {
    if (part.type !== 'literal') map[part.type] = part.value
  }
  const weekday = (map.weekday || '').slice(0, 3)
  const day = (map.day || '--').padStart(2, '0')
  const mon = (map.month || 'TBD').slice(0, 3)
  const year = map.year || ''
  const monthLongUpper = istMonthLongFormatter.format(d).toUpperCase()
  return {
    weekday,
    day,
    mon,
    monUpper: mon.toUpperCase(),
    monthLongUpper,
    year,
    dateShort: weekday ? `${weekday}, ${day} ${mon}` : `${day} ${mon}`,
  }
}

// Combined IST day + clock string, e.g. "Fri, 11 Sep · 5:00 PM IST"
export function formatF1DateTimeIST(dateInput, { hasTime = true } = {}) {
  const parts = formatF1DatePartsIST(dateInput)
  if (!parts) return ''
  const timeStr = formatF1TimeIST(dateInput, { hasTime })
  return `${parts.dateShort} · ${timeStr}`
}

function hasExplicitTime(time) {
  return Boolean(time && /^\d{2}:\d{2}/.test(String(time).trim()))
}

function toUTCDate(date, time) {
  if (!date) return null
  try {
    const t = time && /^\d{2}:\d{2}(:\d{2})?/.test(time) ? time : '00:00:00'
    const full = t.length === 5 ? `${t}:00` : t
    const d = new Date(`${date}T${/Z$/.test(full) ? full : `${full}Z`}`)
    return Number.isFinite(d.getTime()) ? d : null
  } catch {
    return null
  }
}

// Race: { round, name, circuit, locality, country, dateUTC: Date|null,
//         sessions: { fp1, fp2, fp3, quali, sprint, sprintQuali } (Date|null),
//         sessionHasTime: { fp1..race } (boolean), hasSprint }
export function normalizeSchedule(json) {
  const table = json?.MRData?.RaceTable || {}
  const season = String(table.season || '')
  const races = (table.Races || []).map((r) => {
    const sq = r?.SprintQualifying || r?.SprintShootout
    const sessions = {
      fp1: toUTCDate(r?.FirstPractice?.date, r?.FirstPractice?.time),
      fp2: toUTCDate(r?.SecondPractice?.date, r?.SecondPractice?.time),
      fp3: toUTCDate(r?.ThirdPractice?.date, r?.ThirdPractice?.time),
      quali: toUTCDate(r?.Qualifying?.date, r?.Qualifying?.time),
      sprint: toUTCDate(r?.Sprint?.date, r?.Sprint?.time),
      sprintQuali: toUTCDate(sq?.date, sq?.time),
    }
    const sessionHasTime = {
      fp1: hasExplicitTime(r?.FirstPractice?.time),
      fp2: hasExplicitTime(r?.SecondPractice?.time),
      fp3: hasExplicitTime(r?.ThirdPractice?.time),
      quali: hasExplicitTime(r?.Qualifying?.time),
      sprint: hasExplicitTime(r?.Sprint?.time),
      sprintQuali: hasExplicitTime(sq?.time),
      race: hasExplicitTime(r?.time),
    }
    return {
      round: Number(r?.round) || 0,
      name: r?.raceName || 'Unknown GP',
      circuit: r?.Circuit?.circuitName || '',
      locality: r?.Circuit?.Location?.locality || '',
      country: r?.Circuit?.Location?.country || '',
      dateUTC: toUTCDate(r?.date, r?.time),
      sessions,
      sessionHasTime,
      hasSprint: !!(r?.Sprint || sq),
    }
  }).filter((r) => r.round > 0)
  races.sort((a, b) => a.round - b.round)
  return { season, races }
}

// Next race = first whose start is within/ahead of the race window.
// nowMs injectable for tests.
export function deriveNextRace(races, nowMs = Date.now()) {
  const WINDOW_MS = 3 * 3600 * 1000
  const list = [...(races || [])].sort((a, b) => a.round - b.round)
  for (const r of list) {
    const t = r.dateUTC ? r.dateUTC.getTime() : NaN
    if (Number.isFinite(t) && t + WINDOW_MS > nowMs) return r
  }
  return null
}

const F1_SESSION_META = {
  fp1: { order: 1, shortCode: 'FP1', label: 'Practice 1', durationMs: 60 * 60_000 },
  fp2: { order: 2, shortCode: 'FP2', label: 'Practice 2', durationMs: 60 * 60_000 },
  fp3: { order: 3, shortCode: 'FP3', label: 'Practice 3', durationMs: 60 * 60_000 },
  sprintQuali: { order: 4, shortCode: 'SQ', label: 'Sprint Qualifying', durationMs: 45 * 60_000 },
  sprint: { order: 5, shortCode: 'SPR', label: 'Sprint', durationMs: 60 * 60_000 },
  quali: { order: 6, shortCode: 'QUAL', label: 'Qualifying', durationMs: 60 * 60_000 },
  race: { order: 7, shortCode: 'RACE', label: 'Race', durationMs: 120 * 60_000 },
}

export function deriveNextSession(races, nowMs = Date.now()) {
  const candidates = []
  for (const race of races || []) {
    for (const [code, meta] of Object.entries(F1_SESSION_META)) {
      const date = code === 'race' ? race?.dateUTC : race?.sessions?.[code]
      const dateUTC = date instanceof Date ? date : date ? new Date(date) : null
      if (!dateUTC || !Number.isFinite(dateUTC.getTime()) || dateUTC.getTime() <= nowMs) continue
      const hasTime = race?.sessionHasTime ? Boolean(race.sessionHasTime[code]) : true
      candidates.push({
        code,
        shortCode: meta.shortCode,
        label: meta.label,
        dateUTC,
        hasTime,
        round: race.round,
        raceName: race.name || 'Grand Prix',
        circuit: race.circuit || race.locality || '',
      })
    }
  }
  candidates.sort((a, b) => a.dateUTC.getTime() - b.dateUTC.getTime())
  return candidates[0] || null
}

export function countdownParts(targetMs, nowMs = Date.now()) {
  const diff = Math.max(0, targetMs - nowMs)
  const d = Math.floor(diff / 86400000)
  const h = Math.floor((diff % 86400000) / 3600000)
  const m = Math.floor((diff % 3600000) / 60000)
  const s = Math.floor((diff % 60000) / 1000)
  const live = diff <= 0
  return { d, h, m, s, live }
}

// Determines whether telemetry is currently active (from Practice 1 start until
// 3 hours after the Race finishes), or closed awaiting the next race weekend.
export const TELEMETRY_POST_RACE_MS = 3 * 3600 * 1000
const EST_GP_DURATION_MS = 2 * 3600 * 1000

export function buildWeekendSessions(race) {
  if (!race) return []
  const out = []
  for (const [code, meta] of Object.entries(F1_SESSION_META)) {
    const raw = code === 'race' ? race.dateUTC : race.sessions?.[code]
    const dateUTC = raw instanceof Date ? raw : raw ? new Date(raw) : null
    if (!dateUTC || !Number.isFinite(dateUTC.getTime())) continue
    const hasTime = race?.sessionHasTime ? Boolean(race.sessionHasTime[code]) : true
    out.push({
      key: code,
      order: meta.order,
      code: meta.shortCode,
      shortCode: meta.shortCode,
      label: meta.label,
      durationMs: meta.durationMs,
      dateUTC,
      hasTime,
    })
  }
  out.sort((a, b) => {
    if (!a.hasTime || !b.hasTime) {
      const dayA = a.dateUTC.toISOString().slice(0, 10)
      const dayB = b.dateUTC.toISOString().slice(0, 10)
      if (dayA === dayB) return a.order - b.order
    }
    return a.dateUTC.getTime() - b.dateUTC.getTime() || a.order - b.order
  })
  return out
}

// Builds chronological weekend sessions with live / completed / next / upcoming status
export function getWeekendSchedule(race, nowMs = Date.now(), { highlightNext = false } = {}) {
  const base = buildWeekendSessions(race)
  if (!base.length) return []

  const items = base.map((s) => {
    const startMs = s.dateUTC.getTime()
    if (!s.hasTime) {
      const dayEndMs = startMs + 24 * 3600 * 1000
      return { ...s, status: nowMs >= dayEndMs ? 'completed' : 'upcoming' }
    }
    const endMs = startMs + (s.durationMs || 60 * 60_000)
    if (nowMs >= startMs && nowMs < endMs) {
      return { ...s, status: 'live' }
    }
    if (nowMs >= endMs) {
      return { ...s, status: 'completed' }
    }
    return { ...s, status: 'upcoming' }
  })

  if (highlightNext && !items.some((s) => s.status === 'live')) {
    const nextIdx = items.findIndex((s) => s.status === 'upcoming')
    if (nextIdx !== -1) {
      items[nextIdx] = { ...items[nextIdx], status: 'next' }
    }
  }

  return items
}

export function getTelemetryWeekendState(races, telemetry, nowMs = Date.now()) {
  const list = [...(races || [])].sort((a, b) => a.round - b.round)
  const hasLiveSession = Boolean(telemetry?.sessions?.some((s) => s.status === 'live'))

  // Check if backend explicitly closed telemetry or reported a raceEndTime > 3h ago
  const reportedEndMs = telemetry?.raceEndTime ? Date.parse(telemetry.raceEndTime) : NaN
  const reportedExpired =
    Boolean(telemetry?.telemetryClosed) ||
    (Number.isFinite(reportedEndMs) && nowMs > reportedEndMs + TELEMETRY_POST_RACE_MS)

  const hasActiveTelemetrySession = Boolean(
    telemetry &&
      telemetry.telemetryClosed === false &&
      telemetry.sessions?.some((s) => s.status === 'live' || s.status === 'finished'),
  )

  if (!reportedExpired) {
    if (hasLiveSession || hasActiveTelemetrySession) {
      return { isOpen: true, nextWeekend: null, targetDateUTC: null, targetLabel: '', weekendSessions: [] }
    }
    for (const r of list) {
      const raceStartMs = r.dateUTC instanceof Date ? r.dateUTC.getTime() : r.dateUTC ? Date.parse(r.dateUTC) : NaN
      if (!Number.isFinite(raceStartMs)) continue
      const ws = buildWeekendSessions(r)
      const weekendStartMs = ws.length ? ws[0].dateUTC.getTime() : raceStartMs - 52 * 3600 * 1000
      const sameRaceReportedEnd =
        Number.isFinite(reportedEndMs) && Math.abs(reportedEndMs - raceStartMs) < 36 * 3600 * 1000
          ? reportedEndMs
          : NaN
      const raceEndMs = Number.isFinite(sameRaceReportedEnd)
        ? sameRaceReportedEnd
        : raceStartMs + EST_GP_DURATION_MS
      const cutoffMs = raceEndMs + TELEMETRY_POST_RACE_MS

      if (nowMs >= weekendStartMs && nowMs <= cutoffMs) {
        return { isOpen: true, activeRace: r, nextWeekend: null, targetDateUTC: null, targetLabel: '', weekendSessions: [] }
      }
    }
  }

  // Telemetry is closed (>3h after previous race, before next weekend's FP1).
  // Find the upcoming race weekend strictly ahead of nowMs.
  let nextWeekend = null
  for (const r of list) {
    const raceStartMs = r.dateUTC instanceof Date ? r.dateUTC.getTime() : r.dateUTC ? Date.parse(r.dateUTC) : NaN
    if (!Number.isFinite(raceStartMs)) continue
    if (raceStartMs > nowMs) {
      nextWeekend = r
      break
    }
  }

  let weekendSessions = buildWeekendSessions(nextWeekend)
  if (!weekendSessions.length && Array.isArray(telemetry?.sessions)) {
    weekendSessions = telemetry.sessions
      .filter((s) => s.date && Number.isFinite(Date.parse(s.date)))
      .map((s) => ({
        code: s.code,
        label: s.name || s.code,
        dateUTC: new Date(s.date),
      }))
      .sort((a, b) => a.dateUTC.getTime() - b.dateUTC.getTime())
  }

  const nextUpcomingSession =
    weekendSessions.find((s) => s.dateUTC.getTime() > nowMs) || weekendSessions[0] || null
  const targetDateUTC = nextUpcomingSession?.dateUTC || nextWeekend?.dateUTC || null
  const targetHasTime = nextUpcomingSession
    ? (nextUpcomingSession.hasTime ?? true)
    : (nextWeekend?.sessionHasTime?.race ?? true)
  const targetLabel = nextUpcomingSession?.label || 'Race Weekend'

  return {
    isOpen: false,
    nextWeekend,
    targetDateUTC,
    targetHasTime,
    targetLabel,
    weekendSessions,
  }
}

const smem = { schedule: null, scheduleTs: 0 }
const SCHEDULE_TTL = 24 * 3600 * 1000

export async function fetchSchedule({ force = false } = {}) {
  if (!force && smem.schedule && Date.now() - smem.scheduleTs < SCHEDULE_TTL) return smem.schedule
  const qs = force ? '&force=1' : ''
  const out = normalizeSchedule(await fetchSameOrigin(`/api/f1standings?kind=schedule${qs}`))
  if (out.races.length) {
    smem.schedule = out
    smem.scheduleTs = Date.now()
  }
  return out
}

// ---------- session results (race + qualifying) ----------

function driverLine(d, c) {
  const acro = String(d?.code || '').toUpperCase() || '???'
  return {
    num: String(d?.permanentNumber || ''),
    name: `${d?.givenName || ''} ${d?.familyName || ''}`.trim() || 'Unknown',
    acro,
    team: c?.name || '',
    colour: colourFor(c?.constructorId),
  }
}

function raceOf(json) {
  const table = json?.MRData?.RaceTable || {}
  const race = (table.Races || [])[0] || {}
  return {
    season: String(table.season || race.season || ''),
    round: String(table.round || race.round || ''),
    raceName: race.raceName || '',
    circuit: race.Circuit?.circuitName || '',
    race,
  }
}

// Row: { pos (number|null — null = unclassified), posText, code…,
//        points, grid, laps, status, time, fastest }
export function normalizeRaceResults(json) {
  if (json?.normalized && Array.isArray(json.rows)) {
    return {
      season: String(json.season || ''),
      round: String(json.round || ''),
      raceName: json.raceName || '',
      circuit: json.circuit || '',
      rows: json.rows,
    }
  }
  const { season, round, raceName, circuit, race } = raceOf(json)
  const rawResults = race.Results || []
  const winnerLaps = rawResults.reduce((mx, r) => Math.max(mx, Number(r?.laps) || 0), 0)
  const rows = rawResults.map((r) => {
    const rawPosText = String(r?.positionText || '').trim().toUpperCase()
    const p = Number(r?.position)
    const isClassified = /^\d+$/.test(rawPosText) && Number.isFinite(p) && p > 0
    const laps = Number(r?.laps) || 0
    const status = String(r?.status || '')
    let time = String(r?.Time?.time || '')
    if (isClassified && p > 1 && winnerLaps > 0 && laps > 0 && laps < winnerLaps) {
      const diffLaps = winnerLaps - laps
      const lapLabel = `+${diffLaps} ${diffLaps === 1 ? 'Lap' : 'Laps'}`
      if (/lapped|^\+\d+\s*lap/i.test(status) || !time || /^\+\d/.test(time)) {
        time = lapLabel
      }
    }
    return {
      ...driverLine(r?.Driver, r?.Constructor),
      pos: isClassified ? p : null,
      posText: rawPosText || (isClassified ? String(p) : 'R'),
      points: Number(r?.points) || 0,
      grid: r?.grid != null && r.grid !== '' ? Number(r.grid) : null,
      laps,
      status,
      time: isClassified ? time : '',
      fastest: String(r?.FastestLap?.Time?.time || ''),
      fastestLap: r?.FastestLap?.lap != null ? Number(r.FastestLap.lap) : null,
    }
  })
  // classified by position, then the rest (R/DNF/DSQ) by laps completed desc
  rows.sort((a, b) => {
    if (a.pos != null && b.pos != null) return a.pos - b.pos
    if (a.pos != null) return -1
    if (b.pos != null) return 1
    return b.laps - a.laps
  })
  return { season, round, raceName, circuit, rows }
}

// Row: { pos, code…, q1, q2, q3, best } — Q3 missing when knocked out
export function normalizeQualifying(json) {
  if (json?.normalized && Array.isArray(json.rows)) {
    return {
      season: String(json.season || ''),
      round: String(json.round || ''),
      raceName: json.raceName || '',
      circuit: json.circuit || '',
      rows: [...json.rows].sort((a, b) => a.pos - b.pos),
    }
  }
  const { season, round, raceName, circuit, race } = raceOf(json)
  const rows = (race.QualifyingResults || []).map((r) => ({
    ...driverLine(r?.Driver, r?.Constructor),
    pos: Number(r?.position) || 99,
    q1: String(r?.Q1 || ''),
    q2: String(r?.Q2 || ''),
    q3: String(r?.Q3 || ''),
    best: String(r?.Q3 || r?.Q2 || r?.Q1 || ''),
  }))
  rows.sort((a, b) => a.pos - b.pos)
  return { season, round, raceName, circuit, rows }
}

const rmem = { results: new Map(), quali: new Map() }
const RESULTS_TTL = 60 * 1000 // refresh quickly after session finishes

async function cachedMap(map, key, fetcher, force = false) {
  const hit = map.get(key)
  if (!force && hit && Date.now() - hit.ts < RESULTS_TTL) return hit.val
  const val = await fetcher()
  map.set(key, { ts: Date.now(), val })
  return val
}

export function fetchRoundResults(round, { force = false } = {}) {
  const r = String(round || 'last')
  const fqs = force ? '&force=1' : ''
  return cachedMap(
    rmem.results,
    r,
    async () =>
      normalizeRaceResults(
        await fetchSameOrigin(`/api/f1standings?kind=results&round=${encodeURIComponent(r)}${fqs}`),
      ),
    force,
  )
}

export function fetchRoundQualifying(round, { force = false } = {}) {
  const r = String(round || 'last')
  const fqs = force ? '&force=1' : ''
  return cachedMap(
    rmem.quali,
    r,
    async () =>
      normalizeQualifying(
        await fetchSameOrigin(
          `/api/f1standings?kind=qualifying&round=${encodeURIComponent(r)}${fqs}`,
        ),
      ),
    force,
  )
}

// ---------- live & post-session telemetry (F1 SignalR + ESPN F1 + OpenF1) ----------
const tmem = new Map()
const TELEMETRY_TTL = 12 * 1000

export async function fetchF1Telemetry(sessionCode = '', { force = false } = {}) {
  const key = String(sessionCode || 'auto').toUpperCase()
  const hit = tmem.get(key)
  if (!force && hit && Date.now() - hit.ts < TELEMETRY_TTL) return hit.val
  const qs = `${sessionCode ? `&session=${encodeURIComponent(sessionCode)}` : ''}${force ? '&force=1' : ''}`
  const val = await fetchSameOrigin(`/api/f1standings?kind=telemetry${qs}`, { timeoutMs: 18000 })
  if (val?.drivers?.length || val?.telemetryClosed || val?.activeSession?.status === 'upcoming') {
    tmem.set(key, { ts: Date.now(), val })
    if (val.activeSession?.code) {
      tmem.set(val.activeSession.code, { ts: Date.now(), val })
    }
  }
  return val
}

