import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Loader2, MapPin, Search, SearchX, X } from 'lucide-react'
import { z } from 'zod'
import type { TrackingCodeLookupResult } from '@/types'
import {
  lookupTreeByTrackingCode,
  ParticipantApiError,
} from '../api/participantTreesApi'
import { TrackingCanopyHero } from '../components/TrackingCanopyHero'
import { TrackingCodeResultCard } from '../components/TrackingCodeResultCard'
import '../styles/canopyField.css'
import '../styles/trackingCanopy.css'

const trackingCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(
    z
      .string()
      .min(4, 'Masukkan Kode Pelacakan minimal 4 karakter.')
      .max(40, 'Kode Pelacakan maksimal 40 karakter.')
      .regex(
        /^[A-Z0-9-]+$/,
        'Kode Pelacakan hanya boleh berisi huruf, angka, atau tanda hubung.',
      ),
  )

type LookupStatus = 'idle' | 'loading' | 'found' | 'not_found' | 'error'

export function ParticipantRecordsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlCode = searchParams.get('code')?.trim().toUpperCase() ?? ''
  const [trackingCodeInput, setTrackingCodeInput] = useState(urlCode)
  const [inputError, setInputError] = useState<string | null>(null)
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle')
  const [lookupResult, setLookupResult] = useState<TrackingCodeLookupResult | null>(null)
  const [lastSearchedCode, setLastSearchedCode] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const requestIdRef = useRef(0)
  const lastHandledUrlCodeRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      requestIdRef.current += 1
    }
  }, [])

  const executeLookup = useCallback(async (normalizedCode: string) => {
    const requestId = ++requestIdRef.current
    setLastSearchedCode(normalizedCode)
    setLookupResult(null)
    setErrorMessage(null)
    setLookupStatus('loading')

    try {
      const result = await lookupTreeByTrackingCode(normalizedCode)
      if (requestIdRef.current !== requestId) return

      if (!result) {
        setLookupResult(null)
        setLookupStatus('not_found')
        return
      }

      setLookupResult(result)
      setLookupStatus('found')
    } catch (error) {
      if (requestIdRef.current !== requestId) return

      if (error instanceof ParticipantApiError && error.kind === 'validation') {
        setInputError(error.message)
        setLookupResult(null)
        setLookupStatus('idle')
        return
      }

      setLookupResult(null)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Terjadi gangguan saat memeriksa Kode Pelacakan.',
      )
      setLookupStatus('error')
    }
  }, [])

  useEffect(() => {
    if (!urlCode) {
      lastHandledUrlCodeRef.current = null
      return
    }
    if (urlCode === lastHandledUrlCodeRef.current) return

    let cancelled = false
    const timer = window.setTimeout(() => {
      if (cancelled) return
      lastHandledUrlCodeRef.current = urlCode
      setTrackingCodeInput(urlCode)

      const parsed = trackingCodeSchema.safeParse(urlCode)
      if (!parsed.success) {
        setInputError(parsed.error.issues[0]?.message ?? 'Masukkan Kode Pelacakan yang valid.')
        setLookupResult(null)
        setLookupStatus('idle')
        return
      }

      setInputError(null)
      void executeLookup(parsed.data)
    }, 0)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [urlCode, executeLookup])

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lookupStatus === 'loading') return

    const parsed = trackingCodeSchema.safeParse(trackingCodeInput)
    if (!parsed.success) {
      setInputError(parsed.error.issues[0]?.message ?? 'Masukkan Kode Pelacakan yang valid.')
      return
    }

    const normalizedCode = parsed.data
    setInputError(null)
    setTrackingCodeInput(normalizedCode)
    void executeLookup(normalizedCode)
  }

  function handleRetry() {
    if (lookupStatus === 'loading' || !lastSearchedCode) return
    setInputError(null)
    void executeLookup(lastSearchedCode)
  }

  function handleClear() {
    requestIdRef.current += 1
    lastHandledUrlCodeRef.current = null
    setTrackingCodeInput('')
    setInputError(null)
    setLastSearchedCode(null)
    setLookupResult(null)
    setErrorMessage(null)
    setLookupStatus('idle')
    if (searchParams.has('code')) {
      setSearchParams({}, { replace: true })
    }
  }

  const isSearching = lookupStatus === 'loading'

  return (
    <div className="kv-field mx-auto w-full max-w-2xl space-y-5">
      <div className="flex justify-start">
        <Link
          to="/"
          aria-label="Kembali ke beranda"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D5E7C8] bg-[#FFFDEB] px-4 py-2 text-xs font-bold text-[#123D1B] shadow-[0_2px_0_#B8D5A5] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_4px_0_#B8D5A5] active:translate-y-0 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#164F20]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
          <span>Beranda</span>
        </Link>
      </div>

    <TrackingCanopyHero />

      <section aria-labelledby="tracking-search-heading" className="kv-leaf-tile p-5 sm:p-6">
        <form onSubmit={handleSearch} noValidate className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              id="tracking-search-heading"
              htmlFor="tracking-code"
              className="kv-display text-[1.0625rem] font-semibold text-[var(--kv-ink)] sm:text-[1.125rem]"
            >
              Masukkan Kode Pelacakan
            </label>
            <span className="kv-sticker-tab inline-flex px-2.5 py-0.5 text-[0.6875rem] font-black">
              TT-XXXX-XXXX-XXXX
            </span>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--kv-forest)]"
                strokeWidth={2.25}
              />
              <input
                id="tracking-code"
                value={trackingCodeInput}
                disabled={isSearching}
                onChange={(event) => {
                  setTrackingCodeInput(event.target.value)
                  if (inputError) setInputError(null)
                }}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="Masukkan kode pelacakan"
                aria-invalid={Boolean(inputError)}
                aria-describedby={inputError ? 'tracking-code-error' : 'tracking-code-hint'}
                className={`kv-tracking-input py-3 pl-11 pr-4 ${inputError ? 'kv-tracking-input-error' : ''}`}
              />
            </div>

            {inputError ? (
              <p
                id="tracking-code-error"
                role="alert"
                className="text-xs font-bold leading-5 text-[var(--kv-error)]"
              >
                {inputError}
              </p>
            ) : (
              <p
                id="tracking-code-hint"
                className="text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]"
              >
                Format kode:{' '}
                <code className="kv-mono rounded bg-[var(--kv-forest-tint)] px-1.5 py-0.5 font-medium text-[var(--kv-forest)]">
                  TT-XXXX-XXXX-XXXX
                </code>
                . Spasi di awal atau akhir akan dibersihkan otomatis.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isSearching}
              className="kv-btn-primary kv-tracking-btn w-full sm:flex-1"
            >
              {isSearching ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" strokeWidth={2.5} />
              ) : (
                <Search className="h-5 w-5" aria-hidden="true" strokeWidth={2.5} />
              )}
              <span>{isSearching ? 'Mencari...' : 'Cari Dokumentasi'}</span>
            </button>
            {trackingCodeInput || lastSearchedCode || lookupStatus !== 'idle' ? (
              <button
                type="button"
                onClick={handleClear}
                className="kv-btn-secondary kv-tracking-btn w-full sm:w-auto sm:min-w-[136px]"
              >
                <X className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
                <span>{isSearching ? 'Batalkan' : 'Bersihkan'}</span>
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <div className="flex justify-center">
        <Link to="/participant/map" className="kv-map-shortcut">
          <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={2.25} />
          <span>Lihat Peta Penanaman</span>
        </Link>
      </div>

      <section
        aria-labelledby="lookup-result-heading"
        aria-busy={isSearching}
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <h2
            id="lookup-result-heading"
            className="kv-display text-[1.0625rem] font-semibold text-[var(--kv-ink)]"
          >
            Hasil pencarian
          </h2>
          {lookupStatus === 'found' ? (
            <span className="kv-badge kv-badge-forest">Ditemukan</span>
          ) : lookupStatus === 'not_found' ? (
            <span className="kv-badge kv-badge-warning">Tidak ditemukan</span>
          ) : lookupStatus === 'error' ? (
            <span className="kv-badge kv-badge-error">Gagal</span>
          ) : null}
        </div>

        {lookupStatus === 'idle' ? (
          <div className="kv-form-card flex flex-col items-center px-5 py-8 text-center">
            <span
              aria-hidden="true"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--kv-botanical-stroke)] bg-[var(--kv-lime-tint)] text-[var(--kv-forest)]"
            >
              <Search className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <h3 className="kv-display mt-3 text-base font-semibold text-[var(--kv-ink)]">
              Belum melakukan pencarian
            </h3>
            <p className="mt-1.5 max-w-md text-sm font-semibold leading-6 text-[var(--kv-ink-secondary)]">
              Masukkan Kode Pelacakan dengan format{' '}
              <code className="kv-mono rounded bg-[var(--kv-forest-tint)] px-1.5 py-0.5 text-xs font-medium text-[var(--kv-forest)]">
                TT-XXXX-XXXX-XXXX
              </code>{' '}
              untuk melihat status dokumentasi pohon Anda.
            </p>
          </div>
        ) : lookupStatus === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            className="kv-form-card flex flex-col items-center px-5 py-8 text-center"
          >
            <Loader2
              className="h-8 w-8 animate-spin text-[var(--kv-forest)]"
              aria-hidden="true"
              strokeWidth={2.5}
            />
            <h3 className="kv-display mt-3 text-base font-semibold text-[var(--kv-ink)]">
              Mencari dokumentasi...
            </h3>
            <p className="kv-mono mt-1.5 break-all rounded-lg bg-[var(--kv-forest-tint)] px-2.5 py-1 text-xs font-medium text-[var(--kv-forest)]">
              {lastSearchedCode}
            </p>
          </div>
        ) : lookupStatus === 'found' && lookupResult ? (
          <div className="space-y-3">
            <TrackingCodeResultCard record={lookupResult} />
            <p className="px-1 text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
              Demi privasi, nama peserta, NIM, program studi, catatan, foto, dan identitas admin
              tidak ditampilkan pada hasil pencarian ini.
            </p>
          </div>
        ) : lookupStatus === 'not_found' ? (
          <div
            role="status"
            aria-live="polite"
            className="kv-card-warning flex flex-col items-center px-5 py-7 text-center"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] text-[var(--kv-warning)]"
            >
              <SearchX className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <h3 className="kv-display mt-3 text-base font-semibold text-[var(--kv-ink)]">
              Kode pelacakan tidak ditemukan
            </h3>
            <p className="kv-mono mt-2 break-all rounded-lg border border-[var(--kv-warning-border)] bg-[var(--kv-warning-bg)] px-3 py-1 text-sm font-medium text-[var(--kv-warning)]">
              {lastSearchedCode}
            </p>
            <p className="mt-2.5 max-w-md text-sm font-semibold leading-6 text-[var(--kv-ink-secondary)]">
              Pastikan penulisan sesuai format{' '}
              <code className="kv-mono rounded bg-[var(--kv-forest-tint)] px-1.5 py-0.5 text-xs font-medium text-[var(--kv-forest)]">
                TT-XXXX-XXXX-XXXX
              </code>{' '}
              (periksa kembali huruf dan angka).
            </p>
          </div>
        ) : (
          <div
            role="alert"
            className="kv-card-error flex flex-col items-center px-5 py-7 text-center"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--kv-error)] bg-white text-[var(--kv-error)]"
            >
              <AlertTriangle className="h-5 w-5" strokeWidth={2.25} />
            </span>
            <h3 className="kv-display mt-3 text-base font-semibold text-[var(--kv-error)]">
              Gagal memeriksa kode pelacakan
            </h3>
            <p className="mt-1.5 max-w-md text-sm font-semibold leading-6 text-[var(--kv-error)]">
              {errorMessage ??
                'Terjadi gangguan jaringan atau server saat memeriksa Kode Pelacakan.'}
            </p>
            <div className="mt-4">
              <button
                type="button"
                onClick={handleRetry}
                className="kv-btn-secondary"
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
