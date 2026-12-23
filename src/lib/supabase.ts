import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from '@/config/env'
import type { Database } from '@/types/database'

export type TypedSupabaseClient = SupabaseClient<Database>

// Defer client construction so the app renders setup guidance when env vars are missing.
export const supabase: TypedSupabaseClient | null =
  env.isSupabaseConfigured && env.supabaseUrl && env.supabaseAnonKey
    ? createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null

export function requireSupabaseClient(): TypedSupabaseClient {
  if (!supabase) {
    throw new Error(
      'Client Supabase belum dikonfigurasi. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.',
    )
  }
  return supabase
}
