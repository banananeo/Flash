import { useState } from 'react'
import { useAuctionStore } from '../../store/useAuctionStore'
import { IPL_2027_AUCTION_PLAYERS } from '../../data/ipl2027AuctionPlayers'

export default function AuctionWelcome({ initialRoomCode = '' }) {
  const displayName = useAuctionStore((s) => s.displayName)
  const setDisplayName = useAuctionStore((s) => s.setDisplayName)
  const savedRoomCode = useAuctionStore((s) => s.savedRoomCode)
  const createRoom = useAuctionStore((s) => s.createRoom)
  const joinRoom = useAuctionStore((s) => s.joinRoom)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const [roomCode, setRoomCode] = useState(
    () => (initialRoomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
  )
  const [roomName, setRoomName] = useState('')

  const handleJoin = (e) => {
    e.preventDefault()
    clearError()
    joinRoom({ code: roomCode, displayName: displayName || 'Aarav' })
  }

  const handleCreate = (e) => {
    e.preventDefault()
    clearError()
    createRoom({ roomName: roomName || 'Matchday crew', displayName: displayName || 'Aarav' })
  }

  return (
    <div className="mx-auto w-full max-w-[1312px]">
      <p className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-brand-strong">
        IPL AUCTION
      </p>

      {error ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[14px] border border-live/25 bg-rose-50 px-4 py-3 text-[12.5px] font-semibold text-live">
          <span>{error}</span>
          <button
            type="button"
            onClick={clearError}
            className="shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {savedRoomCode ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-brand-strong/20 bg-sage-tint px-4 py-3">
          <p className="text-[12.5px] font-semibold text-ink">
            Active room saved:{' '}
            <span className="font-display font-bold tracking-[0.06em] text-brand-strong">
              {savedRoomCode}
            </span>
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => joinRoom({ code: savedRoomCode, displayName: displayName || 'Aarav', silentSplash: true })}
            className="rounded-full bg-ink px-4 py-1.5 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Rejoin room →
          </button>
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-6 lg:mt-8 lg:grid lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:items-start lg:gap-16">
        {/* Left Column — Hero Intro + Display Name + Essentials */}
        <div className="flex flex-col gap-6">
          <h1 className="font-display text-[38px] font-bold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[52px] lg:text-[68px]">
            <span className="block">Your call.</span>
            <span className="block">Your playing XI.</span>
          </h1>

          <div className="flex flex-col gap-[7px]">
            <label
              htmlFor="auction-display-name"
              className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
            >
              YOUR DISPLAY NAME
            </label>
            <input
              id="auction-display-name"
              name="displayName"
              type="text"
              maxLength={28}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Aarav"
              className="w-full rounded-[12px] border border-hairline bg-paper px-4 py-[13px] text-[14px] font-medium text-ink transition-colors placeholder:text-muted/60 focus:border-brand-strong focus:bg-white focus:outline-none"
            />
          </div>

          <div className="hidden items-center gap-8 pt-1 lg:flex">
            <div className="flex flex-col gap-1">
              <p className="font-display text-[28px] font-bold leading-[1.2] text-ink">10</p>
              <p className="text-[12px] font-medium text-muted">IPL franchises</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-[28px] font-bold leading-[1.2] text-ink">₹120 Cr</p>
              <p className="text-[12px] font-medium text-muted">Starting purse</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-[28px] font-bold leading-[1.2] text-ink">15 s</p>
              <p className="text-[12px] font-medium text-muted">Bid clock</p>
            </div>
          </div>
        </div>

        {/* Right Column — 01 Join & 02 Host Cards */}
        <div className="flex flex-col gap-5">
          {/* 01 Join an auction */}
          <form
            onSubmit={handleJoin}
            className="flex flex-col gap-4 rounded-[24px] border border-hairline bg-white p-6"
          >
            <div className="flex items-center gap-3 font-display font-bold">
              <span className="text-[12px] text-muted">01</span>
              <h2 className="text-[22px] leading-[1.3] text-ink lg:text-[26px]">
                Join an auction
              </h2>
            </div>

            <p className="text-[13px] font-medium text-muted">
              Your friends have a room? Pull up a chair.
            </p>

            <div className="flex flex-col gap-[7px]">
              <label
                htmlFor="auction-room-code"
                className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
              >
                6-CHARACTER ROOM CODE
              </label>
              <input
                id="auction-room-code"
                name="roomCode"
                type="text"
                maxLength={6}
                value={roomCode}
                onChange={(e) =>
                  setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                }
                placeholder="FLA7K2"
                className="w-full rounded-[12px] border border-hairline bg-paper px-4 py-[13px] font-display text-[14px] font-medium uppercase tracking-[0.08em] text-ink transition-colors placeholder:text-muted/60 focus:border-brand-strong focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy || roomCode.length < 6}
              className="flex w-full items-center justify-center rounded-full bg-ink px-5 py-[14px] text-[13px] font-bold text-white transition-all hover:bg-ink/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy ? 'Connecting…' : 'Join the room  →'}
            </button>
          </form>

          {/* 02 Host an auction */}
          <form
            onSubmit={handleCreate}
            className="flex flex-col gap-4 rounded-[24px] border border-sage-leader bg-sage-leader p-6"
          >
            <div className="flex items-center gap-3 font-display font-bold">
              <span className="text-[12px] text-brand-strong">02</span>
              <h2 className="text-[22px] leading-[1.3] text-ink lg:text-[26px]">
                Host an auction
              </h2>
            </div>

            <p className="text-[13px] font-medium text-brand-strong">
              Set the room. Invite your rivals. Run the table.
            </p>

            <div className="flex flex-col gap-[7px]">
              <label
                htmlFor="auction-room-name"
                className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
              >
                ROOM NAME
              </label>
              <input
                id="auction-room-name"
                name="roomName"
                type="text"
                maxLength={40}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Matchday crew"
                className="w-full rounded-[12px] border border-hairline bg-paper px-4 py-[13px] text-[14px] font-medium text-ink transition-colors placeholder:text-muted/60 focus:border-brand-strong focus:bg-white focus:outline-none"
              />
            </div>

            <p className="hidden text-[11px] font-medium text-brand-strong lg:block">
              ₹120 Cr purse  ·  10 teams  ·  {IPL_2027_AUCTION_PLAYERS.length}-player IPL 2027 pool
            </p>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center rounded-full bg-white px-5 py-[14px] text-[13px] font-bold text-ink transition-all hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Creating room…' : 'Create a room  →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
