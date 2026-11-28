import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { formatF1DatePartsIST } from '../../lib/f1'
import F1WeekendSessions from './F1WeekendSessions'

function monthKeyIST(dateUTC) {
  const pts = formatF1DatePartsIST(dateUTC)
  if (!pts) return { label: 'UPCOMING', year: '' }
  return {
    label: pts.monthLongUpper,
    year: pts.year,
  }
}

function dayPartsIST(dateUTC) {
  const pts = formatF1DatePartsIST(dateUTC)
  if (!pts) return { day: '--', mon: 'TBD' }
  return {
    day: pts.day,
    mon: pts.monUpper,
  }
}

const pad2 = (n) => String(n).padStart(2, '0')

// Season Race Calendar — grouped cleanly by IST month with expandable IST session timings per weekend
export default function F1Calendar({
  schedule,
  season,
  nextRound,
  onSelectRound,
  onOpenTelemetry,
}) {
  const [filter, setFilter] = useState('all') // all | upcoming | completed
  const [expandedRound, setExpandedRound] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      setNowMs(Date.now())
    }, 60_000)
    return () => clearInterval(timer)
  }, [])

  const list = useMemo(
    () => [...(schedule || [])].sort((a, b) => a.round - b.round),
    [schedule],
  )

  const filtered = useMemo(() => {
    if (filter === 'upcoming') {
      return list.filter((r) => nextRound != null && r.round >= nextRound)
    }
    if (filter === 'completed') {
      return list.filter((r) => nextRound == null || r.round < nextRound)
    }
    return list
  }, [list, filter, nextRound])

  const groups = useMemo(() => {
    const out = []
    const byKey = new Map()
    for (const r of filtered) {
      const mk = monthKeyIST(r.dateUTC)
      const id = `${mk.year}-${mk.label}`
      if (!byKey.has(id)) {
        const g = { id, label: mk.label, year: mk.year || season || '', races: [] }
        byKey.set(id, g)
        out.push(g)
      }
      byKey.get(id).races.push(r)
    }
    return out
  }, [filtered, season])

  if (!list.length) {
    return (
      <p className="rounded-[22px] border border-hairline bg-white p-6 text-center text-[13px] text-muted">
        Race calendar unavailable right now.
      </p>
    )
  }

  return (
    <div>
      {/* Clean Header + Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">
            Season calendar
          </h2>
          <p className="mt-0.5 text-[12px] font-medium text-muted">
            {list.length} rounds · Tap any weekend for session timings (IST)
          </p>
        </div>

        <div className="inline-flex rounded-full bg-sage p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Done' },
          ].map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3 py-1 text-[11.5px] transition-colors ${
                  active
                    ? 'bg-white font-semibold text-ink shadow-sm'
                    : 'font-medium text-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="mt-6 rounded-[22px] border border-hairline bg-white p-6 text-center text-[13px] text-muted">
          No {filter} rounds to display.
        </p>
      ) : (
        <div className="mt-6 space-y-6">
          {groups.map((g) => (
            <div key={g.id}>
              {/* Quiet typographic month overline */}
              <div className="mb-2.5 flex items-baseline justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">
                  {g.label}
                </span>
                <span className="font-display text-[11px] font-medium text-muted/75">
                  {g.year}
                </span>
              </div>

              <div className="divide-y divide-hairline/70 overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                {g.races.map((r) => {
                  const isNext = nextRound != null && r.round === nextRound
                  const isDone = nextRound == null || r.round < nextRound
                  const isExpanded = expandedRound === r.round
                  const dp = dayPartsIST(r.dateUTC)

                  return (
                    <div key={`${r.round}-${r.name}`}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedRound((cur) => (cur === r.round ? null : r.round))
                        }
                        className={`group flex w-full cursor-pointer items-center gap-3.5 px-4 py-4 text-left transition-colors sm:gap-4 sm:px-5 ${
                          isNext
                            ? 'bg-sage-tint/65 hover:bg-sage-tint'
                            : isExpanded
                              ? 'bg-sage/45'
                              : 'hover:bg-sage/40'
                        }`}
                      >
                        {/* Date Column (IST) */}
                        <div className="w-11 shrink-0 text-center">
                          <p
                            className={`font-display text-[19px] font-bold leading-none tabular-nums sm:text-[21px] ${
                              isNext
                                ? 'text-brand-strong'
                                : isDone
                                  ? 'text-ink/80'
                                  : 'text-ink'
                            }`}
                          >
                            {dp.day}
                          </p>
                          <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">
                            {dp.mon}
                          </p>
                        </div>

                        <span className="h-8 w-px shrink-0 bg-hairline" />

                        {/* Grand Prix Details */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-[15px] font-semibold leading-snug text-ink">
                              {r.name}
                            </p>
                            {r.hasSprint ? (
                              <span className="shrink-0 rounded-full bg-sage px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-ink">
                                Sprint
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-[12px] font-medium text-muted">
                            {r.circuit || r.locality}
                          </p>
                        </div>

                        {/* Right Status + Expand Chevron */}
                        <div className="flex shrink-0 items-center gap-2">
                          {isNext ? (
                            <span className="rounded-full bg-sage-leader/85 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                              Next
                            </span>
                          ) : (
                            <span
                              className={`font-display text-[11px] font-semibold ${
                                isDone ? 'text-muted group-hover:text-ink' : 'text-muted/80'
                              }`}
                            >
                              R{pad2(r.round)}
                            </span>
                          )}
                          <span
                            className={`text-muted transition-transform duration-200 group-hover:text-ink ${
                              isExpanded ? 'rotate-180 text-ink' : ''
                            }`}
                          >
                            <ChevronDown size={15} />
                          </span>
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded ? (
                          <motion.div
                            key={`sessions-${r.round}`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="overflow-hidden border-t border-hairline/75"
                          >
                            <F1WeekendSessions
                              race={r}
                              nowMs={nowMs}
                              highlightNext={isNext}
                              variant="embedded"
                              actionLabel={
                                isDone
                                  ? 'Race & Qualifying results'
                                  : isNext && onOpenTelemetry
                                    ? 'Pit wall telemetry'
                                    : ''
                              }
                              onAction={
                                isDone
                                  ? () => onSelectRound?.(r.round)
                                  : isNext
                                    ? onOpenTelemetry
                                    : null
                              }
                            />
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
