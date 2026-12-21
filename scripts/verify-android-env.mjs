// Pre-build guard for Flash Native Android builds.
// Ensures required client environment variables are valid before running `vite build` + `cap sync android`.
import fs from 'node:fs'
import path from 'node:path'

function parseEnvFile(filePath) {
  const out = {}
  if (!fs.existsSync(filePath)) return out
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    out[key] = val
  }
  return out
}

const root = process.cwd()
const merged = {
  ...parseEnvFile(path.join(root, '.env')),
  ...parseEnvFile(path.join(root, '.env.local')),
  ...parseEnvFile(path.join(root, '.env.production')),
  ...process.env,
}

const errors = []
const supaUrl = String(merged.SUPABASE_URL || merged.VITE_SUPABASE_URL || '').trim()
const supaKey = String(merged.SUPABASE_ANON_KEY || merged.VITE_SUPABASE_ANON_KEY || '').trim()
const webOrigin = String(merged.VITE_PUBLIC_WEB_ORIGIN || 'https://flash1.cc.cd').trim()

if (!supaUrl || !/^https:\/\/.+\.supabase\.co\/?$/i.test(supaUrl)) {
  errors.push('Missing or invalid SUPABASE_URL in .env / environment.')
}
if (!supaKey || supaKey.length < 20) {
  errors.push('Missing or invalid SUPABASE_ANON_KEY in .env / environment.')
}
try {
  const u = new URL(webOrigin)
  if (u.protocol !== 'https:') {
    errors.push(`VITE_PUBLIC_WEB_ORIGIN must use https:// (got "${webOrigin}").`)
  }
} catch {
  errors.push(`Invalid VITE_PUBLIC_WEB_ORIGIN URL: "${webOrigin}".`)
}

if (errors.length > 0) {
  console.error('\n[verify-android-env] Android pre-build check failed:')
  for (const e of errors) console.error(`  - ${e}`)
  process.exit(1)
}

console.log(
  `[verify-android-env] OK — Web origin: ${webOrigin.replace(/\/+$/, '')} | Supabase configured ✓`,
)
