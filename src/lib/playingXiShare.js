import { formatPriceLakh } from './auctionEngine'

const ROLE_ORDER = {
  BAT: 1,
  WK: 2,
  AR: 3,
  BOWL: 4,
}

export const PLAYING_XI_RULES = {
  SIZE: 11,
  MAX_OVERSEAS: 4,
}

/**
 * Picks a balanced Playing XI (up to 11 players, max 4 overseas) from a squad,
 * ordered realistically (Batters -> WK -> All-Rounders -> Bowlers).
 */
export function autoPickBalancedXI(squad = []) {
  if (!Array.isArray(squad) || squad.length === 0) {
    return { playerIds: [], captainId: null, viceCaptainId: null, impactPlayerId: null }
  }

  const byPriceDesc = (a, b) => (Number(b.priceLakh) || 0) - (Number(a.priceLakh) || 0)
  const buckets = {
    WK: squad.filter((p) => p.roleCode === 'WK').sort(byPriceDesc),
    BAT: squad.filter((p) => p.roleCode === 'BAT').sort(byPriceDesc),
    AR: squad.filter((p) => p.roleCode === 'AR').sort(byPriceDesc),
    BOWL: squad.filter((p) => p.roleCode === 'BOWL').sort(byPriceDesc),
  }

  const picked = []
  const pickedIds = new Set()
  let overseas = 0

  const tryAdd = (player) => {
    if (!player || pickedIds.has(player.id) || picked.length >= PLAYING_XI_RULES.SIZE) return false
    if (player.overseas && overseas >= PLAYING_XI_RULES.MAX_OVERSEAS) return false
    picked.push(player)
    pickedIds.add(player.id)
    if (player.overseas) overseas += 1
    return true
  }

  // Pass 1: Core IPL balance (1 WK, 3 BAT, 2 AR, 3 BOWL)
  const targets = [
    ['WK', 1],
    ['BAT', 3],
    ['AR', 2],
    ['BOWL', 3],
  ]
  for (const [role, target] of targets) {
    let added = 0
    for (const p of buckets[role]) {
      if (added >= target) break
      if (tryAdd(p)) added += 1
    }
  }

  // Pass 2: Fill remaining slots up to 11 by highest value
  const remainingByValue = [...squad].sort(byPriceDesc)
  for (const p of remainingByValue) {
    if (picked.length >= PLAYING_XI_RULES.SIZE) break
    tryAdd(p)
  }

  // Sort into a clean batting order (BAT -> WK -> AR -> BOWL, highest price first within role)
  picked.sort((a, b) => {
    const rDiff = (ROLE_ORDER[a.roleCode] || 5) - (ROLE_ORDER[b.roleCode] || 5)
    if (rDiff !== 0) return rDiff
    return byPriceDesc(a, b)
  })

  // Captain & VC default to top 2 highest-value picks in XI
  const valueOrder = [...picked].sort(byPriceDesc)
  const captainId = valueOrder[0]?.id || null
  const viceCaptainId = valueOrder[1]?.id || null

  // Impact sub: best remaining squad player (preferring Indian if XI already has 4 OS)
  const bench = remainingByValue.filter((p) => !pickedIds.has(p.id))
  const impactCandidate =
    bench.find((p) => !(overseas >= PLAYING_XI_RULES.MAX_OVERSEAS && p.overseas)) || bench[0] || null

  return {
    playerIds: picked.map((p) => p.id),
    captainId,
    viceCaptainId,
    impactPlayerId: impactCandidate?.id || null,
  }
}

function bytesToBase64Url(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function encodePlayingXiPayload({
  franchiseCode,
  managerName,
  roomName,
  roomCode,
  players,
  captainId,
  viceCaptainId,
  impactPlayer,
}) {
  const compact = {
    v: 1,
    t: String(franchiseCode || 'MI').toUpperCase(),
    m: String(managerName || 'Manager').slice(0, 28),
    r: String(roomName || 'IPL Auction').slice(0, 40),
    c: String(roomCode || '').toUpperCase().slice(0, 6),
    p: (players || []).slice(0, 11).map((p) => [
      String(p.name || '').slice(0, 36),
      String(p.roleCode || 'BAT'),
      p.overseas ? 1 : 0,
      Math.max(0, Math.round(Number(p.priceLakh) || 0)),
    ]),
    ci: (players || []).findIndex((p) => p.id && p.id === captainId),
    vi: (players || []).findIndex((p) => p.id && p.id === viceCaptainId),
    im: impactPlayer
      ? [
          String(impactPlayer.name || '').slice(0, 36),
          String(impactPlayer.roleCode || 'BAT'),
          impactPlayer.overseas ? 1 : 0,
          Math.max(0, Math.round(Number(impactPlayer.priceLakh) || 0)),
        ]
      : null,
  }
  const bytes = new TextEncoder().encode(JSON.stringify(compact))
  return bytesToBase64Url(bytes)
}

export function decodePlayingXiPayload(encoded) {
  if (!encoded || typeof encoded !== 'string') return null
  try {
    const bytes = base64UrlToBytes(encoded.trim())
    const data = JSON.parse(new TextDecoder().decode(bytes))
    if (!data || !Array.isArray(data.p) || data.p.length === 0) return null
    const players = data.p.slice(0, 11).map((row, idx) => ({
      id: `shared-${idx}`,
      name: String(row[0] || 'Player'),
      roleCode: String(row[1] || 'BAT'),
      overseas: Boolean(row[2]),
      priceLakh: Math.max(0, Number(row[3]) || 0),
    }))
    const impactPlayer = Array.isArray(data.im)
      ? {
          id: 'shared-impact',
          name: String(data.im[0] || 'Player'),
          roleCode: String(data.im[1] || 'BAT'),
          overseas: Boolean(data.im[2]),
          priceLakh: Math.max(0, Number(data.im[3]) || 0),
        }
      : null
    return {
      franchiseCode: String(data.t || 'MI').toUpperCase(),
      managerName: String(data.m || 'Manager'),
      roomName: String(data.r || 'IPL Auction'),
      roomCode: String(data.c || '').toUpperCase(),
      players,
      captainIndex: typeof data.ci === 'number' && data.ci >= 0 ? data.ci : -1,
      viceCaptainIndex: typeof data.vi === 'number' && data.vi >= 0 ? data.vi : -1,
      impactPlayer,
    }
  } catch {
    return null
  }
}

export function buildPlayingXiShareUrl(payloadArgs) {
  const token = encodePlayingXiPayload(payloadArgs)
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://flash-live.vercel.app'
  return `${origin}/?view=auction&xi=${token}`
}

export function formatPlayingXiText({
  franchiseName,
  franchiseCode,
  managerName,
  roomName,
  players,
  captainId,
  viceCaptainId,
  impactPlayer,
  shareUrl,
}) {
  const lines = [
    `${franchiseName} (${franchiseCode}) — Playing XI`,
    `Picked by ${managerName} · ${roomName || 'Flash IPL Auction'}`,
    '',
  ]
  ;(players || []).forEach((p, idx) => {
    const badges = []
    if (p.id && p.id === captainId) badges.push('C')
    if (p.id && p.id === viceCaptainId) badges.push('VC')
    if (p.roleCode === 'WK') badges.push('WK')
    if (p.overseas) badges.push('OS')
    const suffix = badges.length ? ` (${badges.join(', ')})` : ''
    lines.push(`${String(idx + 1).padStart(2, '0')}. ${p.name}${suffix} · ${p.roleCode}`)
  })
  if (impactPlayer) {
    lines.push('')
    lines.push(
      `Impact Sub: ${impactPlayer.name}${impactPlayer.overseas ? ' (OS)' : ''} · ${impactPlayer.roleCode}`,
    )
  }
  if (shareUrl) {
    lines.push('')
    lines.push(`View interactive card: ${shareUrl}`)
  }
  return lines.join('\n')
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

/**
 * Generates a 1080x1350 PNG Playing XI poster card via HTML5 Canvas.
 */
export async function renderPlayingXiPosterBlob({
  franchise,
  managerName,
  roomName,
  roomCode,
  players,
  captainId,
  viceCaptainId,
  impactPlayer,
}) {
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')

  // Background — Nordic Paper
  ctx.fillStyle = '#F5F7F6'
  ctx.fillRect(0, 0, W, H)

  // Top Dark Architectural Banner
  const headerH = 264
  ctx.fillStyle = '#0F172A'
  ctx.fillRect(0, 0, W, headerH)

  // Franchise Accent Bar along top edge
  ctx.fillStyle = franchise?.color || '#10B981'
  ctx.fillRect(0, 0, W, 10)

  // Subtle emerald radial glow in header
  const glow = ctx.createRadialGradient(W - 140, 80, 20, W - 140, 80, 320)
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)')
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, headerH)

  // Franchise Crest
  const logoImg = await loadImage(franchise?.logo)
  if (logoImg) {
    drawRoundedRect(ctx, 56, 58, 124, 124, 28)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fill()
    ctx.drawImage(logoImg, 72, 74, 92, 92)
  }

  // Header Typography
  ctx.fillStyle = '#A7F3D0'
  ctx.font = '700 20px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `PLAYING XI  ·  ${String(roomName || 'IPL AUCTION').toUpperCase()}${roomCode ? `  ·  ${roomCode}` : ''}`,
    206,
    84,
  )

  ctx.fillStyle = '#FFFFFF'
  ctx.font = '800 46px system-ui, -apple-system, sans-serif'
  ctx.fillText(franchise?.name || 'IPL Franchise', 206, 144)

  ctx.fillStyle = '#94A3B8'
  ctx.font = '600 24px system-ui, -apple-system, sans-serif'
  ctx.fillText(`Manager: ${managerName || 'Manager'}`, 206, 186)

  // Right-side pill stats in header
  const totalSpend = (players || []).reduce((sum, p) => sum + (Number(p.priceLakh) || 0), 0)
  const overseasCount = (players || []).filter((p) => p.overseas).length

  ctx.fillStyle = '#ECFDF5'
  ctx.font = '700 22px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `${(players || []).length} Players  ·  ${overseasCount}/4 Overseas  ·  XI Value ${formatPriceLakh(totalSpend)}`,
    206,
    228,
  )

  // Main Roster Card
  const cardX = 48
  const cardY = 294
  const cardW = W - 96
  const rowH = 74
  const listCount = Math.max(1, Math.min(11, (players || []).length))
  const cardH = listCount * rowH + 24

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = '#E2E8F0'
  ctx.lineWidth = 2
  ctx.stroke()

  ;(players || []).slice(0, 11).forEach((p, idx) => {
    const ry = cardY + 12 + idx * rowH
    if (idx > 0) {
      ctx.strokeStyle = '#F1F5F9'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cardX + 28, ry)
      ctx.lineTo(cardX + cardW - 28, ry)
      ctx.stroke()
    }

    // Slot number
    ctx.fillStyle = '#64748B'
    ctx.font = '700 22px ui-monospace, SFMono-Regular, monospace'
    ctx.fillText(String(idx + 1).padStart(2, '0'), cardX + 32, ry + 45)

    // Role Pill
    const roleColors = {
      BAT: ['#EEF2FF', '#3730A3'],
      WK: ['#FEF3C7', '#92400E'],
      AR: ['#ECFDF5', '#065F46'],
      BOWL: ['#FCE7F3', '#9D174D'],
    }
    const [pillBg, pillFg] = roleColors[p.roleCode] || ['#F1F5F9', '#334155']
    drawRoundedRect(ctx, cardX + 86, ry + 20, 74, 34, 10)
    ctx.fillStyle = pillBg
    ctx.fill()
    ctx.fillStyle = pillFg
    ctx.font = '800 17px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(p.roleCode || 'BAT', cardX + 123, ry + 43)
    ctx.textAlign = 'left'

    // Player Name
    ctx.fillStyle = '#0F172A'
    ctx.font = '700 27px system-ui, -apple-system, sans-serif'
    const nameStr = String(p.name || '').slice(0, 26)
    ctx.fillText(nameStr, cardX + 182, ry + 46)
    let badgeX = cardX + 182 + ctx.measureText(nameStr).width + 14

    // C / VC / OS Badges
    const isCap = p.id && p.id === captainId
    const isVc = p.id && p.id === viceCaptainId
    if (isCap || isVc) {
      drawRoundedRect(ctx, badgeX, ry + 21, isCap ? 38 : 48, 32, 8)
      ctx.fillStyle = isCap ? '#0F172A' : '#059669'
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ctx.font = '800 17px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(isCap ? 'C' : 'VC', badgeX + (isCap ? 19 : 24), ry + 43)
      ctx.textAlign = 'left'
      badgeX += (isCap ? 38 : 48) + 8
    }

    if (p.overseas) {
      drawRoundedRect(ctx, badgeX, ry + 21, 44, 32, 8)
      ctx.fillStyle = '#E2E8F0'
      ctx.fill()
      ctx.fillStyle = '#475569'
      ctx.font = '800 16px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('OS', badgeX + 22, ry + 43)
      ctx.textAlign = 'left'
    }

    // Price right-aligned
    ctx.fillStyle = '#0F172A'
    ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace'
    ctx.textAlign = 'right'
    ctx.fillText(formatPriceLakh(p.priceLakh), cardX + cardW - 32, ry + 45)
    ctx.textAlign = 'left'
  })

  // Impact Player Strip
  const footerY = cardY + cardH + 24
  if (impactPlayer) {
    drawRoundedRect(ctx, cardX, footerY, cardW, 88, 22)
    ctx.fillStyle = '#D1FAE5'
    ctx.fill()
    ctx.strokeStyle = '#A7F3D0'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = '#065F46'
    ctx.font = '800 18px system-ui, -apple-system, sans-serif'
    ctx.fillText('IMPACT PLAYER', cardX + 32, footerY + 36)

    ctx.fillStyle = '#0F172A'
    ctx.font = '700 28px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      `${impactPlayer.name}${impactPlayer.overseas ? ' (OS)' : ''} · ${impactPlayer.roleCode}`,
      cardX + 32,
      footerY + 69,
    )

    ctx.textAlign = 'right'
    ctx.font = '700 24px ui-monospace, SFMono-Regular, monospace'
    ctx.fillText(formatPriceLakh(impactPlayer.priceLakh), cardX + cardW - 32, footerY + 55)
    ctx.textAlign = 'left'
  }

  // Bottom Brand Strip
  ctx.fillStyle = '#64748B'
  ctx.font = '700 20px system-ui, -apple-system, sans-serif'
  ctx.fillText('FLASH  ·  IPL AUCTION 2027', 56, H - 36)
  ctx.textAlign = 'right'
  ctx.fillText('YOUR CALL. YOUR PLAYING XI.', W - 56, H - 36)
  ctx.textAlign = 'left'

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Failed to encode Playing XI image'))
      },
      'image/png',
      1,
    )
  })
}
