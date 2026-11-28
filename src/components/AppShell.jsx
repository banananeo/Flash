import { motion } from 'framer-motion'
import { useScoreStore } from '../store/useScoreStore'
import flashSymbol from '../assets/icons/flash-symbol.svg'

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

const NAV_ITEMS = [
  { id: 'home', mobileLabel: 'Home', desktopLabel: 'Home' },
  { id: 'scores', mobileLabel: 'Scores', desktopLabel: 'Live Scores' },
  { id: 'f1', mobileLabel: 'Formula 1', desktopLabel: 'Formula 1' },
]

export function TopBar() {
  const view = useScoreStore((s) => s.view)
  const setView = useScoreStore((s) => s.setView)

  return (
    <header className="sticky top-0 z-30 border-b border-hairline/80 bg-paper/95 backdrop-blur-md">
      {/* Desktop Top Bar */}
      <div className="mx-auto hidden h-[68px] max-w-[1120px] items-center justify-between px-10 lg:flex">
        <button
          type="button"
          onClick={() => setView('home')}
          className="flex items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pulse focus-visible:ring-offset-2"
          aria-label="flash home"
        >
          <img
            src={flashSymbol}
            alt=""
            width={22}
            height={22}
            className="h-[22px] w-[22px] object-contain"
          />
        </button>

        <nav className="flex h-full items-center gap-12" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative flex h-full items-center text-[14px] transition-colors ${
                  active ? 'font-bold text-ink' : 'font-medium text-muted hover:text-ink'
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

        <div className="flex items-center gap-3" />
      </div>

      {/* Mobile Top Bar */}
      <div className="mx-auto flex h-[58px] max-w-[480px] items-center justify-between px-6 sm:max-w-[640px] lg:hidden">
        <button
          type="button"
          onClick={() => setView('home')}
          className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pulse focus-visible:ring-offset-2"
          aria-label="flash home"
        >
          <img
            src={flashSymbol}
            alt=""
            width={23}
            height={23}
            className="h-[23px] w-[23px] object-contain"
          />
          <span className="font-display text-[16px] font-bold tracking-[-0.03em] text-ink">
            flash
          </span>
        </button>
      </div>
    </header>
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
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-5 pb-[max(14px,calc(env(safe-area-inset-bottom)+8px))] lg:hidden"
    >
      <div className="ios-glass-capsule pointer-events-auto grid w-full max-w-[336px] grid-cols-3 items-center gap-1 rounded-full p-1.5 sm:max-w-[364px]">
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
                className={`relative z-[1] transition-colors ${
                  active ? 'text-brand-strong' : 'text-ink/55'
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
                ) : (
                  <F1NavIcon active={active} />
                )}
              </span>

              <span
                className={`relative z-[1] text-[10.5px] leading-none tracking-[-0.01em] transition-colors ${
                  active ? 'font-bold text-ink' : 'font-semibold text-ink/60'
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
