import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { AnimatePresence } from 'framer-motion'
import { Analytics } from '@vercel/analytics/react'
import SplashScreen from './components/SplashScreen'
import ErrorBoundary from './components/ErrorBoundary'
import { TopBar, BottomNav } from './components/AppShell'
import AuctionUpdateBanner from './components/AuctionUpdateBanner'
import HomeSection from './components/Home/HomeSection'
import LiveScoresSection from './components/LiveScores/LiveScoresSection'
import InstallPrompt from './components/LiveScores/InstallPrompt'
import { isNativeApp, syncNativeWidgets } from './lib/platform'
import { useScoreStore } from './store/useScoreStore'
import { useF1Store } from './store/useF1Store'

const F1Section = lazy(() => import('./components/F1/F1Section'))
const AuctionSection = lazy(() => import('./components/Auction/AuctionSection'))
const ScoreboardModal = lazy(() => import('./components/LiveScores/ScoreboardModal'))

function SectionFallback() {
  return (
    <div className="mx-auto w-full max-w-[480px] space-y-4 px-6 pb-28 pt-8 sm:max-w-[640px] lg:max-w-[860px]">
      <div className="h-9 w-44 animate-pulse rounded-[12px] bg-sage" />
      <div className="h-[190px] animate-pulse rounded-[20px] bg-sage" />
      <div className="h-16 animate-pulse rounded-[16px] bg-white" />
    </div>
  )
}

function routeIncomingDeepLink(rawUrl) {
  if (!rawUrl) return
  try {
    const parsed = new URL(rawUrl, 'https://flash1.cc.cd')
    const params = parsed.searchParams
    const qs = params.toString()
    window.history.replaceState(null, '', `/${qs ? `?${qs}` : ''}`)

    const view = params.get('view')
    const sport = params.get('sport')
    const matchId = params.get('match')

    if (view === 'auction' || params.has('room') || params.has('xi')) {
      useScoreStore.getState().setView('auction')
      window.dispatchEvent(new CustomEvent('flash:deeplink'))
      return
    }

    if (view === 'f1') {
      useScoreStore.getState().setView('f1')
      useF1Store.getState().fetchTelemetry(undefined, { force: true, silent: true })
      return
    }

    if (view === 'scores' || matchId || sport) {
      const cleanSport =
        sport === 'cricket' || sport === 'football' || sport === 'following' ? sport : undefined
      useScoreStore.getState().openScoresTab({ sport: cleanSport })
      if (matchId) {
        const tryOpenMatch = () => {
          const { football, cricket, openMatch } = useScoreStore.getState()
          const found = [...(football || []), ...(cricket || [])].find((m) => m.id === matchId)
          if (found) {
            openMatch(found)
            return true
          }
          return false
        }
        if (!tryOpenMatch()) {
          useScoreStore.getState().fetchBoth().then(() => {
            tryOpenMatch()
          })
        }
      }
      return
    }

    if (view === 'home') {
      useScoreStore.getState().setView('home')
    }
  } catch {
    // Ignore malformed intent URLs
  }
}

export default function App() {
  const view = useScoreStore((s) => s.view)
  const fetchBoth = useScoreStore((s) => s.fetchBoth)
  const fetchF1 = useF1Store((s) => s.fetchF1)
  const fetchSchedule = useF1Store((s) => s.fetchSchedule)
  const selectedMatch = useScoreStore((s) => s.selected)
  // Native Android already shows Android 12+'s OS splash screen; skip double-splash delay
  const [splash, setSplash] = useState(() => !isNativeApp())

  const hideSplash = useCallback(() => setSplash(false), [])

  useEffect(() => {
    // Warm scores + F1 standings & schedule on startup
    fetchBoth()
    fetchF1()
    fetchSchedule()

    if (isNativeApp()) {
      const { favTeams, favLeagues } = useScoreStore.getState()
      syncNativeWidgets({ favTeams, favLeagues })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Native Android lifecycle: Deep links, Hardware Back stack, and Foreground Resume sync
  useEffect(() => {
    if (!isNativeApp()) return undefined

    let cancelled = false
    const handles = []

    // Expose global hook for MainActivity onNewIntent custom scheme navigation
    window.__flashHandleDeepLink = (url) => {
      if (!cancelled) routeIncomingDeepLink(url)
    }

    CapacitorApp.getLaunchUrl()
      .then((launch) => {
        if (!cancelled && launch?.url) routeIncomingDeepLink(launch.url)
      })
      .catch(() => {})

    CapacitorApp.addListener('appUrlOpen', (event) => {
      if (!cancelled && event?.url) routeIncomingDeepLink(event.url)
    }).then((h) => handles.push(h))

    CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (cancelled || !isActive) return
      useScoreStore.getState().fetchBoth()
      if (useScoreStore.getState().view === 'f1') {
        useF1Store.getState().fetchTelemetry(undefined, { force: true, silent: true })
      }
      if (useScoreStore.getState().view === 'auction') {
        import('./store/useAuctionStore')
          .then(({ useAuctionStore }) => {
            const st = useAuctionStore.getState()
            if (st.room?.code && st.displayName) {
              st.joinRoom({ code: st.room.code, displayName: st.displayName })
            }
          })
          .catch(() => {})
      }
    }).then((h) => handles.push(h))

    CapacitorApp.addListener('backButton', async () => {
      if (cancelled) return

      // 1) Close Match Centre modal if open
      if (useScoreStore.getState().selected) {
        useScoreStore.getState().closeMatch()
        return
      }

      // 2) Close any open modal dialog (ArticleModal, F1StandingDetailModal, AuctionSquadsSheet)
      if (typeof document !== 'undefined' && document.querySelector('[role="dialog"][aria-modal="true"]')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        return
      }

      // 3) Step backward inside Auction setup or Shared XI before returning Home
      const curView = useScoreStore.getState().view
      if (curView === 'auction') {
        try {
          if (new URLSearchParams(window.location.search).has('xi')) {
            window.dispatchEvent(new CustomEvent('flash:dismiss-xi'))
            return
          }
          const { useAuctionStore } = await import('./store/useAuctionStore')
          const aState = useAuctionStore.getState()
          if (aState.squadsSheetOpen) {
            aState.closeSquadsSheet()
            return
          }
          if (aState.step === 'ready') {
            aState.setStep('retain')
            return
          }
          if (aState.step === 'retain') {
            aState.setStep('team')
            return
          }
        } catch {
          // Fall through to home tab
        }
        useScoreStore.getState().setView('home')
        return
      }

      // 4) Non-home tabs return to Home
      if (curView !== 'home') {
        useScoreStore.getState().setView('home')
        return
      }

      // 5) On Home with no modals open -> exit Android app cleanly
      CapacitorApp.exitApp()
    }).then((h) => handles.push(h))

    return () => {
      cancelled = true
      delete window.__flashHandleDeepLink
      for (const h of handles) {
        try {
          h.remove()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  useEffect(() => {
    if (!splash) return undefined
    const t = setTimeout(hideSplash, 2200)
    return () => clearTimeout(t)
  }, [splash, hideSplash])

  useEffect(() => {
    if (!selectedMatch) return undefined

    const bodyOverflow = document.body.style.overflow
    const rootOverflow = document.documentElement.style.overflow
    const bodyOverscroll = document.body.style.overscrollBehavior
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overscrollBehavior = 'none'

    return () => {
      document.body.style.overflow = bodyOverflow
      document.documentElement.style.overflow = rootOverflow
      document.documentElement.style.overscrollBehavior = bodyOverscroll
    }
  }, [selectedMatch])

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-paper font-sans text-ink">
        <AnimatePresence>{splash && <SplashScreen onDone={hideSplash} />}</AnimatePresence>

        <TopBar />

        <AuctionUpdateBanner />

        <main>
          <ErrorBoundary key={view}>
            <Suspense fallback={<SectionFallback />}>
              {view === 'auction' ? (
                <AuctionSection />
              ) : view === 'f1' ? (
                <F1Section />
              ) : view === 'scores' ? (
                <LiveScoresSection />
              ) : (
                <HomeSection />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>

        <BottomNav />

        {/* Match Centre & PWA Install */}
        <ErrorBoundary>
          <Suspense fallback={null}>
            <ScoreboardModal />
          </Suspense>
        </ErrorBoundary>
        <InstallPrompt />
        <Analytics />
      </div>
    </ErrorBoundary>
  )
}
