import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, X } from 'lucide-react'
import {
  IPL_2027_AUCTION_PLAYERS,
  IPL_2027_SETS,
} from '../../data/ipl2027AuctionPlayers'
import { AUCTION_RULES, IPL_AUCTION_FRANCHISES } from '../../data/iplAuctionData'
import {
  formatPriceLakh,
  formatPurseLakh,
  getRetainedPlayersByName,
  getSeatRtmRemaining,
  normalizePlayerName,
} from '../../lib/auctionEngine'
import { useAuctionStore } from '../../store/useAuctionStore'
import PlayerPortrait from './PlayerPortrait'

function SquadsContent({ room, myFranchiseCode }) {
  const seats = room?.state?.seats || {}
  const [selectedTeam, setSelectedTeam] = useState(myFranchiseCode || 'MI')
  const activeFranchise =
    IPL_AUCTION_FRANCHISES.find((f) => f.code === selectedTeam) || IPL_AUCTION_FRANCHISES[0]
  const seat = seats[activeFranchise.code] || {
    purseLakh: AUCTION_RULES.STARTING_PURSE_LAKH,
    squad: [],
    overseasCount: 0,
    displayName: 'Open seat',
  }
  const squad = Array.isArray(seat.squad) ? seat.squad : []

  return (
    <div className="flex flex-col gap-4">
      {/* 10 Franchise Pill Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {IPL_AUCTION_FRANCHISES.map((f) => {
          const s = seats[f.code]
          const active = f.code === activeFranchise.code
          return (
            <button
              key={f.code}
              type="button"
              onClick={() => setSelectedTeam(f.code)}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors ${
                active
                  ? 'border-brand-strong bg-sage-leader text-ink'
                  : 'border-hairline bg-white text-muted hover:text-ink'
              }`}
            >
              <img src={f.logo} alt="" className="size-[18px] object-contain" />
              <span>{f.code}</span>
              <span className="font-display text-[10.5px] tabular-nums text-brand-strong">
                {s?.squad?.length || 0}
              </span>
            </button>
          )
        })}
      </div>

      {/* Selected Franchise Header Strip */}
      <div className="flex items-center justify-between gap-3 rounded-[18px] border border-hairline bg-paper p-4">
        <div className="flex items-center gap-3 min-w-0">
          <img src={activeFranchise.logo} alt="" className="size-[38px] shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="truncate font-display text-[16px] font-bold text-ink">
              {activeFranchise.name}
            </p>
            <p className="truncate text-[11.5px] font-medium text-muted">
              {seat.displayName || 'Unclaimed'}
              {activeFranchise.code === myFranchiseCode ? ' · You' : ''}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[18px] font-bold tabular-nums text-ink">
            {formatPurseLakh(seat.purseLakh)}
          </p>
          <p className="text-[10px] font-bold uppercase text-muted">
            {squad.length}/{AUCTION_RULES.MAX_SQUAD} · OS {seat.overseasCount || 0}/8 · {getSeatRtmRemaining(seat)} RTM left
          </p>
        </div>
      </div>

      {/* Squad Roster */}
      {squad.length > 0 ? (
        <div className="divide-y divide-hairline rounded-[18px] border border-hairline bg-white">
          {squad.map((p, idx) => (
            <div
              key={`${p.id}-${idx}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <PlayerPortrait
                  player={p}
                  variant="row"
                  className="size-[36px] shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[13px] font-bold text-ink">{p.name}</p>
                    {p.retained ? (
                      <span className="rounded bg-sage-leader px-1.5 py-0.5 text-[9px] font-bold uppercase text-brand-strong">
                        Retained
                      </span>
                    ) : null}
                    {p.viaRtm ? (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                        RTM
                      </span>
                    ) : null}
                    {p.overseas ? (
                      <span className="rounded bg-sage px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted">
                        OS
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-medium text-muted">
                    {p.roleCode} · {p.country}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-display text-[14px] font-bold tabular-nums text-ink">
                {formatPriceLakh(p.priceLakh)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-[18px] border border-hairline bg-white p-6 text-center text-[12.5px] font-medium text-muted">
          No players yet.
        </p>
      )}
    </div>
  )
}

function PoolExplorerContent({ room }) {
  const [query, setQuery] = useState('')
  const [setFilter, setSetFilter] = useState('ALL')
  const [roleFilter, setRoleFilter] = useState('ALL')

  const soldById = useMemo(() => {
    const map = new Map()
    for (const s of room?.state?.sold || []) {
      map.set(s.playerId, s)
    }
    return map
  }, [room?.state?.sold])

  const unsoldSet = useMemo(() => {
    return new Set((room?.state?.unsold || []).map((u) => u.playerId))
  }, [room?.state?.unsold])

  const roomSeats = room?.state?.seats
  const retainedByName = useMemo(
    () => getRetainedPlayersByName({ seats: roomSeats }),
    [roomSeats],
  )

  const currentPlayerId = room?.state?.currentLot?.playerId || ''

  const categoryCounts = useMemo(() => {
    let legends = 0
    let superstars = 0
    let capped = 0
    for (const p of IPL_2027_AUCTION_PLAYERS) {
      if (p.category === 'Legend') legends += 1
      else if (p.category === 'Superstar') superstars += 1
      else capped += 1
    }
    return { legends, superstars, capped }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return IPL_2027_AUCTION_PLAYERS.filter((p) => {
      if (setFilter === 'CAT_LEGEND' && p.category !== 'Legend') return false
      if (setFilter === 'CAT_SUPERSTAR' && p.category !== 'Superstar') return false
      if (setFilter === 'CAT_CAPPED' && p.category !== 'Capped') return false
      if (
        setFilter !== 'ALL' &&
        setFilter !== 'CAT_LEGEND' &&
        setFilter !== 'CAT_SUPERSTAR' &&
        setFilter !== 'CAT_CAPPED' &&
        p.setCode !== setFilter
      ) {
        return false
      }
      if (roleFilter !== 'ALL' && p.roleCode !== roleFilter) return false
      if (q) {
        const hay = `${p.name} ${p.country} ${p.setCode} ${p.category} ${p.team2026 || ''} ${p.stateAssociation || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [query, setFilter, roleFilter])

  return (
    <div className="flex flex-col gap-3">
      {/* Search & Filters */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id="auction-pool-search"
            name="poolSearch"
            type="text"
            aria-label={`Search ${IPL_2027_AUCTION_PLAYERS.length}-player auction pool`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players…"
            className="w-full rounded-[12px] border border-hairline bg-paper py-2 pl-8 pr-3 text-[12.5px] font-medium text-ink placeholder:text-muted/65 focus:border-brand-strong focus:bg-white focus:outline-none"
          />
        </div>

        <select
          id="auction-pool-set"
          name="poolSet"
          aria-label="Filter by set"
          value={setFilter}
          onChange={(e) => setSetFilter(e.target.value)}
          className="rounded-[12px] border border-hairline bg-paper px-3 py-2 text-[12px] font-semibold text-ink focus:border-brand-strong focus:outline-none"
        >
          <option value="ALL">
            All {IPL_2027_SETS.length} sets ({IPL_2027_AUCTION_PLAYERS.length})
          </option>
          <option value="CAT_LEGEND">IPL Legends ({categoryCounts.legends})</option>
          <option value="CAT_SUPERSTAR">Marquee Superstars ({categoryCounts.superstars})</option>
          <option value="CAT_CAPPED">IPL 2025 Capped ({categoryCounts.capped})</option>
          {IPL_2027_SETS.map((s) => (
            <option key={s.setCode} value={s.setCode}>
              Set {s.setNo} · {s.setCode} ({s.setName})
            </option>
          ))}
        </select>

        <select
          id="auction-pool-role"
          name="poolRole"
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-[12px] border border-hairline bg-paper px-3 py-2 text-[12px] font-semibold text-ink focus:border-brand-strong focus:outline-none"
        >
          <option value="ALL">All roles</option>
          <option value="BAT">Batters</option>
          <option value="AR">All-rounders</option>
          <option value="WK">Wicketkeepers</option>
          <option value="BOWL">Bowlers</option>
        </select>
      </div>

      <p className="text-[11px] font-semibold text-muted">
        {filtered.length} of {IPL_2027_AUCTION_PLAYERS.length} players
      </p>

      <div className="divide-y divide-hairline rounded-[18px] border border-hairline bg-white">
        {filtered.map((p) => {
          const sold = soldById.get(p.id)
          const retained = retainedByName.get(normalizePlayerName(p.name))
          const isUnsold = unsoldSet.has(p.id)
          const isCurrent = p.id === currentPlayerId

          return (
            <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <PlayerPortrait
                  player={p}
                  variant="row"
                  className="size-[36px] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-[10.5px] font-semibold tabular-nums text-muted">
                      #{String(p.srNo).padStart(3, '0')}
                    </span>
                    <p className="truncate text-[13px] font-bold text-ink">{p.name}</p>
                    <span className="shrink-0 rounded bg-sage px-1.5 py-[1px] font-display text-[9px] font-bold text-muted">
                      {p.setCode}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-muted">
                    {p.country}
                    {p.stateAssociation ? ` (${p.stateAssociation})` : ''} · {p.roleCode}
                    {p.age != null ? ` · Age ${p.age}` : ''}
                    {p.iplMatches != null ? ` · IPL ${p.iplMatches}` : ''}
                    {p.iplRuns ? ` · ${Number(p.iplRuns).toLocaleString('en-IN')} runs` : ''}
                    {p.iplWickets ? ` · ${p.iplWickets} wkts` : ''}
                    {p.team2026 ? ` · Prev: ${p.team2026}` : ''}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                {sold ? (
                  <>
                    <span className="rounded-full bg-sage-leader px-2 py-0.5 text-[10px] font-bold text-brand-strong">
                      {sold.franchise}
                    </span>
                    <p className="mt-0.5 font-display text-[12px] font-bold tabular-nums text-ink">
                      {formatPriceLakh(sold.priceLakh)}
                    </p>
                  </>
                ) : retained ? (
                  <>
                    <span className="rounded-full bg-sage-leader px-2 py-0.5 text-[10px] font-bold text-brand-strong">
                      Retained · {retained.franchise}
                    </span>
                    <p className="mt-0.5 font-display text-[12px] font-bold tabular-nums text-ink">
                      {formatPriceLakh(retained.priceLakh)}
                    </p>
                  </>
                ) : isCurrent ? (
                  <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-bold text-sage-leader">
                    ON BLOCK
                  </span>
                ) : isUnsold ? (
                  <span className="text-[10.5px] font-semibold text-muted">Unsold</span>
                ) : (
                  <>
                    <p className="font-display text-[13px] font-bold tabular-nums text-ink">
                      {formatPriceLakh(p.reservePriceLakh)}
                    </p>
                    <p className="text-[9.5px] font-medium text-muted">{p.category}</p>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function AuctionSquadsSheet() {
  const open = useAuctionStore((s) => s.squadsSheetOpen)
  const tab = useAuctionStore((s) => s.squadsSheetTab)
  const openSquadsSheet = useAuctionStore((s) => s.openSquadsSheet)
  const closeSquadsSheet = useAuctionStore((s) => s.closeSquadsSheet)
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)

  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key === 'Escape') closeSquadsSheet()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, closeSquadsSheet])

  if (typeof document === 'undefined') return null

  const myFranchiseCode = room?.state?.managers?.[identity.managerId]?.franchise || 'MI'

  return createPortal(
    <AnimatePresence>
      {open && room ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Auction squads and ${IPL_2027_AUCTION_PLAYERS.length}-player capped pool`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeSquadsSheet}
            className="fixed inset-0 bg-ink/35 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 440, damping: 36 }}
            className="relative z-[1] flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-[26px] border-t border-hairline bg-white shadow-[0_-12px_40px_rgba(15,23,42,0.16)] sm:max-h-[84vh] sm:max-w-[680px] sm:rounded-[24px] sm:border"
          >
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-hairline-soft/80" />
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2 rounded-full bg-sage p-1">
                <button
                  type="button"
                  onClick={() => openSquadsSheet('squads')}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                    tab === 'squads' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  Squads (10)
                </button>
                <button
                  type="button"
                  onClick={() => openSquadsSheet('pool')}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                    tab === 'pool' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
                  }`}
                >
                  Pool ({IPL_2027_AUCTION_PLAYERS.length})
                </button>
              </div>

              <button
                type="button"
                onClick={closeSquadsSheet}
                aria-label="Close drawer"
                className="grid h-8 w-8 place-items-center rounded-full border border-hairline bg-paper text-muted transition-colors hover:bg-sage hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
              {tab === 'squads' ? (
                <SquadsContent room={room} myFranchiseCode={myFranchiseCode} />
              ) : (
                <PoolExplorerContent room={room} />
              )}
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
