import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  MAX_MULTIPART_CONTENT_LENGTH,
  MAX_PAYLOAD_JSON_BYTES,
  MIN_HMAC_SECRET_LENGTH,
  RATE_LIMIT_IP_MAX,
  RATE_LIMIT_NIM_MAX,
  RATE_LIMIT_WINDOW_SECONDS,
  classifyRpcError,
  computeDailyRateLimitKey,
  extractClientIp,
  mapRpcErrorToHttpStatus,
  parseCsvAllowlist,
  resolveCorsOrigin,
  sanitizeErrorMessage,
  validateSubmissionPayload,
  validateUploadedPhoto,
  verifyTurnstileToken,
} from './validation.ts'

const TREE_PHOTOS_BUCKET = 'tree-photos'
const PHOTO_PATH_PREFIX = 'submissions/'

interface RuntimeConfig {
  supabaseUrl: string
  serviceRoleKey: string
  turnstileSecret: string
  turnstileAllowedHostnames: string[]
  allowedOrigins: string[]
  rateLimitHmacSecret: string
}

interface RateLimitRpcRow {
  allowed: boolean
  current_count: number
  limit_value: number
  retry_after_seconds: number
  window_expires_at: string
}

interface SubmitTreeRpcRow {
  tracking_code: string
  status: string
  created_at: string
}

class BodyTooLargeError extends Error {
  constructor() {
    super('Request body exceeds maximum allowed size.')
  }
}

interface DenoRuntime {
  env: { get: (key: string) => string | undefined }
  serve: (handler: (req: Request) => Promise<Response> | Response) => void
}

const denoRuntime = (globalThis as unknown as { Deno: DenoRuntime }).Deno

function loadRuntimeConfig(): RuntimeConfig | null {
  const supabaseUrl = denoRuntime.env.get('SUPABASE_URL')?.trim() ?? ''
  const serviceRoleKey = denoRuntime.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? ''
  const turnstileSecret = denoRuntime.env.get('TURNSTILE_SECRET_KEY')?.trim() ?? ''
  const turnstileAllowedHostnames = parseCsvAllowlist(
    denoRuntime.env.get('TURNSTILE_ALLOWED_HOSTNAMES'),
  )
  const allowedOrigins = parseCsvAllowlist(denoRuntime.env.get('ALLOWED_ORIGINS'))
  const rateLimitHmacSecret = denoRuntime.env.get('RATE_LIMIT_HMAC_SECRET')?.trim() ?? ''

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !turnstileSecret ||
    turnstileAllowedHostnames.length === 0 ||
    allowedOrigins.length === 0 ||
    rateLimitHmacSecret.length < MIN_HMAC_SECRET_LENGTH
  ) {
    return null
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    turnstileSecret,
    turnstileAllowedHostnames,
    allowedOrigins,
    rateLimitHmacSecret,
  }
}

function buildCorsHeaders(corsOrigin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
  }
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'content-type, apikey, authorization, x-client-info'
    headers['Access-Control-Expose-Headers'] = 'retry-after'
    headers['Access-Control-Max-Age'] = '600'
  }
  return headers
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsOrigin: string | null,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(corsOrigin),
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  })
}

async function readBodyWithLimit(req: Request, maxBytes: number): Promise<Uint8Array> {
  const contentLengthHeader = req.headers.get('content-length')
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new BodyTooLargeError()
    }
  }

  if (!req.body) {
    return new Uint8Array(0)
  }

  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined)
        throw new BodyTooLargeError()
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  const merged = new Uint8Array(totalBytes)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

async function removeUploadedPhotoSafely(
  supabase: SupabaseClient,
  storagePath: string,
  reason: string,
): Promise<void> {
  try {
    const { error } = await supabase.storage.from(TREE_PHOTOS_BUCKET).remove([storagePath])
    if (error) {
      console.warn(
        JSON.stringify({
          event: 'submit_tree_orphan_remove_failed',
          reason,
          storagePath,
          code: error.name,
        }),
      )
    }
  } catch {
    console.warn(
      JSON.stringify({
        event: 'submit_tree_orphan_remove_threw',
        reason,
        storagePath,
      }),
    )
  }
}

async function releaseRateSlotSafely(
  supabase: SupabaseClient,
  bucketKey: string,
): Promise<void> {
  try {
    const { error } = await supabase.rpc('release_submission_rate_slot', {
      p_bucket_key: bucketKey,
    })
    if (error) {
      console.warn(
        JSON.stringify({
          event: 'submit_tree_rate_slot_release_failed',
          code: error.code ?? 'unknown',
        }),
      )
    }
  } catch {
    console.warn(JSON.stringify({ event: 'submit_tree_rate_slot_release_threw' }))
  }
}

function getSafeRpcErrorMessage(
  code: string | undefined,
  rawMessage: string | undefined,
  disposition: 'deterministic' | 'ambiguous',
): string {
  if (disposition === 'ambiguous') {
    return 'Konfirmasi penyimpanan tertunda karena gangguan koneksi. Kirim ulang untuk memeriksa status.'
  }
  const upperCode = code?.toUpperCase() ?? ''
  if (upperCode === '42501' || upperCode.startsWith('PGRST')) {
    return 'Layanan penyimpanan dokumentasi sedang tidak dapat memproses permintaan.'
  }
  return sanitizeErrorMessage(rawMessage || 'Data dokumentasi ditolak oleh server.')
}

async function enforceRateLimit(
  supabase: SupabaseClient,
  bucketKey: string,
  limit: number,
): Promise<{ allowed: true } | { allowed: false; status: number; retryAfterSeconds: number }> {
  let data: unknown
  let error: { code?: string | undefined } | null
  try {
    const result = await supabase.rpc('check_and_increment_submission_rate', {
      p_bucket_key: bucketKey,
      p_limit: limit,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    })
    data = result.data
    error = result.error
  } catch {
    console.error(JSON.stringify({ event: 'submit_tree_rate_limit_rpc_threw' }))
    return { allowed: false, status: 503, retryAfterSeconds: 30 }
  }

  if (error) {
    console.error(
      JSON.stringify({
        event: 'submit_tree_rate_limit_rpc_error',
        code: error.code ?? 'unknown',
      }),
    )
    return { allowed: false, status: 503, retryAfterSeconds: 30 }
  }

  const row = (Array.isArray(data) ? data[0] : null) as RateLimitRpcRow | null
  if (!row) {
    return { allowed: false, status: 503, retryAfterSeconds: 30 }
  }

  if (!row.allowed) {
    return {
      allowed: false,
      status: 429,
      retryAfterSeconds: Math.max(1, row.retry_after_seconds || RATE_LIMIT_WINDOW_SECONDS),
    }
  }

  return { allowed: true }
}

denoRuntime.serve(async (req: Request): Promise<Response> => {
  const config = loadRuntimeConfig()
  if (!config) {
    return new Response(
      JSON.stringify({
        code: 'server_misconfigured',
        error: 'Layanan pengiriman belum dikonfigurasi lengkap.',
      }),
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        },
      },
    )
  }

  const originHeader = req.headers.get('origin')
  const corsOrigin = resolveCorsOrigin(originHeader, config.allowedOrigins)

  if (req.method === 'OPTIONS') {
    if (!corsOrigin) {
      return jsonResponse(403, { code: 'origin_forbidden', error: 'Origin tidak diizinkan.' }, null)
    }
    return new Response(null, { status: 204, headers: buildCorsHeaders(corsOrigin) })
  }

  if (originHeader && !corsOrigin) {
    return jsonResponse(403, { code: 'origin_forbidden', error: 'Origin tidak diizinkan.' }, null)
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      405,
      { code: 'method_not_allowed', error: 'Metode permintaan tidak didukung.' },
      corsOrigin,
      { Allow: 'POST, OPTIONS' },
    )
  }

  const contentType = req.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    return jsonResponse(
      415,
      {
        code: 'unsupported_media_type',
        error: 'Format permintaan harus multipart/form-data.',
      },
      corsOrigin,
    )
  }

  let bodyBytes: Uint8Array
  try {
    bodyBytes = await readBodyWithLimit(req, MAX_MULTIPART_CONTENT_LENGTH)
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return jsonResponse(
        413,
        { code: 'payload_too_large', error: 'Ukuran total pengiriman melebihi batas maksimal.' },
        corsOrigin,
      )
    }
    return jsonResponse(
      400,
      { code: 'body_read_failed', error: 'Gagal membaca data pengiriman.' },
      corsOrigin,
    )
  }

  let formData: FormData
  try {
    const bodyCopy = new Uint8Array(bodyBytes.byteLength)
    bodyCopy.set(bodyBytes)
    formData = await new Response(bodyCopy.buffer, {
      headers: { 'content-type': contentType },
    }).formData()
  } catch {
    return jsonResponse(
      400,
      { code: 'invalid_multipart', error: 'Data multipart tidak dapat diproses.' },
      corsOrigin,
    )
  }

  const turnstileTokenRaw = formData.get('turnstileToken')
  if (typeof turnstileTokenRaw !== 'string') {
    return jsonResponse(
      400,
      {
        code: 'turnstile_missing',
        error: 'Verifikasi keamanan wajib diselesaikan sebelum mengirim dokumentasi.',
      },
      corsOrigin,
    )
  }

  const payloadField = formData.get('payload')
  if (typeof payloadField !== 'string' || payloadField.length === 0) {
    return jsonResponse(
      400,
      { code: 'payload_missing', error: 'Data formulir dokumentasi tidak ditemukan.' },
      corsOrigin,
    )
  }
  if (new TextEncoder().encode(payloadField).byteLength > MAX_PAYLOAD_JSON_BYTES) {
    return jsonResponse(
      413,
      { code: 'payload_json_too_large', error: 'Ukuran data formulir melebihi batas.' },
      corsOrigin,
    )
  }

  let parsedPayloadJson: unknown
  try {
    parsedPayloadJson = JSON.parse(payloadField)
  } catch {
    return jsonResponse(
      400,
      { code: 'payload_invalid_json', error: 'Format JSON formulir tidak valid.' },
      corsOrigin,
    )
  }

  const payloadValidation = validateSubmissionPayload(parsedPayloadJson)
  if (!payloadValidation.ok) {
    return jsonResponse(
      payloadValidation.status,
      { code: payloadValidation.code, error: payloadValidation.message },
      corsOrigin,
    )
  }
  const payload = payloadValidation.value

  const photoEntry = formData.get('photo')
  if (!(photoEntry instanceof File)) {
    return jsonResponse(
      400,
      { code: 'photo_missing', error: 'File foto pohon wajib dilampirkan.' },
      corsOrigin,
    )
  }

  const clientIp = extractClientIp(req.headers)
  const turnstileResult = await verifyTurnstileToken({
    secret: config.turnstileSecret,
    token: turnstileTokenRaw,
    remoteIp: clientIp,
    allowedHostnames: config.turnstileAllowedHostnames,
  })
  if (!turnstileResult.ok) {
    return jsonResponse(
      turnstileResult.status,
      { code: turnstileResult.code, error: turnstileResult.message },
      corsOrigin,
    )
  }

  const supabase = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  // Rate limit by daily HMAC-SHA256 IP bucket BEFORE probing public.trees or Storage.
  const ipBucketKey = await computeDailyRateLimitKey(config.rateLimitHmacSecret, 'ip', clientIp)
  const ipLimit = await enforceRateLimit(supabase, ipBucketKey, RATE_LIMIT_IP_MAX)
  if (!ipLimit.allowed) {
    return jsonResponse(
      ipLimit.status,
      {
        code: ipLimit.status === 429 ? 'rate_limited_ip' : 'rate_limit_unavailable',
        error:
          ipLimit.status === 429
            ? 'Terlalu banyak permintaan dari jaringan ini. Silakan coba beberapa saat lagi.'
            : 'Pemeriksaan batas pengiriman sedang tidak tersedia. Silakan coba lagi.',
      },
      corsOrigin,
      { 'Retry-After': String(ipLimit.retryAfterSeconds) },
    )
  }

  // Validate actual photo bytes, MIME/extension consistency, and compute SHA-256 server-side.
  const photoBytes = new Uint8Array(await photoEntry.arrayBuffer())
  const photoValidation = await validateUploadedPhoto(photoEntry.type, photoEntry.name, photoBytes)
  if (!photoValidation.ok) {
    return jsonResponse(
      photoValidation.status,
      { code: photoValidation.code, error: photoValidation.message },
      corsOrigin,
    )
  }
  const photo = photoValidation.value

  // Fast idempotency check: if client_request_id already committed, reuse its real persisted
  // photo_storage_path (no synthetic non-existent path) and delegate directly to submit_tree so
  // PostgreSQL executes canonical v2 fingerprint verification without uploading a duplicate or
  // consuming NIM rate-limit quota.
  if (payload.clientRequestId) {
    let existingPath: string | null = null
    try {
      const { data: existingRow, error: lookupError } = await supabase
        .from('trees')
        .select('photo_storage_path')
        .eq('client_request_id', payload.clientRequestId)
        .maybeSingle()

      if (lookupError) {
        console.error(
          JSON.stringify({
            event: 'submit_tree_idempotency_lookup_failed',
            code: lookupError.code ?? 'unknown',
          }),
        )
        return jsonResponse(
          503,
          {
            code: 'idempotency_lookup_unavailable',
            error: 'Pemeriksaan pengiriman sebelumnya sedang terganggu. Silakan coba lagi.',
          },
          corsOrigin,
        )
      }

      if (typeof existingRow?.photo_storage_path === 'string' && existingRow.photo_storage_path) {
        existingPath = existingRow.photo_storage_path
      }
    } catch {
      console.error(JSON.stringify({ event: 'submit_tree_idempotency_lookup_threw' }))
      return jsonResponse(
        503,
        {
          code: 'idempotency_lookup_unavailable',
          error: 'Pemeriksaan pengiriman sebelumnya sedang terganggu. Silakan coba lagi.',
        },
        corsOrigin,
      )
    }

    if (existingPath) {
      let retryData: unknown
      let retryError: { code?: string | undefined; message?: string | undefined } | null
      try {
        const result = await supabase.rpc('submit_tree', {
          p_full_name: payload.fullName,
          p_nim: payload.nim,
          p_study_program: payload.studyProgram,
          p_species_common_name: payload.speciesCommonName,
          p_latitude: payload.latitude,
          p_longitude: payload.longitude,
          p_accuracy_meters: payload.accuracyMeters,
          p_gps_captured_at: payload.gpsCapturedAt,
          p_planted_at: payload.plantedAt,
          p_photo_storage_path: existingPath,
          p_notes: payload.notes,
          p_client_request_id: payload.clientRequestId,
          p_photo_sha256: photo.sha256Hex,
        })
        retryData = result.data
        retryError = result.error
      } catch {
        console.error(JSON.stringify({ event: 'submit_tree_retry_rpc_threw' }))
        return jsonResponse(
          503,
          {
            code: 'rpc_unavailable',
            error: getSafeRpcErrorMessage(undefined, undefined, 'ambiguous'),
          },
          corsOrigin,
        )
      }

      if (retryError) {
        const disposition = classifyRpcError(retryError)
        const status = mapRpcErrorToHttpStatus(retryError.code)
        return jsonResponse(
          status,
          {
            code: retryError.code ?? 'rpc_failed',
            error: getSafeRpcErrorMessage(retryError.code, retryError.message, disposition),
          },
          corsOrigin,
        )
      }

      const row = (Array.isArray(retryData) ? retryData[0] : null) as SubmitTreeRpcRow | null
      if (!row?.tracking_code || !row.status || !row.created_at) {
        return jsonResponse(
          503,
          {
            code: 'rpc_empty_response',
            error: 'Server tidak mengembalikan konfirmasi Kode Pelacakan. Silakan coba lagi.',
          },
          corsOrigin,
        )
      }

      return jsonResponse(
        200,
        {
          tracking_code: row.tracking_code,
          status: row.status,
          created_at: row.created_at,
        },
        corsOrigin,
      )
    }
  }

  // Enforce per-NIM rate limit only for new submissions (retries handled above).
  const nimBucketKey = await computeDailyRateLimitKey(config.rateLimitHmacSecret, 'nim', payload.nim)
  const nimLimit = await enforceRateLimit(supabase, nimBucketKey, RATE_LIMIT_NIM_MAX)
  if (!nimLimit.allowed) {
    return jsonResponse(
      nimLimit.status,
      {
        code: nimLimit.status === 429 ? 'rate_limited_nim' : 'rate_limit_unavailable',
        error:
          nimLimit.status === 429
            ? 'Batas pengiriman sementara untuk NIM ini telah tercapai. Silakan coba beberapa saat lagi.'
            : 'Pemeriksaan batas pengiriman sedang tidak tersedia. Silakan coba lagi.',
      },
      corsOrigin,
      { 'Retry-After': String(nimLimit.retryAfterSeconds) },
    )
  }

  // Exclusive upload path per request prevents concurrent retries from deleting a winner's file.
  const myStoragePath = `${PHOTO_PATH_PREFIX}${crypto.randomUUID()}.${photo.ext}`
  let uploadError: { name?: string | undefined } | null
  try {
    const result = await supabase.storage
      .from(TREE_PHOTOS_BUCKET)
      .upload(myStoragePath, photoBytes, {
        upsert: false,
        contentType: photo.mime,
      })
    uploadError = result.error
  } catch {
    uploadError = { name: 'UploadNetworkError' }
  }

  if (uploadError) {
    console.error(
      JSON.stringify({
        event: 'submit_tree_upload_failed',
        storagePath: myStoragePath,
        code: uploadError.name ?? 'unknown',
      }),
    )
    // Confirmed upload outage: release the NIM slot so transient Storage errors do not cause lockout.
    await releaseRateSlotSafely(supabase, nimBucketKey)
    return jsonResponse(
      503,
      {
        code: 'upload_failed',
        error: 'Gagal mengunggah foto ke penyimpanan. Silakan coba lagi.',
      },
      corsOrigin,
    )
  }

  let createdData: unknown
  let rpcError: { code?: string | undefined; message?: string | undefined } | null
  try {
    const result = await supabase.rpc('submit_tree', {
      p_full_name: payload.fullName,
      p_nim: payload.nim,
      p_study_program: payload.studyProgram,
      p_species_common_name: payload.speciesCommonName,
      p_latitude: payload.latitude,
      p_longitude: payload.longitude,
      p_accuracy_meters: payload.accuracyMeters,
      p_gps_captured_at: payload.gpsCapturedAt,
      p_planted_at: payload.plantedAt,
      p_photo_storage_path: myStoragePath,
      p_notes: payload.notes,
      p_client_request_id: payload.clientRequestId,
      p_photo_sha256: photo.sha256Hex,
    })
    createdData = result.data
    rpcError = result.error
  } catch {
    console.warn(
      JSON.stringify({
        event: 'submit_tree_rpc_threw_retained_photo',
        storagePath: myStoragePath,
      }),
    )
    return jsonResponse(
      503,
      {
        code: 'rpc_unavailable',
        error: getSafeRpcErrorMessage(undefined, undefined, 'ambiguous'),
      },
      corsOrigin,
    )
  }

  if (rpcError) {
    const disposition = classifyRpcError(rpcError)
    if (disposition === 'deterministic') {
      await removeUploadedPhotoSafely(supabase, myStoragePath, `rpc_${rpcError.code ?? 'error'}`)
    } else {
      console.warn(
        JSON.stringify({
          event: 'submit_tree_rpc_ambiguous_retained_photo',
          storagePath: myStoragePath,
          code: rpcError.code ?? 'unknown',
        }),
      )
    }

    const status = mapRpcErrorToHttpStatus(rpcError.code)
    return jsonResponse(
      status,
      {
        code: rpcError.code ?? 'rpc_failed',
        error: getSafeRpcErrorMessage(rpcError.code, rpcError.message, disposition),
      },
      corsOrigin,
    )
  }

  const created = (Array.isArray(createdData) ? createdData[0] : null) as SubmitTreeRpcRow | null
  if (!created?.tracking_code || !created.status || !created.created_at) {
    console.warn(
      JSON.stringify({
        event: 'submit_tree_rpc_empty_retained_photo',
        storagePath: myStoragePath,
      }),
    )
    return jsonResponse(
      503,
      {
        code: 'rpc_empty_response',
        error: 'Server tidak mengembalikan konfirmasi Kode Pelacakan. Silakan coba kirim ulang.',
      },
      corsOrigin,
    )
  }

  // Concurrent duplicate race cleanup: if another request with the same client_request_id
  // committed first, immediately remove this request's exclusive losing upload.
  if (payload.clientRequestId) {
    try {
      const { data: persistedRow, error: persistedError } = await supabase
        .from('trees')
        .select('photo_storage_path')
        .eq('client_request_id', payload.clientRequestId)
        .maybeSingle()

      if (persistedError) {
        console.warn(
          JSON.stringify({
            event: 'submit_tree_race_check_failed',
            storagePath: myStoragePath,
            code: persistedError.code ?? 'unknown',
          }),
        )
      } else {
        const winningPath =
          typeof persistedRow?.photo_storage_path === 'string'
            ? persistedRow.photo_storage_path
            : null

        if (winningPath && winningPath !== myStoragePath) {
          await removeUploadedPhotoSafely(supabase, myStoragePath, 'concurrent_duplicate_loser')
        }
      }
    } catch {
      console.warn(
        JSON.stringify({
          event: 'submit_tree_race_check_threw',
          storagePath: myStoragePath,
        }),
      )
    }
  }

  return jsonResponse(
    200,
    {
      tracking_code: created.tracking_code,
      status: created.status,
      created_at: created.created_at,
    },
    corsOrigin,
  )
})
