import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  IPL_2027_AUCTION_PLAYERS,
  IPL_2027_PLAYER_BY_ID,
} from '../../data/ipl2027AuctionPlayers'
import { AUCTION_RULES, getFranchise, getPortraitForPlayer } from '../../data/iplAuctionData'
import {
  formatPriceLakh,
  formatPurseLakh,
  formatRelativeTime,
  getBidStepLakh,
  getEffectiveAuctionPool,
  getNextBidLakh,
  getSeatRtmRemaining,
  validateTeamBid,
} from '../../lib/auctionEngine'
import { useAuctionStore } from '../../store/useAuctionStore'
import AuctionRtmPanel from './AuctionRtmPanel'
import PlayerPortrait from './PlayerPortrait'

const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0')
const pad3 = (n) => String(Math.max(0, Math.floor(n))).padStart(3, '0')

function buildCareerItems(player) {
  if (!player) return []
  const items = []
  if (player.iplMatches != null) items.push({ label: 'IPL', value: String(player.iplMatches) })
  if (player.iplRuns != null && player.iplRuns > 0) {
    items.push({ label: 'RUNS', value: Number(player.iplRuns).toLocaleString('en-IN') })
  }
  if (player.iplWickets != null && player.iplWickets > 0) {
    items.push({ label: 'WKTS', value: String(player.iplWickets) })
  }
  if (player.team2026) {
    items.push({
      label: 'PREV',
      value:
        player.ipl2026Matches != null
          ? `${player.team2026} (${player.ipl2026Matches})`
          : player.team2026,
    })
  }
  if (player.t20Caps != null) items.push({ label: 'T20I', value: String(player.t20Caps) })
  if (player.odiCaps != null) items.push({ label: 'ODI', value: String(player.odiCaps) })
  if (player.testCaps != null) items.push({ label: 'TEST', value: String(player.testCaps) })
  if (!items.length && player.stateAssociation) {
    items.push({ label: 'ASSOC', value: player.stateAssociation })
  }
  return items
}

export default function AuctionLiveRoom() {
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)
  const clockOffsetMs = useAuctionStore((s) => s.clockOffsetMs)
  const connectedManagerIds = useAuctionStore((s) => s.connectedManagerIds)
  const placeBid = useAuctionStore((s) => s.placeBid)
  const performRtmAction = useAuctionStore((s) => s.performRtmAction)
  const resolveCurrentLot = useAuctionStore((s) => s.resolveCurrentLot)
  const hostControl = useAuctionStore((s) => s.hostControl)
  const openSquadsSheet = useAuctionStore((s) => s.openSquadsSheet)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const [nowMs, setNowMs] = useState(() => Date.now())
  const [confirmEnd, setConfirmEnd] = useState(false)

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 120)
    return () => clearInterval(id)
  }, [])

  const state = room?.state || {}
  const lot = state.currentLot
  const isPaused = room?.status === 'paused'
  const isHost = state.hostManagerId === identity.managerId

  const lotPlayerId = lot?.playerId
  const player = useMemo(
    () => (lotPlayerId ? IPL_2027_PLAYER_BY_ID.get(lotPlayerId) : null) || IPL_2027_AUCTION_PLAYERS[0],
    [lotPlayerId],
  )

  const myFranchiseCode = state.managers?.[identity.managerId]?.franchise || null
  const mySeat = myFranchiseCode ? state.seats?.[myFranchiseCode] : null
  const myFranchise = myFranchiseCode ? getFranchise(myFranchiseCode) : null

  const leadingFranchise = lot?.leadingFranchise ? getFranchise(lot.leadingFranchise) : null
  const currentBidLakh = Number(lot?.currentBidLakh) || 0
  const basePriceLakh = Number(lot?.reservePriceLakh || player?.reservePriceLakh) || 30
  const displayBidLakh = currentBidLakh > 0 ? currentBidLakh : basePriceLakh
  const nextBidLakh = getNextBidLakh(currentBidLakh, basePriceLakh)
  const nextStepLakh = getBidStepLakh(currentBidLakh > 0 ? currentBidLakh : basePriceLakh)

  const serverNowMs = nowMs + clockOffsetMs
  const totalClockMs = (state.bidClockSec || AUCTION_RULES.BID_CLOCK_SECONDS) * 1000
  const remainingMs = isPaused
    ? Number(lot?.pausedRemainingMs ?? totalClockMs)
    : Math.max(0, Number(lot?.expiresAtMs || serverNowMs) - serverNowMs)
  const remainingSeconds = Math.ceil(remainingMs / 1000)
  const progressPct = Math.max(0, Math.min(100, (remainingMs / totalClockMs) * 100))

  const lotPhase = lot?.phase || 'NORMAL_BIDDING'
  const isRtmPhase = lotPhase !== 'NORMAL_BIDDING' && Boolean(lot?.rtm)
  const myRtmRemaining = getSeatRtmRemaining(mySeat)

  const bidValidation = useMemo(() => {
    if (isPaused) return { ok: false, reason: 'Auction paused' }
    if (isRtmPhase) return { ok: false, reason: 'RTM in progress' }
    if (!mySeat) return { ok: false, reason: 'Spectating' }
    return validateTeamBid(mySeat, player, nextBidLakh, lot?.leadingFranchise)
  }, [isPaused, isRtmPhase, mySeat, player, nextBidLakh, lot?.leadingFranchise])

  const roomSeats = state.seats
  const effectivePool = useMemo(
    () => getEffectiveAuctionPool({ seats: roomSeats }, IPL_2027_AUCTION_PLAYERS),
    [roomSeats],
  )

  const upNextPlayers = useMemo(() => {
    const startIdx = Number(lot?.lotNumber || 1)
    return effectivePool.slice(startIdx, startIdx + 3)
  }, [effectivePool, lot?.lotNumber])

  // Preload next 2 player portraits so lot transitions display instantly
  useEffect(() => {
    for (const np of upNextPlayers.slice(0, 2)) {
      const src = getPortraitForPlayer(np)
      if (src) {
        const img = new Image()
        img.src = src
      }
    }
  }, [upNextPlayers])

  const careerItems = useMemo(() => buildCareerItems(player), [player])
  const trail = Array.isArray(lot?.trail) ? lot.trail : []

  const lastRes = state.lastResolution
  const showBanner = Boolean(lastRes?.atMs && serverNowMs - Number(lastRes.atMs) < 4200)
  const bannerTeam = lastRes?.franchise ? getFranchise(lastRes.franchise) : null

  const activeSeatCount = Object.keys(state.seats || {}).length
  const connectedCount = Math.max(
    connectedManagerIds.length,
    state.aiFillEnabled ? activeSeatCount : Object.keys(state.managers || {}).length,
  )

  const retainedNames = (mySeat?.retentions || []).map((p) => p.shortName || p.name).join(' · ')
  const isLeading = Boolean(myFranchiseCode && lot?.leadingFranchise === myFranchiseCode)
  const effectiveWinCostLakh = isLeading ? currentBidLakh : nextBidLakh
  const purseAfterWinLakh = mySeat ? Math.max(0, (mySeat.purseLakh || 0) - effectiveWinCostLakh) : 0
  const styleLine = [
    player?.battingLabel,
    player?.bowlingStyle ? player.bowlingStyle.replace(/^RIGHT ARM /i, 'RA ').replace(/^LEFT ARM /i, 'LA ') : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="mx-auto flex w-full max-w-[1312px] flex-col gap-6">
      {/* Live Room Heading */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="truncate font-display text-[28px] font-bold leading-[1.2] text-ink lg:text-[38px]">
            {room?.name || 'Auction room'}
          </h1>
          <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
            {room?.code}  ·  Lot {lot?.lotNumber || 1}/{effectivePool.length}  ·  {player?.setName}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3 text-[11px]">
          <span className={`font-bold ${isPaused ? 'text-amber-600' : 'text-brand-strong'}`}>
            ●  {isPaused ? 'PAUSED' : 'LIVE'}
          </span>
          <span className="font-medium text-muted">
            {connectedCount} online
          </span>
        </div>
      </div>

      {/* Transient Hammer Resolution Banner */}
      <AnimatePresence>
        {showBanner && lastRes ? (
          <motion.div
            key={`${lastRes.lotNumber}-${lastRes.atMs}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`flex items-center justify-between gap-3 rounded-[16px] border px-4 py-3 text-[12.5px] font-bold ${
              lastRes.status === 'sold'
                ? 'border-brand-strong/25 bg-sage-leader text-ink'
                : 'border-hairline bg-white text-muted'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {bannerTeam ? (
                <img
                  src={bannerTeam.logo}
                  alt=""
                  className="size-[22px] shrink-0 object-contain"
                />
              ) : null}
              <span className="truncate">
                {lastRes.status === 'sold'
                  ? lastRes.viaRtm
                    ? `RTM · ${lastRes.playerName} to ${bannerTeam?.name || lastRes.franchise}`
                    : `SOLD · ${lastRes.playerName} to ${bannerTeam?.name || lastRes.franchise}`
                  : `UNSOLD · ${lastRes.playerName}`}
              </span>
            </div>
            {lastRes.status === 'sold' ? (
              <span className="shrink-0 font-display text-[14px] font-bold tabular-nums text-brand-strong">
                {formatPriceLakh(lastRes.priceLakh)}
              </span>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {error ? (
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-live/25 bg-rose-50 px-4 py-2.5 text-[12px] font-semibold text-live">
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

      {/* Main 3-Column Auction Table (Desktop) / Stacked Arena (Mobile) */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[400px_minmax(0,1fr)_340px] lg:items-start lg:gap-6">
        {/* Column 1 — Current Player Card */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-hairline bg-white p-4 lg:p-6">
          {/* Mobile Horizontal Intro / Desktop Vertical Hero Intro */}
          <div className="flex items-center gap-3.5 lg:flex-col lg:items-stretch lg:gap-4">
            <PlayerPortrait
              player={player}
              variant="mobileHero"
              className="h-[112px] w-[90px] shrink-0 lg:hidden"
            />
            <PlayerPortrait
              player={player}
              variant="hero"
              className="hidden h-[252px] w-full shrink-0 lg:flex"
            />

            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-brand-strong">
                  NOW BIDDING
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase ${
                    player?.category === 'Legend'
                      ? 'bg-amber-50 text-amber-800'
                      : player?.category === 'Superstar'
                        ? 'bg-sage-leader text-brand-strong'
                        : 'bg-sage text-muted'
                  }`}
                >
                  {player?.category}
                </span>
                {player?.previousTeam ? (
                  <span className="rounded-full border border-hairline bg-paper px-2 py-0.5 text-[9.5px] font-bold uppercase text-ink">
                    RTM · {player.previousTeam}
                  </span>
                ) : null}
              </div>

              <h2 className="font-display text-[26px] font-bold leading-[1.15] text-ink lg:text-[34px]">
                {player?.name}
              </h2>

              <p className="text-[12px] font-medium text-muted">
                {player?.country}
                {player?.stateAssociation ? ` (${player.stateAssociation})` : ''} ·{' '}
                {player?.specialismLabel}
                {player?.age != null ? ` · Age ${player.age}` : ''}
              </p>

              <p className="text-[11px] font-medium text-muted">
                {[styleLine, player?.overseas ? 'Overseas' : 'Indian'].filter(Boolean).join('  /  ')}
              </p>
            </div>
          </div>

          {/* Mobile compact base price + facts */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[10px] font-bold uppercase text-muted lg:hidden">
            <span>BASE PRICE  {formatPriceLakh(basePriceLakh)}</span>
            <span>
              {player?.roleCode} · {player?.nationCode}
            </span>
          </div>

          {/* Desktop 3-column facts */}
          <div className="hidden h-px w-full bg-hairline lg:block" />

          <div className="hidden grid-cols-3 gap-4 lg:grid">
            <div className="flex flex-col gap-1">
              <span className="font-display text-[22px] font-bold tabular-nums text-ink">
                {formatPriceLakh(basePriceLakh)}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-muted">
                BASE PRICE
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-display text-[22px] font-bold text-ink">
                {player?.roleCode}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-muted">
                ROLE
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-display text-[22px] font-bold text-ink">
                {player?.nationCode}
              </span>
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-muted">
                NATION
              </span>
            </div>
          </div>

          {/* Official PDF Career & 2026 Stats Strip */}
          {careerItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {careerItems.map((item) => (
                <span
                  key={item.label}
                  className="inline-flex items-center gap-1 rounded-[10px] border border-hairline bg-paper px-2.5 py-1 text-[10.5px] font-semibold text-ink"
                >
                  <span className="text-[9.5px] font-bold uppercase text-muted">{item.label}</span>
                  <span className="font-display font-bold tabular-nums">{item.value}</span>
                </span>
              ))}
            </div>
          ) : null}
        </section>

        {/* Column 2 — Dark Bidding Console (or Active RTM Console) + Mint Team Balance Card */}
        <div className="flex flex-col gap-4">
          {isRtmPhase ? (
            <AuctionRtmPanel
              lot={lot}
              player={player}
              seats={state.seats}
              myFranchiseCode={myFranchiseCode}
              mySeat={mySeat}
              isPaused={isPaused}
              busy={busy}
              remainingSeconds={remainingSeconds}
              progressPct={progressPct}
              onRtmAction={performRtmAction}
            />
          ) : (
            <section className="flex flex-col gap-4 rounded-[24px] border border-ink bg-ink p-5 lg:p-7">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-sage-leader">
                  {currentBidLakh > 0 ? 'CURRENT BID' : 'OPENING BID'}
                </p>
                <p className="mt-0.5 font-display text-[44px] font-bold leading-[1.1] tabular-nums text-white lg:text-[56px]">
                  {formatPriceLakh(displayBidLakh)}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end">
                <p
                  className={`font-display text-[36px] font-bold leading-[1.05] tabular-nums lg:text-[44px] ${
                    remainingSeconds <= 3 && !isPaused ? 'text-rose-400' : 'text-sage-leader'
                  }`}
                >
                  {pad2(remainingSeconds)}
                </p>
                <p className="text-[9px] font-bold uppercase tracking-[0.06em] text-sage">
                  SECONDS
                </p>
              </div>
            </div>

            {/* Leading Franchise Row */}
            <div className="flex items-center gap-2.5">
              {leadingFranchise ? (
                <>
                  <img
                    src={leadingFranchise.logo}
                    alt=""
                    className="size-[30px] shrink-0 object-contain"
                  />
                  <p className="truncate text-[12.5px] font-bold text-white lg:text-[13px]">
                    Leading: {leadingFranchise.name}
                    {lot?.leadingFranchise === myFranchiseCode ? ' · You' : ''}
                  </p>
                </>
              ) : (
                <p className="text-[12.5px] font-semibold text-sage">
                  No bids yet
                </p>
              )}
            </div>

            {/* 4px Countdown Track */}
            <div className="h-[4px] w-full overflow-hidden rounded-full bg-muted/60">
              <div
                className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
                  remainingSeconds <= 3 && !isPaused ? 'bg-rose-400' : 'bg-sage-leader'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <p className="text-[10px] font-medium text-sage">
              {currentBidLakh > 0
                ? `+${formatPriceLakh(nextStepLakh)} per bid`
                : `Opening bid ${formatPriceLakh(basePriceLakh)}`}
            </p>

            {/* Primary Raise Paddle CTA */}
            <button
              type="button"
              disabled={busy || !bidValidation.ok}
              onClick={() => placeBid()}
              className="flex w-full items-center justify-center rounded-full bg-sage-leader px-5 py-[15px] text-[14px] font-bold text-ink transition-all hover:bg-sage-leader/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-sage/75"
            >
              {!bidValidation.ok
                ? bidValidation.reason
                : `Bid ${formatPriceLakh(nextBidLakh)}  →`}
            </button>

            <p className="text-[11px] font-medium text-sage-leader">
              {mySeat
                ? `Purse if won: ${formatPurseLakh(purseAfterWinLakh)}`
                : 'Spectating'}
            </p>
            </section>
          )}

          {/* Your Team Balance Card (Mint) */}
          {mySeat && myFranchise ? (
            <button
              type="button"
              onClick={() => openSquadsSheet('squads')}
              className="flex w-full flex-col gap-4 rounded-[24px] border border-hairline bg-sage-leader p-4 text-left transition-colors hover:bg-sage-leader/85 active:scale-[0.995] lg:p-6"
            >
              <div className="flex w-full items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={myFranchise.logo}
                    alt=""
                    className="size-[30px] shrink-0 object-contain"
                  />
                  <span className="truncate text-[10px] font-bold uppercase tracking-[0.05em] text-brand-strong">
                    {myFranchise.name.toUpperCase()}  /  YOU
                  </span>
                </div>
                <span className="shrink-0 text-[10.5px] font-bold text-brand-strong">
                  Squads & Pool →
                </span>
              </div>

              <div className="grid w-full grid-cols-4 gap-2 sm:gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-ink sm:text-[19px] lg:text-[22px]">
                    {formatPurseLakh(mySeat.purseLakh)}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                    PURSE
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-ink sm:text-[19px] lg:text-[22px]">
                    {mySeat.squad?.length || 0}/{AUCTION_RULES.MAX_SQUAD}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                    SQUAD
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-ink sm:text-[19px] lg:text-[22px]">
                    {mySeat.overseasCount || 0}/{AUCTION_RULES.MAX_OVERSEAS}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                    OVERSEAS
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-ink sm:text-[19px] lg:text-[22px]">
                    {myRtmRemaining}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                    RTM LEFT
                  </span>
                </div>
              </div>

              {retainedNames ? (
                <p className="hidden truncate text-[10px] font-medium text-brand-strong lg:block">
                  Retained: {retainedNames}
                </p>
              ) : null}
            </button>
          ) : null}
          {/* Mobile Quick Controls — reachable immediately below balance card without scrolling past trail & queue */}
          {isHost || !mySeat ? (
            <div className="flex flex-wrap items-center gap-2 lg:hidden">
              {!mySeat ? (
                <button
                  type="button"
                  onClick={() => openSquadsSheet('squads')}
                  className="flex-1 rounded-full border border-hairline bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors active:bg-sage"
                >
                  Squads & Pool
                </button>
              ) : null}
              {isHost ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => hostControl(isPaused ? 'resume' : 'pause')}
                    className="flex-1 rounded-full border border-hairline bg-white px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors active:bg-sage disabled:opacity-50"
                  >
                    {isPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => resolveCurrentLot({ forceSkip: true })}
                    className="flex-1 rounded-full border border-hairline bg-white px-4 py-2.5 text-[12.5px] font-bold text-muted transition-colors active:bg-sage disabled:opacity-50"
                  >
                    Skip lot
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!confirmEnd) {
                        setConfirmEnd(true)
                        setTimeout(() => setConfirmEnd(false), 4500)
                        return
                      }
                      setConfirmEnd(false)
                      hostControl('end')
                    }}
                    className={`rounded-full px-4 py-2.5 text-[12.5px] font-bold transition-colors disabled:opacity-50 ${
                      confirmEnd
                        ? 'bg-live text-white'
                        : 'border border-hairline bg-white text-muted hover:text-live'
                    }`}
                  >
                    {confirmEnd ? 'Confirm end →' : 'End'}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Column 3 — The Bidding Trail + Up Next Queue */}
        <div className="flex flex-col gap-4">
          {/* The Bidding Trail */}
          <section className="flex flex-col gap-4 rounded-[24px] border border-hairline bg-white p-4 lg:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[18px] font-bold text-ink lg:text-[20px]">
                Recent bids
              </h3>
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-brand-strong">
                LIVE
              </span>
            </div>

            {trail.length > 0 ? (
              <div className="flex flex-col gap-3.5">
                {trail.slice(0, 5).map((entry, idx) => {
                  const f = getFranchise(entry.franchise)
                  const isMine = entry.franchise === myFranchiseCode
                  return (
                    <div
                      key={`${entry.franchise}-${entry.bidLakh}-${idx}`}
                      className="flex items-center gap-2.5"
                    >
                      <img
                        src={f.logo}
                        alt=""
                        className="size-[28px] shrink-0 object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-bold text-ink">
                          {entry.franchise}
                          {isMine ? ' · You' : entry.isAi ? ' · AI' : ''}
                        </p>
                        <p className="text-[10px] font-medium text-muted">
                          {formatRelativeTime(entry.atMs, serverNowMs)}
                        </p>
                      </div>
                      <span className="shrink-0 font-display text-[16px] font-bold tabular-nums text-ink">
                        {formatPriceLakh(entry.bidLakh)}
                      </span>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="py-2 text-[12px] font-medium text-muted">
                No bids yet.
              </p>
            )}
          </section>

          {/* Up Next Queue */}
          <section className="flex flex-col gap-3.5 rounded-[24px] border border-hairline bg-white p-4 lg:p-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-brand-strong">
                UP NEXT
              </p>
              <button
                type="button"
                onClick={() => openSquadsSheet('pool')}
                className="text-[10px] font-bold text-muted transition-colors hover:text-ink"
              >
                All {effectivePool.length} →
              </button>
            </div>

            {upNextPlayers.length > 0 ? (
              <div className="flex flex-col gap-3">
                {upNextPlayers.map((np) => (
                  <div key={np.id} className="flex items-center gap-3">
                    <span className="w-7 shrink-0 font-display text-[11px] font-medium tabular-nums text-muted">
                      {pad3(np.srNo)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-bold text-ink">{np.name}</p>
                      <p className="truncate text-[10px] font-medium text-muted">
                        {np.roleCode} · {np.country} · {formatPriceLakh(np.reservePriceLakh)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] font-medium text-muted">
                Last player in pool.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* Host Controls Footer (Desktop) */}
      <footer className="hidden flex-col gap-3 pt-1 lg:flex lg:flex-row lg:items-center lg:justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.05em] text-muted">
          {isHost ? 'Host controls' : ''}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openSquadsSheet('squads')}
            className="rounded-full border border-hairline bg-white px-[18px] py-[12px] text-[13px] font-bold text-ink transition-colors hover:bg-sage"
          >
            Squads & Pool
          </button>

          {isHost ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => hostControl(isPaused ? 'resume' : 'pause')}
                className="rounded-full bg-white px-[18px] py-[12px] text-[13px] font-bold text-ink shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:bg-sage disabled:opacity-50"
              >
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => resolveCurrentLot({ forceSkip: true })}
                className="rounded-full bg-white px-[18px] py-[12px] text-[13px] font-bold text-muted shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors hover:bg-sage hover:text-ink disabled:opacity-50"
              >
                Skip lot
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!confirmEnd) {
                    setConfirmEnd(true)
                    setTimeout(() => setConfirmEnd(false), 4500)
                    return
                  }
                  setConfirmEnd(false)
                  hostControl('end')
                }}
                className={`rounded-full px-[18px] py-[12px] text-[13px] font-bold transition-colors disabled:opacity-50 ${
                  confirmEnd
                    ? 'bg-live text-white hover:bg-live/90'
                    : 'border border-hairline bg-white text-muted hover:border-live/30 hover:text-live'
                }`}
              >
                {confirmEnd ? 'Confirm end →' : 'End auction'}
              </button>
            </>
          ) : null}
        </div>
      </footer>
    </div>
  )
}
