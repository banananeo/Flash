// Vercel serverless route: POST /api/auction-ai
// Hybrid IPL Auction AI strategy advisor backed by Google AI Studio (Gemini).
// Uses server-only GEMINI_API_KEY (never exposed to browser) and returns a clean
// `{ provider: 'fallback' }` signal whenever unconfigured, timed out, or rate-limited.

const VALID_TEAMS = new Set(['MI', 'CSK', 'RCB', 'KKR', 'SRH', 'DC', 'GT', 'LSG', 'PBKS', 'RR'])
const MAX_BODY_BYTES = 12 * 1024
const UPSTREAM_TIMEOUT_MS = 2600

// Simple per-instance sliding-window rate limiter (45 req/min per IP)
const IP_BUCKETS = new Map()
const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQ = 45

function checkRateLimit(req) {
  const ip =
    String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || 'local')
      .split(',')[0]
      .trim() || 'local'
  const now = Date.now()
  const list = (IP_BUCKETS.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
  if (list.length >= RATE_MAX_REQ) {
    IP_BUCKETS.set(ip, list)
    return false
  }
  list.push(now)
  IP_BUCKETS.set(ip, list)
  if (IP_BUCKETS.size > 400) {
    for (const [k, arr] of IP_BUCKETS.entries()) {
      if (!arr.length || now - arr[arr.length - 1] >= RATE_WINDOW_MS) IP_BUCKETS.delete(k)
    }
  }
  return true
}

function normalizeOrigin(origin = '') {
  const raw = String(origin || '').trim()
  if (/^capacitor:\/\/localhost\/?$/i.test(raw)) return 'capacitor://localhost'
  try {
    const u = new URL(raw)
    return `${u.protocol}//${u.host}`.toLowerCase()
  } catch {
    return ''
  }
}

function isAllowedOrigin(req, origin) {
  if (!origin) return true // Same-origin server/direct requests may omit Origin
  const norm = normalizeOrigin(origin)
  if (!norm) return false
  if (norm === 'capacitor://localhost') return true
  try {
    const u = new URL(norm)
    const reqHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').toLowerCase()
    if (reqHost && u.host.toLowerCase() === reqHost) return true
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true
  } catch {
    return false
  }
  return false
}

function snapBidLakh(val) {
  const n = Math.max(0, Math.round(Number(val) || 0))
  if (n <= 0) return 0
  if (n < 100) return Math.max(30, Math.round(n / 5) * 5)
  return Math.round(n / 25) * 25
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
      throw Object.assign(new Error('Payload too large'), { status: 413 })
    }
    return JSON.parse(req.body)
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) {
      throw Object.assign(new Error('Payload too large'), { status: 413 })
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw)
}

function buildLotPlanPrompt(body) {
  const p = body.player || {}
  const teams = Array.isArray(body.aiTeams) ? body.aiTeams : []

  const playerLine = [
    `${p.name} (${p.category || 'Capped'}${p.aiTier ? `, tier ${p.aiTier}` : ''})`,
    `${p.specialism || p.roleCode} [${p.subRole || p.roleCode}]`,
    p.overseas ? `Overseas (${p.country})` : 'Indian',
    p.age != null ? `Age ${p.age}` : null,
    p.iplMatches != null ? `IPL ${p.iplMatches}m` : null,
    p.iplRuns ? `${p.iplRuns} runs` : null,
    p.iplWickets ? `${p.iplWickets} wkts` : null,
    p.previousTeam ? `Prev: ${p.previousTeam}` : null,
    `Base: ${p.basePriceLakh}L`,
    `MarketRef: ${p.localValueLakh}L`,
  ]
    .filter(Boolean)
    .join(' | ')

  const teamLines = teams
    .map(
      (t) =>
        `${t.code} (${t.style}): purse=${t.purseLakh}L, safeMax=${t.maxSafeBidLakh}L, squad=${t.squadCount}/25, OS=${t.overseasCount}/8, WK=${t.wk}, PACE=${t.pace}, SPIN=${t.spin}, AR=${t.ar}, BAT=${t.bat}, RTM=${t.rtmLeft}, baseline=${t.localBaselineLakh}L`,
    )
    .join('\n')

  return `You are the live auction strategy analyst for AI-controlled IPL franchises in a realistic IPL mega auction (all currency in integer Lakhs: 100L = ₹1 Cr, 1000L = ₹10 Cr, 2500L = ₹25 Cr).

Player on the block (Lot ${body.lotNumber || 1}, ${body.remainingLotsCount || 0} lots left, ${body.scarcitySameRoleHighTier ?? 0} high-tier ${p.subRole || p.roleCode} left):
${playerLine}

AI Franchises:
${teamLines}

Decide each listed AI franchise's realistic maximum bid ceiling in Lakhs (0 means pass/no interest).
Rules:
- Respect real IPL cricket stature, team Playing-XI balance (don't overpay for a 3rd WK or fill last overseas slot on depth), franchise DNA, former-team loyalty, and remaining purse discipline.
- Elite Indian/marquee stars & top Legends can trigger 1400L–2600L bidding wars; aging/overpriced overseas depth players should get 0 from most or all teams (can go UNSOLD).
- Never exceed a team's safeMax. Return 0 if below base price (${p.basePriceLakh}L).
- Return ONLY JSON matching the schema: { "ceilings": [ { "team": "MI", "maxBidLakh": 1200 }, ... ] }.`
}

function buildRtmPrompt(body) {
  const p = body.player || {}
  const el = body.eligibleTeam || {}
  const hb = body.highestBidder || {}
  const phase = body.phase

  let instruction = ''
  if (phase === 'RTM_AVAILABLE') {
    instruction = `Decide whether ${el.code} should invoke RTM ("use_rtm") or decline ("decline_rtm"). Conserve the last RTM card (rtmLeft=1) unless this player is high-impact or fills an urgent XI hole.`
  } else if (phase === 'FINAL_BIDDER_CHANCE') {
    instruction = `Decide ${hb.code}'s ONE final counter-bid ("submit_final_bid") at or above ${body.originalBidLakh}L and <= ${hb.maxSafeBidLakh}L. Consider ${el.code}'s remaining safeMax (${el.maxSafeBidLakh}L): either keep ${body.originalBidLakh}L if already at fair value, raise strategically to test them, or price them out if worth it.`
  } else {
    instruction = `Decide whether ${el.code} should match ${body.revisedBidLakh}L ("match_rtm") or decline ("decline_final_rtm"). Remember declining still consumes the RTM card, but matching must stay sensible for squad purse.`
  }

  return `You are an IPL 2025 mega-auction RTM strategist (currency in integer Lakhs: 100L = ₹1 Cr).
Phase: ${phase}
Player: ${p.name} (${p.category}, ${p.subRole || p.roleCode}, ${p.overseas ? 'Overseas' : 'Indian'}, refValue=${p.localValueLakh}L)
Original bid: ${body.originalBidLakh}L | Revised bid: ${body.revisedBidLakh}L
RTM Team ${el.code}: purse=${el.purseLakh}L, safeMax=${el.maxSafeBidLakh}L, squad=${el.squadCount}/25, OS=${el.overseasCount}/8, WK=${el.wk}, rtmLeft=${el.rtmLeft}, refCeiling=${el.localCeilingLakh}L
Highest Bidder ${hb.code}: purse=${hb.purseLakh}L, safeMax=${hb.maxSafeBidLakh}L, squad=${hb.squadCount}/25, OS=${hb.overseasCount}/8, WK=${hb.wk}, refCeiling=${hb.localCeilingLakh}L

${instruction}
Return ONLY JSON matching the schema.`
}

async function callGemini({ apiKey, model, prompt, responseSchema }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
          responseSchema,
        },
      }),
    })

    if (res.status === 429) {
      return { ok: false, reason: 'rate_limited' }
    }
    if (!res.ok) {
      return { ok: false, reason: `upstream_${res.status}` }
    }

    const data = await res.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text) return { ok: false, reason: 'empty_response' }
    return { ok: true, json: JSON.parse(text) }
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, reason: 'timeout' }
    return { ok: false, reason: 'network_error' }
  } finally {
    clearTimeout(timer)
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  res.setHeader('Vary', 'Origin')
  const origin = req?.headers?.origin || ''
  if (origin && !isAllowedOrigin(req, origin)) {
    return res.status(403).json({ error: 'Forbidden origin' })
  }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', normalizeOrigin(origin))
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end()
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!checkRateLimit(req)) {
    return res.status(200).json({ provider: 'fallback', reason: 'rate_limited' })
  }

  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    return res.status(err?.status || 400).json({ error: err?.message || 'Invalid JSON body' })
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Missing request payload' })
  }

  const mode = body.mode
  if (mode !== 'lot_plan' && mode !== 'rtm_decision') {
    return res.status(400).json({ error: 'Invalid mode' })
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim()
  if (!apiKey) {
    return res.status(200).json({ provider: 'fallback', reason: 'not_configured' })
  }
  const model = String(process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite').trim() || 'gemini-2.5-flash-lite'

  if (mode === 'lot_plan') {
    const aiTeams = Array.isArray(body.aiTeams)
      ? body.aiTeams.filter((t) => VALID_TEAMS.has(t?.code)).slice(0, 10)
      : []
    if (!body.player?.name || aiTeams.length === 0) {
      return res.status(400).json({ error: 'Missing player or AI teams' })
    }

    const basePrice = Math.max(30, Number(body.player.basePriceLakh) || 30)
    const teamBounds = new Map(
      aiTeams.map((t) => [t.code, Math.max(0, Math.min(2800, Number(t.maxSafeBidLakh) || 0))]),
    )

    const schema = {
      type: 'OBJECT',
      properties: {
        ceilings: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              team: { type: 'STRING' },
              maxBidLakh: { type: 'INTEGER' },
            },
            required: ['team', 'maxBidLakh'],
          },
        },
      },
      required: ['ceilings'],
    }

    const result = await callGemini({
      apiKey,
      model,
      prompt: buildLotPlanPrompt({ ...body, aiTeams }),
      responseSchema: schema,
    })

    if (!result.ok || !Array.isArray(result.json?.ceilings)) {
      return res.status(200).json({ provider: 'fallback', reason: result.reason || 'invalid_output' })
    }

    const ceilings = {}
    for (const item of result.json.ceilings) {
      const code = String(item?.team || '').toUpperCase()
      if (!teamBounds.has(code)) continue
      const safeMax = teamBounds.get(code)
      const raw = Math.round(Number(item?.maxBidLakh) || 0)
      if (raw < basePrice || safeMax < basePrice) {
        ceilings[code] = 0
      } else {
        ceilings[code] = Math.min(safeMax, snapBidLakh(raw))
      }
    }

    return res.status(200).json({ provider: 'gemini', model, ceilings })
  }

  // mode === 'rtm_decision'
  const phase = body.phase
  if (!['RTM_AVAILABLE', 'FINAL_BIDDER_CHANCE', 'FINAL_RTM_DECISION'].includes(phase)) {
    return res.status(400).json({ error: 'Invalid RTM phase' })
  }

  const allowedActions =
    phase === 'RTM_AVAILABLE'
      ? ['use_rtm', 'decline_rtm']
      : phase === 'FINAL_BIDDER_CHANCE'
        ? ['submit_final_bid']
        : ['match_rtm', 'decline_final_rtm']

  const rtmSchema = {
    type: 'OBJECT',
    properties: {
      action: { type: 'STRING', enum: allowedActions },
      revisedBidLakh: { type: 'INTEGER' },
    },
    required: ['action'],
  }

  const result = await callGemini({
    apiKey,
    model,
    prompt: buildRtmPrompt(body),
    responseSchema: rtmSchema,
  })

  if (!result.ok || !allowedActions.includes(result.json?.action)) {
    return res.status(200).json({ provider: 'fallback', reason: result.reason || 'invalid_output' })
  }

  const decision = { action: result.json.action }
  if (phase === 'FINAL_BIDDER_CHANCE') {
    const orig = Math.max(30, Number(body.originalBidLakh) || 30)
    const maxSafe = Math.max(orig, Number(body.highestBidder?.maxSafeBidLakh) || orig)
    const rawRev = Number(result.json.revisedBidLakh)
    const clamped = Number.isFinite(rawRev)
      ? Math.min(maxSafe, Math.max(orig, snapBidLakh(rawRev)))
      : orig
    decision.revisedBidLakh = clamped
  }

  return res.status(200).json({ provider: 'gemini', model, decision })
}
