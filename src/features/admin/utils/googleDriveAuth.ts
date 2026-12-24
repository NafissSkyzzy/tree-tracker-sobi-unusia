import { env } from '@/config/env'
import type {
  GoogleAccountsOAuth2,
  GoogleTokenClient,
  GoogleTokenError,
  GoogleTokenResponse,
} from '../types/googleDrive'

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const TOKEN_EXPIRY_SAFETY_MARGIN_MS = 60_000
const GIS_SCRIPT_TIMEOUT_MS = 15_000
const GIS_AUTH_TIMEOUT_MS = 120_000
const GIS_REVOKE_TIMEOUT_MS = 5_000

export type GoogleDriveAuthErrorCode =
  | 'not_configured'
  | 'invalid_client_id'
  | 'script_load_failed'
  | 'script_timeout'
  | 'popup_blocked'
  | 'popup_closed'
  | 'access_denied'
  | 'auth_timeout'
  | 'token_missing'
  | 'token_expired'
  | 'gis_error'

export class GoogleDriveAuthError extends Error {
  readonly code: GoogleDriveAuthErrorCode

  constructor(code: GoogleDriveAuthErrorCode, message: string) {
    super(message)
    this.name = 'GoogleDriveAuthError'
    this.code = code
  }
}

export interface GoogleDriveAuthSession {
  expiresAtMs: number
  scope: string
}

export interface ConnectGoogleDriveOptions {
  prompt?: '' | 'consent' | 'select_account' | undefined
}

export interface DisconnectGoogleDriveResult {
  revoked: boolean
  error: string | null
}

interface StoredTokenState {
  accessToken: string
  expiresAtMs: number
  scope: string
}

interface PendingAuthRequest {
  resolve: (session: GoogleDriveAuthSession) => void
  reject: (error: GoogleDriveAuthError) => void
  timeoutId: ReturnType<typeof setTimeout>
}

// Kept strictly in module memory (never written to localStorage, sessionStorage, IndexedDB, URL, or DB).
let tokenState: StoredTokenState | null = null
let scriptLoadPromise: Promise<void> | null = null
let cachedTokenClient: GoogleTokenClient | null = null
let cachedClientId: string | null = null
let pendingAuth: PendingAuthRequest | null = null

function sanitizeAuthErrorText(raw: string): string {
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/ya29\.[A-Za-z0-9._~-]+/g, '[token]')
    .replace(/GOCSPX-[A-Za-z0-9_-]+/g, '[secret]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

function getOAuth2Api(): GoogleAccountsOAuth2 | null {
  if (typeof window === 'undefined') return null
  return window.google?.accounts?.oauth2 ?? null
}

function settlePendingAuthError(error: GoogleDriveAuthError): void {
  const pending = pendingAuth
  if (!pending) return
  pendingAuth = null
  clearTimeout(pending.timeoutId)
  pending.reject(error)
}

function settlePendingAuthSuccess(session: GoogleDriveAuthSession): void {
  const pending = pendingAuth
  if (!pending) return
  pendingAuth = null
  clearTimeout(pending.timeoutId)
  pending.resolve(session)
}

function parseExpiresInSeconds(raw: number | string | undefined): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  }
  return null
}

function hasRequiredDriveScope(returnedScope: string | undefined): boolean {
  if (!returnedScope || returnedScope.trim().length === 0) return true
  const scopes = returnedScope.trim().split(/\s+/)
  return scopes.includes(GOOGLE_DRIVE_SCOPE)
}

/**
 * Lazily loads the official Google Identity Services script only when explicitly called.
 * Deduplicates concurrent calls and cleans up failed script elements so retries work cleanly.
 */
export function loadGoogleIdentityScript(): Promise<void> {
  if (getOAuth2Api()) {
    return Promise.resolve()
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new GoogleDriveAuthError(
        'script_load_failed',
        'Autentikasi Google Drive hanya dapat dijalankan di browser.',
      ),
    )
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    )
    const scriptEl = existingScript ?? document.createElement('script')
    let createdByUs = !existingScript
    let settled = false

    const cleanup = () => {
      clearTimeout(timeoutId)
      scriptEl.removeEventListener('load', handleLoad)
      scriptEl.removeEventListener('error', handleError)
    }

    const fail = (error: GoogleDriveAuthError) => {
      if (settled) return
      settled = true
      cleanup()
      scriptLoadPromise = null
      if (createdByUs) {
        scriptEl.remove()
      }
      reject(error)
    }

    const handleLoad = () => {
      if (settled) return
      if (!getOAuth2Api()) {
        fail(
          new GoogleDriveAuthError(
            'script_load_failed',
            'Layanan Google Identity Services tidak tersedia setelah script dimuat.',
          ),
        )
        return
      }
      settled = true
      cleanup()
      resolve()
    }

    const handleError = () => {
      fail(
        new GoogleDriveAuthError(
          'script_load_failed',
          'Gagal memuat layanan login Google. Periksa koneksi internet lalu coba lagi.',
        ),
      )
    }

    const timeoutId = setTimeout(() => {
      fail(
        new GoogleDriveAuthError(
          'script_timeout',
          'Waktu pemuatan layanan login Google habis. Coba lagi.',
        ),
      )
    }, GIS_SCRIPT_TIMEOUT_MS)

    scriptEl.addEventListener('load', handleLoad)
    scriptEl.addEventListener('error', handleError)

    if (createdByUs) {
      scriptEl.src = GIS_SCRIPT_SRC
      scriptEl.async = true
      scriptEl.defer = true
      document.head.appendChild(scriptEl)
    } else if (getOAuth2Api()) {
      createdByUs = false
      handleLoad()
    }
  })

  return scriptLoadPromise
}

function handleTokenResponse(response: GoogleTokenResponse): void {
  if (response.error) {
    const rawDetail = response.error_description || response.error
    const safeDetail = sanitizeAuthErrorText(rawDetail)
    if (response.error === 'access_denied') {
      settlePendingAuthError(
        new GoogleDriveAuthError(
          'access_denied',
          'Izin akses Google Drive ditolak. Izinkan akses untuk melanjutkan.',
        ),
      )
      return
    }
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'gis_error',
        `Autentikasi Google Drive gagal: ${safeDetail}`,
      ),
    )
    return
  }

  const accessToken =
    typeof response.access_token === 'string' ? response.access_token.trim() : ''
  if (accessToken.length === 0) {
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'token_missing',
        'Token akses Google Drive tidak diterima. Silakan coba hubungkan ulang.',
      ),
    )
    return
  }

  if (!hasRequiredDriveScope(response.scope)) {
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'access_denied',
        'Izin Google Drive (drive.file) tidak diberikan. Silakan setujui izin saat login.',
      ),
    )
    return
  }

  const expiresInSeconds = parseExpiresInSeconds(response.expires_in)
  if (expiresInSeconds === null) {
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'token_missing',
        'Masa berlaku token Google Drive tidak valid. Silakan coba hubungkan ulang.',
      ),
    )
    return
  }

  const expiresAtMs = Date.now() + expiresInSeconds * 1000 - TOKEN_EXPIRY_SAFETY_MARGIN_MS
  const scope = response.scope?.trim() || GOOGLE_DRIVE_SCOPE

  tokenState = {
    accessToken,
    expiresAtMs,
    scope,
  }

  settlePendingAuthSuccess({ expiresAtMs, scope })
}

function handleTokenError(error: GoogleTokenError): void {
  if (error.type === 'popup_failed_to_open') {
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'popup_blocked',
        'Jendela login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.',
      ),
    )
    return
  }

  if (error.type === 'popup_closed') {
    settlePendingAuthError(
      new GoogleDriveAuthError(
        'popup_closed',
        'Autentikasi Google Drive dibatalkan sebelum selesai.',
      ),
    )
    return
  }

  const safeDetail = sanitizeAuthErrorText(error.message || error.type || 'Kesalahan tidak diketahui.')
  settlePendingAuthError(
    new GoogleDriveAuthError(
      'gis_error',
      `Gagal membuka autentikasi Google Drive: ${safeDetail}`,
    ),
  )
}

function getOrCreateTokenClient(clientId: string): GoogleTokenClient {
  const oauth2 = getOAuth2Api()
  if (!oauth2) {
    throw new GoogleDriveAuthError(
      'script_load_failed',
      'Layanan Google Identity Services belum siap.',
    )
  }

  if (cachedTokenClient && cachedClientId === clientId) {
    return cachedTokenClient
  }

  cachedTokenClient = oauth2.initTokenClient({
    client_id: clientId,
    scope: GOOGLE_DRIVE_SCOPE,
    callback: handleTokenResponse,
    error_callback: handleTokenError,
  })
  cachedClientId = clientId
  return cachedTokenClient
}

/**
 * Initiates the GIS OAuth 2.0 Token Model popup flow with minimal `drive.file` scope.
 * Must be called from an explicit user interaction so browsers do not block the popup.
 * Returns non-secret session metadata; retrieve the token via `getGoogleDriveToken()`.
 */
export async function connectGoogleDrive(
  options: ConnectGoogleDriveOptions = {},
): Promise<GoogleDriveAuthSession> {
  if (env.googleDriveConfigError) {
    throw new GoogleDriveAuthError('invalid_client_id', env.googleDriveConfigError)
  }

  if (!env.isGoogleDriveConfigured || !env.googleClientId) {
    throw new GoogleDriveAuthError(
      'not_configured',
      'Google Client ID belum dikonfigurasi. Atur VITE_GOOGLE_CLIENT_ID terlebih dahulu.',
    )
  }

  if (pendingAuth) {
    throw new GoogleDriveAuthError(
      'gis_error',
      'Proses autentikasi Google Drive sedang berlangsung.',
    )
  }

  await loadGoogleIdentityScript()
  const tokenClient = getOrCreateTokenClient(env.googleClientId)

  return await new Promise<GoogleDriveAuthSession>((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      settlePendingAuthError(
        new GoogleDriveAuthError(
          'auth_timeout',
          'Waktu autentikasi Google Drive habis. Silakan coba lagi.',
        ),
      )
    }, GIS_AUTH_TIMEOUT_MS)

    pendingAuth = { resolve, reject, timeoutId }

    try {
      tokenClient.requestAccessToken({ prompt: options.prompt ?? '' })
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err)
      settlePendingAuthError(
        new GoogleDriveAuthError(
          'gis_error',
          `Tidak dapat memulai login Google Drive: ${sanitizeAuthErrorText(raw)}`,
        ),
      )
    }
  })
}

/**
 * Returns true only when an in-memory access token exists and has not entered the 60s expiry margin.
 * Clears expired tokens from memory automatically.
 */
export function isGoogleDriveTokenValid(nowMs: number = Date.now()): boolean {
  if (!tokenState || tokenState.accessToken.length === 0) {
    return false
  }
  if (nowMs >= tokenState.expiresAtMs) {
    tokenState = null
    return false
  }
  return true
}

/**
 * Returns the active in-memory access token, or null if absent/expired.
 * Callers must never persist or log the returned value.
 */
export function getGoogleDriveToken(nowMs: number = Date.now()): string | null {
  if (!isGoogleDriveTokenValid(nowMs) || !tokenState) {
    return null
  }
  return tokenState.accessToken
}

/**
 * Returns non-secret session metadata (expiry timestamp and scope) for UI status display.
 */
export function getGoogleDriveSession(
  nowMs: number = Date.now(),
): GoogleDriveAuthSession | null {
  if (!isGoogleDriveTokenValid(nowMs) || !tokenState) {
    return null
  }
  return {
    expiresAtMs: tokenState.expiresAtMs,
    scope: tokenState.scope,
  }
}

/**
 * Immediately clears the in-memory token and expiry metadata, then attempts to revoke
 * the token with Google Identity Services. Never deletes any Drive files or folders.
 */
export async function disconnectGoogleDrive(): Promise<DisconnectGoogleDriveResult> {
  const tokenToRevoke = tokenState?.accessToken ?? null
  tokenState = null

  if (!tokenToRevoke) {
    return { revoked: false, error: null }
  }

  const oauth2 = getOAuth2Api()
  if (!oauth2 || typeof oauth2.revoke !== 'function') {
    return { revoked: false, error: null }
  }

  return await new Promise<DisconnectGoogleDriveResult>((resolve) => {
    let settled = false
    const finish = (result: DisconnectGoogleDriveResult) => {
      if (settled) return
      settled = true
      clearTimeout(timeoutId)
      resolve(result)
    }

    const timeoutId = setTimeout(() => {
      finish({
        revoked: false,
        error: 'Waktu pencabutan sesi Google Drive habis, namun token lokal telah dihapus.',
      })
    }, GIS_REVOKE_TIMEOUT_MS)

    try {
      oauth2.revoke(tokenToRevoke, () => {
        finish({ revoked: true, error: null })
      })
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err)
      finish({
        revoked: false,
        error: `Gagal mencabut sesi di Google: ${sanitizeAuthErrorText(raw)}`,
      })
    }
  })
}
