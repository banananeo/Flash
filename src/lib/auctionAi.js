import { AUCTION_RULES, IPL_AUCTION_FRANCHISES } from '../data/iplAuctionData'
import {
  getBidStepLakh,
  getMaxSafeBidLakh,
  getNextBidLakh,
  getSeatRtmRemaining,
  validateRtmMatch,
  validateTeamBid,
} from './auctionEngine'

// Authentic 10-franchise IPL auction DNA profiles
export const FRANCHISE_AI_PROFILES = {
  MI: {
    label: 'Core builders',
    aggression: 1.05,
    marqueeDrive: 1.12,
    discipline: 1.02,
    loyalty: 1.16,
    youthBias: 1.04,
    overseasBias: 0.98,
    roleWeights: { WK: 0.98, PACE: 1.15, SPIN: 0.94, PACE_AR: 1.16, SPIN_AR: 0.96, BAT: 1.02 },
  },
  CSK: {
    label: 'Chepauk tacticians',
    aggression: 0.94,
    marqueeDrive: 0.96,
    discipline: 1.14,
    loyalty: 1.18,
    youthBias: 0.94,
    overseasBias: 0.96,
    roleWeights: { WK: 1.02, PACE: 0.98, SPIN: 1.18, PACE_AR: 1.05, SPIN_AR: 1.18, BAT: 1.0 },
  },
  RCB: {
    label: 'Star hunters',
    aggression: 1.13,
    marqueeDrive: 1.2,
    discipline: 0.9,
    loyalty: 1.08,
    youthBias: 1.02,
    overseasBias: 1.06,
    roleWeights: { WK: 1.02, PACE: 1.12, SPIN: 1.04, PACE_AR: 1.08, SPIN_AR: 0.96, BAT: 1.14 },
  },
  KKR: {
    label: 'Mystery & power',
    aggression: 1.04,
    marqueeDrive: 1.06,
    discipline: 1.0,
    loyalty: 1.15,
    youthBias: 1.05,
    overseasBias: 1.04,
    roleWeights: { WK: 1.0, PACE: 1.02, SPIN: 1.18, PACE_AR: 1.15, SPIN_AR: 1.14, BAT: 1.04 },
  },
  SRH: {
    label: 'Firepower first',
    aggression: 1.1,
    marqueeDrive: 1.14,
    discipline: 0.94,
    loyalty: 1.08,
    youthBias: 1.04,
    overseasBias: 1.1,
    roleWeights: { WK: 1.06, PACE: 1.14, SPIN: 0.94, PACE_AR: 1.08, SPIN_AR: 0.95, BAT: 1.12 },
  },
  PBKS: {
    label: 'Big-purse disruptors',
    aggression: 1.15,
    marqueeDrive: 1.18,
    discipline: 0.88,
    loyalty: 1.05,
    youthBias: 1.06,
    overseasBias: 1.02,
    roleWeights: { WK: 1.06, PACE: 1.12, SPIN: 1.02, PACE_AR: 1.12, SPIN_AR: 1.02, BAT: 1.08 },
  },
  DC: {
    label: 'Aggressive scouts',
    aggression: 1.09,
    marqueeDrive: 1.12,
    discipline: 0.95,
    loyalty: 1.1,
    youthBias: 1.12,
    overseasBias: 1.0,
    roleWeights: { WK: 1.08, PACE: 1.1, SPIN: 1.06, PACE_AR: 1.04, SPIN_AR: 1.08, BAT: 1.08 },
  },
  GT: {
    label: 'Balanced & sharp',
    aggression: 0.98,
    marqueeDrive: 1.0,
    discipline: 1.12,
    loyalty: 1.1,
    youthBias: 1.06,
    overseasBias: 0.96,
    roleWeights: { WK: 1.04, PACE: 1.12, SPIN: 1.08, PACE_AR: 1.1, SPIN_AR: 1.06, BAT: 1.02 },
  },
  RR: {
    label: 'Youth & spin',
    aggression: 1.0,
    marqueeDrive: 1.02,
    discipline: 1.08,
    loyalty: 1.12,
    youthBias: 1.14,
    overseasBias: 0.98,
    roleWeights: { WK: 1.04, PACE: 1.06, SPIN: 1.14, PACE_AR: 1.02, SPIN_AR: 1.06, BAT: 1.06 },
  },
  LSG: {
    label: 'Pace & finishers',
    aggression: 1.06,
    marqueeDrive: 1.08,
    discipline: 0.98,
    loyalty: 1.08,
    youthBias: 1.06,
    overseasBias: 1.02,
    roleWeights: { WK: 1.08, PACE: 1.14, SPIN: 1.02, PACE_AR: 1.1, SPIN_AR: 1.04, BAT: 1.04 },
  },
}

const SPIN_RE = /spin|orthodox|chinaman|leg|off|slow|googly/i

export function classifyPlayerSubRole(player) {
  if (!player) return 'BAT'
  const role = player.roleCode || 'BAT'
  if (role === 'WK') return 'WK'
  const styleText = `${player.bowlingStyle || ''} ${player.specialismLabel || ''}`
  const isSpin = SPIN_RE.test(styleText)
  if (role === 'BOWL') return isSpin ? 'SPIN' : 'PACE'
  if (role === 'AR') return isSpin ? 'SPIN_AR' : 'PACE_AR'
  return 'BAT'
}

export function snapToLegalBidLakh(val) {
  const n = Math.max(0, Math.round(Number(val) || 0))
  if (n <= 0) return 0
  if (n < 100) return Math.max(30, Math.round(n / 5) * 5)
  return Math.round(n / 25) * 25
}

// Deterministic hash in [-1, +1] seeded by room + franchise + lot/player so every room feels distinct
function stableNoise(seedStr) {
  let h = 2166136261
  const s = String(seedStr || '')
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const norm = ((h >>> 0) % 10000) / 10000 // [0, 1)
  return norm * 2 - 1 // [-1, 1)
}

const TIER_ANCHOR_LAKH = {
  'S+': 1350,
  S: 1025,
  'A+': 725,
  A: 475,
  B: 200,
}

// Realistic IPL mega-auction baseline intrinsic value (in Lakhs, ₹30 L up to ₹24 Cr)
export function estimatePlayerValueLakh(player) {
  if (!player) return 30
  const base = Math.max(30, Number(player.reservePriceLakh) || 30)
  const ipl = Number(player.iplMatches) || 0
  const t20 = Number(player.t20Caps) || 0
  const odi = Number(player.odiCaps) || 0
  const runs = Number(player.iplRuns) || 0
  const wkts = Number(player.iplWickets) || 0
  const played2026 = Number(player.ipl2026Matches) || 0
  const subRole = classifyPlayerSubRole(player)
  const isIndian = !player.overseas

  let val = base

  if (player.category === 'Legend' || player.category === 'Superstar') {
    const tierBase = TIER_ANCHOR_LAKH[player.aiTier] || (player.category === 'Legend' ? 700 : 650)
    val = Math.max(base, tierBase)
    if (runs > 0) val += Math.min(200, Math.round(runs * 0.03))
    if (wkts > 0) val += Math.min(200, Math.round(wkts * 1.05))
    if (subRole === 'WK' || subRole === 'PACE_AR') val += 100
    else if (subRole === 'PACE' || subRole === 'SPIN_AR') val += 75
    if (isIndian && player.aiTier !== 'B') val += 125
  } else if (player.category === 'Capped') {
    val += Math.min(300, ipl * 2.4)
    val += Math.min(160, t20 * 1.6)
    val += Math.min(50, odi * 0.3)

    // Marquee sets (M1, M2): real mega-auction headliners (Pant, Shreyas, Buttler, Arshdeep, Starc, Chahal, KL)
    if (player.setCode === 'M1' || player.setCode === 'M2') {
      val += 550
      if (isIndian) val += 175
    } else if (/^(BA1|AL1|WK1|FA1|SP1)$/.test(player.setCode || '')) {
      val += 225
    } else if (/^(BA2|AL2|WK2|FA2|SP2)$/.test(player.setCode || '')) {
      val += 90
    } else if (/[4-7]$/.test(player.setCode || '')) {
      // Deeper later sets: realistic bargain / unsold territory
      val = Math.round(val * 0.72)
    }

    if (base >= 200 && val >= 500) val += 75

    // Scarcity & Indian XI slot premiums
    if (isIndian && (subRole === 'PACE' || subRole === 'WK' || subRole === 'PACE_AR')) {
      val += 150
    } else if (isIndian && (subRole === 'SPIN' || subRole === 'SPIN_AR')) {
      val += 100
    } else if (subRole === 'WK' || subRole === 'PACE_AR') {
      val += 75
    }

    // Prime age & recent IPL activity curve
    if (player.age != null) {
      if (player.age <= 26) val += 110
      else if (player.age <= 30) val += 50
      else if (player.age >= 35) val = Math.round(val * (played2026 >= 6 ? 0.82 : 0.58))
    }
    if (played2026 >= 10) val += 125
    else if (played2026 >= 5) val += 75
    else if (played2026 === 0 && ipl < 25 && player.overseas && base >= 150) {
      // High-base-price overseas squad players without recent IPL games frequently go UNSOLD
      val = Math.round(val * 0.55)
    }
  } else {
    val += Math.min(150, ipl * 2.5)
    if (played2026 >= 4) val += 75
    if (player.age != null && player.age <= 23) val += 40
  }

  const bounded = Math.min(2000, Math.max(Math.round(base * 0.65), Math.round(val)))
  return snapToLegalBidLakh(bounded)
}

export function computeSquadProfile(seat) {
  const squad = Array.isArray(seat?.squad) ? seat.squad : []
  const counts = { WK: 0, PACE: 0, SPIN: 0, PACE_AR: 0, SPIN_AR: 0, BAT: 0 }
  for (const p of squad) {
    const sub = classifyPlayerSubRole(p)
    if (counts[sub] != null) counts[sub] += 1
  }
  const overseasCount = Number(seat?.overseasCount) || squad.filter((p) => p.overseas).length
  const paceDepth = counts.PACE + counts.PACE_AR * 0.55
  const spinDepth = counts.SPIN + counts.SPIN_AR * 0.55
  const arTotal = counts.PACE_AR + counts.SPIN_AR
  const batTotal = counts.BAT + counts.WK * 0.35

  return {
    total: squad.length,
    overseasCount,
    counts,
    paceDepth,
    spinDepth,
    arTotal,
    batTotal,
  }
}

function getRoleNeedMultiplier(sq, subRole) {
  if (subRole === 'WK') {
    if (sq.counts.WK === 0) return 1.28
    if (sq.counts.WK === 1) return 0.94
    if (sq.counts.WK === 2) return 0.45
    return 0.18
  }
  if (subRole === 'PACE') {
    if (sq.paceDepth < 2) return 1.24
    if (sq.paceDepth < 4) return 1.08
    if (sq.paceDepth < 6) return 0.88
    return 0.56
  }
  if (subRole === 'SPIN') {
    if (sq.spinDepth < 1) return 1.24
    if (sq.spinDepth < 2.5) return 1.08
    if (sq.spinDepth < 4) return 0.85
    return 0.52
  }
  if (subRole === 'PACE_AR' || subRole === 'SPIN_AR') {
    if (sq.arTotal < 2) return 1.22
    if (sq.arTotal < 4) return 1.04
    if (sq.arTotal < 6) return 0.82
    return 0.55
  }
  // BAT
  if (sq.batTotal < 3) return 1.18
  if (sq.batTotal < 5.5) return 1.03
  if (sq.batTotal < 7.5) return 0.84
  return 0.54
}

function getOverseasQuotaMultiplier(sq, isOverseas, baseValueLakh) {
  if (!isOverseas) {
    // Indian players gain value as a team fills its overseas slots
    if (sq.overseasCount >= 6) return 1.12
    if (sq.overseasCount >= 4) return 1.05
    return 1.0
  }
  if (sq.overseasCount >= AUCTION_RULES.MAX_OVERSEAS) return 0
  if (sq.overseasCount === 7) return baseValueLakh >= 1000 ? 0.78 : 0.42
  if (sq.overseasCount === 6) return baseValueLakh >= 800 ? 0.86 : 0.62
  if (sq.overseasCount === 5) return 0.78
  if (sq.overseasCount === 4) return 0.9
  return 1.0
}

export function computePoolScarcity(remainingPool, subRole) {
  if (!Array.isArray(remainingPool) || remainingPool.length === 0) {
    return { highTierRemaining: 0, totalRemaining: 0 }
  }
  let highTierRemaining = 0
  let totalRemaining = 0
  for (const p of remainingPool) {
    if (classifyPlayerSubRole(p) !== subRole) continue
    totalRemaining += 1
    if (estimatePlayerValueLakh(p) >= 650) highTierRemaining += 1
  }
  return { highTierRemaining, totalRemaining }
}

// Computes an AI franchise's true max willingness-to-pay (in Lakhs) for a player
export function computeTeamValuationLakh(roomState, seat, player, remainingPool = []) {
  if (!seat || !player) return 0
  const maxSafe = getMaxSafeBidLakh(seat)
  const basePrice = Math.max(30, Number(player.reservePriceLakh) || 30)
  if (maxSafe < basePrice) return 0

  const profile = FRANCHISE_AI_PROFILES[seat.franchise] || FRANCHISE_AI_PROFILES.GT
  const sq = computeSquadProfile(seat)
  const subRole = classifyPlayerSubRole(player)
  const baseValue = estimatePlayerValueLakh(player)

  // 1. Playing-XI role gap
  const roleNeed = getRoleNeedMultiplier(sq, subRole)

  // 2. Franchise DNA affinity
  const dnaRole = profile.roleWeights[subRole] || 1.0
  const isMarquee =
    player.category === 'Legend' ||
    player.category === 'Superstar' ||
    player.setCode === 'M1' ||
    player.setCode === 'M2'
  const marqueeBoost = isMarquee ? profile.marqueeDrive : 1.0
  const youthMod =
    player.age != null && player.age <= 25
      ? profile.youthBias
      : player.age != null && player.age >= 35
        ? 2 - profile.youthBias
        : 1.0

  // 3. Overseas quota selectivity
  const overseasMod = getOverseasQuotaMultiplier(sq, Boolean(player.overseas), baseValue) *
    (player.overseas ? profile.overseasBias : 1.0)
  if (overseasMod <= 0) return 0

  // 4. Purse-per-remaining-slot pacing (realistic mega-auction budget discipline)
  const slotsToMin = Math.max(1, AUCTION_RULES.MIN_SQUAD - sq.total)
  const purseLakh = Number(seat.purseLakh) || 0
  const avgPerSlot = purseLakh / slotsToMin
  // Baseline ~350 L/slot -> 1.0; rich teams (650+ L/slot) push up to 1.24; tight (<120 L/slot) drop to 0.38
  const pursePacing = Math.min(1.24, Math.max(0.38, 0.36 + (avgPerSlot / 580) * 0.7))

  // 5. Remaining-pool scarcity surge (panic-bidding when top WKs/pacers/spinners run dry)
  let scarcityDelta = 0
  const missingCritical =
    (subRole === 'WK' && sq.counts.WK === 0) ||
    (subRole === 'PACE' && sq.paceDepth < 2) ||
    (subRole === 'SPIN' && sq.spinDepth < 1)
  if (missingCritical && Array.isArray(remainingPool) && remainingPool.length > 0) {
    const { highTierRemaining } = computePoolScarcity(remainingPool, subRole)
    if (highTierRemaining <= 2) scarcityDelta = 0.28
    else if (highTierRemaining <= 5) scarcityDelta = 0.14
  }

  // 6. Former-franchise loyalty
  const loyaltyDelta = player.previousTeam === seat.franchise ? profile.loyalty - 1 : 0

  // 7. Room-seeded natural variance (±22% scaled by discipline — creates distinct team interest per lot!)
  const roomSeed = `${roomState?.code || 'R'}:${seat.franchise}:${player.id || player.name}`
  const varianceSpan = 0.24 / Math.max(0.85, profile.discipline)
  const varianceDelta = stableNoise(roomSeed) * varianceSpan

  // Combine adjustments additively (prevents runaway multiplicative inflation across 7 factors!)
  const additiveDelta =
    (profile.aggression - 1) +
    (roleNeed - 1) +
    (dnaRole - 1) * 0.8 +
    (marqueeBoost - 1) * 0.8 +
    (youthMod - 1) * 0.6 +
    scarcityDelta +
    loyaltyDelta +
    varianceDelta

  const combinedMod = Math.min(1.52, Math.max(0.28, 1 + additiveDelta))
  let raw = baseValue * combinedMod * overseasMod * pursePacing

  // 8. Realistic single-player purse concentration caps so no team bankrupts itself in Set 1
  const maxPurseShare = isMarquee
    ? slotsToMin >= 10
      ? 0.34
      : slotsToMin >= 6
        ? 0.44
        : 0.62
    : slotsToMin >= 10
      ? 0.22
      : slotsToMin >= 6
        ? 0.3
        : 0.48
  const purseShareCap = Math.round(purseLakh * maxPurseShare)
  raw = Math.min(raw, purseShareCap)

  // Ensure teams still needing players to reach 18 (or 0 WKs!) bid cleanly on affordable fits
  if (raw < basePrice && basePrice <= 150 && maxSafe >= basePrice) {
    if (subRole === 'WK' && sq.counts.WK === 0 && overseasMod > 0) {
      raw = Math.min(maxSafe, Math.max(basePrice, Math.round(avgPerSlot * 1.15)))
    } else if (sq.total < AUCTION_RULES.MIN_SQUAD && basePrice <= avgPerSlot * 0.85 && roleNeed >= 0.9 && overseasMod >= 0.75) {
      raw = basePrice
    }
  }

  // Allow elite marquee bidding wars up to ₹26 Cr, capped strictly by legal maxSafe
  const ceiling = Math.min(2600, maxSafe, Math.round(raw))
  if (ceiling < basePrice) return 0
  return snapToLegalBidLakh(ceiling)
}

// Builds a compact, token-efficient payload for POST /api/auction-ai (mode: 'lot_plan')
export function buildGeminiLotPayload(roomState, player, remainingPool = []) {
  if (!roomState || !player) return null
  const seats = roomState.seats || {}
  const subRole = classifyPlayerSubRole(player)
  const baseValueLakh = estimatePlayerValueLakh(player)
  const scarcity = computePoolScarcity(remainingPool, subRole)

  const aiTeams = []
  for (const f of IPL_AUCTION_FRANCHISES) {
    const seat = seats[f.code]
    if (!seat || !seat.isAi) continue
    const sq = computeSquadProfile(seat)
    const maxSafeBidLakh = getMaxSafeBidLakh(seat)
    const localBaselineLakh = computeTeamValuationLakh(roomState, seat, player, remainingPool)
    const profile = FRANCHISE_AI_PROFILES[f.code] || FRANCHISE_AI_PROFILES.GT
    aiTeams.push({
      code: f.code,
      style: profile.label,
      purseLakh: Number(seat.purseLakh) || 0,
      squadCount: sq.total,
      overseasCount: sq.overseasCount,
      wk: sq.counts.WK,
      pace: Math.round(sq.paceDepth),
      spin: Math.round(sq.spinDepth),
      ar: sq.arTotal,
      bat: Math.round(sq.batTotal),
      rtmLeft: getSeatRtmRemaining(seat),
      maxSafeBidLakh,
      localBaselineLakh,
    })
  }

  if (aiTeams.length === 0) return null

  return {
    mode: 'lot_plan',
    lotNumber: Number(roomState.currentLot?.lotNumber) || 1,
    remainingLotsCount: Array.isArray(remainingPool) ? remainingPool.length : 0,
    scarcitySameRoleHighTier: scarcity.highTierRemaining,
    player: {
      name: player.name,
      roleCode: player.roleCode,
      subRole,
      specialism: player.specialismLabel || player.roleCode,
      category: player.category || 'Capped',
      aiTier: player.aiTier || null,
      setCode: player.setCode || '',
      country: player.country || 'India',
      overseas: Boolean(player.overseas),
      age: player.age ?? null,
      iplMatches: player.iplMatches ?? null,
      iplRuns: player.iplRuns ?? null,
      iplWickets: player.iplWickets ?? null,
      ipl2026Matches: player.ipl2026Matches ?? null,
      previousTeam: player.previousTeam || null,
      basePriceLakh: Number(player.reservePriceLakh) || 30,
      localValueLakh: baseValueLakh,
    },
    aiTeams,
  }
}

// Builds a compact payload for POST /api/auction-ai (mode: 'rtm_decision')
export function buildGeminiRtmPayload(roomState, player, remainingPool = []) {
  const lot = roomState?.currentLot
  const rtm = lot?.rtm
  if (!lot || !rtm || !player) return null
  const phase = lot.phase || 'NORMAL_BIDDING'
  const seats = roomState.seats || {}
  const eligSeat = seats[rtm.eligibleTeam]
  const hbSeat = seats[rtm.highestBidder]

  const actingCode = phase === 'FINAL_BIDDER_CHANCE' ? rtm.highestBidder : rtm.eligibleTeam
  const actingSeat = seats[actingCode]
  if (!actingSeat?.isAi) return null

  const summarize = (code, s) => {
    if (!s) return null
    const sq = computeSquadProfile(s)
    return {
      code,
      isAi: Boolean(s.isAi),
      purseLakh: Number(s.purseLakh) || 0,
      maxSafeBidLakh: getMaxSafeBidLakh(s),
      squadCount: sq.total,
      overseasCount: sq.overseasCount,
      wk: sq.counts.WK,
      rtmLeft: getSeatRtmRemaining(s),
      localCeilingLakh: computeTeamValuationLakh(roomState, s, player, remainingPool),
    }
  }

  return {
    mode: 'rtm_decision',
    phase,
    player: {
      name: player.name,
      roleCode: player.roleCode,
      subRole: classifyPlayerSubRole(player),
      category: player.category || 'Capped',
      overseas: Boolean(player.overseas),
      localValueLakh: estimatePlayerValueLakh(player),
    },
    originalBidLakh: Number(rtm.originalBidLakh) || 0,
    revisedBidLakh: Number(rtm.revisedBidLakh ?? rtm.originalBidLakh) || 0,
    eligibleTeam: summarize(rtm.eligibleTeam, eligSeat),
    highestBidder: summarize(rtm.highestBidder, hbSeat),
  }
}

// Computes dynamic human-like delay (ms) based on war heat, ceiling proximity, and 3rd-team sniper drama
export function computeAiReactionDelayMs({
  nextBidLakh,
  maxWillingLakh,
  bidCount = 0,
  isFreshThirdTeam = false,
  seed = '',
}) {
  const ratio = maxWillingLakh > 0 ? nextBidLakh / maxWillingLakh : 1
  const jitter = (stableNoise(`delay:${seed}:${bidCount}`) + 1) * 0.5 // [0, 1]

  // Fresh 3rd franchise entering an active bidding war: dramatic table pause before raising paddle
  if (isFreshThirdTeam && bidCount >= 3) {
    return Math.round(2500 + jitter * 1900) // 2.5s – 4.4s
  }
  // Opening bid or early price discovery: brisk, responsive
  if (bidCount === 0) {
    return Math.round(1350 + jitter * 950) // 1.35s – 2.3s
  }
  if (ratio < 0.55) {
    return Math.round(1050 + jitter * 850) // 1.05s – 1.9s (fast early war)
  }
  if (ratio < 0.82) {
    return Math.round(1700 + jitter * 1250) // 1.7s – 2.95s (measured mid-war)
  }
  // Near ceiling (>82%): tense table discussion before bidding
  return Math.round(2850 + jitter * 2150) // 2.85s – 5.0s
}

// Picks the next AI franchise willing to bid + context-aware hesitation delay
export function pickAiBidder(roomState, player, lotNumber, options = {}) {
  if (!roomState || !player || !roomState.aiFillEnabled) return null
  const lot = roomState.currentLot
  if (!lot) return null

  const { remainingPool = [], geminiCeilings = null } = options
  const nextBidLakh = getNextBidLakh(lot.currentBidLakh, player.reservePriceLakh)
  const baseValue = estimatePlayerValueLakh(player)
  const seats = roomState.seats || {}
  const trail = Array.isArray(lot.trail) ? lot.trail : []
  const bidCount = Number(lot.bidCount) || 0

  // Check if a human is currently leading far below market on a marquee player (anti-steal)
  const leadingSeat = lot.leadingFranchise ? seats[lot.leadingFranchise] : null
  const humanStealRisk = Boolean(
    leadingSeat &&
      !leadingSeat.isAi &&
      baseValue >= 800 &&
      nextBidLakh <= Math.round(baseValue * 0.48),
  )

  // Identify recent active duelists from trail so 2 teams duel naturally before a 3rd enters
  const recentTeams = []
  for (const entry of trail.slice(0, 4)) {
    if (entry?.franchise && !recentTeams.includes(entry.franchise)) {
      recentTeams.push(entry.franchise)
    }
  }
  const activeDuelists = new Set(recentTeams.slice(0, 2))
  const everBidSet = new Set(trail.map((e) => e?.franchise).filter(Boolean))

  const candidates = []
  for (const f of IPL_AUCTION_FRANCHISES) {
    const seat = seats[f.code]
    if (!seat || !seat.isAi) continue
    const check = validateTeamBid(seat, player, nextBidLakh, lot.leadingFranchise)
    if (!check.ok) continue

    const localMax = computeTeamValuationLakh(roomState, seat, player, remainingPool)
    const maxSafe = getMaxSafeBidLakh(seat)

    // Blend Gemini's real cricket intelligence ceiling (if available) with legal & sanity guardrails
    let effectiveMax = localMax
    if (geminiCeilings && typeof geminiCeilings[f.code] === 'number' && Number.isFinite(geminiCeilings[f.code])) {
      const gemVal = Math.max(0, Math.min(maxSafe, snapToLegalBidLakh(geminiCeilings[f.code])))
      if (gemVal === 0 && localMax < baseValue * 0.75) {
        effectiveMax = 0
      } else if (gemVal > 0) {
        // 72% Gemini cricket intuition + 28% local squad/purse anchor (prevents wild hallucinations)
        const blended = localMax > 0 ? Math.round(gemVal * 0.72 + localMax * 0.28) : gemVal
        effectiveMax = Math.min(maxSafe, snapToLegalBidLakh(blended))
      }
    }

    // Anti-steal nudge: solvent AI won't let a marquee superstar slip to a human at base price
    if (humanStealRisk && effectiveMax < nextBidLakh && maxSafe >= nextBidLakh * 2 && localMax >= nextBidLakh * 0.78) {
      effectiveMax = nextBidLakh
    }

    if (nextBidLakh <= effectiveMax) {
      const isDuelist = activeDuelists.has(f.code)
      const isFresh = !everBidSet.has(f.code)
      const margin = effectiveMax - nextBidLakh
      candidates.push({
        franchise: f.code,
        maxWillingLakh: effectiveMax,
        margin,
        isDuelist,
        isFresh,
      })
    }
  }

  if (!candidates.length) return null

  // Natural duel selection + realistic 3rd-team sniper entries:
  // 1) Keep an active 2-team duel going while the counter-duelist has headroom.
  // 2) If a fresh waiting 3rd franchise has stronger headroom once the war heats up (bidCount >= 4)
  //    or when the active duelist bows out, let the 3rd team jump in dramatically!
  const continuingDuelists = candidates.filter((c) => c.isDuelist).sort((a, b) => b.margin - a.margin)
  const freshSniperCandidates = candidates.filter((c) => c.isFresh).sort((a, b) => b.margin - a.margin)
  let chosen = null
  let isFreshThirdTeam = false

  if (
    bidCount >= 4 &&
    freshSniperCandidates.length > 0 &&
    (continuingDuelists.length === 0 ||
      freshSniperCandidates[0].margin > continuingDuelists[0].margin + 125)
  ) {
    chosen = freshSniperCandidates[0]
    isFreshThirdTeam = true
  } else if (continuingDuelists.length > 0) {
    chosen = continuingDuelists[0]
  } else {
    candidates.sort((a, b) => b.margin - a.margin)
    chosen = candidates[0]
    isFreshThirdTeam = chosen.isFresh && bidCount >= 2
  }

  const delayMs = computeAiReactionDelayMs({
    nextBidLakh,
    maxWillingLakh: chosen.maxWillingLakh,
    bidCount,
    isFreshThirdTeam,
    seed: `${roomState.code || ''}:${lotNumber}:${chosen.franchise}`,
  })

  return {
    franchise: chosen.franchise,
    bidLakh: nextBidLakh,
    delayMs,
    isFreshThirdTeam,
  }
}

// Tactical IPL 2025 RTM AI (card conservation + purse-aware price-out counter-bids + Gemini override)
export function decideAiRtmAction(roomState, player, options = {}) {
  const lot = roomState?.currentLot
  const rtm = lot?.rtm
  if (!lot || !rtm || !player) return null
  const phase = lot.phase || 'NORMAL_BIDDING'
  const seats = roomState.seats || {}
  const { remainingPool = [], geminiRtm = null } = options

  // Helper to apply realistic RTM deliberation timing (2.2s - 4.0s)
  const rtmDelayMs = Math.round(
    2200 + ((stableNoise(`rtm:${roomState.code}:${lot.lotNumber}:${phase}`) + 1) * 0.5) * 1800,
  )

  if (phase === 'RTM_AVAILABLE') {
    const eligSeat = seats[rtm.eligibleTeam]
    if (!eligSeat?.isAi) return null
    const orig = Number(rtm.originalBidLakh) || 0
    const check = validateRtmMatch(eligSeat, player, orig)
    if (!check.ok) {
      return { action: 'decline_rtm', aiFranchise: rtm.eligibleTeam, delayMs: 1600 }
    }

    // Honor validated Gemini RTM decision if available
    if (geminiRtm?.action === 'use_rtm' || geminiRtm?.action === 'decline_rtm') {
      return { action: geminiRtm.action, aiFranchise: rtm.eligibleTeam, delayMs: rtmDelayMs }
    }

    const teamCeiling = computeTeamValuationLakh(roomState, eligSeat, player, remainingPool)
    const rtmLeft = getSeatRtmRemaining(eligSeat)
    const upcomingFormerCount = Array.isArray(remainingPool)
      ? remainingPool.filter(
          (p) => p.previousTeam === rtm.eligibleTeam && estimatePlayerValueLakh(p) >= 650,
        ).length
      : 0

    // Card conservation: protect final RTM card for genuinely impactful players if other former stars remain
    const conservationBar =
      rtmLeft === 1 && upcomingFormerCount >= 2 ? 0.96 : rtmLeft === 1 ? 1.05 : 1.16
    const effectiveCap = Math.round(teamCeiling * conservationBar)
    const worthCard = rtmLeft > 1 || estimatePlayerValueLakh(player) >= 500 || teamCeiling >= 550
    const shouldUse = worthCard && orig <= effectiveCap

    return {
      action: shouldUse ? 'use_rtm' : 'decline_rtm',
      aiFranchise: rtm.eligibleTeam,
      delayMs: rtmDelayMs,
    }
  }

  if (phase === 'FINAL_BIDDER_CHANCE') {
    const hbSeat = seats[rtm.highestBidder]
    const eligSeat = seats[rtm.eligibleTeam]
    if (!hbSeat?.isAi) return null
    const orig = Number(rtm.originalBidLakh) || 0
    const hbMaxSafe = getMaxSafeBidLakh(hbSeat)

    // Honor validated Gemini counter-bid if available
    if (geminiRtm?.action === 'submit_final_bid' && typeof geminiRtm.revisedBidLakh === 'number') {
      const snapped = snapToLegalBidLakh(geminiRtm.revisedBidLakh)
      const legalRevised = Math.min(hbMaxSafe, Math.max(orig, snapped))
      return {
        action: 'submit_final_bid',
        revisedBidLakh: legalRevised,
        aiFranchise: rtm.highestBidder,
        delayMs: rtmDelayMs,
      }
    }

    const hbCeiling = Math.min(
      hbMaxSafe,
      Math.round(computeTeamValuationLakh(roomState, hbSeat, player, remainingPool) * 1.08),
    )

    let revised = orig
    if (hbCeiling > orig) {
      const eligMaxSafe = eligSeat ? getMaxSafeBidLakh(eligSeat) : Infinity
      const step = getBidStepLakh(orig)

      // Purse-aware price-out tactic: if RTM team's max affordable purse is inside our ceiling, price them out!
      if (eligMaxSafe >= orig && eligMaxSafe + step <= hbCeiling) {
        revised = snapToLegalBidLakh(eligMaxSafe + step)
      } else {
        // Otherwise apply a sharp strategic bump (35%–65% of remaining headroom, capped cleanly)
        const headroom = hbCeiling - orig
        const bump = Math.min(300, Math.max(step, Math.round(headroom * 0.55)))
        revised = snapToLegalBidLakh(orig + bump)
      }

      if (revised < orig || revised > hbMaxSafe) {
        revised = Math.min(hbMaxSafe, orig)
      }
    }

    return {
      action: 'submit_final_bid',
      revisedBidLakh: revised,
      aiFranchise: rtm.highestBidder,
      delayMs: rtmDelayMs,
    }
  }

  if (phase === 'FINAL_RTM_DECISION') {
    const eligSeat = seats[rtm.eligibleTeam]
    if (!eligSeat?.isAi) return null
    const rev = Number(rtm.revisedBidLakh ?? rtm.originalBidLakh) || 0
    const check = validateRtmMatch(eligSeat, player, rev)
    if (!check.ok) {
      return { action: 'decline_final_rtm', aiFranchise: rtm.eligibleTeam, delayMs: 1600 }
    }

    // Honor validated Gemini final RTM decision if available
    if (geminiRtm?.action === 'match_rtm' || geminiRtm?.action === 'decline_final_rtm') {
      return { action: geminiRtm.action, aiFranchise: rtm.eligibleTeam, delayMs: rtmDelayMs }
    }

    const teamCeiling = computeTeamValuationLakh(roomState, eligSeat, player, remainingPool)
    // Slight stretch (+12%) since the RTM card is already committed once invoked
    const matchCap = Math.round(teamCeiling * 1.12)
    return {
      action: rev <= matchCap ? 'match_rtm' : 'decline_final_rtm',
      aiFranchise: rtm.eligibleTeam,
      delayMs: rtmDelayMs,
    }
  }

  return null
}
