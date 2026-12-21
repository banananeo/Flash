import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Pin, RefreshCw } from 'lucide-react'
import { useScoreStore } from '../../store/useScoreStore'
import { FootballBoard, CricketBoard } from './Boards'
import { fetchCricketDetail } from '../../lib/cricket'
import { fetchFootballDetail } from '../../lib/football'
import {
  getNativeLiveActivityState,
  isNativeAndroid,
  publicShareUrl,
  shareNativeOrWeb,
  startNativeLiveActivity,
  stopNativeLiveActivity,
} from '../../lib/platform'
import { fetchMatchPreview } from '../../lib/preview'
import backIcon from '../../assets/icons/back.svg'
import shareIcon from '../../assets/icons/share.svg'

// 06 · Match centre — full-bleed editorial match sheet for Football & Cricket.
export default function ScoreboardModal() {
  const selected = useScoreStore((s) => s.selected)
  const closeMatch = useScoreStore((s) => s.closeMatch)
  const refreshMatch = useScoreStore((s) => s.refreshMatch)
  const isRefreshing = useScoreStore((s) => Boolean(s.refreshingMatches?.[selected?.id]))
  const refreshTick = useScoreStore((s) => s.refreshTick)
  const [reqState, setReqState] = useState({ key: null, data: null, done: false })
  const [previewState, setPreviewState] = useState({ key: null, data: null, done: false, error: '' })
  const [copied, setCopied] = useState(false)
  const [pinnedMatchId, setPinnedMatchId] = useState(null)
  const [pinBusy, setPinBusy] = useState(false)
  const nativeAndroid = isNativeAndroid()
  const livePinned = Boolean(nativeAndroid && selected?.id && pinnedMatchId === selected.id)
  const panelRef = useRef(null)
  const lastFocus = useRef(null)
  const copyTimerRef = useRef(null)
  const lastTickRef = useRef(refreshTick)

  useEffect(() => () => clearTimeout(copyTimerRef.current), [])

  useEffect(() => {
    if (!selected) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') closeMatch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, closeMatch])

  const selectedId = selected?.id || null
  useEffect(() => {
    if (!selectedId) return undefined
    lastFocus.current = document.activeElement
    panelRef.current?.focus({ preventScroll: true })
    return () => {
      if (lastFocus.current?.focus) {
        try {
          lastFocus.current.focus({ preventScroll: true })
        } catch { /* ignore */ }
      }
    }
  }, [selectedId])

  const reqKey = selected?.rawId
    ? `${selected.sport}:${selected.rawId}:${selected.seriesId || selected.leagueSlug || ''}`
    : null
  const previewKey =
    selected?.status === 'scheduled' && reqKey
      ? `${reqKey}:${selected.time || selected.dateISO || ''}`
      : null

  // Fetch rich Match Centre detail for BOTH Football & Cricket
  useEffect(() => {
    if (!reqKey || !selected?.rawId) return undefined
    let alive = true
    const force = refreshTick !== lastTickRef.current
    lastTickRef.current = refreshTick
    const req =
      selected.sport === 'cricket'
        ? fetchCricketDetail(selected.rawId, selected.seriesId, { force })
        : fetchFootballDetail(selected.rawId, selected.leagueSlug, { force })

    req
      .then((d) => {
        if (alive) setReqState({ key: reqKey, data: d, done: true })
      })
      .catch(() => {
        if (alive) setReqState({ key: reqKey, data: null, done: true })
      })
    return () => {
      alive = false
    }
  }, [reqKey, selected?.sport, selected?.rawId, selected?.seriesId, selected?.leagueSlug, refreshTick])

  // Fetch pre-match context only when previewKey changes (never synchronously calls setState)
  const previewSport = selected?.sport || ''
  const previewHomeId = selected?.teamA?.id || ''
  const previewAwayId = selected?.teamB?.id || ''
  const previewHomeName = selected?.teamA?.name || 'Home'
  const previewAwayName = selected?.teamB?.name || 'Away'
  const previewTime = selected?.time || ''
  const previewDateISO = selected?.dateISO || ''
  const previewLeagueSlug = selected?.leagueSlug || ''
  const previewSeriesId = selected?.seriesId || ''
  const previewFormat = selected?.format || ''

  useEffect(() => {
    if (!previewKey) return undefined
    let alive = true
    fetchMatchPreview({
      sport: previewSport,
      teamA: { id: previewHomeId, name: previewHomeName },
      teamB: { id: previewAwayId, name: previewAwayName },
      time: previewTime,
      dateISO: previewDateISO,
      leagueSlug: previewLeagueSlug,
      seriesId: previewSeriesId,
      format: previewFormat,
    })
      .then((data) => {
        if (alive) setPreviewState({ key: previewKey, data, done: true, error: '' })
      })
      .catch((error) => {
        if (alive) {
          setPreviewState({
            key: previewKey,
            data: null,
            done: true,
            error: error?.message || 'Match context unavailable right now.',
          })
        }
      })
    return () => {
      alive = false
    }
  }, [
    previewKey,
    previewSport,
    previewHomeId,
    previewAwayId,
    previewHomeName,
    previewAwayName,
    previewTime,
    previewDateISO,
    previewLeagueSlug,
    previewSeriesId,
    previewFormat,
  ])

  const matched = Boolean(reqKey) && reqState.key === reqKey
  const detail = selected?.detail || (matched ? reqState.data : null)
  const loading = !selected?.detail && Boolean(reqKey) && (!matched || !reqState.done)
  const previewMatched = Boolean(previewKey) && previewState.key === previewKey
  const preview = previewMatched ? previewState.data : null
  const previewLoading = Boolean(previewKey) && (!previewMatched || !previewState.done)
  const previewError = previewMatched ? previewState.error : ''

  // Restore from ?match= deep-link
  useEffect(() => {
    const tryRestore = () => {
      try {
        const params = new URLSearchParams(window.location.search)
        const mid = params.get('match')
        if (!mid || useScoreStore.getState().selected) return true
        const { football, cricket } = useScoreStore.getState()
        const found = [...(football || []), ...(cricket || [])].find((m) => m.id === mid)
        if (found) {
          useScoreStore.getState().openMatch(found)
          return true
        }
      } catch { /* ignore */ }
      return false
    }
    if (tryRestore()) return undefined
    const unsub = useScoreStore.subscribe((s, prev) => {
      if (s.football !== prev.football || s.cricket !== prev.cricket) {
        if (tryRestore()) unsub()
      }
    })
    return unsub
  }, [])

  useEffect(() => {
    if (!nativeAndroid || !selected?.id) return undefined
    let alive = true
    getNativeLiveActivityState().then((st) => {
      if (alive) setPinnedMatchId(st?.tracking ? st.id || null : null)
    })
    return () => {
      alive = false
    }
  }, [nativeAndroid, selected?.id])

  const handleTogglePinLive = async () => {
    if (!nativeAndroid || !selected || pinBusy) return
    setPinBusy(true)
    try {
      if (livePinned) {
        await stopNativeLiveActivity()
        setPinnedMatchId(null)
      } else {
        const teamAShort = selected.teamA?.short || selected.teamA?.name || 'Home'
        const teamBShort = selected.teamB?.short || selected.teamB?.name || 'Away'
        const scoreA = selected.teamA?.score ?? '–'
        const scoreB = selected.teamB?.score ?? '–'
        const res = await startNativeLiveActivity({
          kind: selected.sport === 'cricket' ? 'cricket' : 'football',
          id: selected.id,
          rawId: String(selected.rawId || selected.id).replace(/^(fb|cr)-/, ''),
          seriesId: String(selected.seriesId || ''),
          leagueSlug: String(selected.leagueSlug || ''),
          title: `${teamAShort} ${scoreA} · ${teamBShort} ${scoreB}`,
          subtitle: `${selected.leagueName || selected.league || 'Live Match'}${selected.minute ? ` · ${selected.minute}` : ''}`,
          shortText: `${teamAShort} ${scoreA}-${scoreB}`,
          deepLink: `flash://open?view=scores&sport=${encodeURIComponent(selected.sport || 'football')}&match=${encodeURIComponent(selected.id)}`,
        })
        setPinnedMatchId(res?.tracking ? selected.id : null)
      }
    } catch {
      // Permission denied or cancelled
    } finally {
      setPinBusy(false)
    }
  }

  const handleShare = async () => {
    if (!selected) return
    const title = `${selected.teamA?.name || ''} vs ${selected.teamB?.name || ''} — flash`
    const url = publicShareUrl()
    try {
      const res = await shareNativeOrWeb({ title, url })
      if (res === 'shared') return
      await navigator.clipboard.writeText(url)
      setCopied(true)
      clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800)
    } catch { /* ignore */ }
  }

  return (
    <AnimatePresence>
      {selected && (
        <motion.div
          key={selected.id}
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${selected.teamA?.name ?? 'Match'} vs ${selected.teamB?.name ?? ''} match centre`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-paper focus-visible:outline-none"
        >
          {/* Sticky Match Centre Header */}
          <div className="sticky top-0 z-10 border-b border-hairline/70 bg-paper/95 pt-[var(--safe-top)] backdrop-blur-sm">
            <div className="mx-auto flex h-[60px] max-w-[680px] items-center justify-between px-6">
              <button
                type="button"
                onClick={closeMatch}
                aria-label="Back to scores"
                className="-ml-2 grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-sage"
              >
                <img src={backIcon} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
              </button>

              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                {selected?.isIplArchive ? `IPL ${selected.season || ''} ARCHIVE` : 'MATCH CENTRE'}
              </span>

              <div className="flex items-center gap-1.5">
                {nativeAndroid && !selected?.isIplArchive && selected?.status !== 'finished' && (
                  <button
                    type="button"
                    onClick={handleTogglePinLive}
                    disabled={pinBusy}
                    title={livePinned ? 'Unpin live tracker from lock screen' : 'Pin live score to lock screen'}
                    className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition-colors disabled:opacity-60 ${
                      livePinned
                        ? 'bg-sage-leader text-brand-strong'
                        : 'border border-hairline bg-white text-ink hover:bg-sage'
                    }`}
                  >
                    <Pin size={12} className={livePinned ? 'fill-current' : ''} />
                    <span>{livePinned ? 'Pinned' : 'Pin Live'}</span>
                  </button>
                )}
                {!selected?.isIplArchive && (
                  <button
                    type="button"
                    onClick={() => refreshMatch(selected)}
                    disabled={isRefreshing}
                    title="Refresh live score"
                    aria-label="Refresh live score"
                    className="grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-sage disabled:opacity-60"
                  >
                    <RefreshCw size={17} className={isRefreshing ? 'animate-spin text-brand-strong' : 'text-ink'} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share match"
                  className="-mr-2 grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-sage"
                >
                  <img src={shareIcon} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
                </button>
              </div>
            </div>
          </div>

          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="mx-auto max-w-[680px] px-6 pb-[calc(5rem+var(--safe-bottom))] pt-6"
          >
            {copied && (
              <p className="mx-auto mb-3 w-fit rounded-full bg-pulse px-3 py-1 text-[11px] font-bold text-ink">
                Link copied
              </p>
            )}

            {selected.sport === 'football' ? (
              <FootballBoard
                key={`${selected.id}:${selected.status === 'scheduled' ? 'pre' : 'live'}`}
                match={selected}
                detail={detail}
                loading={loading}
                preview={preview}
                previewLoading={previewLoading}
                previewError={previewError}
              />
            ) : (
              <CricketBoard
                key={`${selected.id}:${selected.status === 'scheduled' ? 'pre' : 'live'}`}
                match={selected}
                detail={detail}
                loading={loading}
                preview={preview}
                previewLoading={previewLoading}
                previewError={previewError}
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
