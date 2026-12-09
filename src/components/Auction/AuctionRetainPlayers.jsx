import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { AUCTION_RULES, getFranchise } from '../../data/iplAuctionData'
import { formatPriceLakh, formatPurseLakh, getRtmAllowance } from '../../lib/auctionEngine'
import { useAuctionStore } from '../../store/useAuctionStore'
import MobileActionDock from './MobileActionDock'
import PlayerPortrait from './PlayerPortrait'

const ROLE_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'BAT', label: 'Batters' },
  { id: 'BOWL', label: 'Bowlers' },
  { id: 'AR', label: 'All-Rounders' },
  { id: 'WK', label: 'WK' },
]

export default function AuctionRetainPlayers() {
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)
  const confirmRetentions = useAuctionStore((s) => s.confirmRetentions)
  const setStep = useAuctionStore((s) => s.setStep)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const myFranchiseCode = room?.state?.managers?.[identity.managerId]?.franchise || 'MI'
  const franchise = getFranchise(myFranchiseCode)
  const existingRetentions = room?.state?.seats?.[myFranchiseCode]?.retentions

  const [selectedIds, setSelectedIds] = useState(() => {
    if (Array.isArray(existingRetentions) && existingRetentions.length > 0) {
      const validIds = new Set(franchise.retentions.map((p) => p.id))
      return existingRetentions.map((p) => p.id).filter((id) => validIds.has(id))
    }
    return []
  })
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')

  const selectedPlayers = useMemo(
    () => franchise.retentions.filter((p) => selectedIds.includes(p.id)),
    [franchise, selectedIds],
  )

  const filteredPlayers = useMemo(() => {
    const q = query.trim().toLowerCase()
    return franchise.retentions.filter((p) => {
      if (roleFilter !== 'ALL' && p.roleCode !== roleFilter) return false
      if (q) {
        const hay = `${p.name} ${p.roleLabel} ${p.playerCategory} ${p.cappedStatus}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [franchise, query, roleFilter])

  const totalFeeLakh = selectedPlayers.reduce((sum, p) => sum + p.feeLakh, 0)
  const remainingPurseLakh = Math.max(0, AUCTION_RULES.STARTING_PURSE_LAKH - totalFeeLakh)
  const overseasCount = selectedPlayers.filter((p) => p.overseas).length
  const rtmCardsEarned = getRtmAllowance(selectedPlayers.length)
  const maxReached = selectedIds.length >= AUCTION_RULES.MAX_RETENTIONS

  const togglePlayer = (player) => {
    clearError()
    setSelectedIds((prev) => {
      if (prev.includes(player.id)) {
        return prev.filter((id) => id !== player.id)
      }
      if (prev.length >= AUCTION_RULES.MAX_RETENTIONS) return prev
      if (totalFeeLakh + player.feeLakh > AUCTION_RULES.STARTING_PURSE_LAKH) return prev
      if (player.overseas && overseasCount >= AUCTION_RULES.MAX_OVERSEAS) return prev
      return [...prev, player.id]
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-[1312px] flex-col gap-6 lg:gap-8">
      {/* 3-Step Setup Progress */}
      <div className="flex items-center gap-4 text-[11px] lg:gap-8 lg:text-[13px]">
        <button
          type="button"
          onClick={() => setStep('team')}
          className="font-medium text-muted transition-colors hover:text-ink"
        >
          01  Team
        </button>
        <span className="font-bold text-brand-strong">02  Retain</span>
        <span className="font-medium text-muted">03  Ready</span>
      </div>

      {/* Heading */}
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[32px] font-bold leading-[1.18] tracking-[-0.02em] text-ink lg:text-[44px]">
          Retain players
        </h1>
        <p className="text-[14px] font-medium text-muted">
          {franchise.name} · Pick up to {AUCTION_RULES.MAX_RETENTIONS} players (optional).
        </p>
      </div>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-live/25 bg-rose-50 px-4 py-3 text-[12.5px] font-semibold text-live">
          <span>{error}</span>
          <button
            type="button"
            onClick={clearError}
            className="shrink-0 text-[11px] font-bold uppercase underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Full 2026 Squad + Sticky Purse Budget Card */}
      <div className="flex flex-col gap-6 pb-24 lg:flex-row lg:items-start lg:pb-0">
        <div className="flex flex-1 flex-col rounded-[24px] border border-hairline bg-white p-4 lg:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 text-[11px]">
            <span className="font-bold uppercase tracking-[0.04em] text-brand-strong">
              IPL 2026 SQUAD
            </span>
            <div className="flex items-center gap-3">
              <span className="font-medium text-muted">
                {franchise.retentions.length} players · {selectedPlayers.length}/{AUCTION_RULES.MAX_RETENTIONS} selected
              </span>
              {selectedPlayers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    clearError()
                    setSelectedIds([])
                  }}
                  className="font-bold text-brand-strong hover:underline"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* Search & Role Filters */}
          <div className="flex flex-col gap-2.5 pb-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                id="auction-retain-search"
                name="retainSearch"
                type="text"
                aria-label={`Search ${franchise.name} 2026 squad`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search players…"
                className="w-full rounded-[12px] border border-hairline bg-paper py-2 pl-8 pr-3 text-[12.5px] font-medium text-ink placeholder:text-muted/65 focus:border-brand-strong focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {ROLE_FILTERS.map((rf) => {
                const active = roleFilter === rf.id
                return (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setRoleFilter(rf.id)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'border-brand-strong bg-sage-leader text-ink'
                        : 'border-hairline bg-white text-muted hover:text-ink'
                    }`}
                  >
                    {rf.label}
                  </button>
                )
              })}
            </div>
          </div>

          {filteredPlayers.length > 0 ? (
            <div className="divide-y divide-hairline border-t border-hairline">
              {filteredPlayers.map((player) => {
                const checked = selectedIds.includes(player.id)
                const cannotAdd =
                  !checked &&
                  (maxReached ||
                    totalFeeLakh + player.feeLakh > AUCTION_RULES.STARTING_PURSE_LAKH ||
                    (player.overseas && overseasCount >= AUCTION_RULES.MAX_OVERSEAS))

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={busy || cannotAdd}
                    onClick={() => togglePlayer(player)}
                    className={`flex w-full items-center gap-2.5 py-3 text-left transition-colors lg:gap-4 lg:py-3.5 ${
                      cannotAdd
                        ? 'cursor-not-allowed opacity-45'
                        : 'hover:bg-paper/60 active:bg-sage/40'
                    }`}
                  >
                    <PlayerPortrait
                      player={player}
                      variant="row"
                      className="h-[56px] w-[50px] shrink-0 lg:h-[68px] lg:w-[60px]"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-ink lg:text-[16px]">
                        {player.name}
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] font-medium text-muted lg:text-[12px]">
                        {player.roleLabel} · {player.playerCategory} · {player.cappedStatus}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-display text-[16px] font-bold tabular-nums text-ink lg:text-[21px]">
                        {formatPriceLakh(player.feeLakh)}
                      </p>
                      <p className="text-[9px] font-medium text-muted">2026 price</p>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`grid size-[24px] shrink-0 place-items-center rounded-[8px] border text-[14px] font-bold transition-colors ${
                        checked
                          ? 'border-brand-strong bg-brand-strong text-white'
                          : 'border-hairline bg-white text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="border-t border-hairline py-8 text-center text-[12.5px] font-medium text-muted">
              No players found.
            </p>
          )}
        </div>

        {/* Mint Retention Budget Ledger (Desktop Sidebar) */}
        <aside className="hidden w-full shrink-0 flex-col gap-4 rounded-[24px] border border-hairline bg-sage-leader p-6 lg:sticky lg:top-[84px] lg:flex lg:w-[344px]">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-brand-strong">
            PURSE LEFT
          </p>

          <p className="font-display text-[44px] font-bold leading-[1.1] tabular-nums text-ink lg:text-[56px]">
            {formatPurseLakh(remainingPurseLakh)}
          </p>

          <div className="h-px w-full bg-hairline" />

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-brand-strong">Starting purse</span>
              <span className="font-display text-[14px] font-bold tabular-nums text-ink">
                ₹120 Cr
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-brand-strong">
                {selectedPlayers.length}{' '}
                {selectedPlayers.length === 1 ? 'retention' : 'retentions'}
              </span>
              <span className="font-display text-[14px] font-bold tabular-nums text-ink">
                {totalFeeLakh > 0 ? `− ${formatPriceLakh(totalFeeLakh)}` : '₹0'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-brand-strong">Squad filled</span>
              <span className="font-display text-[14px] font-bold tabular-nums text-ink">
                {selectedPlayers.length} / {AUCTION_RULES.MAX_SQUAD}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-brand-strong">Overseas players</span>
              <span className="font-display text-[14px] font-bold tabular-nums text-ink">
                {overseasCount} / {AUCTION_RULES.MAX_OVERSEAS}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-brand-strong">RTM cards earned</span>
              <span className="font-display text-[14px] font-bold tabular-nums text-ink">
                {rtmCardsEarned} {rtmCardsEarned === 1 ? 'card' : 'cards'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => confirmRetentions(selectedPlayers)}
            className="flex w-full items-center justify-center rounded-full bg-ink px-5 py-[15px] text-[13px] font-bold text-white transition-all hover:bg-ink/90 active:scale-[0.99] disabled:opacity-50"
          >
            {busy
              ? 'Saving…'
              : selectedPlayers.length > 0
                ? `Confirm ${selectedPlayers.length} retained  →`
                : 'Skip retentions  →'}
          </button>

          {selectedPlayers.length > 0 ? (
            <p className="text-[11px] font-medium leading-[1.45] text-brand-strong">
              {selectedPlayers.map((p) => p.shortName).join(' · ')}
            </p>
          ) : null}
        </aside>
      </div>

      <p className="pb-2 text-[11px] font-medium text-muted lg:hidden">
        ₹120 Cr · Max {AUCTION_RULES.MAX_RETENTIONS} retained · {AUCTION_RULES.MIN_SQUAD}–
        {AUCTION_RULES.MAX_SQUAD} squad · Max {AUCTION_RULES.MAX_OVERSEAS} overseas
      </p>

      {/* Mobile Sticky Mint Action Bar — Confirm retentions without scrolling past 25 players */}
      <MobileActionDock tone="mint">
        <div className="min-w-0">
          <p className="whitespace-nowrap font-display text-[19px] font-bold leading-[1.15] tabular-nums text-ink">
            {formatPurseLakh(remainingPurseLakh)}
          </p>
          <p className="truncate text-[11px] font-semibold text-brand-strong">
            {selectedPlayers.length}/{AUCTION_RULES.MAX_RETENTIONS} kept · {rtmCardsEarned} RTM · OS {overseasCount}/{AUCTION_RULES.MAX_OVERSEAS}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => confirmRetentions(selectedPlayers)}
          className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-[12.5px] font-bold text-white transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {busy
            ? 'Saving…'
            : selectedPlayers.length > 0
              ? `Confirm (${selectedPlayers.length}) →`
              : 'Skip →'}
        </button>
      </MobileActionDock>
    </div>
  )
}
