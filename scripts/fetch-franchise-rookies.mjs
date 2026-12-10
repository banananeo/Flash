import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import { normalizeName } from './fetch-player-portraits.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PUBLIC_PLAYERS_DIR = path.join(ROOT, 'public', 'players')
const TMP_RAW_DIR = path.join(ROOT, 'node_modules', '.cache', 'flash-portraits-raw')
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'playerPortraits.js')
const REPORT_PATH = path.join(TMP_RAW_DIR, 'report.json')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const SPORTZ_SITES = [
  { code: 'GT', url: 'https://www.gujarattitansipl.com/players', imgTpl: (id) => `https://www.gujarattitansipl.com/static-assets/images/players/${id}.png` },
  { code: 'KKR', url: 'https://www.kkr.in/players', imgTpl: (id) => `https://www.kkr.in/static-assets/images/players/${id}.png` },
  { code: 'RR', url: 'https://www.rajasthanroyals.com/players', imgTpl: (id) => `https://www.rajasthanroyals.com/static-assets/images/players/${id}.png` },
  { code: 'DC', url: 'https://www.delhicapitals.in/players', imgTpl: (id) => `https://www.delhicapitals.in/static-assets/images/players/ipl/${id}.png` },
  { code: 'LSG', url: 'https://www.lucknowsupergiants.in/team', imgTpl: (id) => `https://www.lucknowsupergiants.in/static-assets/images/players/${id}.png` },
  { code: 'PBKS', url: 'https://www.punjabkingsipl.in/players', imgTpl: (id) => `https://www.punjabkingsipl.in/static-assets/images/players/${id}.png` },
  { code: 'MI', url: 'https://www.mumbaiindians.com/players', imgTpl: (id) => `https://www.mumbaiindians.com/static-assets/images/players/large/${id}.png` },
]

function namesLooseMatch(a, b) {
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const ta = na.split(' ')
  const tb = nb.split(' ')
  // Same tokens in different order (e.g. "Pyla Avinash" vs "Avinash Pyla", "Yarra Prithviraj" vs "Prithviraj Yarra")
  if (ta.length === tb.length && ta.every((x) => tb.includes(x))) return true
  // First + last token match (handles middle names like "Aman Hakim Khan" vs "Aman Khan")
  if (ta[0] === tb[0] && ta[ta.length - 1] === tb[tb.length - 1]) return true
  // Subset match when >= 2 tokens overlap
  const overlap = ta.filter((x) => x.length >= 3 && tb.includes(x))
  if (overlap.length >= 2) return true
  return false
}

async function scrapeAllFranchises() {
  const records = [] // { name, url, site }

  await Promise.all(
    SPORTZ_SITES.map(async (site) => {
      try {
        const res = await fetch(site.url, { headers: { 'User-Agent': UA } })
        if (!res.ok) return
        const html = await res.text()

        // Pattern 1: JSON objects with "id":"12345","name":"Player Name" or "player_id":12345,"full_name":"..."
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

        // Pattern 2a: MI cards (data-src="...large/{id}.png" + <span class="si-name">First</span> <span class="si-surname">Last</span>)
        const miRegex = /static-assets\/images\/players\/large\/(\d{3,7})\.png[\s\S]{0,600}?<span class="si-name">([^<]+)<\/span>\s*<span class="si-surname">([^<]+)<\/span>/gi
        for (const m of html.matchAll(miRegex)) {
          records.push({ name: `${m[2].trim()} ${m[3].trim()}`, url: site.imgTpl(m[1]), site: site.code })
        }

        // Pattern 2b: PBKS cards (href="/players/{slug}-profile-{id}" or data-name="..." data-id="{id}")
        const pbksRegex = /href="\/players\/([a-z0-9-]+)-profile-(\d{3,7})"/gi
        for (const m of html.matchAll(pbksRegex)) {
          records.push({ name: m[1].replace(/-/g, ' '), url: site.imgTpl(m[2]), site: site.code })
        }
        const pbksDataRegex = /data-name="([^"]{3,50})"\s+data-id="(\d{3,7})"/gi
        for (const m of html.matchAll(pbksDataRegex)) {
          records.push({ name: m[1].trim(), url: site.imgTpl(m[2]), site: site.code })
        }

        // Pattern 2c: Generic HTML anchor / img cards
        const cardRegex = /(?:static-assets\/images\/players\/(?:large\/|ipl\/)?(\d{3,7})\.png)[\s\S]{0,600}?(?:alt="|title="|class="[^"]*name[^"]*"[^>]*>)([A-Za-z .'-]{3,50})/gi
        for (const m of html.matchAll(cardRegex)) {
          const id = m[1]
          const name = m[2].trim()
          if (name && !/player|image|logo/i.test(name)) {
            records.push({ name, url: site.imgTpl(id), site: site.code })
          }
        }
        const cardRevRegex = /alt="([A-Za-z .'-]{3,50})"[^>]*src="[^"]*static-assets\/images\/players\/(?:large\/|ipl\/)?(\d{3,7})\.png/gi
        for (const m of html.matchAll(cardRevRegex)) {
          records.push({ name: m[1].trim(), url: site.imgTpl(m[2]), site: site.code })
        }
      } catch {
        // ignore
      }
    }),
  )

  // Pattern 3: SRH squad page (Next.js SSR HTML splits first/last name across elements; CloudFront PNG precedes each card)
  try {
    const r = await fetch('https://www.sunrisershyderabad.in/squad', { headers: { 'User-Agent': UA } })
    if (r.ok) {
      const html = await r.text()
      const srhSearch = [
        ['Smaran Ravichandran', 'Smaran'],
        ['Salil Arora', 'Salil'],
        ['Krains Fuletra', 'Krains'],
        ['Praful Hinge', 'Praful'],
        ['Onkar Tarmale', 'Onkar'],
        ['Shivang Kumar', 'Shivang'],
      ]
      for (const [fullName, token] of srhSearch) {
        const idx = html.toLowerCase().indexOf(token.toLowerCase())
        if (idx < 0) continue
        const back = html.slice(Math.max(0, idx - 2400), idx + 200)
        const imgs = [...back.matchAll(/https(?:%3A%2F%2F|:\/\/)d1zakxcsliwds\.cloudfront\.net(?:%2F|\/)image-pool(?:%2F|\/)[a-z0-9_-]+\.(?:png|webp|jpg)/gi)].map((m) =>
          decodeURIComponent(m[0]),
        )
        if (imgs.length > 0) {
          records.push({ name: fullName, url: imgs[imgs.length - 1], site: 'SRH' })
        }
      }
    }
  } catch {
    // ignore
  }

  // Pattern 4: RCB individual squad pages (/rcb-squad/{slug})
  for (const [fullName, rcbSlug] of [
    ['Mangesh Yadav', 'mangesh-yadav'],
    ['Satvik Deswal', 'satvik-deswal'],
  ]) {
    try {
      const r = await fetch(`https://www.royalchallengers.com/rcb-squad/${rcbSlug}`, { headers: { 'User-Agent': UA } })
      if (!r.ok) continue
      const html = await r.text()
      const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
      const media = html.match(/https:\/\/www\.royalchallengers\.com\/PRRCB01\/public\/styles\/[^\s"'<>]+\.(?:png|webp|jpg)/i)?.[0]
      const imgUrl = media || (og && !/logo|default/i.test(og) ? og : '')
      if (imgUrl) records.push({ name: fullName, url: imgUrl, site: 'RCB' })
    } catch {
      // ignore
    }
  }

  console.log(`Scraped ${records.length} franchise player records across official IPL sites.`)
  return records
}

async function downloadImage(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } })
    if (!r.ok) return null
    const ct = (r.headers.get('content-type') || '').toLowerCase()
    if (!ct.includes('image/')) return null
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.byteLength < 5000) return null // Reject 68B transparent pixels or tiny placeholders
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'
    return { buf, sha256, ext }
  } catch {
    return null
  }
}

async function main() {
  const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'))
  const missing = report.missing || []
  console.log(`Attempting to resolve ${missing.length} remaining players from official IPL franchise websites...`)

  const records = await scrapeAllFranchises()

  // Load existing manifest
  const manifestText = fs.readFileSync(MANIFEST_PATH, 'utf8')
  const manifest = {}
  for (const m of manifestText.matchAll(/'([a-z0-9-]+)':\s*\{\s*src:\s*'([^']+)',\s*kind:\s*'([^']+)'\s*\}/g)) {
    manifest[m[1]] = { src: m[2], kind: m[3] }
  }

  const downloaded = []
  const stillMissing = []

  for (const p of missing) {
    const matches = records.filter((rec) => namesLooseMatch(p.name, rec.name))
    let got = null
    for (const rec of matches) {
      const dl = await downloadImage(rec.url)
      if (dl) {
        const rawPath = path.join(TMP_RAW_DIR, `${p.slug}.${dl.ext}`)
        fs.writeFileSync(rawPath, dl.buf)
        got = { slug: p.slug, name: p.name, site: rec.site, url: rec.url, rawPath, sha256: dl.sha256 }
        break
      }
    }
    if (got) {
      downloaded.push(got)
    } else {
      stillMissing.push(p)
    }
  }

  // Deduplicate hashes (reject any shared franchise default-player silhouette!)
  const hashCounts = new Map()
  for (const d of downloaded) hashCounts.set(d.sha256, (hashCounts.get(d.sha256) || 0) + 1)
  const valid = []
  for (const d of downloaded) {
    if ((hashCounts.get(d.sha256) || 0) >= 2) {
      console.log(`Rejected shared placeholder hash on ${d.name} (${d.site})`)
      stillMissing.push({ slug: d.slug, name: d.name, inAuction: false, in2026: true })
    } else {
      valid.push(d)
    }
  }

  if (valid.length > 0) {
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
    const optimized = JSON.parse(pyRes.stdout)
    for (const c of valid) {
      const meta = optimized[c.slug]
      if (meta && !meta.error) {
        manifest[c.slug] = { src: `/players/${c.slug}.webp`, kind: meta.kind }
        console.log(`✓ ${c.name} (${c.site}) -> ${meta.kind} (${Math.round(meta.bytes / 1024)}KB)`)
      }
    }
  }

  // Rewrite manifest & report
  let totalBytes = 0
  let cutoutCount = 0
  let photoCount = 0
  const entries = []
  for (const slug of Object.keys(manifest).sort()) {
    const e = manifest[slug]
    const fp = path.join(ROOT, 'public', e.src.replace(/^\//, ''))
    if (fs.existsSync(fp)) totalBytes += fs.statSync(fp).size
    if (e.kind === 'cutout') cutoutCount += 1
    else photoCount += 1
    entries.push(`  '${slug}': { src: '${e.src}', kind: '${e.kind}' },`)
  }
  fs.writeFileSync(
    MANIFEST_PATH,
    `// Auto-generated professional player portrait manifest.\n// Generated by scripts/fetch-player-portraits.mjs + scripts/fetch-franchise-rookies.mjs.\n\nexport const PLAYER_PORTRAIT_MANIFEST = {\n${entries.join('\n')}\n}\n`,
    'utf8',
  )

  const newReport = {
    ...report,
    matchedExternal: entries.length,
    totalCovered: 6 + entries.length,
    missingCount: stillMissing.length,
    cutoutCount,
    photoCount,
    totalWebpMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    missing: stillMissing.sort((a, b) => a.name.localeCompare(b.name)),
  }
  fs.writeFileSync(REPORT_PATH, JSON.stringify(newReport, null, 2), 'utf8')

  console.log(`\n=== AFTER OFFICIAL FRANCHISE PASS ===`)
  console.log(`Covered: ${newReport.totalCovered} / ${newReport.totalUnique} (${((newReport.totalCovered / newReport.totalUnique) * 100).toFixed(1)}%)`)
  console.log(`Cutouts: ${cutoutCount}, Photos: ${photoCount}, Total size: ${newReport.totalWebpMB} MB`)
  console.log(`Still missing (${stillMissing.length}):`, stillMissing.map((m) => m.name).join(', '))
}

main()
