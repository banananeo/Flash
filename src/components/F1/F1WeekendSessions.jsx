import { ArrowRight } from 'lucide-react'
import {
  formatF1DatePartsIST,
  formatF1TimeIST,
  getWeekendSchedule,
} from '../../lib/f1'

// Reusable minimalist Formula 1 weekend session timetable — all dates & times strictly in IST
export default function F1WeekendSessions({
  race,
  nowMs,
  highlightNext = false,
  variant = 'embedded', // embedded | card
  actionLabel = '',
  onAction = null,
}) {
  const sessions = getWeekendSchedule(race, nowMs, { highlightNext })

  if (!sessions.length) {
    return (
      <div
        className={
          variant === 'card'
            ? 'rounded-[20px] border border-hairline bg-white px-4 py-3.5 text-[12.5px] font-medium text-muted shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
            : 'border-t border-hairline/80 px-4 py-3.5 text-[12.5px] font-medium text-muted sm:px-5'
        }
      >
        Weekend session timings to be announced by the FIA.
      </div>
    )
  }

  const containerCls =
    variant === 'card'
      ? 'overflow-hidden rounded-[20px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
      : 'bg-paper/65'

  return (
    <div className={containerCls}>
      <div className="flex items-center justify-between border-b border-hairline/75 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.09em] text-muted sm:px-5">
        <span>Weekend Sessions</span>
        <span className="font-display text-brand-strong">IST</span>
      </div>

      <div className="divide-y divide-hairline/65">
        {sessions.map((s) => {
          const isLive = s.status === 'live'
          const isNext = s.status === 'next'
          const isDone = s.status === 'completed'
          const datePts = formatF1DatePartsIST(s.dateUTC)
          const timeStr = formatF1TimeIST(s.dateUTC, { hasTime: s.hasTime ?? true })

          return (
            <div
              key={s.key || s.code}
              className={`flex items-center justify-between gap-3 px-4 py-3 sm:px-5 ${
                isLive
                  ? 'bg-live/[0.04]'
                  : isNext
                    ? 'bg-sage-tint/55'
                    : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    isLive
                      ? 'animate-pulse bg-live'
                      : isNext
                        ? 'bg-pulse'
                        : isDone
                          ? 'bg-muted/40'
                          : 'bg-hairline-soft'
                  }`}
                />

                <span
                  className={`w-11 shrink-0 rounded-md px-1.5 py-0.5 text-center font-display text-[10px] font-bold tracking-[0.04em] ${
                    isLive
                      ? 'bg-live/10 text-live'
                      : isNext
                        ? 'bg-sage-leader/80 text-brand-strong'
                        : isDone
                          ? 'bg-sage/80 text-muted'
                          : 'bg-sage text-ink/85'
                  }`}
                >
                  {s.shortCode}
                </span>

                <span
                  className={`truncate text-[13.5px] ${
                    isDone ? 'font-medium text-muted' : 'font-semibold text-ink'
                  }`}
                >
                  {s.label}
                </span>

                {isLive ? (
                  <span className="shrink-0 rounded-full bg-live px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-white">
                    Live
                  </span>
                ) : isNext ? (
                  <span className="shrink-0 rounded-full bg-sage-leader/85 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                    Next
                  </span>
                ) : null}
              </div>

              <div className="shrink-0 text-right font-display text-[12px] tabular-nums">
                {datePts ? (
                  <span className="font-medium text-muted">{datePts.dateShort}</span>
                ) : null}
                <span
                  className={`ml-2 ${
                    isDone
                      ? 'font-semibold text-muted'
                      : s.hasTime === false
                        ? 'font-medium text-muted'
                        : 'font-bold text-ink'
                  }`}
                >
                  {timeStr}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {actionLabel && onAction ? (
        <div className="flex items-center justify-end border-t border-hairline/75 bg-white/80 px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-strong transition-colors hover:text-ink"
          >
            <span>{actionLabel}</span>
            <ArrowRight size={13} />
          </button>
        </div>
      ) : null}
    </div>
  )
}

