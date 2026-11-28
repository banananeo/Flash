import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import {
  countdownParts,
  deriveNextSession,
  formatF1DatePartsIST,
  formatF1DateTimeIST,
} from '../../lib/f1'
import F1WeekendSessions from './F1WeekendSessions'

const COUNTRY_FLAG = {
  Australia: '🇦🇺',
  China: '🇨🇳',
  Japan: '🇯🇵',
  Bahrain: '🇧🇭',
  'Saudi Arabia': '🇸🇦',
  USA: '🇺🇸',
  'United States': '🇺🇸',
  Italy: '🇮🇹',
  Monaco: '🇲🇨',
  Spain: '🇪🇸',
  Canada: '🇨🇦',
  Austria: '🇦🇹',
  UK: '🇬🇧',
  'United Kingdom': '🇬🇧',
  Belgium: '🇧🇪',
  Hungary: '🇭🇺',
  Netherlands: '🇳🇱',
  Azerbaijan: '🇦🇿',
  Singapore: '🇸🇬',
  Mexico: '🇲🇽',
  Brazil: '🇧🇷',
  Qatar: '🇶🇦',
  UAE: '🇦🇪',
  'United Arab Emirates': '🇦🇪',
  Malaysia: '🇲🇾',
}

const pad2 = (n) => String(n).padStart(2, '0')

// Minimalist UP NEXT Grand Prix card + compact single-line ticker — click to expand IST weekend sessions
export default function F1Countdown({
  nextRace,
  schedule,
  season,
  compact = false,
  onOpenTelemetry,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [expanded, setExpanded] = useState(false)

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

  const nextSession = deriveNextSession(schedule, nowMs)
  const countdown = nextSession ? countdownParts(nextSession.dateUTC.getTime(), nowMs) : null
  const targetRace =
    nextRace || (schedule || []).find((r) => r.round === nextSession?.round) || null

  const sessionDateIST = nextSession
    ? formatF1DateTimeIST(nextSession.dateUTC, { hasTime: nextSession.hasTime ?? true })
    : ''

  if (!targetRace?.dateUTC && !nextSession) {
    if (compact) return null
    return (
      <div className="rounded-[22px] border border-hairline bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
          SEASON COMPLETE
        </p>
        <p className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">
          {season || '2026'} World Championship concluded
        </p>
      </div>
    )
  }

  const flag = COUNTRY_FLAG[targetRace?.country] || ''
  const shortName = String(targetRace?.name || nextSession?.raceName || 'Grand Prix')
    .replace(/Grand Prix/i, 'GP')
    .trim()
  const locationLine = [targetRace?.circuit, targetRace?.locality || targetRace?.country]
    .filter(Boolean)
    .join(' · ')
  const raceDatePts = formatF1DatePartsIST(targetRace?.dateUTC)

  if (compact) {
    return (
      <div className="space-y-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="group flex w-full items-center justify-between gap-3 rounded-full border border-hairline bg-white px-4 py-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.02)] transition-colors hover:border-hairline-soft"
        >
          <div className="flex min-w-0 items-center gap-2 text-[12px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pulse" />
            <span className="truncate font-semibold text-ink">
              {flag ? `${flag} ` : ''}
              {shortName}
            </span>
            {nextSession ? (
              <span className="truncate text-muted">· {nextSession.label}</span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {countdown ? (
              <span className="font-display text-[12px] font-bold tabular-nums text-brand-strong">
                {countdown.d > 0 ? `${countdown.d}d ` : ''}
                {pad2(countdown.h)}h {pad2(countdown.m)}m
              </span>
            ) : null}
            <span
              className={`text-muted transition-transform duration-200 group-hover:text-ink ${expanded ? 'rotate-180 text-ink' : ''
                }`}
            >
              <ChevronDown size={14} />
            </span>
          </div>
        </button>

        <AnimatePresence initial={false}>
          {expanded && targetRace ? (
            <motion.div
              key="compact-weekend-sessions"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <F1WeekendSessions
                race={targetRace}
                nowMs={nowMs}
                highlightNext
                variant="card"
                actionLabel={onOpenTelemetry ? 'Pit wall telemetry' : ''}
                onAction={onOpenTelemetry || null}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)] transition-colors hover:border-hairline-soft">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="group block w-full p-5 text-left sm:p-6"
      >
        {/* Top Meta Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-brand-strong">
              {targetRace ? `UP NEXT · ROUND ${targetRace.round}` : 'UP NEXT'}
            </span>
            {targetRace?.hasSprint ? (
              <span className="rounded-full bg-sage px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-ink">
                Sprint
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {raceDatePts ? (
              <span className="font-display text-[12px] font-semibold tracking-[0.06em] text-muted">
                {raceDatePts.day} {raceDatePts.monUpper}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1 rounded-full bg-sage/85 px-2.5 py-1 text-[10.5px] font-semibold text-ink transition-colors group-hover:bg-sage">
              <span>Sessions</span>
              <span
                className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              >
                <ChevronDown size={13} />
              </span>
            </span>
          </div>
        </div>

        {/* Race Title + Single Location Line */}
        <div className="mt-3">
          <h2 className="text-[24px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[28px]">
            {flag ? <span className="mr-2">{flag}</span> : null}
            {targetRace?.name || nextSession?.raceName || 'Formula 1 Grand Prix'}
          </h2>
          {locationLine ? (
            <p className="mt-1 truncate text-[13px] font-medium text-muted">{locationLine}</p>
          ) : null}
        </div>

        {/* Hairline Divider + Session Countdown */}
        <div className="mt-5 border-t border-hairline pt-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
                NEXT SESSION
              </p>
              {nextSession ? (
                <>
                  <p className="mt-1 text-[15px] font-semibold leading-snug text-ink">
                    {nextSession.label}
                  </p>
                  <p className="mt-0.5 font-display text-[12px] font-medium tabular-nums text-muted">
                    {sessionDateIST}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-[13px] font-medium text-muted">
                  Session schedule to be confirmed
                </p>
              )}
            </div>

            {nextSession && countdown ? (
              <div
                aria-label="Time until next session"
                className="flex items-baseline gap-2.5 self-start rounded-[14px] bg-sage/65 px-3.5 py-2.5 sm:self-auto sm:bg-transparent sm:p-0"
              >
                {[
                  { label: 'D', full: 'Days', value: countdown.d },
                  { label: 'H', full: 'Hrs', value: countdown.h },
                  { label: 'M', full: 'Min', value: countdown.m },
                  { label: 'S', full: 'Sec', value: countdown.s },
                ].map((part, i) => (
                  <div key={part.label} className="flex items-baseline gap-2.5">
                    {i > 0 ? (
                      <span className="font-display text-[16px] font-medium text-muted/50">
                        :
                      </span>
                    ) : null}
                    <div className="text-center sm:min-w-[34px]">
                      <p className="font-display text-[22px] font-bold leading-none tabular-nums tracking-tight text-ink sm:text-[25px]">
                        {pad2(part.value)}
                      </p>
                      <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-muted">
                        {part.full}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && targetRace ? (
          <motion.div
            key="hero-weekend-sessions"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="overflow-hidden border-t border-hairline"
          >
            <F1WeekendSessions
              race={targetRace}
              nowMs={nowMs}
              highlightNext
              variant="embedded"
              actionLabel={onOpenTelemetry ? 'Pit wall telemetry' : ''}
              onAction={onOpenTelemetry || null}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
