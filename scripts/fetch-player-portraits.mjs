import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath, pathToFileURL } from 'url'
import { IPL_2027_AUCTION_PLAYERS } from '../src/data/ipl2027AuctionPlayers.js'
import { IPL_2026_SQUADS_BY_TEAM } from '../src/data/ipl2026Squads.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PUBLIC_PLAYERS_DIR = path.join(ROOT, 'public', 'players')
const TMP_RAW_DIR = path.join(ROOT, 'node_modules', '.cache', 'flash-portraits-raw')
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'playerPortraits.js')
const REPORT_PATH = path.join(TMP_RAW_DIR, 'report.json')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const FILL_MISSING_ONLY = process.argv.includes('--fill-missing')

// Extra search aliases for ESPN / CricTracker lookups
const EXTRA_QUERY_ALIASES = {
  'jimmy-neesham': ['James Neesham', 'Jimmy Neesham'],
  'josh-little': ['Joshua Little', 'Josh Little'],
  'ashok-sharma': ['Ashok Sharma'],
  'aman-khan': ['Aman Hakim Khan', 'Aman Khan'],
  'prithviraj-yarra': ['Yarra Prithviraj', 'Prithviraj Yarra'],
  'harnoor-pannu': ['Harnoor Singh', 'Harnoor Singh Pannu', 'Harnoor Pannu'],
  'avinash-pyla': ['Pyla Avinash', 'Avinash Pyla'],
  'smaran-ravichandran': ['Smaran Ravichandran', 'R Smaran', 'Smaran R'],
  'shubham-dubey': ['Shubham Dubey'],
  'pravin-dubey': ['Pravin Dubey'],
  'robin-minz': ['Robin Minz'],
  'naman-tiwari': ['Naman Tiwari'],
  'raghu-sharma': ['Raghu Sharma'],
  'steve-smith': ['Steven Smith', 'Steve Smith'],
  'k-s-bharat': ['Srikar Bharat', 'KS Bharat', 'Kona Srikar Bharat'],
  'jeffery-vandersay': ['Jeffrey Vandersay'],
  'william-o-rourke': ['Will ORourke', "Will O'Rourke", 'William ORourke'],
  'zahir-khan-pakten': ['Zahir Khan'],
  'auqib-nabi': ['Auqib Nabi', 'Auqib Nabi Dar', 'Auqib Dar'],
  'digvesh-rathi': ['Digvesh Rathi', 'Digvesh Singh Rathi', 'Digvesh Singh'],
  'rasikh-salam': ['Rasikh Salam', 'Rasikh Dar', 'Rasikh Salam Dar'],
  'm-siddharth': ['Manimaran Siddharth', 'M Siddharth'],
  'arshad-khan': ['Arshad Khan', 'Mohd Arshad Khan'],
  'yudhvir-charak': ['Yudhvir Singh Charak', 'Yudhvir Singh', 'Yudhvir Charak'],
  'sai-kishore': ['R Sai Kishore', 'Sai Kishore', 'Ravisrinivasan Sai Kishore'],
  'aman-rao-perala': ['Aman Rao', 'Aman Rao Perala'],
  'mitch-owen': ['Mitchell Owen', 'Mitch Owen'],
  'dwayne-bravo': ['Dwayne Bravo', 'DJ Bravo'],
  'ab-de-villiers': ['AB de Villiers'],
  'ms-dhoni': ['MS Dhoni', 'Mahendra Singh Dhoni'],
}

// Already bundled high-res Figma cutouts in src/assets/ipl/players/
const BUNDLED_SLUGS = new Set([
  'jasprit-bumrah',
  'suryakumar-yadav',
  'hardik-pandya',
  'rohit-sharma',
  'tilak-varma',
  'jos-buttler',
])

// Canonical slug aliases so IPL 2026 squad names & IPL 2025/2027 auction names share one portrait
export const CANONICAL_NAME_ALIASES = {
  'mahendra singh dhoni': 'ms dhoni',
  'm s dhoni': 'ms dhoni',
  'vaibhav sooryavanshi': 'vaibhav suryavanshi',
  'syed khaleel ahmed': 'khaleel ahmed',
  'mohammed shami': 'mohammad shami',
  'mohammed siraj': 'mohammad siraj',
  'lungisani ngidi': 'lungi ngidi',
  't natarajan': 't natarajan',
  'r sai kishore': 'sai kishore',
  'ravichandaran ashwin': 'ravichandran ashwin',
  'shahbaz ahamad': 'shahbaz ahmed',
  'digvesh singh rathi': 'digvesh rathi',
  'lhuan dre pretorious': 'lhuan dre pretorius',
  'smaran ravichandaran': 'smaran ravichandran',
  'allah mohammad ghazanfar': 'allah ghazanfar',
  'auqib dar': 'auqib nabi',
  'auqib nabi dar': 'auqib nabi',
  'mohd arshad khan': 'arshad khan',
  'rasikh dar': 'rasikh salam',
  'rasikh salam dar': 'rasikh salam',
  'venkata satyanarayana penmetsa': 'satyanarayana raju',
  'pvsn raju': 'satyanarayana raju',
  'manimaran siddharth': 'm siddharth',
  'varun chakravarthy': 'varun chakaravarthy',
  'nitish kumar reddy': 'nitish reddy',
  'philip salt': 'phil salt',
  'phillip salt': 'phil salt',
  'william jacks': 'will jacks',
  'jacob bethell': 'jacob bethell',
  'matthew short': 'matt short',
  'zakary foulkes': 'zak foulkes',
  'corbin bosch': 'corbin bosch',
  'ab de villiers': 'ab de villiers',
  'abraham de villiers': 'ab de villiers',
  'k l rahul': 'kl rahul',
  'kagiso rabada': 'kagiso rabada',
  'quinton de kock': 'quinton de kock',
  'faf du plessis': 'faf du plessis',
  'wanindu hasaranga': 'wanindu hasaranga',
  'vijaykumar vyshak': 'vyshak vijaykumar',
  'suyash sharma': 'suyash sharma',
  'yash dayal': 'yash dayal',
  'rohan kunnummal': 'rohan kunnummal',
  'gurnoor singh brar': 'gurnoor brar',
  'harpreet brar': 'harpreet brar',
  'arjun tendulkar': 'arjun tendulkar',
  'prince yadav': 'prince yadav',
  'musheer khan': 'musheer khan',
  'suryansh shedge': 'suryansh shedge',
  'priyansh arya': 'priyansh arya',
  'aniket verma': 'aniket verma',
  'ashwani kumar': 'ashwani kumar',
  'vignesh puthur': 'vignesh puthur',
  'vipraj nigam': 'vipraj nigam',
  'swastik chikara': 'swastik chikara',
  'angkrish raghuvanshi': 'angkrish raghuvanshi',
  'shaik rasheed': 'shaik rasheed',
  'andre siddarth': 'andre siddarth',
  'kamlesh nagarkoti': 'kamlesh nagarkoti',
  'shreyas gopal': 'shreyas gopal',
  'naman dhir': 'naman dhir',
  'robin minz': 'robin minz',
  'raj bawa': 'raj angad bawa',
  'raj angad bawa': 'raj angad bawa',
  'bevon jacobs': 'bevon jacobs',
  'abhinandan singh': 'abhinandan singh',
  'mohit rathee': 'mohit rathee',
  'abhinav manohar': 'abhinav manohar',
  'atharva taide': 'atharva taide',
  'sachin baby': 'sachin baby',
  'zeeshan ansari': 'zeeshan ansari',
  'eshan malinga': 'eshan malinga',
  'yudhvir singh': 'yudhvir singh charak',
  'yudhvir singh charak': 'yudhvir singh charak',
  'kunal singh rathore': 'kunal singh rathore',
  'shubham dubey': 'shubham dubey',
  'ashok sharma': 'ashok sharma',
  'kwena maphaka': 'kwena maphaka',
  'akasha madhwal': 'akash madhwal',
  'akash madhwal': 'akash madhwal',
  'vaibhav arora': 'vaibhav arora',
  'harshit rana': 'harshit rana',
  'ramandeep singh': 'ramandeep singh',
  'anukul roy': 'anukul roy',
  'luvneet sisodia': 'luvnith sisodia',
  'luvnith sisodia': 'luvnith sisodia',
  'mayank markande': 'mayank markande',
  'spencer johnson': 'spencer johnson',
  'manish pandey': 'manish pandey',
  'ajinkya rahane': 'ajinkya rahane',
  'umran malik': 'umran malik',
  'chetan sakariya': 'chetan sakariya',
  'akshar patel': 'axar patel',
}

export function normalizeName(name = '') {
  const cleaned = String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return CANONICAL_NAME_ALIASES[cleaned] || cleaned
}

export function toSlug(name = '') {
  return normalizeName(name).replace(/\s+/g, '-')
}

// Cricbuzz generic silhouette placeholder image IDs (must ALWAYS be rejected!)
const CRICBUZZ_PLACEHOLDER_IDS = new Set(['174146', '182026'])

// Cricbuzz IPL + Legends/Masters + International team squad pages
const CRICBUZZ_TEAM_PAGES = [
  // 10 IPL Franchises
  ['chennai-super-kings', 58],
  ['delhi-capitals', 61],
  ['punjab-kings', 65],
  ['kolkata-knight-riders', 63],
  ['mumbai-indians', 62],
  ['royal-challengers-bengaluru', 59],
  ['rajasthan-royals', 64],
  ['sunrisers-hyderabad', 255],
  ['gujarat-titans', 971],
  ['lucknow-super-giants', 966],
  // Legends / Champions / Masters squads (covers retired IPL Legends!)
  ['india-champions', 2005],
  ['south-africa-champions', 2014],
  ['west-indies-champions', 2021],
  ['england-champions', 2030],
  ['australia-champions', 2039],
  ['pakistan-champions', 2046],
  ['india-masters', 2326],
  ['sri-lanka-masters', 2335],
  ['west-indies-masters', 2344],
  ['australia-masters', 2353],
  ['south-africa-masters', 2362],
  ['england-masters', 2371],
  // Major International squads
  ['india', 2],
  ['australia', 4],
  ['england', 9],
  ['south-africa', 11],
  ['new-zealand', 13],
  ['west-indies', 10],
  ['sri-lanka', 5],
  ['afghanistan', 96],
  ['bangladesh', 6],
  ['ireland', 27],
  ['zimbabwe', 12],
  ['united-states-of-america', 15],
  ['pakistan', 3],
  ['scotland', 23],
  ['netherlands', 24],
]

async function fetchWithTimeout(url, opts = {}, timeoutMs = 12000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, ...(opts.headers || {}) },
    })
  } finally {
    clearTimeout(t)
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const idx = next++
      results[idx] = await fn(items[idx], idx)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker))
  return results
}

function namesMatchScore(targetNorm, candidateName) {
  const candNorm = normalizeName(candidateName)
  if (!candNorm || !targetNorm) return 0
  if (candNorm === targetNorm) return 100
  const tTokens = targetNorm.split(' ').filter(Boolean)
  const cTokens = candNorm.split(' ').filter(Boolean)
  const tLast = tTokens[tTokens.length - 1]
  const cLast = cTokens[cTokens.length - 1]
  if (tLast !== cLast) {
    // Allow minor surname spelling variants only if first name matches exactly
    if (!(tTokens[0] === cTokens[0] && tLast.length >= 5 && cLast.startsWith(tLast.slice(0, 5)))) {
      return 0
    }
  }
  const tFirst = tTokens[0]
  const cFirst = cTokens[0]
  if (tFirst === cFirst) return 90
  // Initial match e.g. "T Natarajan" vs "Thangarasu Natarajan" or "KL Rahul" vs "Kannaur Lokesh Rahul"
  if (tFirst.length <= 2 && cFirst.startsWith(tFirst[0])) return 80
  if (cFirst.length <= 2 && tFirst.startsWith(cFirst[0])) return 80
  if (tFirst.length >= 3 && cFirst.startsWith(tFirst.slice(0, 3))) return 75
  if (cFirst.length >= 3 && tFirst.startsWith(cFirst.slice(0, 3))) return 75
  return 0
}

async function indexCricbuzzTeams() {
  const byNormName = new Map() // normName -> { url, imgId, rawName, team }
  console.log(`Indexing ${CRICBUZZ_TEAM_PAGES.length} Cricbuzz team squad pages...`)

  await runPool(CRICBUZZ_TEAM_PAGES, 6, async ([teamSlug, teamId]) => {
    const url = `https://www.cricbuzz.com/cricket-team/${teamSlug}/${teamId}/players`
    try {
      const res = await fetchWithTimeout(url)
      if (!res.ok) return
      const html = await res.text()
      // Match all player image URLs: https://static.cricbuzz.com/a/img/v1/i1/c{id}/{player-slug}.jpg
      const regex = /https:\/\/static\.cricbuzz\.com\/a\/img\/v1\/(?:[^"'<>/]+\/)?i1\/c(\d+)\/([a-z0-9-]+)\.jpg/gi
      for (const m of html.matchAll(regex)) {
        const imgId = m[1]
        const slugRaw = m[2]
        if (CRICBUZZ_PLACEHOLDER_IDS.has(imgId)) continue
        if (slugRaw === 'i' || slugRaw.length < 3) continue
        const norm = normalizeName(slugRaw.replace(/-/g, ' '))
        const highResUrl = `https://static.cricbuzz.com/a/img/v1/400x400/i1/c${imgId}/${slugRaw}.jpg`
        // Prefer IPL team pages (earlier in list) if already present
        if (!byNormName.has(norm)) {
          byNormName.set(norm, { url: highResUrl, imgId, rawSlug: slugRaw, team: teamSlug })
        }
      }
    } catch {
      // ignore unreachable team page
    }
  })

  console.log(`Indexed ${byNormName.size} unique Cricbuzz studio player headshots.`)
  return byNormName
}

function findInCricbuzzIndex(cbIndex, playerName) {
  const norm = normalizeName(playerName)
  if (cbIndex.has(norm)) return cbIndex.get(norm)
  let best = null
  let bestScore = 0
  for (const [k, val] of cbIndex.entries()) {
    const sc = namesMatchScore(norm, k)
    if (sc > bestScore) {
      bestScore = sc
      best = val
    }
  }
  return bestScore >= 80 ? best : null
}

async function lookupCrictrackerHeadshot(slug, namesList) {
  const slugsToTry = new Set([slug])
  for (const n of namesList) {
    const s = String(n || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
    if (s) slugsToTry.add(s)
  }

  for (const trySlug of slugsToTry) {
    try {
      const res = await fetchWithTimeout(`https://www.crictracker.com/cricket-players/${trySlug}/`)
      if (!res.ok) continue
      const html = await res.text()
      const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
      if (og && /media\.crictracker\.com\/player\/head\//i.test(og)) {
        return { url: og, trySlug }
      }
      // Also inspect inline player/head image inside body
      const inline = html.match(/https:\/\/media\.crictracker\.com\/player\/head\/[^\s"'<>]+\.(?:png|jpg|jpeg|webp)/i)?.[0]
      if (inline) {
        return { url: inline, trySlug }
      }
    } catch {
      // try next slug
    }
  }
  return null
}

async function lookupEspnHeadshot(playerName, slug) {
  const queries = [...new Set([...(EXTRA_QUERY_ALIASES[slug] || []), playerName, normalizeName(playerName)])]
  const norm = normalizeName(playerName)

  for (const q of queries) {
    try {
      const sr = await fetchWithTimeout(
        `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(q)}&limit=6&type=player`,
      )
      if (!sr.ok) continue
      const sj = await sr.json()
      const cricketItems = (sj.items || []).filter((x) => x.sport === 'cricket')
      let bestItem = null
      let bestScore = 0
      for (const item of cricketItems) {
        let sc = Math.max(
          namesMatchScore(norm, item.displayName || ''),
          namesMatchScore(norm, item.name || ''),
        )
        for (const aq of EXTRA_QUERY_ALIASES[slug] || []) {
          sc = Math.max(sc, namesMatchScore(normalizeName(aq), item.displayName || ''))
        }
        if (sc > bestScore) {
          bestScore = sc
          bestItem = item
        }
      }
      if (!bestItem || bestScore < 75) continue

      const ar = await fetchWithTimeout(
        `https://site.web.api.espn.com/apis/common/v3/sports/cricket/athletes/${bestItem.id}`,
      )
      if (!ar.ok) continue
      const aj = await ar.json()
      const href = aj.athlete?.headshot?.href || aj.headshot?.href || ''
      if (!href || href.includes('default-player-logo')) continue
      return { url: href, espnId: bestItem.id, matchedName: bestItem.displayName }
    } catch {
      // try next query
    }
  }
  return null
}

async function downloadBuffer(url) {
  try {
    const res = await fetchWithTimeout(url, {}, 14000)
    if (!res.ok) return null
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('image/')) return null
    const ab = await res.arrayBuffer()
    const buf = Buffer.from(ab)
    if (buf.byteLength < 2500) return null
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'
    return { buf, sha256, ext }
  } catch {
    return null
  }
}

async function main() {
  fs.mkdirSync(PUBLIC_PLAYERS_DIR, { recursive: true })
  fs.mkdirSync(TMP_RAW_DIR, { recursive: true })

  // 1. Collect all unique canonical players across Auction Pool (247) + IPL 2026 Squads (250)
  const playerMap = new Map() // slug -> { slug, name, altNames: Set, inAuction, in2026 }
  const addPlayer = (name, source) => {
    const slug = toSlug(name)
    if (!slug) return
    if (!playerMap.has(slug)) {
      playerMap.set(slug, {
        slug,
        name,
        altNames: new Set([name]),
        inAuction: false,
        in2026: false,
      })
    } else {
      playerMap.get(slug).altNames.add(name)
    }
    if (source === 'auction') playerMap.get(slug).inAuction = true
    if (source === 'squad2026') playerMap.get(slug).in2026 = true
  }

  for (const p of IPL_2027_AUCTION_PLAYERS) addPlayer(p.name, 'auction')
  for (const squad of Object.values(IPL_2026_SQUADS_BY_TEAM)) {
    for (const p of squad) addPlayer(p.name, 'squad2026')
  }

  const allPlayers = [...playerMap.values()]
  console.log(`Total canonical unique players to resolve: ${allPlayers.length}`)

  // 2. Load previous manifest if --fill-missing mode
  const existingManifest = {}
  if (FILL_MISSING_ONLY && fs.existsSync(MANIFEST_PATH)) {
    const srcText = fs.readFileSync(MANIFEST_PATH, 'utf8')
    for (const m of srcText.matchAll(/'([a-z0-9-]+)':\s*\{\s*src:\s*'([^']+)',\s*kind:\s*'([^']+)'\s*\}/g)) {
      if (fs.existsSync(path.join(ROOT, 'public', m[2].replace(/^\//, '')))) {
        existingManifest[m[1]] = { src: m[2], kind: m[3] }
      }
    }
    console.log(`Loaded ${Object.keys(existingManifest).length} already-verified portraits from previous pass.`)
  }

  // Index Cricbuzz squad headshots only when doing a full run
  const cbIndex = FILL_MISSING_ONLY ? new Map() : await indexCricbuzzTeams()

  // 3. Resolve each player (Tier 0 Bundled -> Tier 1 ESPN Cutout -> Tier 2 Cricbuzz -> Tier 3 CricTracker)
  const candidates = [] // { slug, name, source, url, rawPath, sha256 }
  const missing = []
  let bundledCount = 0

  await runPool(allPlayers, 10, async (p) => {
    if (BUNDLED_SLUGS.has(p.slug)) {
      bundledCount += 1
      return
    }
    if (FILL_MISSING_ONLY && existingManifest[p.slug]) {
      return
    }

    // Tier 1: ESPN transparent studio cutout (with aliases)
    const espn = await lookupEspnHeadshot(p.name, p.slug)
    if (espn?.url) {
      const dl = await downloadBuffer(espn.url)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        candidates.push({
          slug: p.slug,
          name: p.name,
          source: 'espn',
          url: espn.url,
          rawPath,
          sha256: dl.sha256,
        })
        return
      }
    }

    // Tier 2: Cricbuzz studio headshot
    if (cbIndex.size > 0) {
      let cb = null
      for (const nm of p.altNames) {
        cb = findInCricbuzzIndex(cbIndex, nm)
        if (cb) break
      }
      if (cb?.url) {
        const dl = await downloadBuffer(cb.url)
        if (dl) {
          const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
          fs.writeFileSync(rawPath, dl.buf)
          candidates.push({
            slug: p.slug,
            name: p.name,
            source: 'cricbuzz',
            url: cb.url,
            rawPath,
            sha256: dl.sha256,
          })
          return
        }
      }
    }

    // Tier 3: CricTracker studio headshot (300x300 PNG)
    const allNames = [...p.altNames, ...(EXTRA_QUERY_ALIASES[p.slug] || [])]
    const ct = await lookupCrictrackerHeadshot(p.slug, allNames)
    if (ct?.url) {
      const dl = await downloadBuffer(ct.url)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        candidates.push({
          slug: p.slug,
          name: p.name,
          source: 'crictracker',
          url: ct.url,
          rawPath,
          sha256: dl.sha256,
        })
        return
      }
    }

    missing.push({ slug: p.slug, name: p.name, inAuction: p.inAuction, in2026: p.in2026 })
  })

  // 4. Reject any SHA-256 hash shared by >= 2 distinct players (catches unknown placeholder silhouettes!)
  const hashCounts = new Map()
  for (const c of candidates) {
    hashCounts.set(c.sha256, (hashCounts.get(c.sha256) || 0) + 1)
  }
  const duplicateHashes = new Set([...hashCounts.entries()].filter(([, cnt]) => cnt >= 2).map(([h]) => h))
  if (duplicateHashes.size > 0) {
    console.log(`Detected ${duplicateHashes.size} repeated placeholder image hash(es) — rejecting those entries!`)
  }

  const validCandidates = []
  for (const c of candidates) {
    if (duplicateHashes.has(c.sha256)) {
      const p = playerMap.get(c.slug)
      missing.push({ slug: c.slug, name: c.name, inAuction: p.inAuction, in2026: p.in2026, reason: 'placeholder_hash' })
      continue
    }
    validCandidates.push(c)
  }

  // 5. Optimize all valid images to public/players/<slug>.webp using Pillow
  console.log(`Optimizing ${validCandidates.length} verified portraits to WebP via Pillow...`)
  const pyJobs = validCandidates.map((c) => ({
    slug: c.slug,
    rawPath: c.rawPath,
    outPath: path.join(PUBLIC_PLAYERS_DIR, `${c.slug}.webp`),
  }))

  const pyRes = spawnSync('python', [path.join(__dirname, 'optimize_portraits.py')], {
    input: JSON.stringify(pyJobs),
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
  if (pyRes.status !== 0) {
    console.error('Pillow optimizer failed:', pyRes.stderr)
    process.exit(1)
  }
  const optimized = JSON.parse(pyRes.stdout)

  // 6. Merge with existing manifest & generate src/data/playerPortraits.js
  const merged = { ...existingManifest }
  const bySource = { bundled: bundledCount, previous: Object.keys(existingManifest).length, espn: 0, cricbuzz: 0, crictracker: 0 }

  for (const c of validCandidates) {
    const meta = optimized[c.slug]
    if (!meta || meta.error) {
      const p = playerMap.get(c.slug)
      missing.push({ slug: c.slug, name: c.name, inAuction: p.inAuction, in2026: p.in2026, reason: meta?.error || 'opt_fail' })
      continue
    }
    bySource[c.source] = (bySource[c.source] || 0) + 1
    merged[c.slug] = { src: `/players/${c.slug}.webp`, kind: meta.kind }
  }

  let totalBytes = 0
  let cutoutCount = 0
  let photoCount = 0
  const manifestEntries = []
  for (const slug of Object.keys(merged).sort()) {
    const entry = merged[slug]
    const fp = path.join(ROOT, 'public', entry.src.replace(/^\//, ''))
    if (fs.existsSync(fp)) totalBytes += fs.statSync(fp).size
    if (entry.kind === 'cutout') cutoutCount += 1
    else photoCount += 1
    manifestEntries.push(`  '${slug}': { src: '${entry.src}', kind: '${entry.kind}' },`)
  }

  const manifestSource = `// Auto-generated professional player portrait manifest.
// Generated by scripts/fetch-player-portraits.mjs — do not hand-edit.

export const PLAYER_PORTRAIT_MANIFEST = {
${manifestEntries.join('\n')}
}
`
  fs.writeFileSync(MANIFEST_PATH, manifestSource, 'utf8')

  const report = {
    totalUnique: allPlayers.length,
    bundled: bundledCount,
    matchedExternal: manifestEntries.length,
    totalCovered: bundledCount + manifestEntries.length,
    missingCount: missing.length,
    bySource,
    cutoutCount,
    photoCount,
    totalWebpMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    missing: missing.sort((a, b) => a.name.localeCompare(b.name)),
  }
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')

  console.log('\n=== PORTRAIT FETCH SUMMARY ===')
  console.log(`Total Unique Players : ${report.totalUnique}`)
  console.log(`Covered              : ${report.totalCovered} / ${report.totalUnique} (${((report.totalCovered / report.totalUnique) * 100).toFixed(1)}%)`)
  console.log(`Sources              :`, report.bySource)
  console.log(`Framing              : ${cutoutCount} transparent cutouts, ${photoCount} studio photos`)
  console.log(`Total public/players : ${report.totalWebpMB} MB`)
  console.log(`Missing              : ${report.missingCount}`)
  if (missing.length > 0) {
    console.log('Missing sample:', missing.slice(0, 30).map((m) => `${m.name} (${m.inAuction ? 'A' : ''}${m.in2026 ? 'R' : ''})`).join(', '))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main()
}
