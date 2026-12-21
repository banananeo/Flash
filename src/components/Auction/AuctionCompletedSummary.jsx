import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Link2,
  Share2,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { AUCTION_RULES, getFranchise, IPL_AUCTION_FRANCHISES } from '../../data/iplAuctionData'
import { formatPriceLakh, formatPurseLakh, getSeatRtmRemaining } from '../../lib/auctionEngine'
import {
  autoPickBalancedXI,
  buildPlayingXiShareUrl,
  formatPlayingXiText,
  PLAYING_XI_RULES,
  renderPlayingXiPosterBlob,
} from '../../lib/playingXiShare'
import { isNativeApp, publicShareUrl, shareNativePngBlob } from '../../lib/platform'
import { useAuctionStore } from '../../store/useAuctionStore'
import MobileActionDock from './MobileActionDock'
import PlayerPortrait from './PlayerPortrait'

const ROLE_FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'BAT', label: 'BAT' },
  { id: 'WK', label: 'WK' },
  { id: 'AR', label: 'AR' },
  { id: 'BOWL', label: 'BOWL' },
]

const ROLE_BADGE_STYLES = {
  BAT: 'bg-indigo-50 text-indigo-700',
  WK: 'bg-amber-50 text-amber-800',
  AR: 'bg-emerald-50 text-emerald-800',
  BOWL: 'bg-rose-50 text-rose-700',
}

function getCompletionBadge(reason) {
  if (reason === 'human_squads_filled') return 'All squads filled'
  if (reason === 'host_ended') return 'Ended by host'
  if (reason === 'pool_exhausted') return 'Pool complete'
  return 'Auction complete'
}

async function shareOrDownloadPoster({
  franchise,
  managerName,
  roomName,
  roomCode,
  players,
  captainId,
  viceCaptainId,
  impactPlayer,
  shareUrl,
}) {
  const blob = await renderPlayingXiPosterBlob({
    franchise,
    managerName,
    roomName,
    roomCode,
    players,
    captainId,
    viceCaptainId,
    impactPlayer,
  })
  const filename = `${(franchise?.code || 'ipl').toLowerCase()}-playing-xi.png`
  const safeShareUrl = shareUrl ? publicShareUrl(shareUrl) : publicShareUrl()
  const shareTitle = `${franchise?.name || 'IPL'} — Playing XI`
  const shareText = `${managerName}'s Playing XI from ${roomName || 'Flash IPL Auction'}${safeShareUrl ? `\n${safeShareUrl}` : ''}`

  if (isNativeApp()) {
    try {
      const ok = await shareNativePngBlob({
        blob,
        fileName: filename,
        title: shareTitle,
        text: shareText,
      })
      if (ok) return 'shared'
    } catch (err) {
      if (/cancel/i.test(String(err?.message || ''))) return 'cancelled'
    }
  }

  const file = new File([blob], filename, { type: 'image/png' })

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: shareTitle,
        text: `${managerName}'s Playing XI from ${roomName || 'Flash IPL Auction'}`,
        url: safeShareUrl,
        files: [file],
      })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'
      // Fall through to direct download
    }
  }

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
  return 'downloaded'
}

async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
      return true
    } catch {
      return false
    }
  }
}

function PlayingXILineupCard({
  franchise,
  managerName,
  roomName,
  roomCode,
  players,
  captainId,
  viceCaptainId,
  impactPlayer,
  editable = false,
  onMove,
  onRemove,
  onSetCaptain,
  onSetViceCaptain,
}) {
  const overseasCount = players.filter((p) => p.overseas).length
  const totalSpend = players.reduce((sum, p) => sum + (Number(p.priceLakh) || 0), 0)
  const roleCounts = useMemo(() => {
    const counts = { BAT: 0, WK: 0, AR: 0, BOWL: 0 }
    for (const p of players) {
      if (counts[p.roleCode] != null) counts[p.roleCode] += 1
    }
    return counts
  }, [players])

  return (
    <div className="overflow-hidden rounded-[24px] border border-ink bg-ink text-white">
      {/* Accent bar */}
      <div className="h-[5px] w-full" style={{ backgroundColor: franchise?.color || '#10B981' }} />

      <div className="flex flex-col gap-4 p-5 lg:p-6">
        {/* Card Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {franchise?.logo ? (
              <div className="grid size-[44px] shrink-0 place-items-center rounded-[12px] bg-white/10 p-1.5">
                <img src={franchise.logo} alt="" className="size-full object-contain" />
              </div>
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.06em] text-sage-leader">
                PLAYING XI {roomCode ? `· ${roomCode}` : ''}
              </p>
              <h3 className="truncate font-display text-[20px] font-bold leading-[1.2] text-white">
                {franchise?.name || 'IPL Franchise'}
              </h3>
              <p className="truncate text-[11px] font-medium text-sage">
                {managerName}
                {roomName ? ` · ${roomName}` : ''}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="font-display text-[22px] font-bold tabular-nums text-sage-leader">
              {players.length} / {PLAYING_XI_RULES.SIZE}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-[0.04em] text-sage">
              OS {overseasCount}/{PLAYING_XI_RULES.MAX_OVERSEAS}
            </p>
          </div>
        </div>

        {/* Role Balance Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-white/[0.06] px-3.5 py-2 text-[11px] font-semibold text-sage">
          <div className="flex items-center gap-3 tabular-nums">
            <span>BAT {roleCounts.BAT}</span>
            <span>WK {roleCounts.WK}</span>
            <span>AR {roleCounts.AR}</span>
            <span>BOWL {roleCounts.BOWL}</span>
          </div>
          <span className="font-display font-bold tabular-nums text-white">
            {formatPriceLakh(totalSpend)}
          </span>
        </div>

        {/* XI Player Rows */}
        {players.length > 0 ? (
          <div className="divide-y divide-white/10 rounded-[16px] bg-white/[0.04]">
            {players.map((p, idx) => {
              const isCap = Boolean(p.id && p.id === captainId)
              const isVc = Boolean(p.id && p.id === viceCaptainId)
              return (
                <div
                  key={`${p.id}-${idx}`}
                  className="flex items-center gap-2 px-3 py-2.5 sm:gap-2.5"
                >
                  <span className="w-5 shrink-0 font-display text-[11px] font-bold tabular-nums text-sage">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <span className="w-[40px] shrink-0 rounded-md bg-white/10 py-0.5 text-center text-[9.5px] font-bold text-sage-leader">
                    {p.roleCode}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[12.5px] font-bold text-white">{p.name}</p>
                      {!editable && isCap ? (
                        <span className="shrink-0 rounded bg-sage-leader px-1.5 py-[1px] text-[9px] font-extrabold text-ink">
                          C
                        </span>
                      ) : null}
                      {!editable && isVc ? (
                        <span className="shrink-0 rounded bg-emerald-500/25 px-1.5 py-[1px] text-[9px] font-extrabold text-sage-leader">
                          VC
                        </span>
                      ) : null}
                      {p.overseas ? (
                        <span className="shrink-0 rounded bg-white/12 px-1 py-[1px] text-[8.5px] font-bold uppercase text-sage">
                          OS
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {editable ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSetCaptain?.(p.id)}
                        title="Set Captain"
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold transition-colors ${
                          isCap
                            ? 'bg-sage-leader text-ink'
                            : 'bg-white/10 text-sage hover:bg-white/20 hover:text-white'
                        }`}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetViceCaptain?.(p.id)}
                        title="Set Vice-Captain"
                        className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold transition-colors ${
                          isVc
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white/10 text-sage hover:bg-white/20 hover:text-white'
                        }`}
                      >
                        VC
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMove?.(idx, -1)}
                        aria-label={`Move ${p.name} up`}
                        className="grid size-6 place-items-center rounded bg-white/8 text-sage transition-colors hover:bg-white/18 hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === players.length - 1}
                        onClick={() => onMove?.(idx, 1)}
                        aria-label={`Move ${p.name} down`}
                        className="grid size-6 place-items-center rounded bg-white/8 text-sage transition-colors hover:bg-white/18 hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove?.(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="grid size-6 place-items-center rounded bg-white/8 text-sage transition-colors hover:bg-rose-500/30 hover:text-rose-200"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <span className="shrink-0 font-display text-[12px] font-bold tabular-nums text-sage-leader">
                      {formatPriceLakh(p.priceLakh)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-[16px] border border-dashed border-white/15 px-4 py-8 text-center text-[12.5px] font-medium text-sage">
            Select 11 players or tap Auto-pick.
          </div>
        )}

        {/* Impact Player Chip */}
        {impactPlayer ? (
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-sage-leader px-3.5 py-2.5 text-ink">
            <div className="min-w-0">
              <p className="text-[9.5px] font-extrabold uppercase tracking-[0.06em] text-brand-strong">
                IMPACT PLAYER
              </p>
              <p className="truncate text-[13px] font-bold">
                {impactPlayer.name}
                {impactPlayer.overseas ? ' (OS)' : ''} · {impactPlayer.roleCode}
              </p>
            </div>
            <span className="shrink-0 font-display text-[13px] font-bold tabular-nums">
              {formatPriceLakh(impactPlayer.priceLakh)}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function PlayingXIBuilder({ room, myFranchiseCode }) {
  const savePlayingXI = useAuctionStore((s) => s.savePlayingXI)
  const busy = useAuctionStore((s) => s.busy)
  const error = useAuctionStore((s) => s.error)
  const clearError = useAuctionStore((s) => s.clearError)

  const franchise = getFranchise(myFranchiseCode)
  const seat = room?.state?.seats?.[myFranchiseCode]
  const rawSquad = seat?.squad
  const squad = useMemo(() => (Array.isArray(rawSquad) ? rawSquad : []), [rawSquad])
  const savedXI = seat?.playingXI

  const [roleFilter, setRoleFilter] = useState('ALL')
  const [xiState, setXiState] = useState(() => {
    const squadIds = new Set(squad.map((p) => p.id))
    if (Array.isArray(savedXI?.playerIds) && savedXI.playerIds.length > 0) {
      const validIds = savedXI.playerIds.filter((id) => squadIds.has(id)).slice(0, 11)
      return {
        playerIds: validIds,
        captainId: validIds.includes(savedXI.captainId) ? savedXI.captainId : validIds[0] || null,
        viceCaptainId:
          validIds.includes(savedXI.viceCaptainId) && savedXI.viceCaptainId !== savedXI.captainId
            ? savedXI.viceCaptainId
            : validIds[1] || null,
        impactPlayerId:
          savedXI.impactPlayerId &&
          squadIds.has(savedXI.impactPlayerId) &&
          !validIds.includes(savedXI.impactPlayerId)
            ? savedXI.impactPlayerId
            : null,
      }
    }
    return autoPickBalancedXI(squad)
  })

  const [toast, setToast] = useState('')
  const [exporting, setExporting] = useState(false)
  const [mobilePanel, setMobilePanel] = useState('lineup') // 'lineup' | 'squad' on < lg

  const squadById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad])
  const selectedPlayers = useMemo(
    () => xiState.playerIds.map((id) => squadById.get(id)).filter(Boolean),
    [xiState.playerIds, squadById],
  )
  const selectedIdSet = useMemo(() => new Set(xiState.playerIds), [xiState.playerIds])
  const overseasInXI = selectedPlayers.filter((p) => p.overseas).length
  const impactPlayer = xiState.impactPlayerId ? squadById.get(xiState.impactPlayerId) || null : null
  const benchPlayers = useMemo(
    () => squad.filter((p) => !selectedIdSet.has(p.id)),
    [squad, selectedIdSet],
  )
  const filteredSquad = useMemo(
    () => squad.filter((p) => roleFilter === 'ALL' || p.roleCode === roleFilter),
    [squad, roleFilter],
  )

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur))
    }, 2600)
  }

  const togglePlayerInXI = (player) => {
    clearError()
    setXiState((prev) => {
      if (prev.playerIds.includes(player.id)) {
        const nextIds = prev.playerIds.filter((id) => id !== player.id)
        return {
          ...prev,
          playerIds: nextIds,
          captainId: prev.captainId === player.id ? nextIds[0] || null : prev.captainId,
          viceCaptainId:
            prev.viceCaptainId === player.id
              ? nextIds.find((id) => id !== prev.captainId) || null
              : prev.viceCaptainId,
        }
      }
      if (prev.playerIds.length >= PLAYING_XI_RULES.SIZE) return prev
      const curOs = prev.playerIds.filter((id) => squadById.get(id)?.overseas).length
      if (player.overseas && curOs >= PLAYING_XI_RULES.MAX_OVERSEAS) return prev
      const nextIds = [...prev.playerIds, player.id]
      return {
        ...prev,
        playerIds: nextIds,
        captainId: prev.captainId || nextIds[0] || null,
        viceCaptainId:
          prev.viceCaptainId || (nextIds.length > 1 && nextIds[1] !== prev.captainId ? nextIds[1] : null),
        impactPlayerId: prev.impactPlayerId === player.id ? null : prev.impactPlayerId,
      }
    })
  }

  const movePlayer = (index, delta) => {
    setXiState((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.playerIds.length) return prev
      const next = [...prev.playerIds]
      ;[next[index], next[target]] = [next[target], next[index]]
      return { ...prev, playerIds: next }
    })
  }

  const setCaptain = (id) => {
    setXiState((prev) => ({
      ...prev,
      captainId: id,
      viceCaptainId: prev.viceCaptainId === id ? null : prev.viceCaptainId,
    }))
  }

  const setViceCaptain = (id) => {
    setXiState((prev) => ({
      ...prev,
      viceCaptainId: id,
      captainId: prev.captainId === id ? null : prev.captainId,
    }))
  }

  const sharePayloadArgs = {
    franchiseCode: franchise.code,
    franchiseName: franchise.name,
    franchise,
    managerName: seat?.displayName || 'Manager',
    roomName: room?.name || 'Flash IPL Auction',
    roomCode: room?.code || '',
    players: selectedPlayers,
    captainId: xiState.captainId,
    viceCaptainId: xiState.viceCaptainId,
    impactPlayer,
  }

  const handleSaveToRoom = async () => {
    const ok = await savePlayingXI(xiState)
    if (ok) showToast('Saved ✓')
  }

  const handleCopyShareLink = async () => {
    if (!selectedPlayers.length) return
    const url = buildPlayingXiShareUrl(sharePayloadArgs)
    const ok = await copyTextToClipboard(url)
    showToast(ok ? 'Link copied ✓' : 'Could not copy link')
  }

  const handleCopyText = async () => {
    if (!selectedPlayers.length) return
    const shareUrl = buildPlayingXiShareUrl(sharePayloadArgs)
    const text = formatPlayingXiText({ ...sharePayloadArgs, shareUrl })
    const ok = await copyTextToClipboard(text)
    showToast(ok ? 'Text copied ✓' : 'Could not copy text')
  }

  const handleShareOrDownloadCard = async () => {
    if (!selectedPlayers.length || exporting) return
    setExporting(true)
    try {
      const shareUrl = buildPlayingXiShareUrl(sharePayloadArgs)
      const result = await shareOrDownloadPoster({ ...sharePayloadArgs, shareUrl })
      if (result === 'shared') showToast('Shared ✓')
      else if (result === 'downloaded') showToast('PNG saved ✓')
    } catch {
      showToast('Could not create image')
    } finally {
      setExporting(false)
    }
  }

  const maxReached = selectedPlayers.length >= PLAYING_XI_RULES.SIZE

  return (
    <div className="flex flex-col gap-5">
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

      {/* Mobile panel switcher so Save & Share Playing XI sits at top without scrolling past full squad */}
      <div className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-white p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePanel('lineup')}
          className={`rounded-full py-2 text-[12px] font-bold transition-colors ${
            mobilePanel === 'lineup' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Lineup & Share ({selectedPlayers.length}/11)
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('squad')}
          className={`rounded-full py-2 text-[12px] font-bold transition-colors ${
            mobilePanel === 'squad' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Pick Squad ({squad.length})
        </button>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left: Your Final Squad Picker */}
        <div
          className={`${
            mobilePanel === 'squad' ? 'flex pb-24 lg:pb-6' : 'hidden lg:flex'
          } flex-1 flex-col rounded-[24px] border border-hairline bg-white p-4 lg:p-6`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-brand-strong">
                YOUR SQUAD · {franchise.code}
              </p>
              <p className="mt-0.5 text-[12px] font-medium text-muted">
                Pick 11 players (max 4 overseas)
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setXiState(autoPickBalancedXI(squad))
                  showToast('Balanced Playing XI auto-picked')
                }}
                disabled={squad.length === 0}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-strong/25 bg-sage-leader px-3 py-1.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-sage-leader/80 disabled:opacity-45"
              >
                <Sparkles size={13} className="text-brand-strong" />
                Auto-pick XI
              </button>
              {selectedPlayers.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setXiState({
                      playerIds: [],
                      captainId: null,
                      viceCaptainId: null,
                      impactPlayerId: null,
                    })
                  }
                  className="rounded-full border border-hairline bg-white px-3 py-1.5 text-[11.5px] font-bold text-muted transition-colors hover:text-ink"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>

          {/* Role Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-3 no-scrollbar">
            {ROLE_FILTERS.map((rf) => {
              const active = roleFilter === rf.id
              const count =
                rf.id === 'ALL' ? squad.length : squad.filter((p) => p.roleCode === rf.id).length
              return (
                <button
                  key={rf.id}
                  type="button"
                  onClick={() => setRoleFilter(rf.id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-brand-strong bg-sage-leader text-ink'
                      : 'border-hairline bg-white text-muted hover:text-ink'
                  }`}
                >
                  {rf.label} ({count})
                </button>
              )
            })}
          </div>

          {filteredSquad.length > 0 ? (
            <div className="divide-y divide-hairline border-t border-hairline">
              {filteredSquad.map((player) => {
                const checked = selectedIdSet.has(player.id)
                const osBlocked = !checked && player.overseas && overseasInXI >= PLAYING_XI_RULES.MAX_OVERSEAS
                const cannotAdd = !checked && (maxReached || osBlocked)
                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={cannotAdd}
                    onClick={() => togglePlayerInXI(player)}
                    className={`flex w-full items-center gap-3 py-3 text-left transition-colors ${
                      cannotAdd
                        ? 'cursor-not-allowed opacity-45'
                        : 'hover:bg-paper/70 active:bg-sage/40'
                    }`}
                  >
                    <PlayerPortrait
                      player={player}
                      variant="row"
                      className="h-[48px] w-[44px] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13.5px] font-bold text-ink">{player.name}</p>
                        {player.retained ? (
                          <span className="shrink-0 rounded bg-sage-leader px-1.5 py-[1px] text-[9px] font-bold uppercase text-brand-strong">
                            Retained
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                        <span
                          className={`rounded px-1.5 py-[1px] text-[9.5px] font-bold ${
                            ROLE_BADGE_STYLES[player.roleCode] || 'bg-sage text-muted'
                          }`}
                        >
                          {player.roleCode}
                        </span>
                        <span>{player.overseas ? 'Overseas' : 'Indian'}</span>
                        {osBlocked ? (
                          <span className="font-semibold text-amber-700">· OS 4/4 full</span>
                        ) : null}
                      </div>
                    </div>

                    <span className="shrink-0 font-display text-[14px] font-bold tabular-nums text-ink">
                      {formatPriceLakh(player.priceLakh)}
                    </span>

                    <span
                      aria-hidden="true"
                      className={`grid size-[22px] shrink-0 place-items-center rounded-[7px] border text-[13px] font-bold transition-colors ${
                        checked
                          ? 'border-brand-strong bg-brand-strong text-white'
                          : 'border-hairline bg-white text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="border-t border-hairline py-8 text-center text-[12.5px] font-medium text-muted">
              No players in this role yet.
            </p>
          )}

          {/* Impact Player Selector */}
          {benchPlayers.length > 0 ? (
            <div className="mt-4 flex flex-col gap-1.5 rounded-[16px] border border-hairline bg-paper p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="auction-impact-player"
                className="text-[11px] font-bold uppercase tracking-[0.05em] text-brand-strong"
              >
                Impact Player (Bench)
              </label>
              <select
                id="auction-impact-player"
                name="impactPlayer"
                value={xiState.impactPlayerId || ''}
                onChange={(e) =>
                  setXiState((prev) => ({ ...prev, impactPlayerId: e.target.value || null }))
                }
                className="rounded-[10px] border border-hairline bg-white px-3 py-2 text-[12.5px] font-semibold text-ink focus:border-brand-strong focus:outline-none"
              >
                <option value="">None selected</option>
                {benchPlayers.map((bp) => (
                  <option key={bp.id} value={bp.id}>
                    {bp.name} · {bp.roleCode}
                    {bp.overseas ? ' (OS)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {/* Right: Sticky Live Playing XI Card + Share Controls */}
        <aside
          className={`${
            mobilePanel === 'lineup' ? 'flex' : 'hidden lg:flex'
          } w-full shrink-0 flex-col gap-4 lg:sticky lg:top-[84px] lg:w-[440px]`}
        >
          <PlayingXILineupCard
            franchise={franchise}
            managerName={seat?.displayName || 'Manager'}
            roomName={room?.name}
            roomCode={room?.code}
            players={selectedPlayers}
            captainId={xiState.captainId}
            viceCaptainId={xiState.viceCaptainId}
            impactPlayer={impactPlayer}
            editable
            onMove={movePlayer}
            onRemove={(id) => {
              const found = squadById.get(id)
              if (found) togglePlayerInXI(found)
            }}
            onSetCaptain={setCaptain}
            onSetViceCaptain={setViceCaptain}
          />

          {/* Save & Share Actions Card */}
          <div className="flex flex-col gap-3 rounded-[24px] border border-hairline bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-brand-strong">
                SHARE PLAYING XI
              </p>
              {toast ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-strong">
                  <Check size={12} /> {toast}
                </span>
              ) : null}
            </div>

            {selectedPlayers.length < PLAYING_XI_RULES.SIZE && squad.length >= PLAYING_XI_RULES.SIZE ? (
              <p className="text-[11.5px] font-medium text-muted">
                Pick {PLAYING_XI_RULES.SIZE - selectedPlayers.length} more to complete your XI.
              </p>
            ) : null}

            <button
              type="button"
              disabled={busy || selectedPlayers.length === 0}
              onClick={handleSaveToRoom}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-[13px] font-bold text-white transition-all hover:bg-ink/90 active:scale-[0.99] disabled:opacity-45"
            >
              {busy ? 'Saving…' : 'Save Playing XI'}
            </button>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={exporting || selectedPlayers.length === 0}
                onClick={handleShareOrDownloadCard}
                className="flex items-center justify-center gap-1.5 rounded-full bg-sage-leader px-3.5 py-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-sage-leader/80 disabled:opacity-45"
              >
                {(typeof navigator !== 'undefined' && typeof navigator.share === 'function') ||
                isNativeApp() ? (
                  <Share2 size={14} />
                ) : (
                  <Download size={14} />
                )}
                <span>{exporting ? 'Rendering…' : 'Share Card'}</span>
              </button>

              <button
                type="button"
                disabled={selectedPlayers.length === 0}
                onClick={handleCopyShareLink}
                className="flex items-center justify-center gap-1.5 rounded-full border border-hairline bg-paper px-3.5 py-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-sage disabled:opacity-45"
              >
                <Link2 size={14} />
                <span>Copy Link</span>
              </button>

              <button
                type="button"
                disabled={selectedPlayers.length === 0}
                onClick={handleCopyText}
                className="flex items-center justify-center gap-1.5 rounded-full border border-hairline bg-paper px-3.5 py-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-sage disabled:opacity-45"
              >
                <Copy size={14} />
                <span>Copy Text</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {mobilePanel === 'squad' ? (
        <MobileActionDock tone="mint">
          <div className="min-w-0">
            <p className="font-display text-[17px] font-bold leading-[1.15] tabular-nums text-ink">
              {selectedPlayers.length} / {PLAYING_XI_RULES.SIZE} in XI
            </p>
            <p className="text-[11px] font-semibold text-brand-strong">
              Overseas {overseasInXI}/{PLAYING_XI_RULES.MAX_OVERSEAS}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMobilePanel('lineup')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-[12.5px] font-bold text-white transition-all active:scale-[0.98]"
          >
            View & Share XI →
          </button>
        </MobileActionDock>
      ) : null}
    </div>
  )
}

function AuctionOverviewTab({ room, myFranchiseCode, onInspectTeam }) {
  const seats = room?.state?.seats || {}
  const rawSold = room?.state?.sold
  const sold = useMemo(() => (Array.isArray(rawSold) ? rawSold : []), [rawSold])

  const topBuys = useMemo(
    () => [...sold].sort((a, b) => (Number(b.priceLakh) || 0) - (Number(a.priceLakh) || 0)).slice(0, 5),
    [sold],
  )

  return (
    <div className="flex flex-col gap-6">
      {/* Top Buys Leaderboard */}
      <section className="rounded-[24px] border border-hairline bg-white p-5 lg:p-6">
        <div className="flex items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2">
            <Trophy size={16} className="text-brand-strong" />
            <h2 className="font-display text-[18px] font-bold text-ink">
              Top buys
            </h2>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-[0.04em] text-muted">
            Top {topBuys.length || 0}
          </span>
        </div>

        {topBuys.length > 0 ? (
          <div className="divide-y divide-hairline">
            {topBuys.map((entry, idx) => {
              const f = getFranchise(entry.franchise)
              return (
                <div
                  key={`${entry.playerId}-${idx}`}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-6 shrink-0 font-display text-[13px] font-bold tabular-nums text-muted">
                      #{idx + 1}
                    </span>
                    <img src={f.logo} alt="" className="size-[30px] shrink-0 object-contain" />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-bold text-ink">{entry.playerName}</p>
                      <p className="truncate text-[11px] font-medium text-muted">
                        {f.name} · Lot #{String(entry.lotNumber || 0).padStart(3, '0')}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-display text-[17px] font-bold tabular-nums text-ink">
                    {formatPriceLakh(entry.priceLakh)}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="py-4 text-[13px] font-medium text-muted">
            No players sold.
          </p>
        )}
      </section>

      {/* All 10 Franchises Summary Grid */}
      <section className="rounded-[24px] border border-hairline bg-white p-5 lg:p-6">
        <div className="flex items-center justify-between gap-2 pb-4">
          <h2 className="font-display text-[18px] font-bold text-ink">
            Teams
          </h2>
          <span className="text-[11px] font-medium text-muted">Tap a team to view</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {IPL_AUCTION_FRANCHISES.map((f) => {
            const s = seats[f.code]
            const squadLen = Array.isArray(s?.squad) ? s.squad.length : 0
            const purseLeft = s?.purseLakh ?? AUCTION_RULES.STARTING_PURSE_LAKH
            const spent = Math.max(0, AUCTION_RULES.STARTING_PURSE_LAKH - purseLeft)
            const hasXI = Array.isArray(s?.playingXI?.playerIds) && s.playingXI.playerIds.length > 0
            const isMine = f.code === myFranchiseCode

            return (
              <button
                key={f.code}
                type="button"
                onClick={() => onInspectTeam(f.code)}
                className={`flex items-center justify-between gap-3 rounded-[18px] border p-4 text-left transition-colors ${
                  isMine
                    ? 'border-brand-strong/30 bg-sage-leader hover:bg-sage-leader/85'
                    : 'border-hairline bg-paper hover:bg-sage/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img src={f.logo} alt="" className="size-[38px] shrink-0 object-contain" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate font-display text-[15px] font-bold text-ink">
                        {f.name}
                      </p>
                      {hasXI ? (
                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[9.5px] font-bold text-brand-strong">
                          XI ✓
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[11px] font-medium text-muted">
                      {s?.displayName || 'Unclaimed'}
                      {isMine ? ' · You' : ''} · {squadLen}/{AUCTION_RULES.MAX_SQUAD} · OS{' '}
                      {s?.overseasCount || 0}/8 · {getSeatRtmRemaining(s)} RTM left
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-ink">
                    {formatPurseLakh(purseLeft)}
                  </p>
                  <p className="text-[10px] font-medium text-muted">
                    Spent {formatPriceLakh(spent, { compact: true })}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function AllSquadsAndXIsTab({ room, myFranchiseCode, selectedTeam, setSelectedTeam }) {
  const seats = room?.state?.seats || {}
  const activeFranchise = getFranchise(selectedTeam || myFranchiseCode || 'MI')
  const seat = seats[activeFranchise.code] || {
    purseLakh: AUCTION_RULES.STARTING_PURSE_LAKH,
    squad: [],
    overseasCount: 0,
    displayName: 'Open seat',
  }
  const squad = useMemo(() => (Array.isArray(seat.squad) ? seat.squad : []), [seat.squad])
  const savedXI = seat?.playingXI
  const hasSavedXI = Array.isArray(savedXI?.playerIds) && savedXI.playerIds.length > 0
  const [subView, setSubView] = useState('squad')

  const xiPlayers = useMemo(() => {
    if (!hasSavedXI) return []
    const byId = new Map(squad.map((p) => [p.id, p]))
    return savedXI.playerIds.map((id) => byId.get(id)).filter(Boolean)
  }, [hasSavedXI, savedXI, squad])

  const impactPlayer = useMemo(() => {
    if (!savedXI?.impactPlayerId) return null
    return squad.find((p) => p.id === savedXI.impactPlayerId) || null
  }, [savedXI, squad])

  const effectiveView = hasSavedXI && subView === 'xi' ? 'xi' : 'squad'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {IPL_AUCTION_FRANCHISES.map((f) => {
          const s = seats[f.code]
          const active = f.code === activeFranchise.code
          return (
            <button
              key={f.code}
              type="button"
              onClick={() => setSelectedTeam(f.code)}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition-colors ${
                active
                  ? 'border-brand-strong bg-sage-leader text-ink'
                  : 'border-hairline bg-white text-muted hover:text-ink'
              }`}
            >
              <img src={f.logo} alt="" className="size-[18px] object-contain" />
              <span>{f.code}</span>
              <span className="font-display text-[10.5px] tabular-nums text-brand-strong">
                {s?.squad?.length || 0}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline bg-white p-4">
        <div className="flex min-w-0 items-center gap-3">
          <img src={activeFranchise.logo} alt="" className="size-[40px] shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-bold text-ink">
              {activeFranchise.name}
            </p>
            <p className="truncate text-[11.5px] font-medium text-muted">
              {seat.displayName || 'Unclaimed'}
              {activeFranchise.code === myFranchiseCode ? ' · You' : ''} · {squad.length}/25 · OS{' '}
              {seat.overseasCount || 0}/8 · {formatPurseLakh(seat.purseLakh)} left
            </p>
          </div>
        </div>

        {hasSavedXI ? (
          <div className="flex items-center gap-1 rounded-full bg-sage p-1">
            <button
              type="button"
              onClick={() => setSubView('xi')}
              className={`rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors ${
                effectiveView === 'xi' ? 'bg-white text-ink shadow-sm' : 'text-muted'
              }`}
            >
              Playing XI ({xiPlayers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('squad')}
              className={`rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors ${
                effectiveView === 'squad' ? 'bg-white text-ink shadow-sm' : 'text-muted'
              }`}
            >
              Full Squad ({squad.length})
            </button>
          </div>
        ) : null}
      </div>

      {effectiveView === 'xi' ? (
        <PlayingXILineupCard
          franchise={activeFranchise}
          managerName={seat.displayName || 'Manager'}
          roomName={room?.name}
          roomCode={room?.code}
          players={xiPlayers}
          captainId={savedXI.captainId}
          viceCaptainId={savedXI.viceCaptainId}
          impactPlayer={impactPlayer}
        />
      ) : squad.length > 0 ? (
        <div className="divide-y divide-hairline rounded-[20px] border border-hairline bg-white">
          {squad.map((p, idx) => (
            <div
              key={`${p.id}-${idx}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <PlayerPortrait
                  player={p}
                  variant="row"
                  className="size-[36px] shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[13.5px] font-bold text-ink">{p.name}</p>
                    {p.retained ? (
                      <span className="rounded bg-sage-leader px-1.5 py-0.5 text-[9px] font-bold uppercase text-brand-strong">
                        Retained
                      </span>
                    ) : null}
                    {p.viaRtm ? (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                        RTM
                      </span>
                    ) : null}
                    {p.overseas ? (
                      <span className="rounded bg-sage px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted">
                        OS
                      </span>
                    ) : null}
                  </div>
                  <p className="text-[11px] font-medium text-muted">
                    {p.roleCode} · {p.country}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-display text-[14px] font-bold tabular-nums text-ink">
                {formatPriceLakh(p.priceLakh)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-[20px] border border-hairline bg-white p-6 text-center text-[12.5px] font-medium text-muted">
          No players yet.
        </p>
      )}
    </div>
  )
}

export function SharedPlayingXIView({ sharedXI, onDismiss }) {
  const franchise = getFranchise(sharedXI?.franchiseCode)
  const [toast, setToast] = useState('')
  const [exporting, setExporting] = useState(false)

  const captainId =
    sharedXI.captainIndex >= 0 ? sharedXI.players[sharedXI.captainIndex]?.id || null : null
  const viceCaptainId =
    sharedXI.viceCaptainIndex >= 0 ? sharedXI.players[sharedXI.viceCaptainIndex]?.id || null : null

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2500)
  }

  const handleDownload = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const result = await shareOrDownloadPoster({
        franchise,
        managerName: sharedXI.managerName,
        roomName: sharedXI.roomName,
        roomCode: sharedXI.roomCode,
        players: sharedXI.players,
        captainId,
        viceCaptainId,
        impactPlayer: sharedXI.impactPlayer,
        shareUrl: publicShareUrl(),
      })
      if (result === 'shared') showToast('Shared ✓')
      else if (result === 'downloaded') showToast('PNG saved ✓')
    } catch {
      showToast('Could not export card')
    } finally {
      setExporting(false)
    }
  }

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(publicShareUrl())
    showToast(ok ? 'Link copied ✓' : 'Could not copy')
  }

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-brand-strong">
            PLAYING XI
          </p>
          <h1 className="mt-1 font-display text-[30px] font-bold leading-[1.15] text-ink sm:text-[38px]">
            {sharedXI.managerName}’s {franchise.code} XI
          </h1>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-full bg-ink px-4 py-2.5 text-[12.5px] font-bold text-white transition-opacity hover:opacity-90"
        >
          Start an auction →
        </button>
      </div>

      <PlayingXILineupCard
        franchise={franchise}
        managerName={sharedXI.managerName}
        roomName={sharedXI.roomName}
        roomCode={sharedXI.roomCode}
        players={sharedXI.players}
        captainId={captainId}
        viceCaptainId={viceCaptainId}
        impactPlayer={sharedXI.impactPlayer}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-full bg-sage-leader px-4 py-2 text-[12.5px] font-bold text-ink transition-colors hover:bg-sage-leader/80"
          >
            <Download size={14} />
            <span>{exporting ? 'Rendering…' : 'Save PNG Card'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-paper px-4 py-2 text-[12.5px] font-bold text-ink transition-colors hover:bg-sage"
          >
            <Link2 size={14} />
            <span>Copy Link</span>
          </button>
        </div>

        {toast ? (
          <span className="inline-flex items-center gap-1 text-[12px] font-bold text-brand-strong">
            <Check size={13} /> {toast}
          </span>
        ) : null}
      </div>
    </div>
  )
}

export default function AuctionCompletedSummary() {
  const room = useAuctionStore((s) => s.room)
  const identity = useAuctionStore((s) => s.identity)
  const leaveRoom = useAuctionStore((s) => s.leaveRoom)
  const finishAndDeleteRoom = useAuctionStore((s) => s.finishAndDeleteRoom)

  const isHost = room?.state?.hostManagerId === identity.managerId
  const myFranchiseCode = room?.state?.managers?.[identity.managerId]?.franchise || null
  const myFranchise = myFranchiseCode ? getFranchise(myFranchiseCode) : null
  const mySeat = myFranchiseCode ? room?.state?.seats?.[myFranchiseCode] : null

  const [activeTab, setActiveTab] = useState(() => (mySeat?.squad?.length ? 'xi' : 'summary'))
  const [selectedSquadTeam, setSelectedSquadTeam] = useState(myFranchiseCode || 'MI')

  const rawSold = room?.state?.sold
  const rawUnsold = room?.state?.unsold
  const sold = useMemo(() => (Array.isArray(rawSold) ? rawSold : []), [rawSold])
  const unsold = useMemo(() => (Array.isArray(rawUnsold) ? rawUnsold : []), [rawUnsold])
  const topBuy = useMemo(
    () =>
      sold.reduce(
        (best, cur) => (!best || (Number(cur.priceLakh) || 0) > (Number(best.priceLakh) || 0) ? cur : best),
        null,
      ),
    [sold],
  )
  const totalAuctionSpendLakh = useMemo(
    () => sold.reduce((sum, s) => sum + (Number(s.priceLakh) || 0), 0),
    [sold],
  )

  return (
    <div className="mx-auto flex w-full max-w-[1312px] flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-brand-strong">
              AUCTION COMPLETE · {room?.code}
            </span>
            <span className="rounded-full bg-sage-leader px-2.5 py-0.5 text-[10.5px] font-bold text-brand-strong">
              {getCompletionBadge(room?.state?.completedReason)}
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-[30px] font-bold leading-[1.15] text-ink lg:text-[42px]">
            {room?.name || 'Auction room'}
          </h1>
        </div>

        <button
          type="button"
          onClick={isHost ? finishAndDeleteRoom : leaveRoom}
          className="rounded-full bg-ink px-5 py-3 text-[13px] font-bold text-white transition-opacity hover:opacity-90"
        >
          {isHost ? 'Close room' : 'Exit room'}
        </button>
      </div>

      {/* 4-Card Auction Highlights Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="rounded-[20px] border border-hairline bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">TOP BUY</p>
          {topBuy ? (
            <>
              <p className="mt-1 truncate font-display text-[17px] font-bold text-ink">
                {topBuy.playerName}
              </p>
              <p className="mt-0.5 text-[12px] font-bold text-brand-strong">
                {topBuy.franchise} · {formatPriceLakh(topBuy.priceLakh)}
              </p>
            </>
          ) : (
            <p className="mt-1 font-display text-[16px] font-bold text-muted">—</p>
          )}
        </div>

        <div className="rounded-[20px] border border-hairline bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
            AUCTION SPEND
          </p>
          <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-ink">
            {formatPriceLakh(totalAuctionSpendLakh)}
          </p>
          <p className="mt-0.5 text-[11.5px] font-medium text-muted">Total spent</p>
        </div>

        <div className="rounded-[20px] border border-hairline bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">
            LOTS RESOLVED
          </p>
          <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-ink">
            {sold.length} sold
          </p>
          <p className="mt-0.5 text-[11.5px] font-medium text-muted">{unsold.length} unsold</p>
        </div>

        <div className="rounded-[20px] border border-brand-strong/20 bg-sage-leader p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-brand-strong">
            YOUR SQUAD {myFranchise ? `· ${myFranchise.code}` : ''}
          </p>
          <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-ink">
            {mySeat?.squad?.length || 0} / {AUCTION_RULES.MAX_SQUAD}
          </p>
          <p className="mt-0.5 text-[11.5px] font-semibold text-brand-strong">
            {formatPurseLakh(mySeat?.purseLakh ?? AUCTION_RULES.STARTING_PURSE_LAKH)} left
          </p>
        </div>
      </div>

      {/* 3-Tab Switcher */}
      <div className="flex w-fit items-center gap-1 rounded-full border border-hairline bg-white p-1">
        {myFranchiseCode ? (
          <button
            type="button"
            onClick={() => setActiveTab('xi')}
            className={`rounded-full px-4 py-2 text-[12.5px] font-bold transition-colors ${
              activeTab === 'xi' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
            }`}
          >
            My Playing XI
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setActiveTab('summary')}
          className={`rounded-full px-4 py-2 text-[12.5px] font-bold transition-colors ${
            activeTab === 'summary' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Auction Summary
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('squads')}
          className={`rounded-full px-4 py-2 text-[12.5px] font-bold transition-colors ${
            activeTab === 'squads' ? 'bg-ink text-white' : 'text-muted hover:text-ink'
          }`}
        >
          All Squads (10)
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'xi' && myFranchiseCode ? (
        <PlayingXIBuilder room={room} myFranchiseCode={myFranchiseCode} />
      ) : activeTab === 'summary' ? (
        <AuctionOverviewTab
          room={room}
          myFranchiseCode={myFranchiseCode}
          onInspectTeam={(code) => {
            setSelectedSquadTeam(code)
            setActiveTab('squads')
          }}
        />
      ) : (
        <AllSquadsAndXIsTab
          room={room}
          myFranchiseCode={myFranchiseCode}
          selectedTeam={selectedSquadTeam}
          setSelectedTeam={setSelectedSquadTeam}
        />
      )}
    </div>
  )
}
