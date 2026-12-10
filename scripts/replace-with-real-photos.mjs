import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import { IPL_2027_AUCTION_PLAYERS } from '../src/data/ipl2027AuctionPlayers.js'
import { IPL_2026_SQUADS_BY_TEAM } from '../src/data/ipl2026Squads.js'
import { normalizeName, toSlug } from './fetch-player-portraits.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PUBLIC_PLAYERS_DIR = path.join(ROOT, 'public', 'players')
const TMP_RAW_DIR = path.join(ROOT, 'node_modules', '.cache', 'flash-portraits-raw')
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'playerPortraits.js')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const BUNDLED_SLUGS = new Set([
  'jasprit-bumrah',
  'suryakumar-yadav',
  'hardik-pandya',
  'rohit-sharma',
  'tilak-varma',
  'jos-buttler',
])

const CRICBUZZ_PLACEHOLDER_IDS = new Set(['174146', '182026'])

const SPORTZ_SITES = [
  { code: 'GT', url: 'https://www.gujarattitansipl.com/players', imgTpl: (id) => `https://www.gujarattitansipl.com/static-assets/images/players/${id}.png` },
  { code: 'KKR', url: 'https://www.kkr.in/players', imgTpl: (id) => `https://www.kkr.in/static-assets/images/players/${id}.png` },
  { code: 'RR', url: 'https://www.rajasthanroyals.com/players', imgTpl: (id) => `https://www.rajasthanroyals.com/static-assets/images/players/${id}.png` },
  { code: 'DC', url: 'https://www.delhicapitals.in/players', imgTpl: (id) => `https://www.delhicapitals.in/static-assets/images/players/ipl/${id}.png` },
  { code: 'LSG', url: 'https://www.lucknowsupergiants.in/team', imgTpl: (id) => `https://www.lucknowsupergiants.in/static-assets/images/players/${id}.png` },
  { code: 'PBKS', url: 'https://www.punjabkingsipl.in/players', imgTpl: (id) => `https://www.punjabkingsipl.in/static-assets/images/players/${id}.png` },
  { code: 'MI', url: 'https://www.mumbaiindians.com/players', imgTpl: (id) => `https://www.mumbaiindians.com/static-assets/images/players/large/${id}.png` },
]

// Verified Cricbuzz profile IDs for legends & key stars (each is STILL name-verified on fetch!)
const CRICBUZZ_PROFILE_HINTS = {
  'glenn-maxwell': 7662,
  'suresh-raina': 413,
  'chris-gayle': 247,
  'brett-lee': 160,
  'shane-warne': 159,
  'shane-watson': 158,
  'kieron-pollard': 657,
  'dwayne-bravo': 242,
  'virender-sehwag': 26,
  'anil-kumble': 24,
  'gautam-gambhir': 52,
  'harbhajan-singh': 27,
  'irfan-pathan': 50,
  'yusuf-pathan': 570,
  'robin-uthappa': 527,
  'amit-mishra': 1454,
  'piyush-chawla': 466,
  'mayank-agarwal': 2195,
  'deepak-hooda': 9427,
  'k-s-bharat': 9025,
  'navdeep-saini': 9715,
  'chetan-sakariya': 13494,
  'krishnappa-gowtham': 8925,
  'prithvi-shaw': 12094,
  'josh-little': 11540,
  'jake-fraser-mcgurk': 14701,
  'gerald-coetzee': 13217,
  'rassie-van-der-dussen': 9582,
  'ibrahim-zadran': 13405,
  'kusal-perera': 8379,
  'kyle-mayers': 8440,
  'aaron-hardie': 13577,
  'ashton-turner': 9129,
  'ben-mcdermott': 9273,
  'daniel-sams': 11942,
  'jason-behrendorff': 9460,
  'josh-philippe': 12640,
  'riley-meredith': 12329,
  'sean-abbott': 7909,
  'spencer-johnson': 14645,
  'tanveer-sangha': 14628,
  'sam-billings': 8681,
  'richard-gleeson': 10499,
  'tymal-mills': 8655,
  'bhanuka-rajapaksa': 6530,
  'jeffery-vandersay': 10469,
  'lizaad-williams': 9211,
  'waqar-salamkheil': 13956,
  'zahir-khan-pakten': 11509,
}

async function fetchWithTimeout(url, opts = {}, timeoutMs = 11000) {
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

function namesLooseMatch(a, b) {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const ta = na.split(' ').filter(Boolean)
  const tb = nb.split(' ').filter(Boolean)
  if (ta.length === tb.length && ta.every((x) => tb.includes(x))) return true
  if (ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1]) return true
  // Initial match e.g. "K S Bharat" vs "KS Bharat" / "Srikar Bharat"
  if (ta[ta.length - 1] === tb[tb.length - 1] && ta[ta.length - 1].length >= 4) {
    if (ta[0][0] === tb[0][0] && (ta[0].length <= 2 || tb[0].length <= 2)) return true
  }
  const overlap = ta.filter((x) => x.length >= 3 && tb.includes(x))
  if (overlap.length >= 2) return true
  return false
}

function detectCrictrackerSlugs() {
  // Detect all CricTracker PNGs using Pillow (raw <=320px OR narrow floating head without shoulders)
  const py = `
import os, glob, json
from PIL import Image
ct = []
for p in sorted(glob.glob('node_modules/.cache/flash-portraits-raw/*.png')):
    slug = os.path.splitext(os.path.basename(p))[0]
    wp = f'public/players/{slug}.webp'
    if not os.path.exists(wp): continue
    with Image.open(p) as rim, Image.open(wp) as wim:
        rw, rh = rim.size
        ww, wh = wim.size
        # Also detect pure-black-background square 300x300/600x436 CricTracker floating heads (like shane-watson)
        rgb = rim.convert('RGB')
        corners = [rgb.getpixel((0,0)), rgb.getpixel((rw-1,0)), rgb.getpixel((0,rh-1)), rgb.getpixel((rw-1,rh-1))]
        all_black_corners = all(c[0] < 8 and c[1] < 8 and c[2] < 8 for c in corners)
        alpha_ok = rim.mode in ('RGBA', 'LA', 'PA')
        is_black_bg_ct = all_black_corners and (not alpha_ok or rim.convert('RGBA').getchannel('A').getpixel((0,0)) > 200) and rw <= 600
        if (rw <= 320 and rh <= 320) or (rw == 600 and rh == 436 and ww / max(1, wh) < 0.72) or is_black_bg_ct:
            ct.append(slug)
print(json.dumps(ct))
`
  const r = spawnSync('python', ['-c', py], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr)
  return new Set(JSON.parse(r.stdout))
}

async function scrapeAllFranchiseCutouts() {
  const records = []
  await Promise.all(
    SPORTZ_SITES.map(async (site) => {
      try {
        const res = await fetchWithTimeout(site.url)
        if (!res.ok) return
        const html = await res.text()
        const jsonPatterns = [
          /"id"\s*:\s*"?(\d{3,7})"?\s*,\s*(?:"team_id"\s*:\s*\d+\s*,\s*)?"name"\s*:\s*"([^"\\]{3,60})"/g,
          /"player_id"\s*:\s*"?(\d{3,7})"?\s*,\s*"(?:full_)?name"\s*:\s*"([^"\\]{3,60})"/g,
          /"full_name"\s*:\s*"([^"\\]{3,60})"\s*,\s*"player_id"\s*:\s*"?(\d{3,7})"?/g,
        ]
        for (let pi = 0; pi < jsonPatterns.length; pi++) {
          for (const m of html.matchAll(jsonPatterns[pi])) {
            const id = pi === 2 ? m[2] : m[1]
            const name = pi === 2 ? m[1] : m[2]
            records.push({ name, url: site.imgTpl(id), site: site.code })
          }
        }
        for (const m of html.matchAll(/static-assets\/images\/players\/large\/(\d{3,7})\.png[\s\S]{0,600}?<span class="si-name">([^<]+)<\/span>\s*<span class="si-surname">([^<]+)<\/span>/gi)) {
          records.push({ name: `${m[2].trim()} ${m[3].trim()}`, url: site.imgTpl(m[1]), site: site.code })
        }
        for (const m of html.matchAll(/href="\/players\/([a-z0-9-]+)-profile-(\d{3,7})"/gi)) {
          records.push({ name: m[1].replace(/-/g, ' '), url: site.imgTpl(m[2]), site: site.code })
        }
        for (const m of html.matchAll(/data-name="([^"]{3,50})"\s+data-id="(\d{3,7})"/gi)) {
          records.push({ name: m[1].trim(), url: site.imgTpl(m[2]), site: site.code })
        }
      } catch {
        // ignore
      }
    }),
  )

  // SRH squad page
  try {
    const r = await fetchWithTimeout('https://www.sunrisershyderabad.in/squad')
    if (r.ok) {
      const html = await r.text()
      const srhTargets = [
        ['Aniket Verma', 'Aniket'],
        ['Eshan Malinga', 'Eshan'],
        ['Zeeshan Ansari', 'Zeeshan'],
        ['Smaran Ravichandran', 'Smaran'],
        ['Salil Arora', 'Salil'],
        ['Krains Fuletra', 'Krains'],
        ['Praful Hinge', 'Praful'],
        ['Onkar Tarmale', 'Onkar'],
        ['Shivang Kumar', 'Shivang'],
      ]
      for (const [fullName, token] of srhTargets) {
        const idx = html.toLowerCase().indexOf(token.toLowerCase())
        if (idx < 0) continue
        const back = html.slice(Math.max(0, idx - 2400), idx + 200)
        const imgs = [...back.matchAll(/https(?:%3A%2F%2F|:\/\/)d1zakxcsliwds\.cloudfront\.net(?:%2F|\/)image-pool(?:%2F|\/)[a-z0-9_-]+\.(?:png|webp|jpg)/gi)].map((m) =>
          decodeURIComponent(m[0]),
        )
        if (imgs.length > 0) records.push({ name: fullName, url: imgs[imgs.length - 1], site: 'SRH' })
      }
    }
  } catch {
    // ignore
  }

  console.log(`Indexed ${records.length} official IPL franchise cutout records.`)
  return records
}

async function indexExpandedCricbuzz() {
  const [leagueRes, domRes] = await Promise.all([
    fetchWithTimeout('https://www.cricbuzz.com/cricket-team/league'),
    fetchWithTimeout('https://www.cricbuzz.com/cricket-team/domestic'),
  ])
  const combined = (leagueRes.ok ? await leagueRes.text() : '') + (domRes.ok ? await domRes.text() : '')
  const allTeams = [...new Set([...combined.matchAll(/\/cricket-team\/([a-z0-9-]+)\/(\d+)/g)].map((m) => `${m[1]}:${m[2]}`))]
  const keepRe =
    /(scorchers|sixers|stars|renegades|strikers|heat|hurricanes|thunder|super-kings|knight-riders|capitals|royals|sunrisers|mi-|indians|titans|giants|kings|challengers|zalmi|gladiators|sultans|qalandars|united|warriors|patriots|tallawahs|zouks|tridents|falcons|vipers|emirates|dubai|sharjah|abu-dhabi|brave|invincibles|originals|phoenix|rockets|spirit|superchargers|fire|unicorns|freedom|orcas|mumbai|delhi|karnataka|tamil-nadu|bengal|punjab|gujarat|baroda|uttar-pradesh|madhya-pradesh|rajasthan|saurashtra|vidarbha|hyderabad|kerala|jammu|jharkhand|haryana|andhra|himachal|assam|odisha|maharashtra|chhattisgarh|goa|railways|services|legends|masters|champions|maharajas|asia-lions)/i
  const teams = allTeams.filter((x) => keepRe.test(x) && !/women|u19/i.test(x))
  console.log(`Scanning ${teams.length} Cricbuzz global T20, Legends & Indian domestic squads...`)

  const byNorm = new Map()
  await runPool(teams, 14, async (entry) => {
    const [slug, id] = entry.split(':')
    try {
      const res = await fetchWithTimeout(`https://www.cricbuzz.com/cricket-team/${slug}/${id}/players`, {}, 9000)
      if (!res.ok) return
      const html = await res.text()
      const regex = /https:\/\/static\.cricbuzz\.com\/a\/img\/v1\/(?:[^"'<>/]+\/)?i1\/c(\d+)\/([a-z0-9-]+)\.jpg/gi
      for (const m of html.matchAll(regex)) {
        const imgId = m[1]
        const rawSlug = m[2]
        if (CRICBUZZ_PLACEHOLDER_IDS.has(imgId) || rawSlug === 'i' || rawSlug.length < 3) continue
        const norm = normalizeName(rawSlug.replace(/-/g, ' '))
        if (!byNorm.has(norm)) {
          byNorm.set(norm, {
            url: `https://static.cricbuzz.com/a/img/v1/400x400/i1/c${imgId}/${rawSlug}.jpg`,
            imgId,
            rawSlug,
          })
        }
      }
    } catch {
      // ignore
    }
  })

  console.log(`Indexed ${byNorm.size} unique real Cricbuzz studio headshots!`)
  return byNorm
}

async function lookupCricbuzzProfileById(id, expectedName) {
  try {
    const res = await fetchWithTimeout(`https://www.cricbuzz.com/profiles/${id}/player`)
    if (!res.ok) return null
    const html = await res.text()
    const title = html.match(/<title>([^<]+)<\/title>/i)?.[1] || ''
    const titleName = title.split(/Profile|Stats|Age|\|/i)[0].trim()
    if (!namesLooseMatch(expectedName, titleName)) return null
    for (const m of html.matchAll(/https:\/\/static\.cricbuzz\.com\/a\/img\/v1\/(?:[^"'<>/]+\/)?i1\/c(\d+)\/([a-z0-9-]+)\.jpg/gi)) {
      const imgId = m[1]
      const rawSlug = m[2]
      if (CRICBUZZ_PLACEHOLDER_IDS.has(imgId) || rawSlug === 'i') continue
      if (namesLooseMatch(expectedName, rawSlug.replace(/-/g, ' '))) {
        return `https://static.cricbuzz.com/a/img/v1/400x400/i1/c${imgId}/${rawSlug}.jpg`
      }
    }
  } catch {
    // ignore
  }
  return null
}

async function lookupWikipediaPortrait(name) {
  try {
    const res = await fetchWithTimeout(
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(name)}&prop=pageimages&pithumbsize=500&format=json&redirects=1`,
    )
    if (!res.ok) return null
    const j = await res.json()
    const page = Object.values(j.query?.pages || {})[0]
    const src = page?.thumbnail?.source || ''
    if (!src || /svg|logo|flag|icon|stadium|ground|bat_|ball_|meets_PM/i.test(src)) return null
    return src
  } catch {
    return null
  }
}

async function downloadImage(url, minBytes = 4000) {
  try {
    const res = await fetchWithTimeout(url, {}, 12000)
    if (!res.ok) return null
    const ct = (res.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.byteLength < minBytes) return null
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'
    return { buf, sha256, ext }
  } catch {
    return null
  }
}

async function main() {
  // 1. Collect canonical player registry
  const playerMap = new Map()
  const add = (name, src) => {
    const slug = toSlug(name)
    if (!slug) return
    if (!playerMap.has(slug)) {
      playerMap.set(slug, { slug, name, altNames: new Set([name]), inAuction: false, in2026: false })
    } else {
      playerMap.get(slug).altNames.add(name)
    }
    if (src === 'auction') playerMap.get(slug).inAuction = true
    if (src === 'squad2026') playerMap.get(slug).in2026 = true
  }
  for (const p of IPL_2027_AUCTION_PLAYERS) add(p.name, 'auction')
  for (const sq of Object.values(IPL_2026_SQUADS_BY_TEAM)) for (const p of sq) add(p.name, 'squad2026')

  // 2. Detect & PURGE all CricTracker cartoon portraits
  const ctSlugs = detectCrictrackerSlugs()
  console.log(`Purging ${ctSlugs.size} CricTracker illustrated cartoon portraits...`)

  const manifestText = fs.readFileSync(MANIFEST_PATH, 'utf8')
  const manifest = {}
  for (const m of manifestText.matchAll(/'([a-z0-9-]+)':\s*\{\s*src:\s*'([^']+)',\s*kind:\s*'([^']+)'\s*\}/g)) {
    if (!ctSlugs.has(m[1])) {
      manifest[m[1]] = { src: m[2], kind: m[3] }
    }
  }
  for (const slug of ctSlugs) {
    const wp = path.join(PUBLIC_PLAYERS_DIR, `${slug}.webp`)
    if (fs.existsSync(wp)) fs.unlinkSync(wp)
    const rp = path.join(TMP_RAW_DIR, `${slug}.png`)
    if (fs.existsSync(rp)) fs.unlinkSync(rp)
  }

  // Targets = all players not bundled and not already having a real photo
  const targets = [...playerMap.values()].filter((p) => !BUNDLED_SLUGS.has(p.slug) && !manifest[p.slug])
  console.log(`Resolving ${targets.length} players from 100% REAL photography sources...`)

  // 3. Build real-photo indexes in parallel
  const [franchiseRecs, cbIndex] = await Promise.all([
    scrapeAllFranchiseCutouts(),
    indexExpandedCricbuzz(),
  ])

  const candidates = []
  const stillMissing = []

  await runPool(targets, 10, async (p) => {
    // Real Source 1: Official IPL Franchise Studio Cutout (transparent jersey PNG!)
    const fMatches = franchiseRecs.filter((r) => [...p.altNames].some((n) => namesLooseMatch(n, r.name)))
    for (const rec of fMatches) {
      const dl = await downloadImage(rec.url, 6000)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        candidates.push({ slug: p.slug, name: p.name, source: `franchise:${rec.site}`, rawPath, sha256: dl.sha256 })
        return
      }
    }

    // Real Source 2: Expanded Cricbuzz Global T20 + Indian Domestic Studio Headshots
    let cbHit = null
    for (const nm of p.altNames) {
      const norm = normalizeName(nm)
      if (cbIndex.has(norm)) {
        cbHit = cbIndex.get(norm)
        break
      }
      for (const [k, v] of cbIndex.entries()) {
        if (namesLooseMatch(norm, k)) {
          cbHit = v
          break
        }
      }
      if (cbHit) break
    }
    if (cbHit) {
      const dl = await downloadImage(cbHit.url, 3500)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        candidates.push({ slug: p.slug, name: p.name, source: 'cricbuzz-squad', rawPath, sha256: dl.sha256 })
        return
      }
    }

    // Real Source 3: Curated Cricbuzz Profile Page (name-verified!)
    const hintId = CRICBUZZ_PROFILE_HINTS[p.slug]
    if (hintId) {
      const cbUrl = await lookupCricbuzzProfileById(hintId, p.name)
      if (cbUrl) {
        const dl = await downloadImage(cbUrl, 3500)
        if (dl) {
          const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
          fs.writeFileSync(rawPath, dl.buf)
          candidates.push({ slug: p.slug, name: p.name, source: 'cricbuzz-profile', rawPath, sha256: dl.sha256 })
          return
        }
      }
    }

    // Real Source 4: Wikipedia Portrait Photo (real photograph fallback for retired legends / capped internationals)
    if (p.inAuction) {
      const wikiUrl = await lookupWikipediaPortrait(p.name)
      if (wikiUrl) {
        const dl = await downloadImage(wikiUrl, 5000)
        if (dl) {
          const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
          fs.writeFileSync(rawPath, dl.buf)
          candidates.push({ slug: p.slug, name: p.name, source: 'wikipedia', rawPath, sha256: dl.sha256 })
          return
        }
      }
    }

    stillMissing.push(p)
  })

  // Deduplicate hashes across new downloads
  const hashCounts = new Map()
  for (const c of candidates) hashCounts.set(c.sha256, (hashCounts.get(c.sha256) || 0) + 1)
  const valid = []
  for (const c of candidates) {
    if ((hashCounts.get(c.sha256) || 0) >= 2) {
      console.log(`Rejected shared placeholder hash: ${c.name} (${c.source})`)
      stillMissing.push(playerMap.get(c.slug))
    } else {
      valid.push(c)
    }
  }

  // Optimize via Pillow
  if (valid.length > 0) {
    console.log(`Optimizing ${valid.length} real photographs to WebP via Pillow...`)
    const pyJobs = valid.map((c) => ({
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
      console.error('Pillow failed:', pyRes.stderr)
      process.exit(1)
    }
    const opt = JSON.parse(pyRes.stdout)
    const srcCounts = {}
    for (const c of valid) {
      const m = opt[c.slug]
      if (m && !m.error) {
        manifest[c.slug] = { src: `/players/${c.slug}.webp`, kind: m.kind }
        srcCounts[c.source] = (srcCounts[c.source] || 0) + 1
      }
    }
    console.log('Replaced with real photos by source:', srcCounts)
  }

  // Rewrite manifest + compute final coverage stats
  const entries = []
  let totalBytes = 0
  let cutoutCount = 0
  let photoCount = 0
  const hashes = new Map()
  for (const slug of Object.keys(manifest).sort()) {
    const e = manifest[slug]
    const fp = path.join(ROOT, 'public', e.src.replace(/^\//, ''))
    if (!fs.existsSync(fp)) continue
    const buf = fs.readFileSync(fp)
    const sha = crypto.createHash('sha256').update(buf).digest('hex')
    hashes.set(sha, slug)
    totalBytes += buf.byteLength
    if (e.kind === 'cutout') cutoutCount += 1
    else photoCount += 1
    entries.push(`  '${slug}': { src: '${e.src}', kind: '${e.kind}' },`)
  }

  fs.writeFileSync(
    MANIFEST_PATH,
    `// Auto-generated professional player portrait manifest (100% real studio photographs & cutouts).\n\nexport const PLAYER_PORTRAIT_MANIFEST = {\n${entries.join('\n')}\n}\n`,
    'utf8',
  )

  const aTotal = IPL_2027_AUCTION_PLAYERS.length
  const aCov = IPL_2027_AUCTION_PLAYERS.filter((p) => {
    const s = toSlug(p.name)
    return BUNDLED_SLUGS.has(s) || Boolean(manifest[s])
  })
  const rPlayers = Object.values(IPL_2026_SQUADS_BY_TEAM).flat()
  const rCov = rPlayers.filter((p) => {
    const s = toSlug(p.name)
    return BUNDLED_SLUGS.has(s) || Boolean(manifest[s])
  })

  console.log('\n=== 100% REAL PHOTOGRAPHY PORTRAIT SUMMARY ===')
  console.log(`Total Unique Covered : ${6 + entries.length} / ${playerMap.size} (${(((6 + entries.length) / playerMap.size) * 100).toFixed(1)}%)`)
  console.log(`Auction Pool Covered : ${aCov.length} / ${aTotal}`)
  console.log(`2026 Squads Covered  : ${rCov.length} / ${rPlayers.length}`)
  console.log(`Cutouts: ${cutoutCount + 6} | Studio Photos: ${photoCount} | Unique Hashes: ${hashes.size}/${entries.length} | Size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`)
  const missingAuction = IPL_2027_AUCTION_PLAYERS.filter((p) => !BUNDLED_SLUGS.has(toSlug(p.name)) && !manifest[toSlug(p.name)]).map((p) => p.name)
  console.log(`Missing Auction (${missingAuction.length}):`, missingAuction.join(', '))
  const missingRet = [...new Set(rPlayers.filter((p) => !BUNDLED_SLUGS.has(toSlug(p.name)) && !manifest[toSlug(p.name)]).map((p) => p.name))]
  console.log(`Missing Retention (${missingRet.length}):`, missingRet.join(', '))
}

main()
