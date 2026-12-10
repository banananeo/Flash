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
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const UA_WIKI = 'FlashSportsApp/1.0 (https://flash.local; contact@flash.local)'

const BUNDLED_SLUGS = new Set([
  'jasprit-bumrah',
  'suryakumar-yadav',
  'hardik-pandya',
  'rohit-sharma',
  'tilak-varma',
  'jos-buttler',
])

const WIKI_TITLE_OVERRIDES = {
  'william-o-rourke': "Will O'Rourke (cricketer)",
  'josh-little': 'Josh Little',
  'k-s-bharat': 'K. S. Bharat',
  'jeffery-vandersay': 'Jeffrey Vandersay',
  'zahir-khan-pakten': 'Zahir Khan (cricketer)',
  'mitch-owen': 'Mitchell Owen',
  'harbhajan-singh': 'Harbhajan Singh',
  'shane-warne': 'Shane Warne',
  'anil-kumble': 'Anil Kumble',
  'brett-lee': 'Brett Lee',
  'irfan-pathan': 'Irfan Pathan',
  'yusuf-pathan': 'Yusuf Pathan',
  'gerald-coetzee': 'Gerald Coetzee',
  'ibrahim-zadran': 'Ibrahim Zadran',
  'kusal-perera': 'Kusal Perera',
  'waqar-salamkheil': 'Waqar Salamkheil',
  'vijayakanth-viyaskanth': 'Vijayakanth Viyaskanth',
  'nqabayomzi-peter': 'Nqabayomzi Peter',
  'mikyle-louis': 'Mikyle Louis',
  'bevon-jacobs': 'Bevon Jacobs',
  'kuldeep-sen': 'Kuldeep Sen',
  'nehal-wadhera': 'Nehal Wadhera',
  'urvil-patel': 'Urvil Patel',
  'pravin-dubey': 'Pravin Dubey',
  'robin-minz': 'Robin Minz',
  'aman-khan': 'Aman Hakim Khan',
  'prithviraj-yarra': 'Yarra Prithviraj',
  'vignesh-puthur': 'Vignesh Puthur',
}

function namesLooseMatch(a, b) {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const ta = na.split(' ').filter(Boolean)
  const tb = nb.split(' ').filter(Boolean)
  if (ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1]) return true
  // e.g. "rasikh-salam-dar" vs "rasikh-salam" or "mangesh-yadav-0"
  if (ta.length >= 2 && ta[0] === tb[0] && tb.includes(ta[1])) return true
  return false
}

async function scrapeRcbCutouts() {
  const records = []
  try {
    const html = await (await fetch('https://www.royalchallengers.com/rcb-squad-men', { headers: { 'User-Agent': UA_BROWSER } })).text()
    const regex = /href="https?:\/\/www\.royalchallengers\.com\/rcb-squad\/([a-z0-9-]+)"[\s\S]{0,650}?(?:data-src|src)="([^"]+\.(?:png|webp|jpg)[^"]*)"/gi
    for (const m of html.matchAll(regex)) {
      const cleanSlug = m[1].replace(/-\d+$/, '')
      const rawUrl = m[2].replace(/&amp;/g, '&')
      const url = rawUrl.startsWith('http') ? rawUrl : `https://www.royalchallengers.com${rawUrl}`
      records.push({ name: cleanSlug.replace(/-/g, ' '), url })
    }
  } catch {
    // ignore
  }
  console.log(`Scraped ${records.length} official RCB 2026 studio cutouts.`)
  return records
}

async function lookupWikipediaRealPhoto(slug, name) {
  const titles = [WIKI_TITLE_OVERRIDES[slug], name].filter(Boolean)
  for (const title of titles) {
    try {
      const r = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&pithumbsize=500&format=json&redirects=1`,
        { headers: { 'User-Agent': UA_WIKI } },
      )
      if (!r.ok) continue
      const j = await r.json()
      const page = Object.values(j.query?.pages || {})[0]
      const src = page?.thumbnail?.source || ''
      if (src && !/svg|logo|flag|icon|stadium|ground|meets_PM|map/i.test(src)) {
        return src
      }
    } catch {
      // ignore
    }
  }
  return null
}

async function downloadImg(url, ua) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': ua } })
    if (!r.ok) return null
    const ct = (r.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('image/')) return null
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.byteLength < 4000) return null
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'
    return { buf, sha256, ext }
  } catch {
    return null
  }
}

async function main() {
  const playerMap = new Map()
  const add = (name, src) => {
    const slug = toSlug(name)
    if (!slug) return
    if (!playerMap.has(slug)) playerMap.set(slug, { slug, name, altNames: new Set([name]), inAuction: false, in2026: false })
    else playerMap.get(slug).altNames.add(name)
    if (src === 'auction') playerMap.get(slug).inAuction = true
    if (src === 'squad2026') playerMap.get(slug).in2026 = true
  }
  for (const p of IPL_2027_AUCTION_PLAYERS) add(p.name, 'auction')
  for (const sq of Object.values(IPL_2026_SQUADS_BY_TEAM)) for (const p of sq) add(p.name, 'squad2026')

  const manifestText = fs.readFileSync(MANIFEST_PATH, 'utf8')
  const manifest = {}
  for (const m of manifestText.matchAll(/'([a-z0-9-]+)':\s*\{\s*src:\s*'([^']+)',\s*kind:\s*'([^']+)'\s*\}/g)) {
    manifest[m[1]] = { src: m[2], kind: m[3] }
  }

  const missing = [...playerMap.values()].filter((p) => !BUNDLED_SLUGS.has(p.slug) && !manifest[p.slug])
  console.log(`Checking RCB cutouts + Wikimedia real portraits for ${missing.length} remaining players...`)

  const rcbRecs = await scrapeRcbCutouts()
  const downloaded = []

  for (const p of missing) {
    // 1. Official RCB 2026 transparent jersey cutout
    const rcbHit = rcbRecs.find((r) => [...p.altNames].some((n) => namesLooseMatch(n, r.name)))
    if (rcbHit) {
      const dl = await downloadImg(rcbHit.url, UA_BROWSER)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        downloaded.push({ slug: p.slug, name: p.name, source: 'franchise:RCB', rawPath })
        continue
      }
    }

    // 2. Wikipedia real portrait photograph
    const wikiUrl = await lookupWikipediaRealPhoto(p.slug, p.name)
    if (wikiUrl) {
      const dl = await downloadImg(wikiUrl, UA_WIKI)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        downloaded.push({ slug: p.slug, name: p.name, source: 'wikimedia', rawPath })
      }
    }
  }

  if (downloaded.length > 0) {
    const pyJobs = downloaded.map((c) => ({
      slug: c.slug,
      rawPath: c.rawPath,
      outPath: path.join(PUBLIC_PLAYERS_DIR, `${c.slug}.webp`),
    }))
    const pyRes = spawnSync('python', [path.join(__dirname, 'optimize_portraits.py')], {
      input: JSON.stringify(pyJobs),
      encoding: 'utf8',
    })
    if (pyRes.status !== 0) throw new Error(pyRes.stderr)
    const opt = JSON.parse(pyRes.stdout)
    for (const c of downloaded) {
      const m = opt[c.slug]
      if (m && !m.error) {
        manifest[c.slug] = { src: `/players/${c.slug}.webp`, kind: m.kind }
        console.log(`✓ ${c.name} (${c.source}) -> ${m.kind}`)
      }
    }
  }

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
    hashes.set(crypto.createHash('sha256').update(buf).digest('hex'), slug)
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

  const aCov = IPL_2027_AUCTION_PLAYERS.filter((p) => BUNDLED_SLUGS.has(toSlug(p.name)) || Boolean(manifest[toSlug(p.name)]))
  const rAll = Object.values(IPL_2026_SQUADS_BY_TEAM).flat()
  const rCov = rAll.filter((p) => BUNDLED_SLUGS.has(toSlug(p.name)) || Boolean(manifest[toSlug(p.name)]))

  console.log('\n=== FINAL 100% REAL-PHOTOGRAPHY AUDIT ===')
  console.log(`Total Unique Covered : ${6 + entries.length} / ${playerMap.size} (${(((6 + entries.length) / playerMap.size) * 100).toFixed(1)}%)`)
  console.log(`Auction Pool Covered : ${aCov.length} / ${IPL_2027_AUCTION_PLAYERS.length} (${((aCov.length / IPL_2027_AUCTION_PLAYERS.length) * 100).toFixed(1)}%)`)
  console.log(`2026 Squads Covered  : ${rCov.length} / ${rAll.length} (${((rCov.length / rAll.length) * 100).toFixed(1)}%)`)
  console.log(`Cutouts: ${cutoutCount + 6} | Studio Photos: ${photoCount} | Unique Hashes: ${hashes.size}/${entries.length} | Size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`)
}

main()
