import { useMemo, useState } from 'react'
import {
  AUCTION_RULES,
  IPL_AUCTION_FRANCHISES,
  getFranchise,
} from '../../data/iplAuctionData'
import { useAuctionStore } from '../../store/useAuctionStore'
import MobileActionDock from './MobileActionDock'

export default function AuctionChooseTeam() {
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)
  const claimFranchise = useAuctionStore((s) => s.claimFranchise)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const seats = useMemo(() => room?.state?.seats || {}, [room])
  const managers = useMemo(() => room?.state?.managers || {}, [room])
  const myLockedFranchise = managers[identity.managerId]?.franchise || null

  const firstAvailableCode = useMemo(() => {
    if (myLockedFranchise) return myLockedFranchise
    const open = IPL_AUCTION_FRANCHISES.find((f) => {
      const s = seats[f.code]
      return !s || s.isAi || s.managerId === identity.managerId
    })
    return open?.code || 'MI'
  }, [seats, identity.managerId, myLockedFranchise])

  const [selectedCode, setSelectedCode] = useState(firstAvailableCode)

  // If someone else grabs our highlighted team while we haven't locked it, keep selection valid
  const activeSeatOfSelected = seats[selectedCode]
  const isSelectedTakenByOther = Boolean(
    activeSeatOfSelected &&
      !activeSeatOfSelected.isAi &&
      activeSeatOfSelected.managerId !== identity.managerId,
  )

  const effectiveCode = isSelectedTakenByOther ? firstAvailableCode : selectedCode
  const selectedFranchise = getFranchise(effectiveCode)

  const humanManagersCount = Object.values(managers).length

  return (
    <div className="mx-auto flex w-full max-w-[1312px] flex-col gap-6 lg:gap-8">
      {/* 3-Step Setup Progress */}
      <div className="flex items-center gap-4 text-[11px] lg:gap-8 lg:text-[13px]">
        <span className="font-bold text-brand-strong">01  Team</span>
        <span className="font-medium text-muted">02  Retain</span>
        <span className="font-medium text-muted">03  Ready</span>
      </div>

      {/* Heading */}
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-ink lg:text-[44px]">
          Choose your team
        </h1>
        <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-brand-strong">
          {(room?.name || 'AUCTION ROOM').toUpperCase()}  ·  {room?.code}  ·  {humanManagersCount}/10 JOINED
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

      {/* Franchise Grid + Selected Summary Card */}
      <div className="flex flex-col gap-6 pb-24 lg:flex-row lg:items-start lg:pb-0">
        <div className="grid flex-1 grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
          {IPL_AUCTION_FRANCHISES.map((f) => {
            const seat = seats[f.code]
            const takenByOther = Boolean(
              seat && !seat.isAi && seat.managerId !== identity.managerId,
            )
            const isSelected = effectiveCode === f.code && !takenByOther

            return (
              <button
                key={f.code}
                type="button"
                disabled={takenByOther || busy}
                onClick={() => {
                  clearError()
                  setSelectedCode(f.code)
                }}
                className={`flex min-h-[128px] flex-col items-start gap-2 rounded-[22px] border p-[14px] text-left transition-all lg:min-h-[190px] lg:rounded-[24px] lg:p-4 ${
                  isSelected
                    ? 'border-brand-strong bg-sage-leader'
                    : takenByOther
                      ? 'cursor-not-allowed border-hairline bg-white opacity-75'
                      : 'border-hairline bg-white hover:border-hairline-soft active:scale-[0.99]'
                }`}
              >
                <div className="flex w-full items-center gap-2">
                  <img
                    src={f.logo}
                    alt={`${f.name} crest`}
                    className="size-[38px] shrink-0 object-contain lg:size-[46px]"
                  />
                  <span className="font-display text-[13px] font-bold text-ink">{f.code}</span>
                </div>

                <p className="text-[12px] font-bold leading-[1.35] text-ink lg:text-[13px]">
                  {f.name}
                </p>

                <p
                  className={`text-[11px] leading-[1.4] ${
                    isSelected
                      ? 'font-bold text-brand-strong'
                      : 'font-medium text-muted'
                  }`}
                >
                  {isSelected
                    ? 'Selected'
                    : takenByOther
                      ? `Taken · ${seat.displayName}`
                      : 'Available'}
                </p>
              </button>
            )
          })}
        </div>

        {/* Selected Franchise Summary Card (Desktop Sidebar) */}
        <aside className="hidden w-full shrink-0 flex-col gap-4 rounded-[24px] border border-hairline bg-white p-6 lg:flex lg:w-[304px]">
          <div className="flex items-center gap-3 lg:block">
            <img
              src={selectedFranchise.logo}
              alt={`${selectedFranchise.name} crest`}
              className="size-[40px] shrink-0 object-contain lg:size-[72px]"
            />
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-brand-strong lg:hidden">
              YOUR FRANCHISE
            </span>
          </div>

          <h2 className="font-display text-[24px] font-bold leading-[1.2] text-ink lg:text-[28px]">
            {selectedFranchise.name}
          </h2>

          <div className="flex flex-col gap-0.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
              STARTING PURSE
            </p>
            <p className="font-display text-[36px] font-bold leading-[1.2] text-ink lg:text-[44px]">
              ₹120 Cr
            </p>
          </div>

          <div className="text-[12px] font-medium leading-[1.45] text-muted">
            <p>Up to {AUCTION_RULES.MAX_RETENTIONS} retentions</p>
            <p>
              Squad: {AUCTION_RULES.MIN_SQUAD}–{AUCTION_RULES.MAX_SQUAD} players · Max{' '}
              {AUCTION_RULES.MAX_OVERSEAS} overseas
            </p>
          </div>

          <button
            type="button"
            disabled={busy || isSelectedTakenByOther}
            onClick={() => claimFranchise(selectedFranchise.code)}
            className="flex w-full items-center justify-center rounded-full bg-ink px-5 py-[15px] text-[13px] font-bold text-white transition-all hover:bg-ink/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Selecting…' : `Select ${selectedFranchise.name}  →`}
          </button>
        </aside>
      </div>

      {/* Mobile Sticky Action Bar — Lock selected franchise without scrolling */}
      <MobileActionDock>
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src={selectedFranchise.logo}
            alt=""
            className="size-[34px] shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-[14px] font-bold leading-[1.2] text-ink">
              {selectedFranchise.name}
            </p>
            <p className="text-[11px] font-medium text-muted">
              ₹120 Cr purse · Max {AUCTION_RULES.MAX_RETENTIONS} retentions
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || isSelectedTakenByOther}
          onClick={() => claimFranchise(selectedFranchise.code)}
          className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-[12.5px] font-bold text-white transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? 'Selecting…' : `Select ${selectedFranchise.code} →`}
        </button>
      </MobileActionDock>
    </div>
  )
}
