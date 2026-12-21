import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuctionStore } from '../../store/useAuctionStore'
import { useScoreStore } from '../../store/useScoreStore'
import { decodePlayingXiPayload } from '../../lib/playingXiShare'
import AuctionWelcome from './AuctionWelcome'
import AuctionJoiningSplash from './AuctionJoiningSplash'
import AuctionChooseTeam from './AuctionChooseTeam'
import AuctionRetainPlayers from './AuctionRetainPlayers'
import AuctionReadyLobby from './AuctionReadyLobby'
import AuctionLiveRoom from './AuctionLiveRoom'
import AuctionSquadsSheet from './AuctionSquadsSheet'
import AuctionCompletedSummary, { SharedPlayingXIView } from './AuctionCompletedSummary'

function readUrlRoomCode() {
  try {
    const code = new URLSearchParams(window.location.search).get('room')
    if (code && /^[A-Za-z0-9]{6}$/.test(code.trim())) {
      return code.trim().toUpperCase()
    }
  } catch {
    /* ignore */
  }
  return ''
}

function readSharedPlayingXI() {
  try {
    const token = new URLSearchParams(window.location.search).get('xi')
    if (token) return decodePlayingXiPayload(token)
  } catch {
    /* ignore */
  }
  return null
}

function clearSharedXiParam() {
  try {
    const url = new URL(window.location.href)
    url.searchParams.delete('xi')
    window.history.replaceState({}, '', url.toString())
  } catch {
    /* ignore */
  }
}

export default function AuctionSection() {
  const step = useAuctionStore((s) => s.step)
  const room = useAuctionStore((s) => s.room)
  const joinRoom = useAuctionStore((s) => s.joinRoom)
  const displayName = useAuctionStore((s) => s.displayName)
  const setActiveAuctionRoomCode = useScoreStore((s) => s.setActiveAuctionRoomCode)

  const [initialUrlCode, setInitialUrlCode] = useState(readUrlRoomCode)
  const [sharedXI, setSharedXI] = useState(readSharedPlayingXI)
  const attemptedAutoJoinRef = useRef(false)

  // Listen for native Android deep links (`appUrlOpen`) and Back-button XI dismiss events
  useEffect(() => {
    const onDeepLink = () => {
      const nextXi = readSharedPlayingXI()
      if (nextXi) {
        setSharedXI(nextXi)
        return
      }
      const nextCode = readUrlRoomCode()
      if (nextCode) {
        attemptedAutoJoinRef.current = false
        setInitialUrlCode(nextCode)
      }
    }
    const onDismissXi = () => {
      clearSharedXiParam()
      setSharedXI(null)
    }
    window.addEventListener('flash:deeplink', onDeepLink)
    window.addEventListener('flash:dismiss-xi', onDismissXi)
    return () => {
      window.removeEventListener('flash:deeplink', onDeepLink)
      window.removeEventListener('flash:dismiss-xi', onDismissXi)
    }
  }, [])

  // Reset scroll to top on every phase transition (e.g., scrolling 25 players in Retain -> Ready Lobby)
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch {
      window.scrollTo(0, 0)
    }
  }, [step, sharedXI])

  // Keep TopBar's contextual ROOM pill synced without importing Auction store into AppShell
  useEffect(() => {
    setActiveAuctionRoomCode(room?.code || '')
    return () => setActiveAuctionRoomCode('')
  }, [room?.code, setActiveAuctionRoomCode])

  // Auto-rejoin if opened via invite link (?view=auction&room=FLA7K2) and user already saved a name
  useEffect(() => {
    if (attemptedAutoJoinRef.current || sharedXI) return
    if (initialUrlCode && !room && displayName.trim().length >= 2) {
      attemptedAutoJoinRef.current = true
      joinRoom({ code: initialUrlCode, displayName })
    }
  }, [initialUrlCode, room, displayName, joinRoom, sharedXI])

  const handleDismissSharedXI = () => {
    clearSharedXiParam()
    setSharedXI(null)
  }

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 pb-28 pt-4 sm:px-6 lg:px-16 lg:pb-12 lg:pt-8">
      {sharedXI ? (
        <SharedPlayingXIView sharedXI={sharedXI} onDismiss={handleDismissSharedXI} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {step === 'joining' ? (
              <AuctionJoiningSplash />
            ) : step === 'team' ? (
              <AuctionChooseTeam />
            ) : step === 'retain' ? (
              <AuctionRetainPlayers />
            ) : step === 'ready' ? (
              <AuctionReadyLobby />
            ) : step === 'live' ? (
              <AuctionLiveRoom />
            ) : step === 'completed' ? (
              <AuctionCompletedSummary />
            ) : (
              <AuctionWelcome initialRoomCode={initialUrlCode} />
            )}
          </motion.div>
        </AnimatePresence>
      )}

      <AuctionSquadsSheet />
    </section>
  )
}
