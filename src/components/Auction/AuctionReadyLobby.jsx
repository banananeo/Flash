import { useMemo, useState } from 'react'
import { AUCTION_RULES, IPL_AUCTION_FRANCHISES } from '../../data/iplAuctionData'
import { IPL_2027_AUCTION_PLAYERS } from '../../data/ipl2027AuctionPlayers'
import { formatPurseLakh, getEffectiveAuctionPool } from '../../lib/auctionEngine'
import { useAuctionStore } from '../../store/useAuctionStore'

export default function AuctionReadyLobby() {
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)
  const setStep = useAuctionStore((s) => s.setStep)
  const toggleAiFill = useAuctionStore((s) => s.toggleAiFill)
  const startAuction = useAuctionStore((s) => s.startAuction)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const [copied, setCopied] = useState(false)

  const roomSeats = room?.state?.seats
  const seats = roomSeats || {}
  const managers = room?.state?.managers || {}
  const isHost = room?.state?.hostManagerId === identity.managerId
  const myMgr = managers[identity.managerId]
  const myFranchise = myMgr?.franchise || 'MI'
  const mySeat = seats[myFranchise]
  const aiFillEnabled = Boolean(room?.state?.aiFillEnabled)
  const effectivePool = useMemo(
    () => getEffectiveAuctionPool({ seats: roomSeats }, IPL_2027_AUCTION_PLAYERS),
    [roomSeats],
  )

  const humanSeatList = Object.values(seats).filter((s) => !s.isAi)
  const readyHumansCount = humanSeatList.filter((s) => s.isReady).length
  const totalReadyShown = aiFillEnabled
    ? readyHumansCount + (10 - humanSeatList.length)
    : readyHumansCount
  const totalExpectedShown = aiFillEnabled ? 10 : Math.max(1, Object.keys(managers).length)

  const handleCopyCode = async () => {
    if (!room?.code) return
    const inviteUrl = `${window.location.origin}/?view=auction&room=${room.code}`
    const text = `Join my Flash IPL Auction room "${room.name}" — Code: ${room.code}\n${inviteUrl}`
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      try {
        await navigator.clipboard.writeText(room.code)
      } catch {
        /* ignore */
      }
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2200)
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
        <button
          type="button"
          onClick={() => setStep('retain')}
          className="font-medium text-muted transition-colors hover:text-ink"
        >
          02  Retain
        </button>
        <span className="font-bold text-brand-strong">03  Ready</span>
      </div>

      {/* Heading */}
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[32px] font-bold leading-[1.18] tracking-[-0.02em] text-ink lg:text-[44px]">
          The room is ready.
        </h1>
        <p className="text-[14px] font-medium text-muted">
          10 franchises. {aiFillEnabled ? '10 active tables' : `${humanSeatList.length} managers`}. One auction table.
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

      {/* Manager Roster + Dark Host Launch Card */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Room Managers Card */}
        <div className="flex flex-1 flex-col gap-4 rounded-[24px] border border-hairline bg-white p-4 lg:p-6">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.04em] text-brand-strong">
            <span className="truncate">{(room?.name || 'MATCHDAY CREW').toUpperCase()}</span>
            <span className="shrink-0">
              {totalReadyShown} / {totalExpectedShown} READY
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-x-4 lg:gap-y-2">
            {IPL_AUCTION_FRANCHISES.map((f) => {
              const seat = seats[f.code]
              const isMine = seat && !seat.isAi && seat.managerId === identity.managerId
              const isTakenHuman = Boolean(seat && !seat.isAi)

              let subtitle = aiFillEnabled ? 'AI Manager' : 'Open seat'
              if (isTakenHuman) {
                const tags = [seat.displayName]
                if (isMine) tags.push('You')
                if (seat.isHost) tags.push('Host')
                subtitle = tags.join(' · ')
              }

              const statusText = isTakenHuman
                ? seat.isReady
                  ? 'Ready'
                  : 'Retaining…'
                : aiFillEnabled
                  ? 'AI Ready'
                  : 'Open'

              const isReadyGreen =
                (isTakenHuman && seat.isReady) || (!isTakenHuman && aiFillEnabled)

              return (
                <div
                  key={f.code}
                  className={`flex items-center gap-3 rounded-[12px] px-3 py-[10px] lg:py-[14px] ${
                    isMine ? 'bg-sage-leader' : 'bg-paper'
                  }`}
                >
                  <img
                    src={f.logo}
                    alt={`${f.name} crest`}
                    className="size-[36px] shrink-0 object-contain"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-ink lg:hidden">
                      {f.code}
                    </p>
                    <p className="hidden truncate text-[12px] font-bold text-ink lg:block">
                      {f.name}
                    </p>
                    <p
                      className={`truncate text-[11px] font-medium ${
                        isMine ? 'text-brand-strong' : 'text-muted'
                      }`}
                    >
                      {subtitle}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`block text-[10px] font-bold ${
                        isReadyGreen ? 'text-brand-strong' : 'text-muted'
                      }`}
                    >
                      {statusText}
                    </span>
                    {isTakenHuman && seat.isReady ? (
                      <span className="mt-0.5 block font-display text-[11px] font-bold tabular-nums text-ink">
                        {formatPurseLakh(seat.purseLakh)}
                      </span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Dark Host Launch Card */}
        <aside className="flex w-full shrink-0 flex-col gap-4 rounded-[24px] border border-ink bg-ink p-6 lg:w-[344px]">
          <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-sage-leader">
            PRIVATE ROOM
          </p>

          <p className="font-display text-[38px] font-bold leading-[1.15] tracking-[0.06em] text-white lg:text-[44px]">
            {room?.code}
          </p>

          <button
            type="button"
            onClick={handleCopyCode}
            className="w-fit text-[12px] font-bold text-sage-leader transition-opacity hover:opacity-80"
          >
            {copied ? 'Invite link copied ✓' : 'Copy room code  ↗'}
          </button>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col gap-0.5">
              <p className="whitespace-nowrap font-display text-[26px] font-bold leading-[1.15] tabular-nums text-white lg:text-[28px]">
                {formatPurseLakh(mySeat?.purseLakh ?? AUCTION_RULES.STARTING_PURSE_LAKH)}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-sage">
                PURSE LEFT
              </p>
            </div>
            <div className="flex flex-col gap-0.5">
              <p className="whitespace-nowrap font-display text-[26px] font-bold leading-[1.15] tabular-nums text-white lg:text-[28px]">
                {mySeat?.squad?.length || 0} / {AUCTION_RULES.MAX_SQUAD}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-sage">
                SQUAD FILLED
              </p>
            </div>
          </div>

          <div className="text-[12px] font-medium leading-[1.45] text-sage">
            <p>{effectivePool.length}-player 2027 pool · 15-second bid clock</p>
            <p>₹5 L / ₹0.25 Cr bid step · Max 8 overseas</p>
          </div>

          {isHost ? (
            <label
              htmlFor="auction-ai-fill"
              className="flex cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-white/[0.06] px-3.5 py-2.5"
            >
              <span className="text-[11.5px] font-semibold text-sage">
                Fill open teams with AI
              </span>
              <input
                id="auction-ai-fill"
                name="aiFillEnabled"
                type="checkbox"
                checked={aiFillEnabled}
                onChange={(e) => toggleAiFill(e.target.checked)}
                className="h-4 w-4 accent-pulse"
              />
            </label>
          ) : null}

          {isHost ? (
            <button
              type="button"
              disabled={busy}
              onClick={startAuction}
              className="flex w-full items-center justify-center rounded-full bg-sage-leader px-5 py-[15px] text-[13px] font-bold text-ink transition-all hover:bg-sage-leader/90 active:scale-[0.99] disabled:opacity-50"
            >
              {busy ? 'Opening table…' : 'Start auction  →'}
            </button>
          ) : (
            <div className="flex w-full items-center justify-center rounded-full bg-white/10 px-5 py-[15px] text-[13px] font-bold text-sage">
              Waiting for host to start…
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
