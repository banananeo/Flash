import { useState } from 'react'
import { Minus, Plus, ShieldCheck } from 'lucide-react'
import { getFranchise } from '../../data/iplAuctionData'
import {
  formatPriceLakh,
  formatPurseLakh,
  getBidStepLakh,
  getMaxSafeBidLakh,
  getSeatRtmRemaining,
  validateRtmMatch,
} from '../../lib/auctionEngine'

const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0')

const RAISE_PRESETS = [
  { label: 'Keep', addLakh: 0 },
  { label: '+₹25 L', addLakh: 25 },
  { label: '+₹50 L', addLakh: 50 },
  { label: '+₹1 Cr', addLakh: 100 },
  { label: '+₹2 Cr', addLakh: 200 },
]

function snapToValidBid(lakh, minLakh) {
  const n = Math.max(minLakh, Math.round(Number(lakh) || minLakh))
  if (n === minLakh) return minLakh
  if (n < 100) return Math.ceil(n / 5) * 5
  return Math.ceil(n / 25) * 25
}

export default function AuctionRtmPanel({
  lot,
  player,
  seats,
  myFranchiseCode,
  mySeat,
  isPaused,
  busy,
  remainingSeconds,
  progressPct,
  onRtmAction,
}) {
  const phase = lot?.phase || 'RTM_AVAILABLE'
  const rtm = lot?.rtm || {}
  const eligibleCode = rtm.eligibleTeam
  const highestCode = rtm.highestBidder
  const originalBidLakh = Number(rtm.originalBidLakh || lot?.currentBidLakh) || 0
  const revisedBidLakh = Number(rtm.revisedBidLakh ?? originalBidLakh) || originalBidLakh

  const eligibleFranchise = getFranchise(eligibleCode)
  const highestFranchise = getFranchise(highestCode)
  const eligibleSeat = seats?.[eligibleCode]
  const highestSeat = seats?.[highestCode]

  const isMyEligibleTeam = Boolean(myFranchiseCode && myFranchiseCode === eligibleCode)
  const isMyHighestBidder = Boolean(myFranchiseCode && myFranchiseCode === highestCode)

  const maxFinalBidLakh = highestSeat
    ? Math.max(originalBidLakh, getMaxSafeBidLakh(highestSeat))
    : originalBidLakh

  // Reset counter-bid draft cleanly whenever lot or original bid changes
  const draftKey = `${lot?.lotNumber}-${originalBidLakh}`
  const [draftState, setDraftState] = useState({ key: draftKey, bid: originalBidLakh })
  const draftBidLakh = draftState.key === draftKey ? draftState.bid : originalBidLakh
  const setDraftBid = (nextVal) => {
    const snapped = snapToValidBid(nextVal, originalBidLakh)
    const clamped = Math.min(maxFinalBidLakh, Math.max(originalBidLakh, snapped))
    setDraftState({ key: draftKey, bid: clamped })
  }

  const eligibleRtmRemaining = getSeatRtmRemaining(eligibleSeat)
  const initialValidation = validateRtmMatch(eligibleSeat, player, originalBidLakh)
  const finalMatchValidation = validateRtmMatch(eligibleSeat, player, revisedBidLakh)
  const raiseDeltaLakh = Math.max(0, revisedBidLakh - originalBidLakh)

  const phaseTitle =
    phase === 'RTM_AVAILABLE'
      ? 'RTM AVAILABLE'
      : phase === 'FINAL_BIDDER_CHANCE'
        ? 'RTM · FINAL BID'
        : 'RTM · MATCH OR PASS'

  const headlineBidLakh = phase === 'FINAL_RTM_DECISION' ? revisedBidLakh : originalBidLakh

  return (
    <section className="flex flex-col gap-4 rounded-[24px] border border-brand-strong/40 bg-ink p-5 shadow-[0_12px_32px_rgba(15,23,42,0.18)] lg:p-7">
      {/* Phase Pill + Countdown */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-sage-leader/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-sage-leader">
            <ShieldCheck size={12} />
            <span>{phaseTitle}</span>
          </div>

          <p className="mt-2 font-display text-[40px] font-bold leading-[1.08] tabular-nums text-white lg:text-[52px]">
            {formatPriceLakh(headlineBidLakh)}
          </p>

          {phase === 'FINAL_RTM_DECISION' && raiseDeltaLakh > 0 ? (
            <p className="mt-1 text-[11.5px] font-semibold text-amber-300">
              Raised +{formatPriceLakh(raiseDeltaLakh)} (was {formatPriceLakh(originalBidLakh)})
            </p>
          ) : (
            <p className="mt-1 truncate text-[12px] font-medium text-sage">
              {player?.name} · Highest: {highestFranchise.code}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end">
          <p
            className={`font-display text-[34px] font-bold leading-[1.05] tabular-nums lg:text-[42px] ${
              remainingSeconds <= 4 && !isPaused ? 'text-rose-400' : 'text-sage-leader'
            }`}
          >
            {pad2(remainingSeconds)}
          </p>
          <p className="text-[9px] font-bold uppercase tracking-[0.06em] text-sage">
            {isPaused ? 'PAUSED' : 'SECONDS'}
          </p>
        </div>
      </div>

      {/* Countdown Progress Bar */}
      <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/15">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            remainingSeconds <= 4 && !isPaused ? 'bg-rose-400' : 'bg-sage-leader'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Team Matchup Strip */}
      <div className="grid grid-cols-2 gap-2.5 rounded-[16px] bg-white/[0.06] p-3">
        <div className="flex min-w-0 items-center gap-2">
          <img src={eligibleFranchise.logo} alt="" className="size-[28px] shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.05em] text-sage-leader">
              RTM TEAM
            </p>
            <p className="truncate text-[12px] font-bold text-white">
              {eligibleFranchise.code}
              {isMyEligibleTeam ? ' · You' : ''}
            </p>
            <p className="text-[10px] font-medium text-sage">
              {eligibleRtmRemaining} RTM left
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 border-l border-white/10 pl-2.5">
          <img src={highestFranchise.logo} alt="" className="size-[28px] shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-[0.05em] text-sage">
              HIGHEST BIDDER
            </p>
            <p className="truncate text-[12px] font-bold text-white">
              {highestFranchise.code}
              {isMyHighestBidder ? ' · You' : ''}
            </p>
            <p className="text-[10px] font-medium text-sage">
              {formatPriceLakh(headlineBidLakh)}
            </p>
          </div>
        </div>
      </div>

      {/* PHASE 1: RTM_AVAILABLE */}
      {phase === 'RTM_AVAILABLE' ? (
        isMyEligibleTeam ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[12px] font-medium leading-[1.45] text-sage">
              Use RTM for <span className="font-bold text-white">{player?.name}</span>?{' '}
              {highestFranchise.code} gets one final raise.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy || isPaused || !initialValidation.ok}
                onClick={() => onRtmAction({ action: 'use_rtm' })}
                className="flex items-center justify-center rounded-full bg-sage-leader px-4 py-3.5 text-[13px] font-bold text-ink transition-all hover:bg-sage-leader/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busy ? 'Sending…' : `USE RTM (${eligibleRtmRemaining})`}
              </button>
              <button
                type="button"
                disabled={busy || isPaused}
                onClick={() => onRtmAction({ action: 'decline_rtm' })}
                className="flex items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 py-3.5 text-[13px] font-bold text-white transition-all hover:bg-white/15 active:scale-[0.99] disabled:opacity-45"
              >
                DECLINE
              </button>
            </div>
            {!initialValidation.ok ? (
              <p className="text-[11px] font-semibold text-amber-300">{initialValidation.reason}</p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-[16px] bg-white/[0.06] px-4 py-3.5 text-center">
            <p className="text-[13px] font-bold text-white">
              Waiting for {eligibleFranchise.code} (RTM)…
            </p>
          </div>
        )
      ) : null}

      {/* PHASE 2: FINAL_BIDDER_CHANCE */}
      {phase === 'FINAL_BIDDER_CHANCE' ? (
        isMyHighestBidder ? (
          <div className="flex flex-col gap-3">
            <p className="text-[12px] font-medium leading-[1.45] text-sage">
              {eligibleFranchise.code} used RTM. Keep {formatPriceLakh(originalBidLakh)} or raise
              your final bid.
            </p>

            {/* Quick raise presets */}
            <div className="flex flex-wrap gap-1.5">
              {RAISE_PRESETS.map((preset) => {
                const target = snapToValidBid(originalBidLakh + preset.addLakh, originalBidLakh)
                const disabledPreset = target > maxFinalBidLakh
                const active = draftBidLakh === target
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={disabledPreset || busy || isPaused}
                    onClick={() => setDraftBid(target)}
                    className={`rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                      active
                        ? 'bg-sage-leader text-ink'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            {/* Fine Stepper */}
            <div className="flex items-center justify-between gap-3 rounded-[16px] bg-white/[0.08] px-3.5 py-2.5">
              <button
                type="button"
                disabled={busy || isPaused || draftBidLakh <= originalBidLakh}
                onClick={() => {
                  const step = draftBidLakh <= 100 ? 5 : 25
                  setDraftBid(Math.max(originalBidLakh, draftBidLakh - step))
                }}
                aria-label="Decrease final bid"
                className="grid size-8 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 disabled:opacity-30"
              >
                <Minus size={14} />
              </button>

              <div className="text-center">
                <p className="font-display text-[22px] font-bold tabular-nums text-white">
                  {formatPriceLakh(draftBidLakh)}
                </p>
                <p className="text-[10px] font-medium text-sage">
                  {draftBidLakh > originalBidLakh
                    ? `+${formatPriceLakh(draftBidLakh - originalBidLakh)} raise`
                    : 'Keeping current bid'}
                </p>
              </div>

              <button
                type="button"
                disabled={busy || isPaused || draftBidLakh >= maxFinalBidLakh}
                onClick={() => {
                  const step = getBidStepLakh(draftBidLakh)
                  setDraftBid(draftBidLakh + step)
                }}
                aria-label="Increase final bid"
                className="grid size-8 place-items-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/20 disabled:opacity-30"
              >
                <Plus size={14} />
              </button>
            </div>

            <button
              type="button"
              disabled={busy || isPaused}
              onClick={() =>
                onRtmAction({ action: 'submit_final_bid', revisedBidLakh: draftBidLakh })
              }
              className="flex w-full items-center justify-center rounded-full bg-sage-leader px-5 py-3.5 text-[13.5px] font-bold text-ink transition-all hover:bg-sage-leader/90 active:scale-[0.99] disabled:opacity-45"
            >
              {busy
                ? 'Submitting…'
                : draftBidLakh > originalBidLakh
                  ? `Submit ${formatPriceLakh(draftBidLakh)}  →`
                  : `Keep ${formatPriceLakh(originalBidLakh)}  →`}
            </button>

            {mySeat ? (
              <p className="text-[11px] font-medium text-sage-leader">
                Max bid: {formatPurseLakh(maxFinalBidLakh)} · Purse if won:{' '}
                {formatPurseLakh(Math.max(0, (mySeat.purseLakh || 0) - draftBidLakh))}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-[16px] bg-white/[0.06] px-4 py-3.5 text-center">
            <p className="text-[13px] font-bold text-white">
              {eligibleFranchise.code} used RTM. Waiting for {highestFranchise.code}’s final bid…
            </p>
            {isMyEligibleTeam ? (
              <p className="mt-1 text-[11px] font-medium text-sage">You decide next.</p>
            ) : null}
          </div>
        )
      ) : null}

      {/* PHASE 3: FINAL_RTM_DECISION */}
      {phase === 'FINAL_RTM_DECISION' ? (
        isMyEligibleTeam ? (
          <div className="flex flex-col gap-2.5">
            <p className="text-[12px] font-medium leading-[1.45] text-sage">
              {highestFranchise.code}’s final bid is{' '}
              <span className="font-bold text-white">{formatPriceLakh(revisedBidLakh)}</span>. Match
              to sign {player?.name}?
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy || isPaused || !finalMatchValidation.ok}
                onClick={() => onRtmAction({ action: 'match_rtm' })}
                className="flex items-center justify-center rounded-full bg-sage-leader px-4 py-3.5 text-[13px] font-bold text-ink transition-all hover:bg-sage-leader/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? 'Matching…' : `MATCH ${formatPriceLakh(revisedBidLakh)}`}
              </button>
              <button
                type="button"
                disabled={busy || isPaused}
                onClick={() => onRtmAction({ action: 'decline_final_rtm' })}
                className="flex items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 py-3.5 text-[13px] font-bold text-white transition-all hover:bg-white/15 active:scale-[0.99] disabled:opacity-45"
              >
                DECLINE
              </button>
            </div>

            {!finalMatchValidation.ok ? (
              <p className="text-[11px] font-semibold text-amber-300">
                Cannot match: {finalMatchValidation.reason}
              </p>
            ) : mySeat ? (
              <p className="text-[11px] font-medium text-sage-leader">
                After match: {formatPurseLakh(Math.max(0, (mySeat.purseLakh || 0) - revisedBidLakh))}{' '}
                · Uses 1 RTM card
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-[16px] bg-white/[0.06] px-4 py-3.5 text-center">
            <p className="text-[13px] font-bold text-white">
              Waiting for {eligibleFranchise.code} to match {formatPriceLakh(revisedBidLakh)}…
            </p>
            {isMyHighestBidder ? (
              <p className="mt-1 text-[11px] font-medium text-sage">
                If declined, {player?.name} goes to you.
              </p>
            ) : null}
          </div>
        )
      ) : null}
    </section>
  )
}
