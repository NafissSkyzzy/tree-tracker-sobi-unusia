import { env } from '@/config/env'
import { supabase } from '@/lib/supabase'

export interface SupabaseConnectionResult {
  status: 'connected' | 'failed'
  message: string
  checkedAt: string
}

const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01'])

function sanitizeErrorMessage(raw: string): string {
  // Strip URLs or key-like tokens before surfacing errors in the UI.
  return raw
    .replace(/https?:\/\/[^\s)]+/gi, '[url]')
    .replace(/sb_(publishable|secret)_[A-Za-z0-9_-]+/g, '[key]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
}

export async function checkSupabaseConnection(): Promise<SupabaseConnectionResult> {
  const checkedAt = new Date().toISOString()

  if (!supabase) {
    const reason =
      env.validationErrors.length > 0
        ? env.validationErrors.join(' ')
        : env.missingKeys.length > 0
          ? `Variabel environment belum lengkap: ${env.missingKeys.join(', ')}.`
          : 'Client Supabase belum dikonfigurasi.'

    return {
      status: 'failed',
      message: sanitizeErrorMessage(reason),
      checkedAt,
    }
  }

  try {
    // Read-only Storage API probe verifies project routing and API key acceptance without touching tables.
    const storageResult = await supabase.storage.listBuckets()
    if (storageResult.error) {
      return {
        status: 'failed',
        message: sanitizeErrorMessage(
          storageResult.error.message || 'Storage API menolak permintaan koneksi.',
        ),
        checkedAt,
      }
    }

    // Read-only GET verifies PostgREST routing; avoid HEAD because PostgREST suppresses error bodies.
    const tableResult = await supabase.from('trees').select('id').limit(1)
    if (tableResult.error) {
      const code = tableResult.error.code ?? ''
      if (MISSING_TABLE_CODES.has(code)) {
        return {
          status: 'connected',
          message: `API Supabase dapat dijangkau. Tabel public.trees belum tersedia (${code}).`,
          checkedAt,
        }
      }

      return {
        status: 'failed',
        message: sanitizeErrorMessage(
          `${code ? `${code}: ` : ''}${tableResult.error.message || 'Permintaan API database gagal.'}`,
        ),
        checkedAt,
      }
    }

    return {
      status: 'connected',
      message: 'API Supabase dapat dijangkau dan tabel public.trees merespons pemeriksaan baca saja.',
      checkedAt,
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Terjadi gangguan jaringan saat menghubungi Supabase.'
    return {
      status: 'failed',
      message: sanitizeErrorMessage(message),
      checkedAt,
    }
  }
}
