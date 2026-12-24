import { z } from 'zod'

const supabaseUrlSchema = z
  .string()
  .min(1)
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      } catch {
        return false
      }
    },
    { message: 'Harus berupa URL http atau https yang valid.' },
  )
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        const hasPath = parsed.pathname !== '' && parsed.pathname !== '/'
        return !hasPath && !parsed.search && !parsed.hash
      } catch {
        return false
      }
    },
    {
      message:
        'Gunakan root URL proyek Supabase saja (tanpa path seperti /rest/v1/, query string, atau hash).',
    },
  )

const supabaseAnonKeySchema = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith('sb_secret_'), {
    message: 'Jangan masukkan secret key ke VITE_SUPABASE_ANON_KEY. Gunakan publishable key atau anon key.',
  })

const GOOGLE_CLIENT_ID_PATTERN =
  /^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/

const googleClientIdSchema = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith('GOCSPX-'), {
    message:
      'Jangan masukkan Client Secret ke VITE_GOOGLE_CLIENT_ID. Gunakan OAuth Web Client ID publik (*.apps.googleusercontent.com).',
  })
  .refine((value) => GOOGLE_CLIENT_ID_PATTERN.test(value), {
    message:
      'Format VITE_GOOGLE_CLIENT_ID tidak valid. Gunakan OAuth Web Client ID berakhiran .apps.googleusercontent.com.',
  })

const rawEnvSchema = z.object({
  VITE_SUPABASE_URL: supabaseUrlSchema.optional(),
  VITE_SUPABASE_ANON_KEY: supabaseAnonKeySchema.optional(),
  VITE_APP_NAME: z.string().min(1).default('Tree Tracker'),
  VITE_DEFAULT_MAP_LAT: z.coerce.number().min(-90).max(90).default(0),
  VITE_DEFAULT_MAP_LNG: z.coerce.number().min(-180).max(180).default(0),
  VITE_DEFAULT_MAP_ZOOM: z.coerce.number().int().min(1).max(20).default(5),
})

export interface AppEnv {
  appName: string
  supabaseUrl: string | null
  supabaseAnonKey: string | null
  isSupabaseConfigured: boolean
  googleClientId: string | null
  isGoogleDriveConfigured: boolean
  googleDriveConfigError: string | null
  defaultMapCenter: { lat: number; lng: number }
  defaultMapZoom: number
  missingKeys: readonly string[]
  validationErrors: readonly string[]
}

function parseGoogleDriveEnv(rawClientId: string | undefined): {
  googleClientId: string | null
  isGoogleDriveConfigured: boolean
  googleDriveConfigError: string | null
} {
  const normalizedClientId = emptyToUndefined(rawClientId)
  if (!normalizedClientId) {
    return {
      googleClientId: null,
      isGoogleDriveConfigured: false,
      googleDriveConfigError: null,
    }
  }

  const parsed = googleClientIdSchema.safeParse(normalizedClientId)
  if (!parsed.success) {
    return {
      googleClientId: null,
      isGoogleDriveConfigured: false,
      googleDriveConfigError:
        parsed.error.issues[0]?.message ?? 'Format VITE_GOOGLE_CLIENT_ID tidak valid.',
    }
  }

  return {
    googleClientId: parsed.data,
    isGoogleDriveConfigured: true,
    googleDriveConfigError: null,
  }
}

function emptyToUndefined(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function loadAppEnv(raw: ImportMetaEnv = import.meta.env): AppEnv {
  const normalized = {
    VITE_SUPABASE_URL: emptyToUndefined(raw.VITE_SUPABASE_URL),
    VITE_SUPABASE_ANON_KEY: emptyToUndefined(raw.VITE_SUPABASE_ANON_KEY),
    VITE_APP_NAME: emptyToUndefined(raw.VITE_APP_NAME),
    VITE_DEFAULT_MAP_LAT: emptyToUndefined(raw.VITE_DEFAULT_MAP_LAT),
    VITE_DEFAULT_MAP_LNG: emptyToUndefined(raw.VITE_DEFAULT_MAP_LNG),
    VITE_DEFAULT_MAP_ZOOM: emptyToUndefined(raw.VITE_DEFAULT_MAP_ZOOM),
  }

  // Validated independently so a missing/invalid Google Client ID never affects Supabase configuration.
  const googleEnv = parseGoogleDriveEnv(raw.VITE_GOOGLE_CLIENT_ID)

  const parsed = rawEnvSchema.safeParse(normalized)
  const missingKeys: string[] = []
  if (!normalized.VITE_SUPABASE_URL) missingKeys.push('VITE_SUPABASE_URL')
  if (!normalized.VITE_SUPABASE_ANON_KEY) missingKeys.push('VITE_SUPABASE_ANON_KEY')

  if (!parsed.success) {
    const validationErrors = parsed.error.issues.map((issue) => {
      const key = issue.path.join('.') || 'env'
      return `${key}: ${issue.message}`
    })

    return {
      appName: normalized.VITE_APP_NAME ?? 'Tree Tracker',
      supabaseUrl: null,
      supabaseAnonKey: null,
      isSupabaseConfigured: false,
      ...googleEnv,
      defaultMapCenter: { lat: 0, lng: 0 },
      defaultMapZoom: 5,
      missingKeys,
      validationErrors,
    }
  }

  const supabaseUrl = parsed.data.VITE_SUPABASE_URL ?? null
  const supabaseAnonKey = parsed.data.VITE_SUPABASE_ANON_KEY ?? null

  return {
    appName: parsed.data.VITE_APP_NAME,
    supabaseUrl,
    supabaseAnonKey,
    isSupabaseConfigured: Boolean(supabaseUrl && supabaseAnonKey),
    ...googleEnv,
    defaultMapCenter: {
      lat: parsed.data.VITE_DEFAULT_MAP_LAT,
      lng: parsed.data.VITE_DEFAULT_MAP_LNG,
    },
    defaultMapZoom: parsed.data.VITE_DEFAULT_MAP_ZOOM,
    missingKeys,
    validationErrors: [],
  }
}

export const env: AppEnv = loadAppEnv()
