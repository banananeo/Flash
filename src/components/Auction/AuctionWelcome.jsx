import { useEffect, useState } from 'react'
import { useAuctionStore } from '../../store/useAuctionStore'
import { IPL_2027_AUCTION_PLAYERS } from '../../data/ipl2027AuctionPlayers'

export default function AuctionWelcome({ initialRoomCode = '' }) {
  const displayName = useAuctionStore((s) => s.displayName)
  const setDisplayName = useAuctionStore((s) => s.setDisplayName)
  const savedRoomCode = useAuctionStore((s) => s.savedRoomCode)
  const savedRoomVerified = useAuctionStore((s) => s.savedRoomVerified)
  const verifySavedRoom = useAuctionStore((s) => s.verifySavedRoom)
  const clearSavedRoom = useAuctionStore((s) => s.clearSavedRoom)
  const createRoom = useAuctionStore((s) => s.createRoom)
  const joinRoom = useAuctionStore((s) => s.joinRoom)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  useEffect(() => {
    if (savedRoomCode) {
      verifySavedRoom()
    }
  }, [savedRoomCode, verifySavedRoom])

  const [roomCode, setRoomCode] = useState(
    () => (initialRoomCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
  )
  const [roomName, setRoomName] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [mobileMode, setMobileMode] = useState(() => (initialRoomCode ? 'join' : 'host'))

  const trimmedDisplay = displayName.trim()
  const trimmedRoomName = roomName.trim()
  const canJoin = trimmedDisplay.length > 0 && roomCode.length === 6
  const canCreate = trimmedDisplay.length > 0 && trimmedRoomName.length > 0

  const handleJoin = (e) => {
    e.preventDefault()
    clearError()
    setFieldError('')
    if (!trimmedDisplay) {
      setFieldError('Enter your name.')
      document.getElementById('auction-display-name')?.focus()
      return
    }
    if (roomCode.length !== 6) {
      setFieldError('Enter a 6-character room code.')
      document.getElementById('auction-room-code')?.focus()
      return
    }
    joinRoom({ code: roomCode, displayName: trimmedDisplay })
  }

  const handleCreate = (e) => {
    e.preventDefault()
    clearError()
    setFieldError('')
    if (!trimmedDisplay) {
      setFieldError('Enter your name.')
      document.getElementById('auction-display-name')?.focus()
      return
    }
    if (!trimmedRoomName) {
      setFieldError('Enter a room name.')
      document.getElementById('auction-room-name')?.focus()
      return
    }
    createRoom({ roomName: trimmedRoomName, displayName: trimmedDisplay })
  }

  const handleRejoin = () => {
    clearError()
    setFieldError('')
    if (!trimmedDisplay) {
      setFieldError('Enter your name.')
      document.getElementById('auction-display-name')?.focus()
      return
    }
    joinRoom({ code: savedRoomCode, displayName: trimmedDisplay, silentSplash: true })
  }

  const activeError = fieldError || error

  return (
    <div className="mx-auto w-full max-w-[1312px]">
      {activeError ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-[14px] border border-live/25 bg-rose-50 px-4 py-3 text-[12.5px] font-semibold text-live">
          <span>{activeError}</span>
          <button
            type="button"
            onClick={() => {
              setFieldError('')
              clearError()
            }}
            className="shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {savedRoomCode && savedRoomVerified ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-brand-strong/20 bg-sage-tint px-4 py-3">
          <p className="text-[12.5px] font-semibold text-ink">
            Active room:{' '}
            <span className="font-display font-bold tracking-[0.06em] text-brand-strong">
              {savedRoomCode}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={clearSavedRoom}
              className="rounded-full border border-hairline bg-white px-3 py-1.5 text-[11.5px] font-bold text-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              Dismiss
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleRejoin}
              className="rounded-full bg-ink px-4 py-1.5 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Rejoin →
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-2 flex flex-col gap-5 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,600px)_minmax(0,1fr)] lg:items-start lg:gap-16">
        {/* Left Column — Hero Intro + Display Name + Essentials */}
        <div className="flex flex-col gap-4 lg:gap-6">
          <h1 className="font-display text-[32px] font-bold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[48px] lg:text-[68px]">
            <span className="block">IPL Mega</span>
            <span className="block">Auction</span>
          </h1>

          <div className="flex flex-col gap-[7px]">
            <label
              htmlFor="auction-display-name"
              className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
            >
              YOUR NAME <span className="text-live">*</span>
            </label>
            <input
              id="auction-display-name"
              name="displayName"
              type="text"
              required
              maxLength={28}
              value={displayName}
              onChange={(e) => {
                setFieldError('')
                setDisplayName(e.target.value)
              }}
              placeholder="Enter your name"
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
        <div className="flex flex-col gap-4 lg:gap-5">
          {/* Mobile segmented toggle so Join & Host CTAs both sit above the fold */}
          <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-white p-1 lg:hidden">
            <button
              type="button"
              onClick={() => {
                setFieldError('')
                setMobileMode('host')
              }}
              className={`rounded-full py-2.5 text-[12.5px] font-bold transition-colors ${
                mobileMode === 'host' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
              }`}
            >
              Host
            </button>
            <button
              type="button"
              onClick={() => {
                setFieldError('')
                setMobileMode('join')
              }}
              className={`rounded-full py-2.5 text-[12.5px] font-bold transition-colors ${
                mobileMode === 'join' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
              }`}
            >
              Join
            </button>
          </div>

          {/* 01 Join a room */}
          <form
            onSubmit={handleJoin}
            className={`${mobileMode === 'join' ? 'flex' : 'hidden lg:flex'} flex-col gap-4 rounded-[24px] border border-hairline bg-white p-5 lg:p-6`}
          >
            <div className="flex items-center gap-3 font-display font-bold">
              <h2 className="text-[22px] leading-[1.3] text-ink lg:text-[26px]">
                Join a room
              </h2>
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                htmlFor="auction-room-code"
                className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
              >
                ROOM CODE <span className="text-live">*</span>
              </label>
              <input
                id="auction-room-code"
                name="roomCode"
                type="text"
                required
                minLength={6}
                maxLength={6}
                value={roomCode}
                onChange={(e) => {
                  setFieldError('')
                  setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                }}
                placeholder="XXXXXX"
                className="w-full rounded-[12px] border border-hairline bg-paper px-4 py-[13px] font-display text-[14px] font-medium uppercase tracking-[0.08em] text-ink transition-colors placeholder:text-muted/60 focus:border-brand-strong focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy || !canJoin}
              className="flex w-full items-center justify-center rounded-full bg-ink px-5 py-[14px] text-[13px] font-bold text-white transition-all hover:bg-ink/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy ? 'Joining…' : 'Join room  →'}
            </button>
          </form>

          {/* 02 Create a room */}
          <form
            onSubmit={handleCreate}
            className={`${mobileMode === 'host' ? 'flex' : 'hidden lg:flex'} flex-col gap-4 rounded-[24px] border border-sage-leader bg-sage-leader p-5 lg:p-6`}
          >
            <div className="flex items-center gap-3 font-display font-bold">
              <h2 className="text-[22px] leading-[1.3] text-ink lg:text-[26px]">
                Create a room
              </h2>
            </div>

            <div className="flex flex-col gap-[7px]">
              <label
                htmlFor="auction-room-name"
                className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted"
              >
                ROOM NAME <span className="text-live">*</span>
              </label>
              <input
                id="auction-room-name"
                name="roomName"
                type="text"
                required
                maxLength={40}
                value={roomName}
                onChange={(e) => {
                  setFieldError('')
                  setRoomName(e.target.value)
                }}
                placeholder="e.g. Weekend Auction"
                className="w-full rounded-[12px] border border-hairline bg-paper px-4 py-[13px] text-[14px] font-medium text-ink transition-colors placeholder:text-muted/60 focus:border-brand-strong focus:bg-white focus:outline-none"
              />
            </div>

            <p className="hidden text-[11px] font-medium text-brand-strong lg:block">
              ₹120 Cr purse  ·  10 teams  ·  {IPL_2027_AUCTION_PLAYERS.length} players
            </p>

            <button
              type="submit"
              disabled={busy || !canCreate}
              className="flex w-full items-center justify-center rounded-full bg-white px-5 py-[14px] text-[13px] font-bold text-ink transition-all hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {busy ? 'Creating…' : 'Create room  →'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
