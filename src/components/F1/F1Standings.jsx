import { useCallback, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import F1StandingDetailModal from './F1StandingDetailModal'

const teamColour = (c) => `#${String(c || '64748B').replace(/^#/, '')}`
const pad2 = (n) => String(n).padStart(2, '0')

// Championship Standings — Drivers & Constructors
export default function F1Standings({ drivers, teams }) {
  const [tab, setTab] = useState('drivers') // drivers | constructors
  const [selectedRef, setSelectedRef] = useState(null) // { kind: 'driver' | 'constructor', key: string }

  const dRows = useMemo(() => [...(drivers || [])].sort((a, b) => a.pos - b.pos), [drivers])
  const tRows = useMemo(() => [...(teams || [])].sort((a, b) => a.pos - b.pos), [teams])

  const totalRounds = useMemo(() => {
    let maxR = 0
    for (const t of tRows) maxR = Math.max(maxR, t.races?.length || 0)
    for (const d of dRows) maxR = Math.max(maxR, d.races?.length || 0)
    return maxR
  }, [dRows, tRows])

  const activeSelection = useMemo(() => {
    if (!selectedRef) return null
    if (selectedRef.kind === 'driver') {
      const found = dRows.find((r) => (r.acro || r.name) === selectedRef.key)
      return found ? { kind: 'driver', item: found } : null
    }
    const found = tRows.find((r) => r.team === selectedRef.key)
    return found ? { kind: 'constructor', item: found } : null
  }, [selectedRef, dRows, tRows])

  const closeDetail = useCallback(() => setSelectedRef(null), [])

  return (
    <div>
      {/* Minimal Header + Underline Switcher */}
      <div className="flex items-end justify-between border-b border-hairline">
        <div className="flex items-center gap-6" role="tablist" aria-label="Championship tables">
          {[
            { id: 'drivers', label: 'Drivers' },
            { id: 'constructors', label: 'Constructors' },
          ].map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`relative pb-3 text-[14px] transition-colors ${
                  active ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'
                }`}
              >
                {t.label}
                {active && (
                  <motion.span
                    layoutId="f1-champ-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-pulse"
                  />
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center pb-3 pr-9 text-[10px] font-bold uppercase tracking-[0.08em] text-muted sm:pr-11">
          <span className="w-11 text-right">Pts</span>
        </div>
      </div>

      {tab === 'drivers' ? (
        dRows.length > 0 ? (
          <div className="mt-4 overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
            <div className="divide-y divide-hairline/70">
              {dRows.map((r, i) => {
                const isLeader = i === 0
                const isPodium = i < 3
                const rowKey = r.acro || r.name

                return (
                  <button
                    key={`${r.pos}-${rowKey}`}
                    type="button"
                    onClick={() => setSelectedRef({ kind: 'driver', key: rowKey })}
                    className={`group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors focus-visible:bg-sage/45 focus-visible:outline-none sm:gap-4 sm:px-6 sm:py-4 ${
                      isLeader
                        ? 'bg-sage-tint/55 hover:bg-sage-tint/90 active:bg-sage-tint'
                        : 'hover:bg-sage/40 active:bg-sage/70'
                    }`}
                  >
                    <span
                      className={`w-6 shrink-0 font-display text-[13px] tabular-nums ${
                        isLeader
                          ? 'font-bold text-brand-strong'
                          : isPodium
                            ? 'font-semibold text-ink'
                            : 'font-medium text-muted'
                      }`}
                    >
                      {pad2(r.pos)}
                    </span>

                    <span
                      className="h-7 w-[3px] shrink-0 rounded-full"
                      style={{ backgroundColor: teamColour(r.colour) }}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <p className="truncate text-[14.5px] font-semibold leading-tight text-ink sm:text-[15px]">
                          {r.name}
                        </p>
                        {r.num ? (
                          <span className="hidden shrink-0 font-display text-[11px] font-medium text-muted/75 sm:inline">
                            #{r.num}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[12px] font-medium text-muted">
                        {r.team || 'Formula 1'}
                        {r.wins > 0 ? (
                          <span className="text-brand-strong">
                            {' · '}
                            {r.wins} {r.wins === 1 ? 'win' : 'wins'}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="w-11 text-right font-display text-[16px] font-bold tabular-nums text-ink">
                        {r.points}
                      </span>
                      <ChevronRight
                        size={14}
                        className="shrink-0 text-muted/45 transition-transform group-hover:translate-x-0.5 group-hover:text-muted"
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <p className="mt-4 rounded-[22px] border border-hairline bg-white p-6 text-center text-[13px] text-muted">
            No driver standings available right now.
          </p>
        )
      ) : tRows.length > 0 ? (
        <div className="mt-4 overflow-hidden rounded-[22px] border border-hairline bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
          <div className="divide-y divide-hairline/70">
            {tRows.map((r, i) => {
              const isLeader = i === 0
              const isPodium = i < 3
              const accent = teamColour(r.colour)

              return (
                <button
                  key={`${r.pos}-${r.team || i}`}
                  type="button"
                  onClick={() => setSelectedRef({ kind: 'constructor', key: r.team })}
                  className={`group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors focus-visible:bg-sage/45 focus-visible:outline-none sm:gap-4 sm:px-6 sm:py-4 ${
                    isLeader
                      ? 'bg-sage-tint/55 hover:bg-sage-tint/90 active:bg-sage-tint'
                      : 'hover:bg-sage/40 active:bg-sage/70'
                  }`}
                >
                  <span
                    className={`w-6 shrink-0 font-display text-[13px] tabular-nums ${
                      isLeader
                        ? 'font-bold text-brand-strong'
                        : isPodium
                          ? 'font-semibold text-ink'
                          : 'font-medium text-muted'
                    }`}
                  >
                    {pad2(r.pos)}
                  </span>

                  <span
                    className="h-6 w-[3px] shrink-0 rounded-full"
                    style={{ backgroundColor: accent }}
                  />

                  <div className="min-w-0 flex-1 pr-2">
                    <div className="flex items-baseline gap-2">
                      <p className="truncate text-[15px] font-semibold leading-tight text-ink">
                        {r.team}
                      </p>
                      {r.wins > 0 ? (
                        <span className="shrink-0 text-[11px] font-semibold text-brand-strong">
                          {r.wins} {r.wins === 1 ? 'win' : 'wins'}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="w-11 text-right font-display text-[16px] font-bold tabular-nums text-ink">
                      {r.points}
                    </span>
                    <ChevronRight
                      size={14}
                      className="shrink-0 text-muted/45 transition-transform group-hover:translate-x-0.5 group-hover:text-muted"
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-[22px] border border-hairline bg-white p-6 text-center text-[13px] text-muted">
          No constructor standings available right now.
        </p>
      )}

      <F1StandingDetailModal
        selection={activeSelection}
        totalRounds={totalRounds}
        onClose={closeDetail}
      />
    </div>
  )
}
