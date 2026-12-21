import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Pause, Pin, Play, RefreshCw, Volume2 } from 'lucide-react'
import { useF1Store } from '../../store/useF1Store'
import {
  countdownParts,
  formatF1DatePartsIST,
  formatF1DateTimeIST,
  formatF1TimeIST,
  getTelemetryWeekendState,
} from '../../lib/f1'
import {
  getNativeLiveActivityState,
  isNativeAndroid,
  startNativeLiveActivity,
  stopNativeLiveActivity,
} from '../../lib/platform'
import { safeHttpUrl } from '../../lib/safeUrl'

const pad2 = (n) => String(n).padStart(2, '0')
const teamColour = (c) => `#${String(c || '64748B').replace(/^#/, '')}`

const COMPOUND_META = {
  SOFT: { short: 'S', label: 'Soft', ring: '#E11D48' },
  MEDIUM: { short: 'M', label: 'Medium', ring: '#F59E0B' },
  HARD: { short: 'H', label: 'Hard', ring: '#334155' },
  INTERMEDIATE: { short: 'I', label: 'Inter', ring: '#10B981' },
  WET: { short: 'W', label: 'Wet', ring: '#2563EB' },
}

// Minimalist F1 TV-inspired compound ring badge
export function TyreBadge({ compound, showLabel = false, age = null }) {
  const key = String(compound || '').toUpperCase()
  const meta = COMPOUND_META[key]
  if (!meta) return null

  const ringEl = (
    <span
      title={!showLabel ? `${meta.label} tyre${age ? ` (${age}L)` : ''}` : undefined}
      style={{ borderColor: meta.ring }}
      className="inline-grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[2px] bg-white font-display text-[9.5px] font-extrabold leading-none text-ink"
    >
      {meta.short}
    </span>
  )

  if (!showLabel && !(age != null && age > 0)) return ringEl
  return (
    <span
      title={`${meta.label} tyre${age ? ` · ${age} laps` : ''}`}
      className="inline-flex shrink-0 items-center gap-1 font-display text-[10.5px] font-semibold tabular-nums text-muted"
    >
      {ringEl}
      {showLabel ? <span className="font-sans text-[11px] text-ink">{meta.label}</span> : null}
      {age != null && age > 0 ? <span>{age}L</span> : null}
    </span>
  )
}

function TrackStatusPill({ trackStatus }) {
  if (!trackStatus) return null
  const tone = trackStatus.tone || 'clear'
  let cls = 'bg-sage-tint text-brand-strong border-brand-strong/15'
  if (tone === 'red') cls = 'bg-live/10 text-live border-live/25'
  else if (tone === 'sc' || tone === 'vsc') cls = 'bg-amber-50 text-amber-800 border-amber-300/60'
  else if (tone === 'yellow') cls = 'bg-amber-50/80 text-amber-700 border-amber-200'
  else if (tone === 'finished') cls = 'bg-sage text-ink border-hairline'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.07em] ${cls}`}
    >
      <span>{trackStatus.label || trackStatus.short}</span>
    </span>
  )
}

function shortSessionLabel(s) {
  const c = String(s?.code || '').toUpperCase()
  if (c === 'QUAL' || c === 'QUALI') return 'Quali'
  if (c === 'RACE') return 'Race'
  if (c === 'SPRINT' || c === 'SPR') return 'Sprint'
  if (c) return c
  return s?.name || 'Session'
}

function fmtSessionIST(dateUTC, hasTime = true) {
  const pts = formatF1DatePartsIST(dateUTC)
  if (!pts) return { day: '', time: '' }
  return {
    day: pts.dateShort,
    time: formatF1TimeIST(dateUTC, { hasTime }),
  }
}

function parseClockToSeconds(str = '') {
  const parts = String(str || '')
    .trim()
    .split(':')
    .map((x) => Number(x))
  if (parts.some((n) => !Number.isFinite(n))) return null
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return null
}

function computeExtrapolatedClock(clockObj, nowMs, { trimZeroHours = false } = {}) {
  if (!clockObj?.remaining) return ''
  const baseSec = parseClockToSeconds(clockObj.remaining)
  if (baseSec == null) return clockObj.remaining

  let rem = baseSec
  if (clockObj.extrapolating && clockObj.utc) {
    const anchorMs = Date.parse(clockObj.utc)
    if (Number.isFinite(anchorMs)) {
      const elapsed = Math.max(0, Math.floor((nowMs - anchorMs) / 1000))
      rem = Math.max(0, baseSec - elapsed)
    }
  }

  const hrs = Math.floor(rem / 3600)
  const mins = Math.floor((rem % 3600) / 60)
  const secs = rem % 60
  if (hrs > 0 || !trimZeroHours) {
    return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`
  }
  return `${pad2(mins)}:${pad2(secs)}`
}

export default function F1Telemetry() {
  const schedule = useF1Store((s) => s.schedule)
  const season = useF1Store((s) => s.season)
  const telemetry = useF1Store((s) => s.telemetry)
  const telemetryLoading = useF1Store((s) => s.telemetryLoading)
  const telemetrySyncing = useF1Store((s) => s.telemetrySyncing)
  const telemetryError = useF1Store((s) => s.telemetryError)
  const fetchTelemetry = useF1Store((s) => s.fetchTelemetry)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [subTab, setSubTab] = useState('timing') // timing | tyres | control
  const [playingId, setPlayingId] = useState(null)
  const audioRef = useRef(null)
  const nativeAndroid = isNativeAndroid()
  const activeCodeForPin = telemetry?.activeSession?.code || ''
  const [f1PinnedKind, setF1PinnedKind] = useState(null)
  const [f1PinBusy, setF1PinBusy] = useState(false)
  const f1Pinned = Boolean(nativeAndroid && activeCodeForPin && f1PinnedKind === 'f1')

  useEffect(() => {
    if (!nativeAndroid || !activeCodeForPin) return undefined
    let alive = true
    getNativeLiveActivityState().then((st) => {
      if (alive) setF1PinnedKind(st?.tracking ? st.kind || null : null)
    })
    return () => {
      alive = false
    }
  }, [nativeAndroid, activeCodeForPin])

  useEffect(() => {
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      setNowMs(Date.now())
    }
    const onVis = () => {
      if (typeof document !== 'undefined' && !document.hidden) setNowMs(Date.now())
    }
    const timer = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  const weekendState = getTelemetryWeekendState(schedule, telemetry, nowMs)
  const activeCode = telemetry?.activeSession?.code || ''
  const activeStatus = telemetry?.activeSession?.status || ''

  const currentWeekendRace = useMemo(() => {
    const loc = String(telemetry?.location || '').toLowerCase()
    const mName = String(telemetry?.meetingName || '').toLowerCase()
    return (
      (schedule || []).find((r) => {
        const rLoc = String(r.locality || '').toLowerCase()
        const rName = String(r.name || '').toLowerCase()
        return (loc && rLoc && rLoc.includes(loc)) || (mName && rName && rName.includes(mName))
      }) || null
    )
  }, [schedule, telemetry?.location, telemetry?.meetingName])

  // Silent 12-second live auto-polling whenever an active session is live on track
  useEffect(() => {
    if (!weekendState.isOpen || activeStatus !== 'live') return undefined

    const syncLive = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      fetchTelemetry(activeCode, { force: true, silent: true })
    }
    const onVis = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchTelemetry(activeCode, { force: true, silent: true })
      }
    }

    const pollTimer = setInterval(syncLive, 12_000)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(pollTimer)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [weekendState.isOpen, activeStatus, activeCode, fetchTelemetry])

  // Stop any playing radio clip if the 3-hour post-race window closes
  useEffect(() => {
    if (!weekendState.isOpen && audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
      setPlayingId(null)
    }
  }, [weekendState.isOpen])

  const toggleAudio = (clip) => {
    const safeUrl = safeHttpUrl(clip?.url)
    if (!safeUrl) return
    if (playingId === clip.id && audioRef.current) {
      audioRef.current.pause()
      setPlayingId(null)
      return
    }
    if (audioRef.current) {
      audioRef.current.pause()
    }
    const audio = new Audio(safeUrl)
    audioRef.current = audio
    setPlayingId(clip.id)
    audio.onended = () => setPlayingId(null)
    audio.onerror = () => setPlayingId(null)
    audio.play().catch(() => setPlayingId(null))
  }

  // ==================== BETWEEN RACE WEEKENDS (>3H AFTER PREVIOUS RACE) ====================
  if (!weekendState.isOpen) {
    const { nextWeekend, targetDateUTC, targetHasTime, targetLabel, weekendSessions } =
      weekendState
    const countdown = targetDateUTC ? countdownParts(targetDateUTC.getTime(), nowMs) : null
    const raceTitle =
      nextWeekend?.name ||
      (telemetry?.meetingName && telemetry.meetingName !== 'Next Grand Prix'
        ? telemetry.meetingName
        : '')
    const locationLine = [
      nextWeekend?.circuit || telemetry?.location,
      nextWeekend?.locality || nextWeekend?.country,
    ]
      .filter(Boolean)
      .join(' · ')
    const targetFmt = fmtSessionIST(targetDateUTC, targetHasTime ?? true)

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[24px]">
            Race Telemetry
          </h2>
          <p className="mt-1 text-[13px] font-medium text-muted">
            Previous race telemetry closes 3 hours after the finish. Live timing opens when the next race weekend begins.
          </p>
        </div>

        {!raceTitle && !targetDateUTC ? (
          <div className="rounded-[22px] border border-hairline bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
              SEASON COMPLETE
            </p>
            <p className="mt-2 text-[20px] font-semibold tracking-[-0.02em] text-ink">
              {season || '2026'} Championship concluded
            </p>
          </div>
        ) : (
          <>
            <div className="rounded-[22px] border border-hairline bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-pulse" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-brand-strong">
                    {nextWeekend?.round
                      ? `NEXT RACE WEEKEND · ROUND ${nextWeekend.round}`
                      : 'NEXT RACE WEEKEND'}
                  </span>
                </div>
                {nextWeekend?.hasSprint && (
                  <span className="rounded-full bg-sage px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-ink">
                    Sprint
                  </span>
                )}
              </div>

              <div className="mt-3">
                <h3 className="text-[24px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[28px]">
                  {raceTitle || 'Upcoming Grand Prix'}
                </h3>
                {locationLine && (
                  <p className="mt-1 truncate text-[13px] font-medium text-muted">{locationLine}</p>
                )}
              </div>

              {countdown && (
                <div className="mt-5 border-t border-hairline pt-4">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                        TELEMETRY OPENS · {targetLabel.toUpperCase()}
                      </p>
                      {(targetFmt.day || targetFmt.time) && (
                        <p className="mt-1 text-[13px] font-medium text-ink">
                          {[targetFmt.day, targetFmt.time].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div
                      aria-label="Countdown to next race weekend"
                      className="flex items-baseline gap-2.5 self-start rounded-[14px] bg-sage/65 px-3.5 py-2.5 sm:self-auto sm:bg-transparent sm:p-0"
                    >
                      {[
                        { label: 'Days', value: countdown.d },
                        { label: 'Hrs', value: countdown.h },
                        { label: 'Min', value: countdown.m },
                        { label: 'Sec', value: countdown.s },
                      ].map((part, i) => (
                        <div key={part.label} className="flex items-baseline gap-2.5">
                          {i > 0 && (
                            <span className="font-display text-[16px] font-medium text-muted/50">
                              :
                            </span>
                          )}
                          <div className="text-center sm:min-w-[34px]">
                            <p className="font-display text-[22px] font-bold leading-none tabular-nums tracking-tight text-ink sm:text-[25px]">
                              {pad2(part.value)}
                            </p>
                            <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-muted">
                              {part.label}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {weekendSessions.length > 0 && (
              <div className="overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between border-b border-hairline px-4 py-3 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-6">
                  <span>Weekend Schedule</span>
                  <span className="font-display text-brand-strong">IST</span>
                </div>
                <div className="divide-y divide-hairline/70">
                  {weekendSessions.map((ws, idx) => {
                    const fmt = fmtSessionIST(ws.dateUTC, ws.hasTime ?? true)
                    const isFirst = idx === 0
                    return (
                      <div
                        key={`${ws.code}-${idx}`}
                        className={`flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 ${isFirst ? 'bg-sage-tint/45' : ''
                          }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2 w-2 rounded-full ${isFirst ? 'bg-pulse' : 'bg-hairline-soft'
                              }`}
                          />
                          <span className="text-[14px] font-semibold text-ink">{ws.label}</span>
                        </div>
                        <div className="text-right font-display text-[12px] tabular-nums">
                          <span className="font-medium text-muted">{fmt.day}</span>
                          {fmt.time && (
                            <span className="ml-2 font-bold text-ink">{fmt.time}</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  // ==================== ACTIVE RACE WEEKEND TELEMETRY ====================
  const sessions = telemetry?.sessions || []
  const active = telemetry?.activeSession || null
  const sessionMeta = telemetry?.sessionMeta || null
  const weather = telemetry?.weather || null
  const drivers = telemetry?.drivers || []
  const teamRadio = telemetry?.teamRadio || []
  const controlCount = teamRadio.length

  const isRaceOrSprint = active?.code === 'RACE' || active?.code === 'SPR'
  const isQuali = active?.code === 'QUAL' || active?.code === 'SQ'
  const isLiveSession = active?.status === 'live'

  const lapCurrent =
    sessionMeta?.lapCount?.current ||
    (isRaceOrSprint ? drivers.reduce((mx, d) => Math.max(mx, d.laps || 0), 0) : null)
  const lapTotal = sessionMeta?.lapCount?.total || null
  const lapProgressPct =
    lapCurrent && lapTotal && lapTotal > 0
      ? Math.min(100, Math.max(2, (lapCurrent / lapTotal) * 100))
      : null

  const qualifyingParts = sessionMeta?.qualifyingParts || []
  const activeQualiPartNum = Number(sessionMeta?.sessionPart) || (active?.status === 'finished' ? 3 : 1)
  const fastestLapMeta = sessionMeta?.fastestLap || null
  const f1TrackId = `f1-${active?.code || 'LIVE'}`

  const handleToggleF1Pin = async () => {
    if (!nativeAndroid || !active || f1PinBusy) return
    setF1PinBusy(true)
    try {
      if (f1Pinned) {
        await stopNativeLiveActivity()
        setF1PinnedKind(null)
      } else {
        const leader = drivers[0]
        const res = await startNativeLiveActivity({
          kind: 'f1',
          id: f1TrackId,
          sessionCode: String(active.code || ''),
          title: `${telemetry?.meetingName || 'Formula 1'} · ${active.name || 'Live'}`,
          subtitle: leader
            ? `P1 ${leader.acro} · ${lapCurrent ? `Lap ${lapCurrent}${lapTotal ? `/${lapTotal}` : ''}` : active.name}`
            : 'Live Pit-Wall Telemetry',
          shortText: leader ? `${lapCurrent ? `L${lapCurrent} ` : ''}${leader.acro}` : 'F1 LIVE',
          deepLink: 'flash://open?view=f1',
        })
        setF1PinnedKind(res?.tracking ? 'f1' : null)
      }
    } catch {
      // Ignore permission refusal
    } finally {
      setF1PinBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Header + Sync Button */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
            {[
              currentWeekendRace?.round ? `ROUND ${currentWeekendRace.round}` : '',
              telemetry?.location,
              telemetry?.country,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <h2 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[25px]">
            {telemetry?.meetingName || 'Pit Wall Telemetry'}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {nativeAndroid && active && active.status !== 'upcoming' && (
            <button
              type="button"
              onClick={handleToggleF1Pin}
              disabled={f1PinBusy}
              title={f1Pinned ? 'Unpin F1 session from lock screen' : 'Pin live F1 telemetry to lock screen'}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors disabled:opacity-60 ${
                f1Pinned
                  ? 'bg-sage-leader text-brand-strong'
                  : 'border border-hairline bg-white text-ink hover:bg-sage'
              }`}
            >
              <Pin size={12} className={f1Pinned ? 'fill-current' : ''} />
              <span>{f1Pinned ? 'Pinned' : 'Pin Live'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchTelemetry(active?.code || '', { force: true })}
            title="Sync live telemetry"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-white px-3 text-[12px] font-semibold text-ink shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:bg-sage"
          >
            <RefreshCw
              size={12}
              className={telemetryLoading || telemetrySyncing ? 'animate-spin text-brand-strong' : ''}
            />
            <span>{isLiveSession ? 'Live' : 'Sync'}</span>
          </button>
        </div>
      </div>

      {/* Weekend Session Pill Selector */}
      {sessions.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-0.5">
          {sessions.map((s) => {
            const isSelected = active?.code === s.code
            const isLive = s.status === 'live'
            const isUpcoming = s.status === 'upcoming'
            return (
              <button
                key={s.code}
                type="button"
                onClick={() => fetchTelemetry(s.code, { force: s.status === 'live' })}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] transition-colors ${isSelected
                  ? 'bg-ink font-semibold text-white'
                  : isUpcoming
                    ? 'bg-sage/60 font-medium text-muted/65 hover:text-ink'
                    : 'bg-sage font-medium text-muted hover:text-ink'
                  }`}
              >
                {isLive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-live animate-pulse" />
                )}
                <span>{shortSessionLabel(s)}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* ==================== SESSION COMMAND STRIP ==================== */}
      {active && active.status !== 'upcoming' && drivers.length > 0 && (
        <div className="overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          {/* Top Status + Weather Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/70 px-4 py-2.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              {isLiveSession ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-live/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-live">
                  <span className="h-1.5 w-1.5 rounded-full bg-live animate-pulse" />
                  <span>Live · {active.name}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sage px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                  <span>Final · {active.name}</span>
                </span>
              )}
              <TrackStatusPill trackStatus={sessionMeta?.trackStatus} />
            </div>

            {weather && (weather.trackTemp || weather.airTemp) && (
              <div className="flex flex-wrap items-center gap-2 font-display text-[11px] font-medium tabular-nums text-muted">
                {weather.trackTemp && <span>Track {weather.trackTemp}°C</span>}
                {weather.airTemp && <span>· Air {weather.airTemp}°C</span>}
                {weather.humidity != null && (
                  <span className="hidden sm:inline">· {weather.humidity}% RH</span>
                )}
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase ${weather.rainfall
                    ? 'bg-sky-50 text-sky-700'
                    : 'bg-sage/80 text-muted'
                    }`}
                >
                  {weather.rainfall ? 'Wet' : 'Dry'}
                </span>
              </div>
            )}
          </div>

          {/* Adaptive Command Strip Body */}
          {isRaceOrSprint ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4 px-4 py-4 sm:px-5 sm:py-4.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">
                    {active.code === 'SPR' ? 'SPRINT DISTANCE' : 'RACE DISTANCE'}
                  </p>
                  <div className="mt-1 flex items-baseline gap-1.5 font-display tabular-nums">
                    <span className="text-[28px] font-bold leading-none tracking-tight text-ink sm:text-[32px]">
                      Lap {lapCurrent || 1}
                    </span>
                    {lapTotal ? (
                      <span className="text-[17px] font-semibold text-muted sm:text-[19px]">
                        / {lapTotal}
                      </span>
                    ) : null}
                  </div>
                  {lapTotal && lapCurrent ? (
                    <p className="mt-1 text-[11.5px] font-medium text-muted">
                      {isLiveSession && lapTotal > lapCurrent
                        ? `${lapTotal - lapCurrent} ${lapTotal - lapCurrent === 1 ? 'lap' : 'laps'} remaining`
                        : 'Full distance completed'}
                    </p>
                  ) : null}
                </div>

                {fastestLapMeta?.time && (
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#7E22CE]">
                      FASTEST LAP
                    </p>
                    <p className="mt-1 font-display text-[14px] font-bold tabular-nums text-ink sm:text-[15px]">
                      {fastestLapMeta.acro} · {fastestLapMeta.time}
                    </p>
                    {fastestLapMeta.lap ? (
                      <p className="mt-0.5 font-display text-[11px] tabular-nums text-muted">
                        Set on Lap {fastestLapMeta.lap}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>

              {lapProgressPct != null && (
                <div className="h-[3px] w-full bg-sage">
                  <div
                    className="h-full bg-pulse transition-all duration-500"
                    style={{ width: `${lapProgressPct}%` }}
                  />
                </div>
              )}
            </>
          ) : isQuali && qualifyingParts.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 p-3 sm:gap-3 sm:p-4">
              {qualifyingParts.map((qp) => {
                const isSegLive = qp.status === 'live'
                const isSegPaused = qp.status === 'paused'
                const isSegDone = qp.status === 'completed'
                const segClock =
                  isSegLive || isSegPaused
                    ? computeExtrapolatedClock(
                      {
                        remaining: qp.remaining,
                        utc: qp.clockUtc,
                        extrapolating: qp.extrapolating,
                      },
                      nowMs,
                      { trimZeroHours: true },
                    )
                    : qp.remaining

                return (
                  <div
                    key={qp.id}
                    className={`rounded-[16px] border px-3 py-2.5 transition-colors sm:px-4 sm:py-3 ${isSegLive
                      ? 'border-brand-strong/30 bg-sage-tint/60 ring-1 ring-brand-strong/15'
                      : isSegPaused
                        ? 'border-amber-300/70 bg-amber-50/50'
                        : isSegDone
                          ? 'border-hairline bg-sage/40'
                          : 'border-hairline/80 bg-white opacity-75'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-[12.5px] font-bold text-ink sm:text-[13.5px]">
                        {qp.id}
                      </span>
                      {isSegLive ? (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                          <span className="h-1.5 w-1.5 rounded-full bg-pulse animate-pulse" />
                          <span>Live</span>
                        </span>
                      ) : isSegPaused ? (
                        <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-amber-700">
                          Paused
                        </span>
                      ) : isSegDone ? (
                        <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-muted">
                          Done
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-muted/70">
                          Next
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1.5 font-display leading-none tabular-nums ${isSegLive || isSegPaused
                        ? 'text-[20px] font-bold text-ink sm:text-[24px]'
                        : isSegDone && qp.fastestLap
                          ? 'text-[14px] font-bold text-ink sm:text-[16px]'
                          : 'text-[17px] font-semibold text-muted sm:text-[20px]'
                        }`}
                    >
                      {isSegDone && qp.fastestLap ? qp.fastestLap : segClock}
                    </p>

                    <p className="mt-1.5 truncate text-[10px] font-medium text-muted">
                      {isSegDone && qp.fastestAcro
                        ? `${qp.fastestAcro} · ${qp.note}`
                        : qp.note}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            /* Practice Command Strip (FP1 / FP2 / FP3) */
            <div className="flex flex-wrap items-end justify-between gap-4 px-4 py-4 sm:px-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                  SESSION STATUS
                </p>
                <p className="mt-1 text-[18px] font-semibold leading-none tracking-[-0.01em] text-ink sm:text-[20px]">
                  {isLiveSession ? 'On Track' : 'Session Completed'}
                </p>
              </div>

              {drivers[0]?.bestLapDisplay && (
                <div className="text-left sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-brand-strong">
                    BENCHMARK
                  </p>
                  <p className="mt-1 font-display text-[15px] font-bold tabular-nums text-ink">
                    {drivers[0].acro} · {drivers[0].bestLapDisplay}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Underline Sub-view Tabs */}
      <div
        role="tablist"
        aria-label="Telemetry views"
        className="flex items-center gap-6 border-b border-hairline pt-1"
      >
        {[
          { id: 'timing', label: 'Timing' },
          { id: 'tyres', label: 'Tyre Stints' },
          { id: 'control', label: 'Team Radio', badge: controlCount },
        ].map((t) => {
          const isAct = subTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isAct}
              onClick={() => setSubTab(t.id)}
              className={`relative inline-flex items-center gap-1.5 pb-3 text-[14px] transition-colors ${isAct ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'
                }`}
            >
              <span>{t.label}</span>
              {t.badge > 0 && (
                <span className="rounded-full bg-sage px-1.5 py-0.5 font-display text-[10px] font-bold tabular-nums text-muted">
                  {t.badge}
                </span>
              )}
              {isAct && (
                <motion.span
                  layoutId="f1-telem-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-pulse"
                />
              )}
            </button>
          )
        })}
      </div>

      {telemetryError && (
        <div className="rounded-[14px] border border-hairline bg-white px-4 py-3 text-[12px] font-medium text-muted">
          {telemetryError}
        </div>
      )}

      {telemetryLoading && !drivers.length ? (
        <div className="space-y-3">
          <div className="h-[104px] animate-pulse rounded-[22px] border border-hairline bg-white" />
          <div className="h-[320px] animate-pulse rounded-[22px] border border-hairline bg-white" />
        </div>
      ) : !drivers.length ? (
        <div className="rounded-[22px] border border-hairline bg-white p-8 text-center">
          <p className="text-[15px] font-semibold text-ink">
            {active?.name || 'Session'} has not started yet
          </p>
          {active?.date ? (
            <p className="mt-1 font-display text-[12.5px] font-medium tabular-nums text-brand-strong">
              Starts {formatF1DateTimeIST(active.date)}
            </p>
          ) : null}
          <p className="mt-1.5 text-[12.5px] text-muted">
            Select a completed or active session above to inspect lap times, sectors, and stints.
          </p>
        </div>
      ) : subTab === 'timing' ? (
        /* ==================== SESSION-ADAPTIVE TIMING TOWER ==================== */
        <div className="overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          {/* Column Header */}
          {isRaceOrSprint ? (
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-5">
              <span>Driver Position</span>
              <div className="flex shrink-0 items-center gap-2 sm:gap-5">
                <span className="w-[58px] text-right sm:w-[78px]">Last Lap</span>
                <span className="hidden w-[82px] text-right sm:inline">Best Lap</span>
                <span className="w-[62px] text-right sm:w-[82px]">Int / Gap</span>
              </div>
            </div>
          ) : isQuali ? (
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-5">
              <span>Driver Position</span>
              <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
                <span className="hidden w-[66px] text-right md:inline">
                  {active.code === 'SQ' ? 'SQ1' : 'Q1'}
                </span>
                <span className="hidden w-[66px] text-right md:inline">
                  {active.code === 'SQ' ? 'SQ2' : 'Q2'}
                </span>
                <span className="hidden w-[66px] text-right md:inline">
                  {active.code === 'SQ' ? 'SQ3' : 'Q3'}
                </span>
                <span className="w-[74px] text-right sm:w-[82px]">Best / Gap</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-5">
              <span>Driver Position</span>
              <div className="flex shrink-0 items-center gap-2 sm:gap-5">
                <span className="w-[58px] text-right sm:w-[78px]">Last Lap</span>
                <span className="w-[68px] text-right sm:w-[88px]">Best / Gap</span>
              </div>
            </div>
          )}

          {/* Timing Rows */}
          <div className="divide-y divide-hairline/70">
            {drivers.map((d, idx) => {
              const pos = d.pos || idx + 1
              const isLeader = idx === 0

              // Qualifying elimination cutoff divider lines (P10 & P16 for 22-car grid)
              let cutoffBanner = null
              if (isQuali) {
                if (pos === 10 && (activeQualiPartNum >= 2 || active?.status === 'finished')) {
                  cutoffBanner =
                    activeQualiPartNum === 2 && isLiveSession
                      ? `${active.code === 'SQ' ? 'SQ3' : 'Q3'} Shootout Cutoff · Top 10 Advance`
                      : `Eliminated in ${active.code === 'SQ' ? 'SQ2' : 'Q2'} (P11–P16)`
                } else if (pos === 16) {
                  cutoffBanner =
                    activeQualiPartNum === 1 && isLiveSession
                      ? `${active.code === 'SQ' ? 'SQ2' : 'Q2'} Cutoff · P17–P22 At Risk`
                      : `Eliminated in ${active.code === 'SQ' ? 'SQ1' : 'Q1'} (P17–P22)`
                }
              }

              const lastLapTone = d.lastLapOverallBest
                ? 'font-bold text-[#7E22CE]'
                : d.lastLapPersonalBest
                  ? 'font-bold text-emerald-600'
                  : 'font-semibold text-ink'

              return (
                <Fragment key={`${pos}-${d.num || d.acro || d.name}`}>
                  <div
                    className={`flex items-center justify-between gap-2 px-3 py-3 transition-colors sm:gap-4 sm:px-5 sm:py-3.5 ${isLeader
                      ? 'bg-sage-tint/55'
                      : d.retired
                        ? 'bg-sage/25 opacity-75'
                        : 'hover:bg-sage/35'
                      }`}
                  >
                    {/* Left: Position + Team Accent + Full Driver Name */}
                    <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                      <div className="w-6 shrink-0 text-center font-display tabular-nums sm:w-7">
                        <p
                          className={`text-[12px] leading-none sm:text-[12.5px] ${isLeader
                            ? 'font-bold text-brand-strong'
                            : d.retired
                              ? 'font-semibold text-muted/70'
                              : 'font-semibold text-muted'
                            }`}
                        >
                          {d.retired ? 'DNF' : pad2(pos)}
                        </p>
                        {isRaceOrSprint && !d.retired && d.posDelta !== 0 && (
                          <p
                            className={`mt-0.5 text-[9px] font-bold leading-none sm:text-[9.5px] ${d.posDelta > 0 ? 'text-emerald-600' : 'text-rose-500'
                              }`}
                          >
                            {d.posDelta > 0 ? `▲${d.posDelta}` : `▼${Math.abs(d.posDelta)}`}
                          </p>
                        )}
                      </div>

                      <span
                        className="h-5 w-[3px] shrink-0 rounded-full sm:h-6"
                        style={{ backgroundColor: teamColour(d.colour) }}
                      />

                      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                        <p className="text-[13px] font-semibold leading-[1.25] tracking-[-0.01em] text-ink sm:truncate sm:text-[14.5px]">
                          {d.name}
                        </p>
                        {isRaceOrSprint && isLiveSession && (
                          <TyreBadge compound={d.currentCompound} />
                        )}
                      </div>
                    </div>

                    {/* Right: Session-Specific Timing Columns */}
                    {isRaceOrSprint ? (
                      <div className="flex shrink-0 items-center gap-2 font-display tabular-nums sm:gap-5">
                        {/* Previous / Last Lap Column */}
                        <div className="w-[58px] text-right sm:w-[78px]">
                          <p className={`text-[12px] sm:text-[13px] ${lastLapTone}`}>
                            {d.retired
                              ? '—'
                              : d.inPit
                                ? 'IN PIT'
                                : d.lastLapDisplay || '—'}
                          </p>
                        </div>

                        {/* Best Lap Column (Desktop) */}
                        <div className="hidden w-[82px] text-right sm:block">
                          <div className="inline-flex items-center justify-end gap-1">
                            {d.isOverallFastestLap && (
                              <span className="rounded bg-purple-50 px-1 py-0.5 text-[8.5px] font-bold text-[#7E22CE]">
                                FL
                              </span>
                            )}
                            <span
                              className={`text-[12.5px] ${d.isOverallFastestLap
                                ? 'font-bold text-[#7E22CE]'
                                : 'font-medium text-muted'
                                }`}
                            >
                              {d.bestLapDisplay || '—'}
                            </span>
                          </div>
                          {d.bestLapNum ? (
                            <p className="mt-0.5 text-[10px] text-muted/75">Lap {d.bestLapNum}</p>
                          ) : null}
                        </div>

                        {/* Interval & Leader Gap Column */}
                        <div className="w-[62px] text-right sm:w-[82px]">
                          {isLeader ? (
                            <>
                              <p className="text-[12px] font-bold text-brand-strong sm:text-[13px]">
                                Leader
                              </p>
                              {d.laps > 0 && (
                                <p className="mt-0.5 text-[9.5px] font-medium text-muted sm:text-[10px]">
                                  Lap {d.laps}
                                </p>
                              )}
                            </>
                          ) : d.retired ? (
                            <p className="text-[11.5px] font-semibold text-rose-600 sm:text-[12px]">
                              Retired
                            </p>
                          ) : (
                            <>
                              <p
                                className={`text-[12px] font-bold sm:text-[13px] ${d.inDrs || d.catching ? 'text-emerald-600' : 'text-ink'
                                  }`}
                              >
                                {d.intervalDisplay || d.gapToLeaderDisplay || '—'}
                              </p>
                              {d.gapToLeaderDisplay &&
                                d.gapToLeaderDisplay !== d.intervalDisplay ? (
                                <p className="mt-0.5 text-[9.5px] font-medium text-muted sm:text-[10px]">
                                  {d.gapToLeaderDisplay}
                                </p>
                              ) : d.laps > 0 ? (
                                <p className="mt-0.5 text-[9.5px] font-medium text-muted sm:text-[10px]">
                                  L{d.laps}
                                </p>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                    ) : isQuali ? (
                      <div className="flex shrink-0 items-center gap-2.5 font-display tabular-nums sm:gap-4">
                        <span className="hidden w-[66px] text-right text-[12px] font-medium text-muted md:inline">
                          {d.q1 || '—'}
                        </span>
                        <span className="hidden w-[66px] text-right text-[12px] font-medium text-muted md:inline">
                          {d.q2 || '—'}
                        </span>
                        <span className="hidden w-[66px] text-right text-[12px] font-semibold text-ink md:inline">
                          {d.q3 || '—'}
                        </span>

                        <div className="w-[74px] text-right sm:w-[82px]">
                          <p className="text-[12.5px] font-bold text-ink sm:text-[13.5px]">
                            {d.bestLapDisplay || (d.inPit ? 'In Pit' : 'No time')}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-muted sm:text-[10.5px]">
                            {isLeader && d.bestLapDisplay
                              ? 'P1 Benchmark'
                              : d.gapToLeaderDisplay ||
                              (isLiveSession && d.lastLapDisplay ? `Last ${d.lastLapDisplay}` : '')}
                          </p>
                        </div>
                      </div>
                    ) : (
                      /* Practice Columns */
                      <div className="flex shrink-0 items-center gap-2 font-display tabular-nums sm:gap-5">
                        <div className="w-[58px] text-right sm:w-[78px]">
                          <p className={`text-[12px] sm:text-[12.5px] ${lastLapTone}`}>
                            {d.inPit ? 'IN PIT' : d.lastLapDisplay || '—'}
                          </p>
                        </div>

                        <div className="w-[68px] text-right sm:w-[88px]">
                          <p className="text-[12.5px] font-bold text-ink sm:text-[13.5px]">
                            {d.bestLapDisplay || 'No time'}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-muted sm:text-[10.5px]">
                            {isLeader && d.bestLapDisplay
                              ? d.topSpeed
                                ? `${d.topSpeed} km/h`
                                : 'Fastest'
                              : [d.gapToLeaderDisplay, d.topSpeed ? `${d.topSpeed}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {cutoffBanner && (
                    <div className="flex items-center justify-between bg-amber-50/55 px-4 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.09em] text-amber-800 sm:px-5">
                      <span>{cutoffBanner}</span>
                      <span>Cutoff</span>
                    </div>
                  )}
                </Fragment>
              )
            })}
          </div>
        </div>
      ) : subTab === 'tyres' ? (
        /* ==================== TYRE STINTS STRATEGY ==================== */
        <div className="overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-6">
            <span>Driver · Pit Stops</span>
            <span>Stint Progression</span>
          </div>

          <div className="divide-y divide-hairline/70">
            {drivers.map((d, idx) => (
              <div
                key={`${d.pos || idx + 1}-${d.num || d.acro}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 font-display text-[12.5px] font-medium tabular-nums text-muted">
                    {pad2(d.pos || idx + 1)}
                  </span>
                  <span
                    className="h-6 w-[3px] shrink-0 rounded-full"
                    style={{ backgroundColor: teamColour(d.colour) }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-ink">{d.name}</p>
                    <p className="truncate text-[11.5px] text-muted">
                      {d.team}
                      {d.pitStops > 0
                        ? ` · ${d.pitStops} ${d.pitStops === 1 ? 'stop' : 'stops'}`
                        : ''}
                      {d.laps ? ` · ${d.laps} laps` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {d.stints?.length ? (
                    d.stints.map((st) => (
                      <div
                        key={st.stintNumber}
                        className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-sage/45 px-2.5 py-1 font-display text-[11px] font-semibold tabular-nums text-ink"
                      >
                        <TyreBadge compound={st.compound} />
                        <span>
                          {st.laps != null
                            ? `${st.laps}L`
                            : `L${st.lapStart}–${st.lapEnd}`}
                        </span>
                      </div>
                    ))
                  ) : d.currentCompound ? (
                    <TyreBadge compound={d.currentCompound} showLabel age={d.tyreAge} />
                  ) : (
                    <span className="text-[11.5px] text-muted">No stint data</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* ==================== RACE CONTROL & TEAM RADIO ==================== */
        <div className="space-y-4">
          {teamRadio.length > 0 ? (
            <div className="overflow-hidden rounded-[22px] border border-hairline bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 size={14} className="text-brand-strong" />
                  <h3 className="text-[14px] font-semibold text-ink">Team Radio</h3>
                </div>
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  IST
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {teamRadio.map((clip) => {
                  const isPlaying = playingId === clip.id
                  const clipTime = clip.date ? formatF1TimeIST(clip.date) : ''
                  return (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => toggleAudio(clip)}
                      className={`flex items-center justify-between gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition-colors ${isPlaying
                        ? 'border-pulse/40 bg-sage-tint text-ink'
                        : 'border-hairline bg-white hover:bg-sage/45'
                        }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-6 w-[3px] shrink-0 rounded-full"
                          style={{ backgroundColor: teamColour(clip.colour) }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-ink">
                            <span className="font-display font-bold">{clip.acro}</span> · {clip.name}
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {[clip.team, clipTime && clipTime !== 'TBA' ? clipTime : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${isPlaying ? 'bg-pulse text-white' : 'bg-sage text-ink'
                          }`}
                      >
                        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            <p className="rounded-[22px] border border-hairline bg-white p-6 text-center text-[13px] text-muted">
              No team radio clips available for this session yet.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
