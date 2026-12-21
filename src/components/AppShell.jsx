import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useScoreStore } from '../store/useScoreStore'
import flashSymbol from '../assets/icons/flash-symbol.svg'
import auctionNavIcon from '../assets/icons/auction.svg'

const BOLT_VARIANTS = [
  {
    main: 'M 460 0 L 432 118 L 488 142 L 418 295 L 474 318 L 388 510 L 452 534 L 356 760 L 408 776 L 318 1000',
    forks: [
      'M 432 118 L 362 215 L 338 282',
      'M 418 295 L 536 398 L 578 475',
      'M 388 510 L 284 618 L 248 702',
      'M 452 534 L 528 642 L 552 710',
    ],
    glowOrigin: '46% 0%',
  },
  {
    main: 'M 525 0 L 494 105 L 548 134 L 472 284 L 526 312 L 446 492 L 512 522 L 424 742 L 478 768 L 396 1000',
    forks: [
      'M 494 105 L 412 196 L 376 254',
      'M 548 134 L 626 232 L 668 308',
      'M 446 492 L 338 598 L 302 686',
      'M 512 522 L 604 636 L 642 724',
    ],
    glowOrigin: '52% 0%',
  },
  {
    main: 'M 580 0 L 542 124 L 596 152 L 508 310 L 558 340 L 464 528 L 522 558 L 432 770 L 482 794 L 410 1000',
    forks: [
      'M 542 124 L 638 220 L 682 292',
      'M 508 310 L 406 412 L 364 494',
      'M 464 528 L 566 644 L 608 728',
      'M 432 770 L 352 868 L 324 934',
    ],
    glowOrigin: '58% 0%',
  },
]

function LightningStrikeOverlay({ strikeId }) {
  const reduced = useReducedMotion()
  const variant = BOLT_VARIANTS[strikeId % BOLT_VARIANTS.length]

  if (reduced) {
    return (
      <motion.div
        key={strikeId}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.35, 0] }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[80]"
        style={{
          background:
            'radial-gradient(circle at 50% 0%, rgba(20, 184, 166, 0.38), rgba(15, 23, 42, 0.08) 70%, transparent)',
        }}
      />
    )
  }

  return (
    <motion.div
      key={strikeId}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[80] overflow-hidden"
    >
      {/* Storm-sky ionization double-flicker */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.92, 0.14, 1, 0.22, 0] }}
        transition={{
          duration: 0.62,
          times: [0, 0.08, 0.2, 0.3, 0.48, 1],
          ease: 'easeOut',
        }}
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 90% 75% at ${variant.glowOrigin}, rgba(240, 253, 250, 0.92) 0%, rgba(45, 212, 191, 0.36) 38%, rgba(15, 23, 42, 0.42) 100%)`,
        }}
      />

      {/* High-voltage branching plasma arc */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <filter id="flash-bolt-bloom" x="-25%" y="-10%" width="150%" height="120%">
            <feGaussianBlur stdDeviation="12" result="blurOut" />
          </filter>
          <filter id="flash-bolt-halo" x="-15%" y="-5%" width="130%" height="110%">
            <feGaussianBlur stdDeviation="4" result="haloOut" />
          </filter>
        </defs>

        {/* Outer teal plasma bloom */}
        <motion.path
          d={variant.main}
          fill="none"
          stroke="#0D9488"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#flash-bolt-bloom)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{
            pathLength: [0, 1, 1, 1],
            opacity: [0, 0.65, 0.85, 0],
          }}
          transition={{
            duration: 0.62,
            times: [0, 0.1, 0.32, 1],
            ease: 'easeOut',
          }}
        />

        {/* Mid electric cyan halo */}
        <motion.path
          d={variant.main}
          fill="none"
          stroke="#2DD4BF"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#flash-bolt-halo)"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{
            pathLength: [0, 1, 1, 1],
            opacity: [0, 0.9, 0.3, 1, 0],
          }}
          transition={{
            duration: 0.6,
            times: [0, 0.09, 0.2, 0.3, 1],
            ease: 'easeOut',
          }}
        />

        {/* Secondary forked tendrils */}
        {variant.forks.map((forkD, idx) => (
          <motion.path
            key={idx}
            d={forkD}
            fill="none"
            stroke="#CCFBF1"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{
              pathLength: [0, 1, 1],
              opacity: [0, 0.95, 0],
            }}
            transition={{
              duration: 0.48,
              delay: 0.04 + idx * 0.02,
              times: [0, 0.22, 1],
              ease: 'easeOut',
            }}
          />
        ))}

        {/* Incandescent white-hot core */}
        <motion.path
          d={variant.main}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{
            pathLength: [0, 1, 1, 1, 1],
            opacity: [0, 1, 0.25, 1, 0],
          }}
          transition={{
            duration: 0.58,
            times: [0, 0.08, 0.19, 0.29, 1],
            ease: 'easeOut',
          }}
        />
      </svg>
    </motion.div>
  )
}

function HomeNavIcon({ active }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? '2.1' : '1.75'}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px]"
    >
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  )
}

function ScoresNavIcon({ active }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 21 21"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? '1.85' : '1.55'}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px]"
    >
      <path d="M14 4.375V2.625H7V4.375M14 4.375V7.875C14 8.80326 13.6313 9.6935 12.9749 10.3499C12.3185 11.0063 11.4283 11.375 10.5 11.375M14 4.375H17.5V7C17.5 7.92826 17.1313 8.8185 16.4749 9.47487C15.8185 10.1313 14.9283 10.5 14 10.5M10.5 11.375C9.57174 11.375 8.6815 11.0063 8.02513 10.3499C7.36875 9.6935 7 8.80326 7 7.875V4.375M10.5 11.375V15.75M7 4.375H3.5V7C3.5 7.92826 3.86875 8.8185 4.52513 9.47487C5.1815 10.1313 6.07174 10.5 7 10.5M10.5 15.75H7M10.5 15.75H14M7 18.375H14" />
    </svg>
  )
}

function F1NavIcon({ active }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 21 21"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? '1.85' : '1.55'}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-[19px] w-[19px]"
    >
      <path d="M4.375 18.375V3.5C8.75 0 12.25 7 17.5 3.5V12.25C12.25 15.75 8.75 8.75 4.375 12.25" />
    </svg>
  )
}

function AuctionNavIcon({ active }) {
  return (
    <img
      src={auctionNavIcon}
      alt=""
      width={22}
      height={22}
      aria-hidden="true"
      className={`block shrink-0 transition-opacity ${
        active ? 'opacity-100' : 'opacity-55 grayscale'
      }`}
    />
  )
}

const NAV_ITEMS = [
  { id: 'home', mobileLabel: 'Home', desktopLabel: 'Home' },
  { id: 'scores', mobileLabel: 'Scores', desktopLabel: 'Live Scores' },
  { id: 'f1', mobileLabel: 'Racing', desktopLabel: 'Formula 1' },
  { id: 'auction', mobileLabel: 'Auction', desktopLabel: 'IPL Auction' },
]

export function TopBar() {
  const view = useScoreStore((s) => s.view)
  const setView = useScoreStore((s) => s.setView)
  const activeAuctionRoomCode = useScoreStore((s) => s.activeAuctionRoomCode)
  const [strikeId, setStrikeId] = useState(0)
  const [striking, setStriking] = useState(false)
  const clickTimesRef = useRef([])
  const clearStrikeTimerRef = useRef(null)
  const clearShakeTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      clearTimeout(clearStrikeTimerRef.current)
      clearTimeout(clearShakeTimerRef.current)
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('flash-thunder-shake')
      }
    }
  }, [])

  const handleLogoClick = () => {
    setView('home')
    const now = Date.now()
    const recent = clickTimesRef.current.filter((t) => now - t < 900)
    recent.push(now)

    if (recent.length >= 3) {
      clickTimesRef.current = []
      setStrikeId((n) => n + 1)
      setStriking(true)

      try {
        navigator.vibrate?.([18, 30, 45])
      } catch {
        /* ignore */
      }

      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('flash-thunder-shake')
        // Force reflow so rapid consecutive triple-clicks re-trigger the shake animation
        void document.documentElement.offsetWidth
        document.documentElement.classList.add('flash-thunder-shake')
        clearTimeout(clearShakeTimerRef.current)
        clearShakeTimerRef.current = setTimeout(() => {
          document.documentElement.classList.remove('flash-thunder-shake')
        }, 280)
      }

      clearTimeout(clearStrikeTimerRef.current)
      clearStrikeTimerRef.current = setTimeout(() => {
        setStriking(false)
      }, 720)
    } else {
      clickTimesRef.current = recent
    }
  }

  return (
    <>
      <AnimatePresence>
        {striking ? <LightningStrikeOverlay key={strikeId} strikeId={strikeId} /> : null}
      </AnimatePresence>

      <header className="sticky top-0 z-30 border-b border-hairline/80 bg-paper/95 pt-[var(--safe-top)] backdrop-blur-md">
        {/* Desktop Top Bar */}
        <div className="mx-auto hidden h-[68px] max-w-[1120px] items-center justify-between px-10 lg:flex">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={handleLogoClick}
            className="flex items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pulse focus-visible:ring-offset-2"
            aria-label="flash home"
          >
            <img
              src={flashSymbol}
              alt=""
              width={22}
              height={22}
              className={`h-[22px] w-[22px] object-contain transition-all duration-300 ${striking ? 'scale-110 drop-shadow-[0_0_10px_rgba(20,184,166,0.9)]' : ''
                }`}
            />
          </motion.button>

          <nav className="flex h-full items-center gap-12" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const active = view === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative flex h-full items-center text-[14px] transition-colors ${active ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'
                    }`}
                >
                  {item.desktopLabel}
                  {active ? (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-pulse"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    />
                  ) : null}
                </button>
              )
            })}
          </nav>

          <div className="flex items-center gap-3">
            {view === 'auction' && activeAuctionRoomCode ? (
              <span className="rounded-full bg-sage px-3 py-[7px] font-sans text-[11px] font-bold tracking-[0.04em] text-muted">
                ROOM  {activeAuctionRoomCode}
              </span>
            ) : null}
          </div>
        </div>

        {/* Mobile Top Bar */}
        <div className="mx-auto flex h-[58px] max-w-[480px] items-center justify-between px-5 sm:max-w-[640px] lg:hidden">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={handleLogoClick}
            className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pulse focus-visible:ring-offset-2"
            aria-label="flash home"
          >
            <img
              src={flashSymbol}
              alt=""
              width={23}
              height={23}
              className={`h-[23px] w-[23px] object-contain transition-all duration-300 ${striking ? 'scale-110 drop-shadow-[0_0_10px_rgba(20,184,166,0.9)]' : ''
                }`}
            />
            {view === 'auction' ? (
              <span className="font-display text-[22px] font-bold leading-none text-ink">
                flash
              </span>
            ) : null}
          </motion.button>

          {view === 'auction' ? (
            <span className="rounded-full bg-sage-leader px-3 py-[6px] text-[10.5px] font-bold tracking-[0.04em] text-brand-strong">
              {activeAuctionRoomCode ? `ROOM ${activeAuctionRoomCode}` : 'IPL AUCTION'}
            </span>
          ) : null}
        </div>
      </header>
    </>
  )
}

export function BottomNav() {
  const view = useScoreStore((s) => s.view)
  const setView = useScoreStore((s) => s.setView)
  const football = useScoreStore((s) => s.football)
  const cricket = useScoreStore((s) => s.cricket)

  const hasLive =
    (football || []).some((m) => m.status === 'live') ||
    (cricket || []).some((m) => m.status === 'live')

  return (
    <nav
      aria-label="Bottom navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-5 pb-[max(14px,calc(var(--safe-bottom)+8px))] lg:hidden"
    >
      <div className="ios-glass-capsule pointer-events-auto grid w-full max-w-[370px] grid-cols-4 items-center gap-1 rounded-full p-1.5 sm:max-w-[392px]">
        {NAV_ITEMS.map((item) => {
          const active = view === item.id
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 500, damping: 32 }}
              onClick={() => setView(item.id)}
              aria-current={active ? 'page' : undefined}
              className="relative flex h-[48px] select-none flex-col items-center justify-center gap-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pulse focus-visible:ring-offset-2"
            >
              {active ? (
                <motion.span
                  layoutId="mobile-glass-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                  className="ios-glass-pill absolute inset-0 rounded-full"
                />
              ) : null}

              <span
                className={`relative z-[1] transition-colors ${active ? 'text-brand-strong' : 'text-ink/55'
                  }`}
              >
                {item.id === 'home' ? (
                  <HomeNavIcon active={active} />
                ) : item.id === 'scores' ? (
                  <span className="relative block">
                    <ScoresNavIcon active={active} />
                    {hasLive ? (
                      <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-live ring-2 ring-white/90" />
                    ) : null}
                  </span>
                ) : item.id === 'f1' ? (
                  <F1NavIcon active={active} />
                ) : (
                  <AuctionNavIcon active={active} />
                )}
              </span>

              <span
                className={`relative z-[1] text-[10.5px] leading-none tracking-[-0.01em] transition-colors ${active ? 'font-bold text-ink' : 'font-semibold text-ink/60'
                  }`}
              >
                {item.mobileLabel}
              </span>
            </motion.button>
          )
        })}
      </div>
    </nav>
  )
}
