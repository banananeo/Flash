import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

const teamColour = (c) => `#${String(c || '64748B').replace(/^#/, '')}`
const pad2 = (n) => String(n).padStart(2, '0')

function FinishBadge({ pos, hasSprint, points }) {
  if (pos == null) {
    return (
      <span className="font-display text-[12px] font-medium tabular-nums text-muted">
        {hasSprint && points > 0 ? 'SPR' : '—'}
      </span>
    )
  }
  if (pos === 1) {
    return (
      <span className="inline-flex min-w-[38px] items-center justify-center rounded-full bg-sage-leader/75 px-2 py-0.5 font-display text-[12px] font-bold tabular-nums text-brand-strong">
        P1
      </span>
    )
  }
  if (pos <= 3) {
    return (
      <span className="inline-flex min-w-[38px] items-center justify-center rounded-full bg-sage px-2 py-0.5 font-display text-[12px] font-bold tabular-nums text-ink">
        P{pos}
      </span>
    )
  }
  return (
    <span
      className={`font-display text-[12.5px] tabular-nums ${
        pos <= 10 ? 'font-semibold text-ink' : 'font-medium text-muted'
      }`}
    >
      P{pos}
    </span>
  )
}

export default function F1StandingDetailModal({ selection, totalRounds = 0, onClose }) {
  const isOpen = Boolean(selection?.item)

  useEffect(() => {
    if (!isOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, onClose])

  if (typeof document === 'undefined') return null

  const kind = selection?.kind || 'driver'
  const item = selection?.item || null
  const isDriver = kind === 'driver'
  const races = Array.isArray(item?.races) ? item.races : []
  const accent = teamColour(item?.colour)

  const podiumsCount = isDriver
    ? races.filter((r) => r.pos != null && r.pos <= 3).length
    : 0
  const bestTeamPts = !isDriver && races.length
    ? races.reduce((mx, r) => Math.max(mx, Number(r.points) || 0), 0)
    : 0

  return createPortal(
    <AnimatePresence>
      {isOpen && item ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            isDriver
              ? `${item.name} race-by-race points breakdown`
              : `${item.team} race-by-race points breakdown`
          }
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={onClose}
            className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
          />

          {/* Responsive Sheet (Mobile Slide-Up / Desktop Centered Card) */}
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 440, damping: 36 }}
            className="relative z-[1] flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-hairline bg-white shadow-[0_-12px_40px_rgba(15,23,42,0.14)] sm:max-h-[82vh] sm:max-w-[480px] sm:rounded-[24px] sm:border sm:shadow-[0_24px_60px_-12px_rgba(15,23,42,0.18)]"
          >
            {/* Team Colour Top Bar */}
            <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: accent }} />

            {/* Mobile Drag Handle Pill */}
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-hairline-soft/80" />
            </div>

            {/* Header & 3-Stat Summary */}
            <div className="shrink-0 px-5 pb-4 pt-3 sm:px-6 sm:pt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: accent }}
                    />
                    <p className="font-display text-[10.5px] font-bold uppercase tracking-[0.09em] text-muted">
                      P{pad2(item.pos)} {isDriver ? 'Championship' : 'Constructors'}
                      {isDriver && item.num ? ` · #${item.num}` : ''}
                    </p>
                  </div>

                  <h2 className="mt-1 truncate text-[20px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[21px]">
                    {isDriver ? item.name : item.team}
                  </h2>

                  <p className="mt-0.5 truncate text-[12.5px] font-medium text-muted">
                    {isDriver
                      ? item.team || 'Formula 1'
                      : races.length > 0
                        ? `${races.length} ${races.length === 1 ? 'round' : 'rounds'} completed`
                        : 'Constructors Championship'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close breakdown"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-hairline bg-paper text-muted transition-colors hover:bg-sage hover:text-ink"
                >
                  <X size={15} />
                </button>
              </div>

              {/* 3-Column Summary Strip */}
              <div className="mt-3.5 grid grid-cols-3 divide-x divide-hairline rounded-[16px] border border-hairline bg-paper/80 py-2.5">
                <div className="px-2 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">
                    {isDriver ? 'Points' : 'Combined'}
                  </p>
                  <p className="mt-0.5 font-display text-[17px] font-bold tabular-nums text-ink">
                    {item.points}
                  </p>
                </div>

                <div className="px-2 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">
                    Wins
                  </p>
                  <p
                    className={`mt-0.5 font-display text-[17px] font-bold tabular-nums ${
                      item.wins > 0 ? 'text-brand-strong' : 'text-ink'
                    }`}
                  >
                    {item.wins || 0}
                  </p>
                </div>

                <div className="px-2 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">
                    {isDriver ? 'Podiums' : 'Best GP'}
                  </p>
                  <p className="mt-0.5 font-display text-[17px] font-bold tabular-nums text-ink">
                    {races.length === 0
                      ? '—'
                      : isDriver
                        ? podiumsCount
                        : bestTeamPts > 0
                          ? `+${bestTeamPts}`
                          : '0'}
                  </p>
                </div>
              </div>
            </div>

            {/* Column Header */}
            <div className="flex shrink-0 items-center border-y border-hairline bg-paper/95 px-5 py-2 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:px-6">
              <span className="flex-1">Grand Prix</span>
              {isDriver ? (
                <>
                  <span className="w-14 text-center">Finish</span>
                  <span className="w-12 text-right">Pts</span>
                </>
              ) : (
                <span className="w-16 text-right">Pts</span>
              )}
            </div>

            {/* Scrollable Race-by-Race Breakdown */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-4">
              {races.length > 0 ? (
                <>
                  <div className="divide-y divide-hairline/70">
                    {races.map((race) =>
                      isDriver ? (
                        <div
                          key={`d-${race.round}-${race.code}`}
                          className="flex items-center gap-2.5 px-5 py-2.5 transition-colors hover:bg-paper/70 sm:px-6 sm:py-3"
                        >
                          <span className="w-7 shrink-0 font-display text-[11.5px] font-semibold tabular-nums text-muted">
                            R{pad2(race.round)}
                          </span>

                          <div className="flex min-w-0 flex-1 items-center gap-1.5 pr-1">
                            <span className="truncate text-[13.5px] font-semibold text-ink sm:text-[14px]">
                              {race.raceName}
                            </span>
                            {race.hasSprint ? (
                              <span className="shrink-0 rounded bg-sage px-1.5 py-[1px] font-display text-[9.5px] font-bold uppercase tracking-[0.05em] text-muted">
                                Sprint
                              </span>
                            ) : null}
                          </div>

                          <div className="flex w-14 shrink-0 justify-center">
                            <FinishBadge
                              pos={race.pos}
                              hasSprint={race.hasSprint}
                              points={race.points}
                            />
                          </div>

                          <span
                            className={`w-12 shrink-0 text-right font-display text-[14px] tabular-nums ${
                              race.points > 0
                                ? 'font-bold text-ink'
                                : 'font-medium text-muted/60'
                            }`}
                          >
                            {race.points > 0 ? `+${race.points}` : '0'}
                          </span>
                        </div>
                      ) : (
                        <div
                          key={`c-${race.round}-${race.code}`}
                          className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-paper/70 sm:px-6 sm:py-3"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span className="mt-0.5 w-7 shrink-0 font-display text-[11.5px] font-semibold tabular-nums text-muted">
                              R{pad2(race.round)}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-[13.5px] font-semibold text-ink sm:text-[14px]">
                                  {race.raceName}
                                </span>
                                {race.hasSprint ? (
                                  <span className="shrink-0 rounded bg-sage px-1.5 py-[1px] font-display text-[9.5px] font-bold uppercase tracking-[0.05em] text-muted">
                                    Sprint
                                  </span>
                                ) : null}
                              </div>

                              {Array.isArray(race.drivers) && race.drivers.length > 0 ? (
                                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] font-medium text-muted">
                                  {race.drivers.map((d, idx) => (
                                    <span key={`${d.acro}-${idx}`} className="inline-flex items-center">
                                      {idx > 0 ? (
                                        <span className="mr-1.5 text-hairline-soft">·</span>
                                      ) : null}
                                      <span className="font-display font-semibold text-ink/75">
                                        {d.acro}
                                      </span>
                                      <span
                                        className={`ml-1 font-display tabular-nums ${
                                          d.pos === 1
                                            ? 'font-bold text-brand-strong'
                                            : d.pos != null && d.pos <= 3
                                              ? 'font-semibold text-ink'
                                              : 'text-muted'
                                        }`}
                                      >
                                        {d.pos != null ? `P${d.pos}` : '—'}
                                      </span>
                                    </span>
                                  ))}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <span
                            className={`w-16 shrink-0 text-right font-display text-[14.5px] tabular-nums ${
                              race.points > 0
                                ? 'font-bold text-ink'
                                : 'font-medium text-muted/60'
                            }`}
                          >
                            {race.points > 0 ? `+${race.points}` : '0'}
                          </span>
                        </div>
                      ),
                    )}
                  </div>

                  {isDriver && totalRounds > races.length ? (
                    <p className="px-5 pt-3 text-center text-[11.5px] font-medium text-muted sm:px-6">
                      Contested {races.length} of {totalRounds} rounds this season
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="px-6 py-10 text-center text-[13px] font-medium text-muted">
                  Race-by-race breakdown is unavailable right now.
                </div>
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
