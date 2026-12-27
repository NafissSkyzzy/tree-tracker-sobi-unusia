import { createClient } from '@supabase/supabase-js'
import {
  MAX_REQUEST_BODY_BYTES,
  MAX_UPSTREAM_RESPONSE_BYTES,
  MIN_HMAC_SECRET_LENGTH,
  RATE_LIMIT_IP_MAX,
  RATE_LIMIT_NIM_MAX,
  RATE_LIMIT_WINDOW_SECONDS,
  UPSTREAM_TIMEOUT_MS,
  buildAllowedOrigins,
  computeRegistrationRateLimitKey,
  extractClientIp,
  isValidAppsScriptUrl,
  normalizeAppsScriptResponse,
  resolveCorsOrigin,
  validateRegistrationPayload,
} from './validation.ts'

interface RuntimeConfig {
  supabaseUrl: string
  serviceRoleKey: string
  rateLimitHmacSecret: string
  appsScriptUrl: string
  appsScriptSecret: string
  allowedOrigins: string[]
}

interface RateLimitRpcRow {
  allowed: boolean
  current_count: number
  limit_value: number
  retry_after_seconds: number
  window_expires_at: string
}

export type RateLimitCheckResult =
  | { allowed: true }
  | { allowed: false; status: number; retryAfterSeconds: number }

export type RateLimitChecker = (
  bucketKey: string,
  limit: number,
  windowSeconds: number,
) => Promise<RateLimitCheckResult>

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
  const rateLimitHmacSecret = denoRuntime.env.get('RATE_LIMIT_HMAC_SECRET')?.trim() ?? ''
  const appsScriptUrl = denoRuntime.env.get('GOOGLE_APPS_SCRIPT_URL')?.trim() ?? ''
  const appsScriptSecret = denoRuntime.env.get('GOOGLE_APPS_SCRIPT_SECRET')?.trim() ?? ''
  const allowedOrigins = buildAllowedOrigins(denoRuntime.env.get('ALLOWED_ORIGINS'))

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    rateLimitHmacSecret.length < MIN_HMAC_SECRET_LENGTH ||
    !appsScriptUrl ||
    !appsScriptSecret ||
    !isValidAppsScriptUrl(appsScriptUrl)
  ) {
    return null
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    rateLimitHmacSecret,
    appsScriptUrl,
    appsScriptSecret,
    allowedOrigins,
  }
}

function createSupabaseRateLimiter(config: RuntimeConfig): RateLimitChecker {
  const supabase = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  return async (bucketKey, limit, windowSeconds) => {
    let data: unknown
    let error: { code?: string | undefined } | null
    try {
      const result = await supabase.rpc('check_and_increment_submission_rate', {
        p_bucket_key: bucketKey,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      })
      data = result.data
      error = result.error
    } catch {
      console.error(JSON.stringify({ event: 'register_participant_rate_limit_rpc_threw' }))
      return { allowed: false, status: 503, retryAfterSeconds: 30 }
    }

    if (error) {
      console.error(
        JSON.stringify({
          event: 'register_participant_rate_limit_rpc_error',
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
        retryAfterSeconds: Math.max(1, row.retry_after_seconds || windowSeconds),
      }
    }

    return { allowed: true }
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

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array> | null,
  declaredContentLength: string | null,
  maxBytes: number,
): Promise<Uint8Array> {
  if (declaredContentLength) {
    const declaredLength = Number(declaredContentLength)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new BodyTooLargeError()
    }
  }

  if (!stream) {
    return new Uint8Array(0)
  }

  const reader = stream.getReader()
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

export async function handleRegisterParticipant(
  req: Request,
  config: RuntimeConfig | null = loadRuntimeConfig(),
  fetchImpl: typeof fetch = fetch,
  rateLimiterOverride?: RateLimitChecker,
): Promise<Response> {
  if (!config) {
    console.error(JSON.stringify({ event: 'register_participant_misconfigured' }))
    return new Response(
      JSON.stringify({
        success: false,
        code: 'server_misconfigured',
        error: 'Layanan registrasi peserta belum dikonfigurasi lengkap.',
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
      return jsonResponse(
        403,
        { success: false, code: 'origin_forbidden', error: 'Origin tidak diizinkan.' },
        null,
      )
    }
    return new Response(null, { status: 204, headers: buildCorsHeaders(corsOrigin) })
  }

  if (originHeader && !corsOrigin) {
    return jsonResponse(
      403,
      { success: false, code: 'origin_forbidden', error: 'Origin tidak diizinkan.' },
      null,
    )
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      405,
      { success: false, code: 'method_not_allowed', error: 'Metode permintaan tidak didukung.' },
      corsOrigin,
      { Allow: 'POST, OPTIONS' },
    )
  }

  const contentType = req.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return jsonResponse(
      415,
      {
        success: false,
        code: 'unsupported_media_type',
        error: 'Format permintaan harus application/json.',
      },
      corsOrigin,
    )
  }

  const checkRateLimit = rateLimiterOverride ?? createSupabaseRateLimiter(config)
  const clientIp = extractClientIp(req.headers)
  const ipBucketKey = await computeRegistrationRateLimitKey(
    config.rateLimitHmacSecret,
    'ip',
    clientIp,
  )
  const ipLimit = await checkRateLimit(ipBucketKey, RATE_LIMIT_IP_MAX, RATE_LIMIT_WINDOW_SECONDS)
  if (!ipLimit.allowed) {
    return jsonResponse(
      ipLimit.status,
      {
        success: false,
        code: ipLimit.status === 429 ? 'rate_limited_ip' : 'rate_limit_unavailable',
        error:
          ipLimit.status === 429
            ? 'Terlalu banyak permintaan registrasi dari jaringan ini. Silakan coba beberapa saat lagi.'
            : 'Pemeriksaan batas registrasi sedang tidak tersedia. Silakan coba lagi.',
      },
      corsOrigin,
      { 'Retry-After': String(ipLimit.retryAfterSeconds) },
    )
  }

  let bodyBytes: Uint8Array
  try {
    bodyBytes = await readStreamWithLimit(
      req.body,
      req.headers.get('content-length'),
      MAX_REQUEST_BODY_BYTES,
    )
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return jsonResponse(
        413,
        {
          success: false,
          code: 'payload_too_large',
          error: 'Ukuran data registrasi melebihi batas maksimal.',
        },
        corsOrigin,
      )
    }
    return jsonResponse(
      400,
      { success: false, code: 'body_read_failed', error: 'Gagal membaca data registrasi.' },
      corsOrigin,
    )
  }

  let parsedBody: unknown
  try {
    const bodyText = new TextDecoder().decode(bodyBytes)
    parsedBody = JSON.parse(bodyText)
  } catch {
    return jsonResponse(
      400,
      { success: false, code: 'invalid_json', error: 'Format JSON registrasi tidak valid.' },
      corsOrigin,
    )
  }

  const validation = validateRegistrationPayload(parsedBody)
  if (!validation.ok) {
    return jsonResponse(
      validation.status,
      { success: false, code: validation.code, error: validation.message },
      corsOrigin,
    )
  }

  const payload = validation.value

  // Enforce per-NIM limit before contacting Apps Script to prevent email bombing.
  const nimBucketKey = await computeRegistrationRateLimitKey(
    config.rateLimitHmacSecret,
    'nim',
    payload.nim,
  )
  const nimLimit = await checkRateLimit(nimBucketKey, RATE_LIMIT_NIM_MAX, RATE_LIMIT_WINDOW_SECONDS)
  if (!nimLimit.allowed) {
    return jsonResponse(
      nimLimit.status,
      {
        success: false,
        code: nimLimit.status === 429 ? 'rate_limited_nim' : 'rate_limit_unavailable',
        error:
          nimLimit.status === 429
            ? 'Batas percobaan registrasi sementara untuk NIM ini telah tercapai. Silakan coba beberapa saat lagi.'
            : 'Pemeriksaan batas registrasi sedang tidak tersedia. Silakan coba lagi.',
      },
      corsOrigin,
      { 'Retry-After': String(nimLimit.retryAfterSeconds) },
    )
  }

  // Reuse client-supplied UUID v4 on retry so Apps Script deduplication can match
  // the original attempt instead of creating a duplicate row or email.
  const registrationId = payload.registrationId ?? crypto.randomUUID()
  const sensitiveValues = [
    config.appsScriptSecret,
    config.appsScriptUrl,
    config.serviceRoleKey,
    config.rateLimitHmacSecret,
  ]

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)

  // Single attempt only (no automatic POST retry on timeout or network error).
  let upstreamResponse: Response
  try {
    upstreamResponse = await fetchImpl(config.appsScriptUrl, {
      method: 'POST',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        name: payload.name,
        nim: payload.nim,
        studyProgram: payload.studyProgram,
        whatsapp: payload.whatsapp,
        email: payload.email,
        registrationId,
        secret: config.appsScriptSecret,
      }),
    })
  } catch (error) {
    const isAbort = error instanceof DOMException
      ? error.name === 'AbortError'
      : error instanceof Error && error.name === 'AbortError'

    console.error(
      JSON.stringify({
        event: isAbort
          ? 'register_participant_upstream_timeout'
          : 'register_participant_upstream_network_error',
        registrationId,
      }),
    )
    return jsonResponse(
      isAbort ? 504 : 502,
      {
        success: false,
        registrationId,
        certificateNumber: null,
        certificateStatus: 'unknown',
        emailStatus: 'unknown',
        processingState: 'unknown',
        code: isAbort ? 'upstream_timeout' : 'upstream_unreachable',
        error: isAbort
          ? 'Waktu tunggu ke layanan registrasi habis. Periksa email sebelum mengirim ulang.'
          : 'Tidak dapat terhubung ke layanan registrasi sertifikat. Silakan coba lagi nanti.',
      },
      corsOrigin,
    )
  } finally {
    clearTimeout(timeoutId)
  }

  let responseBytes: Uint8Array
  try {
    responseBytes = await readStreamWithLimit(
      upstreamResponse.body,
      upstreamResponse.headers.get('content-length'),
      MAX_UPSTREAM_RESPONSE_BYTES,
    )
  } catch {
    console.error(
      JSON.stringify({
        event: 'register_participant_upstream_response_read_failed',
        registrationId,
        upstreamStatus: upstreamResponse.status,
      }),
    )
    return jsonResponse(
      502,
      {
        success: false,
        registrationId,
        certificateNumber: null,
        certificateStatus: 'unknown',
        emailStatus: 'unknown',
        processingState: 'unknown',
        code: 'upstream_invalid_response',
        error: 'Respons layanan registrasi tidak dapat dibaca.',
      },
      corsOrigin,
    )
  }

  let parsedUpstreamJson: unknown
  try {
    const responseText = new TextDecoder().decode(responseBytes)
    parsedUpstreamJson = JSON.parse(responseText)
  } catch {
    console.error(
      JSON.stringify({
        event: 'register_participant_upstream_non_json',
        registrationId,
        upstreamStatus: upstreamResponse.status,
      }),
    )
    return jsonResponse(
      502,
      {
        success: false,
        registrationId,
        certificateNumber: null,
        certificateStatus: 'unknown',
        emailStatus: 'unknown',
        processingState: 'unknown',
        code: 'upstream_invalid_response',
        error: 'Respons layanan registrasi tidak dalam format JSON yang valid.',
      },
      corsOrigin,
    )
  }

  const normalized = normalizeAppsScriptResponse(
    parsedUpstreamJson,
    upstreamResponse.status,
    sensitiveValues,
  )
  if (!normalized) {
    console.error(
      JSON.stringify({
        event: 'register_participant_upstream_unexpected_shape',
        registrationId,
        upstreamStatus: upstreamResponse.status,
      }),
    )
    return jsonResponse(
      502,
      {
        success: false,
        registrationId,
        certificateNumber: null,
        certificateStatus: 'unknown',
        emailStatus: 'unknown',
        processingState: 'unknown',
        code: 'upstream_invalid_response',
        error: 'Struktur respons layanan registrasi tidak sesuai.',
      },
      corsOrigin,
    )
  }

  if (normalized.echoedRegistrationId && normalized.echoedRegistrationId !== registrationId) {
    console.warn(
      JSON.stringify({
        event: 'register_participant_id_mismatch',
        registrationId,
      }),
    )
  }

  if (!normalized.success) {
    console.warn(
      JSON.stringify({
        event: 'register_participant_upstream_rejected',
        registrationId,
        upstreamStatus: upstreamResponse.status,
        code: normalized.errorCode ?? 'registration_failed',
        certificateStatus: normalized.certificateStatus,
        emailStatus: normalized.emailStatus,
        processingState: normalized.processingState,
      }),
    )
    return jsonResponse(
      normalized.httpStatus,
      {
        success: false,
        registrationId,
        certificateNumber: normalized.certificateNumber,
        certificateStatus: normalized.certificateStatus,
        emailStatus: normalized.emailStatus,
        processingState: normalized.processingState,
        code: normalized.errorCode ?? 'registration_failed',
        error: normalized.errorMessage ?? 'Registrasi peserta belum dapat diselesaikan.',
      },
      corsOrigin,
    )
  }

  console.info(
    JSON.stringify({
      event: 'register_participant_completed',
      registrationId,
      certificateStatus: normalized.certificateStatus,
      emailStatus: normalized.emailStatus,
      processingState: normalized.processingState,
    }),
  )

  return jsonResponse(
    200,
    {
      success: true,
      registrationId,
      certificateNumber: normalized.certificateNumber,
      certificateStatus: normalized.certificateStatus,
      emailStatus: normalized.emailStatus,
      processingState: normalized.processingState,
    },
    corsOrigin,
  )
}

if (typeof (globalThis as { Deno?: unknown }).Deno !== 'undefined') {
  denoRuntime.serve((req: Request) => handleRegisterParticipant(req))
}
