import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Read-only Supabase Staging API smoke test for Wave 3B.
 *
 * Checks:
 *   1. RPC `get_public_tree_pins` with `{ p_limit: 5, p_offset: 0 }` (read-only, non-PII verification).
 *   2. RPC `lookup_tree_by_tracking_code` with synthetic non-existent code `TT-0000-0000-0000` (read-only).
 *   3. PostgREST OpenAPI schema resolution for 13-parameter `submit_tree` (GET /rest/v1/, read-only).
 *      If OpenAPI is disabled or omits RPC definitions, pass `--probe-rpc` explicitly to run an
 *      intentionally invalid validation probe (`p_latitude: 999`) that fails at ERRCODE `22023`
 *      before any Storage or table access (never inserts a row and never uploads a photo).
 *
 * Security:
 *   - Reads ONLY `.env.staging.local` (never reads `.env.local`).
 *   - Never prints API keys, JWTs, or the raw Supabase project hostname.
 *   - Rejects `sb_secret_*` keys and JWTs carrying `role: "service_role"`.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const envFilePath = path.join(repoRoot, '.env.staging.local')
const allowValidationProbe = process.argv.includes('--probe-rpc')

const EXPECTED_SUBMIT_TREE_PARAMS = [
  'p_full_name',
  'p_nim',
  'p_study_program',
  'p_species_common_name',
  'p_latitude',
  'p_longitude',
  'p_accuracy_meters',
  'p_gps_captured_at',
  'p_planted_at',
  'p_photo_storage_path',
  'p_notes',
  'p_client_request_id',
  'p_photo_sha256',
]

const FORBIDDEN_PUBLIC_PII_FIELDS = [
  'full_name',
  'nim',
  'study_program',
  'notes',
  'review_note',
  'photo_storage_path',
  'reviewed_by',
  'client_request_id',
  'request_fingerprint',
]

function sanitizeText(raw) {
  return String(raw ?? '')
    .replace(/https?:\/\/[^\s)"']+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
}

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error('File .env.staging.local tidak ditemukan di root proyek.')
  }
  const content = fs.readFileSync(filePath, 'utf8')
  const map = new Map()
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    let value = line.slice(eqIdx + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim()
    }
    map.set(key, value)
  }
  return map
}

function decodeJwtRole(token) {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8')
    const payload = JSON.parse(payloadJson)
    return typeof payload?.role === 'string' ? payload.role : null
  } catch {
    return null
  }
}

function validateStagingEnv(envMap) {
  const url = envMap.get('VITE_SUPABASE_URL') ?? ''
  const anonKey = envMap.get('VITE_SUPABASE_ANON_KEY') ?? ''

  if (!url || !anonKey) {
    throw new Error(
      'VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY di .env.staging.local masih kosong. Isi kredensial proyek Supabase STAGING secara lokal sebelum menjalankan smoke test.',
    )
  }

  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('VITE_SUPABASE_URL di .env.staging.local bukan URL yang valid.')
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('VITE_SUPABASE_URL harus menggunakan protokol https:// atau http://.')
  }
  if ((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash) {
    throw new Error('VITE_SUPABASE_URL harus root URL proyek Supabase saja (tanpa path, query, atau hash).')
  }

  if (anonKey.startsWith('sb_secret_')) {
    throw new Error('Ditolak: secret key tidak boleh digunakan di VITE_SUPABASE_ANON_KEY.')
  }

  const jwtRole = decodeJwtRole(anonKey)
  if (jwtRole === 'service_role') {
    throw new Error('Ditolak: service_role JWT tidak boleh digunakan di VITE_SUPABASE_ANON_KEY.')
  }

  return { baseUrl: parsed.origin, anonKey }
}

function buildHeaders(anonKey, extra = {}) {
  const headers = {
    apikey: anonKey,
    'Content-Type': 'application/json',
    ...extra,
  }
  // Attach Bearer token for JWT-style anon keys; publishable keys (sb_publishable_*) use apikey directly.
  if (anonKey.split('.').length === 3) {
    headers.Authorization = `Bearer ${anonKey}`
  }
  return headers
}

async function safeFetchJson(url, options) {
  const res = await fetch(url, options)
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { ok: res.ok, status: res.status, json, text }
}

function extractOpenApiSubmitTreeParams(spec) {
  const postOp = spec?.paths?.['/rpc/submit_tree']?.post
  if (!postOp) return null

  const names = new Set()

  // OpenAPI 2.0 (Swagger) — PostgREST default format
  if (Array.isArray(postOp.parameters)) {
    for (const param of postOp.parameters) {
      if (param?.in === 'body' && param?.schema) {
        let schema = param.schema
        if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/definitions/')) {
          const defName = schema.$ref.slice('#/definitions/'.length)
          schema = spec?.definitions?.[defName]
        }
        if (schema?.properties && typeof schema.properties === 'object') {
          for (const key of Object.keys(schema.properties)) names.add(key)
        }
      } else if (typeof param?.name === 'string' && param.in !== 'header') {
        names.add(param.name)
      }
    }
  }

  // OpenAPI 3.x fallback
  const reqSchema = postOp.requestBody?.content?.['application/json']?.schema
  if (reqSchema) {
    let schema = reqSchema
    if (typeof schema.$ref === 'string' && schema.$ref.startsWith('#/components/schemas/')) {
      const defName = schema.$ref.slice('#/components/schemas/'.length)
      schema = spec?.components?.schemas?.[defName]
    }
    if (schema?.properties && typeof schema.properties === 'object') {
      for (const key of Object.keys(schema.properties)) names.add(key)
    }
  }

  return Array.from(names).sort()
}

function report(name, status, detail) {
  console.log(`[${status}] ${name}: ${detail}`)
}

async function main() {
  const envMap = parseEnvFile(envFilePath)
  const { baseUrl, anonKey } = validateStagingEnv(envMap)
  const headers = buildHeaders(anonKey)
  let hasFailure = false

  console.log('Target: [staging-host] (loaded exclusively from .env.staging.local)')
  console.log('Mode: READ-ONLY (no submissions, no photo uploads, no DB writes)')

  // Check 1: get_public_tree_pins (paginated 2-arg signature)
  try {
    const res = await safeFetchJson(`${baseUrl}/rest/v1/rpc/get_public_tree_pins`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_limit: 5, p_offset: 0 }),
    })

    if (!res.ok) {
      hasFailure = true
      const code = res.json?.code ?? `HTTP_${res.status}`
      report('get_public_tree_pins', 'FAIL', `code=${code}, message=${sanitizeText(res.json?.message ?? res.text)}`)
    } else if (!Array.isArray(res.json)) {
      hasFailure = true
      report('get_public_tree_pins', 'FAIL', 'Respons bukan array JSON.')
    } else {
      const nonVerified = res.json.filter((row) => row?.status !== 'verified').length
      const leakedKeys = new Set()
      for (const row of res.json) {
        if (!row || typeof row !== 'object') continue
        for (const forbidden of [...FORBIDDEN_PUBLIC_PII_FIELDS, 'tracking_code']) {
          if (forbidden in row) leakedKeys.add(forbidden)
        }
      }
      if (nonVerified > 0 || leakedKeys.size > 0) {
        hasFailure = true
        report(
          'get_public_tree_pins',
          'FAIL',
          `rows=${res.json.length}, nonVerified=${nonVerified}, leakedKeys=${Array.from(leakedKeys).join(',') || 'none'}`,
        )
      } else {
        report('get_public_tree_pins', 'PASS', `HTTP ${res.status}, rows=${res.json.length}, paginated args accepted, non-PII verified`)
      }
    }
  } catch (error) {
    hasFailure = true
    report('get_public_tree_pins', 'FAIL', sanitizeText(error instanceof Error ? error.message : error))
  }

  // Check 2: lookup_tree_by_tracking_code (synthetic non-existent code)
  try {
    const res = await safeFetchJson(`${baseUrl}/rest/v1/rpc/lookup_tree_by_tracking_code`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_code: 'TT-0000-0000-0000' }),
    })

    if (!res.ok) {
      hasFailure = true
      const code = res.json?.code ?? `HTTP_${res.status}`
      report(
        'lookup_tree_by_tracking_code',
        'FAIL',
        `code=${code}, message=${sanitizeText(res.json?.message ?? res.text)}`,
      )
    } else if (!Array.isArray(res.json)) {
      hasFailure = true
      report('lookup_tree_by_tracking_code', 'FAIL', 'Respons bukan array JSON.')
    } else {
      const leakedKeys = new Set()
      for (const row of res.json) {
        if (!row || typeof row !== 'object') continue
        for (const forbidden of FORBIDDEN_PUBLIC_PII_FIELDS) {
          if (forbidden in row) leakedKeys.add(forbidden)
        }
      }
      if (leakedKeys.size > 0) {
        hasFailure = true
        report('lookup_tree_by_tracking_code', 'FAIL', `leakedKeys=${Array.from(leakedKeys).join(',')}`)
      } else {
        report('lookup_tree_by_tracking_code', 'PASS', `HTTP ${res.status}, rows=${res.json.length}, no PII keys`)
      }
    }
  } catch (error) {
    hasFailure = true
    report('lookup_tree_by_tracking_code', 'FAIL', sanitizeText(error instanceof Error ? error.message : error))
  }

  // Check 3: submit_tree 13-parameter PostgREST signature resolution via OpenAPI GET (read-only)
  let openApiChecked = false
  try {
    const res = await safeFetchJson(`${baseUrl}/rest/v1/`, {
      method: 'GET',
      headers: buildHeaders(anonKey, { Accept: 'application/openapi+json' }),
    })

    if (res.ok && res.json && typeof res.json === 'object') {
      const foundParams = extractOpenApiSubmitTreeParams(res.json)
      if (foundParams) {
        openApiChecked = true
        const expectedSorted = [...EXPECTED_SUBMIT_TREE_PARAMS].sort()
        const missing = expectedSorted.filter((p) => !foundParams.includes(p))
        const extra = foundParams.filter((p) => !expectedSorted.includes(p))
        if (missing.length === 0 && extra.length === 0) {
          report('submit_tree (OpenAPI 13-arg)', 'PASS', `Exact 13 parameters matched (${foundParams.length})`)
        } else {
          hasFailure = true
          report(
            'submit_tree (OpenAPI 13-arg)',
            'FAIL',
            `found=${foundParams.length}, missing=${missing.join(',') || 'none'}, extra=${extra.join(',') || 'none'}`,
          )
        }
      } else {
        report('submit_tree (OpenAPI 13-arg)', 'WARN', 'OpenAPI aktif tetapi path /rpc/submit_tree tidak tercantum.')
      }
    } else {
      report(
        'submit_tree (OpenAPI 13-arg)',
        'WARN',
        `OpenAPI tidak dapat dibaca (HTTP ${res.status}). Gunakan --probe-rpc bila ingin cek resolusi via validation error 22023 (tanpa insert).`,
      )
    }
  } catch (error) {
    report('submit_tree (OpenAPI 13-arg)', 'WARN', sanitizeText(error instanceof Error ? error.message : error))
  }

  // Optional opt-in fallback validation probe (only when explicitly requested with --probe-rpc).
  // Uses intentionally invalid p_latitude=999 so PostgreSQL aborts at ERRCODE 22023 BEFORE any table/Storage access.
  if (!openApiChecked && allowValidationProbe) {
    try {
      const res = await safeFetchJson(`${baseUrl}/rest/v1/rpc/submit_tree`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          p_full_name: '',
          p_nim: '',
          p_study_program: '',
          p_species_common_name: '',
          p_latitude: 999,
          p_longitude: 999,
          p_accuracy_meters: 999,
          p_gps_captured_at: null,
          p_planted_at: null,
          p_photo_storage_path: '',
          p_notes: null,
          p_client_request_id: null,
          p_photo_sha256: 'invalid',
        }),
      })

      const code = res.json?.code ?? `HTTP_${res.status}`
      if (!res.ok && code === '22023') {
        report('submit_tree (--probe-rpc 13-arg)', 'PASS', 'PostgREST resolved 13-arg signature; DB rejected invalid input with ERRCODE 22023 (zero insert)')
      } else if (code === 'PGRST202' || code === 'PGRST203') {
        hasFailure = true
        report('submit_tree (--probe-rpc 13-arg)', 'FAIL', `Signature tidak cocok atau ambigu (code=${code})`)
      } else if (res.ok) {
        hasFailure = true
        report('submit_tree (--probe-rpc 13-arg)', 'FAIL', 'Unexpected HTTP 200 on invalid probe payload!')
      } else {
        hasFailure = true
        report('submit_tree (--probe-rpc 13-arg)', 'FAIL', `code=${code}, message=${sanitizeText(res.json?.message ?? res.text)}`)
      }
    } catch (error) {
      hasFailure = true
      report('submit_tree (--probe-rpc 13-arg)', 'FAIL', sanitizeText(error instanceof Error ? error.message : error))
    }
  } else if (!openApiChecked) {
    report(
      'submit_tree (13-arg fallback probe)',
      'SKIP',
      'Tidak dijalankan otomatis (default read-only). Tambahkan --probe-rpc bila perlu.',
    )
  }

  if (hasFailure) {
    process.exit(1)
  }
}

main().catch((error) => {
  console.error(`[FAIL] ${sanitizeText(error instanceof Error ? error.message : error)}`)
  process.exit(1)
})
