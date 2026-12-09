import { AUCTION_RULES, IPL_AUCTION_FRANCHISES } from '../data/iplAuctionData'

// All monetary values are stored in integer Lakhs (100 L = ₹1 Cr, 12000 L = ₹120 Cr)
// so bid arithmetic never suffers from floating-point drift.

export function formatPriceLakh(lakh, { compact = false } = {}) {
  const n = Math.max(0, Math.round(Number(lakh) || 0))
  if (n === 0) return '₹0'
  if (n < 100) {
    return `₹${n} L`
  }
  const cr = n / 100
  if (Number.isInteger(cr)) {
    return `₹${cr} Cr`
  }
  const fixed = cr.toFixed(2)
  if (compact && fixed.endsWith('0')) {
    return `₹${cr.toFixed(1)} Cr`
  }
  return `₹${fixed} Cr`
}

export function formatPurseLakh(lakh) {
  const n = Math.max(0, Math.round(Number(lakh) || 0))
  const cr = n / 100
  if (Number.isInteger(cr)) return `₹${cr} Cr`
  return `₹${cr.toFixed(2)} Cr`
}

export function getBidStepLakh(currentBidLakh) {
  const cur = Math.max(0, Math.round(Number(currentBidLakh) || 0))
  return cur < 100 ? 5 : 25
}

export function getNextBidLakh(currentBidLakh, reservePriceLakh) {
  const cur = Math.round(Number(currentBidLakh) || 0)
  const base = Math.max(30, Math.round(Number(reservePriceLakh) || 30))
  if (cur <= 0) return base
  return cur + getBidStepLakh(cur)
}

export function getMaxSafeBidLakh(seat, rules = AUCTION_RULES) {
  if (!seat) return 0
  const purse = Math.max(0, Math.round(Number(seat.purseLakh) || 0))
  const count = Array.isArray(seat.squad) ? seat.squad.length : 0
  const minRequiredRemaining = Math.max(0, (rules.MIN_SQUAD || 18) - count - 1)
  const reserveFloor = minRequiredRemaining * 30 // ₹30 L minimum base price per unfilled required slot
  return Math.max(0, purse - reserveFloor)
}

export function validateTeamBid(seat, player, bidLakh, leadingFranchise, rules = AUCTION_RULES) {
  if (!seat || !player) return { ok: false, reason: 'Select a franchise first' }
  if (leadingFranchise && leadingFranchise === seat.franchise) {
    return { ok: false, reason: 'You already hold the highest bid' }
  }
  const squad = Array.isArray(seat.squad) ? seat.squad : []
  if (squad.length >= rules.MAX_SQUAD) {
    return { ok: false, reason: `Squad full (${rules.MAX_SQUAD}/${rules.MAX_SQUAD})` }
  }
  if (player.overseas && (seat.overseasCount || 0) >= rules.MAX_OVERSEAS) {
    return { ok: false, reason: `Overseas cap reached (${rules.MAX_OVERSEAS}/${rules.MAX_OVERSEAS})` }
  }
  if ((seat.purseLakh || 0) < bidLakh) {
    return { ok: false, reason: 'Not enough purse remaining' }
  }
  const maxSafe = getMaxSafeBidLakh(seat, rules)
  if (bidLakh > maxSafe && squad.length < rules.MIN_SQUAD) {
    return {
      ok: false,
      reason: `Reserve ₹30 L per slot to reach ${rules.MIN_SQUAD} players`,
    }
  }
  return { ok: true, reason: '' }
}

// Deterministic intrinsic value heuristic (in Lakhs) for AI rival bidders
export function estimatePlayerValueLakh(player) {
  if (!player) return 30
  let val = Number(player.reservePriceLakh) || 30
  const ipl = Number(player.iplMatches) || 0
  const t20 = Number(player.t20Caps) || 0
  const odi = Number(player.odiCaps) || 0
  const runs = Number(player.iplRuns) || 0
  const wkts = Number(player.iplWickets) || 0
  const played2026 = Number(player.ipl2026Matches) || 0

  if (player.category === 'Legend') {
    val += 250
    val += Math.min(450, Math.round(runs * 0.08))
    val += Math.min(450, Math.round(wkts * 2.6))
    val += Math.min(200, ipl * 1.1)
    if (player.roleCode === 'AR' || player.roleCode === 'WK') val += 125
  } else if (player.category === 'Superstar') {
    val = Math.max(val * 3.8, val + 450)
    if (player.roleCode === 'AR' || player.roleCode === 'WK') val += 150
    if (player.reservePriceLakh >= 200) val += 250
  } else if (player.category === 'Capped') {
    val += Math.min(350, ipl * 3.2)
    val += Math.min(200, t20 * 2.2)
    val += Math.min(80, odi * 0.5)
    if (player.setCode === 'M1' || player.setCode === 'M2') val += 450
    if (player.reservePriceLakh >= 200) val += 200
    if (player.roleCode === 'AR' || player.roleCode === 'WK') val += 100
    if (player.age != null && player.age <= 26) val += 120
    if (played2026 >= 5) val += 100
  } else {
    val += Math.min(180, ipl * 3.5)
    if (played2026 >= 4) val += 90
    if (player.age != null && player.age <= 23) val += 35
    if (player.roleCode === 'AR' || player.roleCode === 'WK') val += 25
  }

  // Round to nearest 25L above 100L, or 5L below 100L
  const capped = Math.min(1800, Math.max(player.reservePriceLakh || 30, Math.round(val)))
  return capped >= 100 ? Math.round(capped / 25) * 25 : Math.round(capped / 5) * 5
}

// Picks an eligible AI-controlled franchise willing to place the next bid
export function pickAiBidder(roomState, player, lotNumber) {
  if (!roomState || !player || !roomState.aiFillEnabled) return null
  const lot = roomState.currentLot
  if (!lot) return null

  const nextBidLakh = getNextBidLakh(lot.currentBidLakh, player.reservePriceLakh)
  const baseValue = estimatePlayerValueLakh(player)
  const seats = roomState.seats || {}
  const candidates = []

  for (const f of IPL_AUCTION_FRANCHISES) {
    const seat = seats[f.code]
    if (!seat || !seat.isAi) continue
    const check = validateTeamBid(seat, player, nextBidLakh, lot.leadingFranchise)
    if (!check.ok) continue

    // Stable per-(franchise, lot) personality variance (±35%)
    const hash = ((f.code.charCodeAt(0) * 31 + f.code.charCodeAt(1) * 17 + lotNumber * 13) % 70) - 30
    const multiplier = 1 + hash / 100
    const squad = seat.squad || []
    const roleCount = squad.filter((p) => p.roleCode === player.roleCode).length
    const needBonus = roleCount < 3 ? 1.18 : roleCount >= 6 ? 0.72 : 1.0
    const purseFactor = Math.min(1.25, Math.max(0.55, (seat.purseLakh || 0) / 8000))
    const maxWilling = Math.round(baseValue * multiplier * needBonus * purseFactor)

    if (nextBidLakh <= maxWilling) {
      candidates.push({ franchise: f.code, margin: maxWilling - nextBidLakh })
    }
  }

  if (!candidates.length) return null
  candidates.sort((a, b) => b.margin - a.margin)
  // Pick among top 2 eager AI teams so bidding wars feel natural
  const pickPool = candidates.slice(0, Math.min(2, candidates.length))
  const pick = pickPool[(lot.bidCount || 0) % pickPool.length]
  return { franchise: pick.franchise, bidLakh: nextBidLakh }
}

export function normalizePlayerName(name = '') {
  const n = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  if (n === 'mohammed shami' || n === 'mohammad shami') return 'mohammad shami'
  if (n === 'syed khaleel ahmed' || n === 'khaleel ahmed') return 'khaleel ahmed'
  if (n === 'vaibhav sooryavanshi' || n === 'vaibhav suryavanshi') return 'vaibhav suryavanshi'
  if (n === 'digvesh rathi' || n === 'digvesh singh rathi') return 'digvesh rathi'
  if (n === 'lhuan dre pretorious' || n === 'lhuan dre pretorius') return 'lhuan dre pretorius'
  if (n === 'smaran ravichandaran' || n === 'smaran ravichandran') return 'smaran ravichandran'
  if (n === 'allah mohammad ghazanfar' || n === 'allah ghazanfar') return 'allah ghazanfar'
  if (n === 'ravichandaran ashwin' || n === 'ravichandran ashwin') return 'ravichandran ashwin'
  if (n === 'shahbaz ahamad' || n === 'shahbaz ahmed') return 'shahbaz ahmed'
  return n
}

export function getRetainedPlayersByName(roomState) {
  const map = new Map()
  const seats = roomState?.seats || {}
  for (const [franchise, seat] of Object.entries(seats)) {
    const retentions = Array.isArray(seat?.retentions) ? seat.retentions : []
    for (const p of retentions) {
      const key = normalizePlayerName(p?.name)
      if (key) {
        map.set(key, {
          franchise,
          priceLakh: Number(p.priceLakh ?? p.feeLakh) || 0,
        })
      }
    }
  }
  return map
}

export function getEffectiveAuctionPool(roomState, allPlayers) {
  if (!Array.isArray(allPlayers)) return []
  const retainedByName = getRetainedPlayersByName(roomState)
  if (retainedByName.size === 0) return allPlayers
  return allPlayers.filter((p) => !retainedByName.has(normalizePlayerName(p.name)))
}

export function getRtmAllowance(retentionCount = 0, rules = AUCTION_RULES) {
  const retained = Math.max(0, Math.min(rules.MAX_RETENTIONS, Math.round(Number(retentionCount) || 0)))
  return Math.max(0, rules.MAX_RETENTIONS - retained)
}

export function getSeatRtmRemaining(seat, rules = AUCTION_RULES) {
  if (!seat) return 0
  if (typeof seat.rtmRemaining === 'number' && Number.isFinite(seat.rtmRemaining)) {
    return Math.max(0, Math.round(seat.rtmRemaining))
  }
  const retainedCount = Array.isArray(seat.retentions) ? seat.retentions.length : 0
  return getRtmAllowance(retainedCount, rules)
}

export function validateRtmMatch(seat, player, bidLakh, rules = AUCTION_RULES) {
  if (!seat || !player) return { ok: false, reason: 'Unavailable' }
  if (getSeatRtmRemaining(seat, rules) <= 0) {
    return { ok: false, reason: 'No RTM cards remaining' }
  }
  const squad = Array.isArray(seat.squad) ? seat.squad : []
  if (squad.length >= rules.MAX_SQUAD) {
    return { ok: false, reason: `Squad full (${rules.MAX_SQUAD}/${rules.MAX_SQUAD})` }
  }
  if (player.overseas && (seat.overseasCount || 0) >= rules.MAX_OVERSEAS) {
    return { ok: false, reason: `Overseas cap reached (${rules.MAX_OVERSEAS}/${rules.MAX_OVERSEAS})` }
  }
  if ((seat.purseLakh || 0) < bidLakh) {
    return { ok: false, reason: `Insufficient purse (${formatPurseLakh(seat.purseLakh)} left)` }
  }
  const maxSafe = getMaxSafeBidLakh(seat, rules)
  if (bidLakh > maxSafe && squad.length < rules.MIN_SQUAD) {
    return {
      ok: false,
      reason: `Reserve ₹30 L per slot to reach ${rules.MIN_SQUAD} players`,
    }
  }
  return { ok: true, reason: '' }
}

export function decideAiRtmAction(roomState, player) {
  const lot = roomState?.currentLot
  const rtm = lot?.rtm
  if (!lot || !rtm || !player) return null
  const phase = lot.phase || 'NORMAL_BIDDING'
  const seats = roomState.seats || {}
  const baseVal = estimatePlayerValueLakh(player)

  if (phase === 'RTM_AVAILABLE') {
    const eligSeat = seats[rtm.eligibleTeam]
    if (!eligSeat?.isAi) return null
    const orig = Number(rtm.originalBidLakh) || 0
    const check = validateRtmMatch(eligSeat, player, orig)
    if (!check.ok) {
      return { action: 'decline_rtm', aiFranchise: rtm.eligibleTeam }
    }
    const loyaltyCap = Math.round(baseVal * 1.15)
    const shouldUse = orig <= loyaltyCap
    return {
      action: shouldUse ? 'use_rtm' : 'decline_rtm',
      aiFranchise: rtm.eligibleTeam,
    }
  }

  if (phase === 'FINAL_BIDDER_CHANCE') {
    const hbSeat = seats[rtm.highestBidder]
    if (!hbSeat?.isAi) return null
    const orig = Number(rtm.originalBidLakh) || 0
    const maxSafe = getMaxSafeBidLakh(hbSeat)
    const target = Math.min(maxSafe, Math.round(baseVal * 1.1))
    let revised = orig
    if (target > orig) {
      const bump = Math.min(200, Math.max(25, target - orig))
      const rawNext = orig + bump
      revised = rawNext >= 100 ? Math.floor(rawNext / 25) * 25 : Math.floor(rawNext / 5) * 5
      if (revised < orig || revised > maxSafe) revised = orig
    }
    return {
      action: 'submit_final_bid',
      revisedBidLakh: revised,
      aiFranchise: rtm.highestBidder,
    }
  }

  if (phase === 'FINAL_RTM_DECISION') {
    const eligSeat = seats[rtm.eligibleTeam]
    if (!eligSeat?.isAi) return null
    const rev = Number(rtm.revisedBidLakh ?? rtm.originalBidLakh) || 0
    const check = validateRtmMatch(eligSeat, player, rev)
    const loyaltyCap = Math.round(baseVal * 1.2)
    return {
      action: check.ok && rev <= loyaltyCap ? 'match_rtm' : 'decline_final_rtm',
      aiFranchise: rtm.eligibleTeam,
    }
  }

  return null
}

export function formatRelativeTime(tsMs, nowMs = Date.now()) {
  if (!tsMs) return 'Just now'
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000))
  if (diffSec < 3) return 'Just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const mins = Math.floor(diffSec / 60)
  return `${mins}m ago`
}
