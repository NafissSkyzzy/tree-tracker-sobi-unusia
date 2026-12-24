import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RefreshCw, X, ZoomIn } from 'lucide-react'
import { Badge, Button, Drawer, FormField, Textarea } from '@/components/ui'
import {
  adminSetTreeStatus,
  getAdminTreePhotoUrl,
  type AdminDisplayNameMap,
  type AdminReviewStatus,
  type AdminSetTreeStatusResult,
} from '@/features/admin/api/treesAdminApi'
import { TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import type { TreeRecord } from '@/types'
import { formatDecimalDegrees } from '@/utils/coordinates'
import { formatDateTimeId } from '@/utils/date'

const MAX_REVIEW_NOTE_LENGTH = 1000

interface PhotoLightboxProps {
  signedUrl: string | null
  photoState: 'loading' | 'ready' | 'error'
  speciesName: string
  onClose: () => void
  onReload: () => void
  onImageError: () => void
}

function PhotoLightbox({
  signedUrl,
  photoState,
  speciesName,
  onClose,
  onReload,
  onImageError,
}: PhotoLightboxProps) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const reloadButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeButtonRef.current?.focus()

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }

      if (event.key !== 'Tab') return
      const focusables = [closeButtonRef.current, reloadButtonRef.current].filter(
        (el): el is HTMLButtonElement => el !== null,
      )
      if (focusables.length === 0) return

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) return

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    // Capture phase prevents Escape from also closing the parent Drawer.
    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [onClose])

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black/85 p-4 sm:p-6"
      onClick={onClose}
    >
      <div className="mb-3 flex w-full max-w-5xl items-center justify-between gap-3">
        <h2 id={titleId} className="truncate text-sm font-semibold text-white">
          Foto Dokumentasi
        </h2>
        <button
          ref={closeButtonRef}
          type="button"
          aria-label="Tutup pratinjau foto"
          onClick={(event) => {
            event.stopPropagation()
            onClose()
          }}
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-white/30 bg-white/10 text-white transition-colors duration-150 hover:bg-white/20 focus-visible:outline-white"
        >
          <X className="h-5 w-5" aria-hidden="true" strokeWidth={2} />
        </button>
      </div>

      <div
        className="flex max-h-[82dvh] w-full max-w-5xl flex-1 items-center justify-center"
        onClick={onClose}
      >
        {photoState === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            onClick={(event) => event.stopPropagation()}
            className="rounded-[var(--radius-surface)] border border-white/20 bg-black/60 px-6 py-4 text-sm font-medium text-white"
          >
            Memuat foto...
          </div>
        ) : photoState === 'error' || !signedUrl ? (
          <div
            role="alert"
            onClick={(event) => event.stopPropagation()}
            className="flex max-w-sm flex-col items-center gap-3 rounded-[var(--radius-surface)] border border-white/20 bg-surface px-6 py-5 text-center"
          >
            <p className="text-sm font-medium text-ink">
              Foto gagal dimuat atau tautan sudah kedaluwarsa.
            </p>
            <button
              ref={reloadButtonRef}
              type="button"
              onClick={onReload}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:border-forest hover:bg-forest-tint"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Muat Ulang Foto</span>
            </button>
          </div>
        ) : (
          <img
            src={signedUrl}
            alt={`Foto dokumentasi pohon ${speciesName}`}
            onError={onImageError}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[82dvh] max-w-full rounded-[var(--radius-surface)] object-contain"
          />
        )}
      </div>
    </div>,
    document.body,
  )
}

interface TreePhotoPreviewProps {
  photoStoragePath: string
  speciesName: string
}

function TreePhotoPreview({ photoStoragePath, speciesName }: TreePhotoPreviewProps) {
  const [photoState, setPhotoState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let active = true

    getAdminTreePhotoUrl(photoStoragePath)
      .then((url) => {
        if (!active) return
        setSignedUrl(url)
        setPhotoState('ready')
      })
      .catch(() => {
        if (!active) return
        setSignedUrl(null)
        setPhotoState('error')
      })

    return () => {
      active = false
    }
  }, [photoStoragePath, attempt])

  const handleReload = useCallback(() => {
    setSignedUrl(null)
    setPhotoState('loading')
    setAttempt((prev) => prev + 1)
  }, [])

  const handleImageError = useCallback(() => {
    setSignedUrl(null)
    setPhotoState('error')
  }, [])

  const handleCloseLightbox = useCallback(() => {
    setLightboxOpen(false)
    triggerRef.current?.focus()
  }, [])

  if (photoState === 'loading' && !lightboxOpen) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex aspect-video w-full items-center justify-center rounded-[var(--radius-surface)] border border-border bg-surface-muted px-4 text-center text-xs text-ink-secondary"
      >
        Memuat foto...
      </div>
    )
  }

  if ((photoState === 'error' || !signedUrl) && !lightboxOpen) {
    return (
      <div
        role="alert"
        className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-[var(--radius-surface)] border border-status-error-border bg-status-error-bg px-4 text-center"
      >
        <p className="text-xs font-medium text-status-error">
          Foto gagal dimuat atau tautan sudah kedaluwarsa.
        </p>
        <Button variant="secondary" onClick={handleReload}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" strokeWidth={1.75} />
          <span>Muat Ulang Foto</span>
        </Button>
      </div>
    )
  }

  return (
    <>
      {signedUrl ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Perbesar foto dokumentasi ${speciesName}`}
          className="group relative block w-full cursor-zoom-in overflow-hidden rounded-[var(--radius-surface)] border border-border bg-surface-muted text-left transition-colors duration-150 hover:border-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest"
        >
          <img
            src={signedUrl}
            alt={`Foto dokumentasi pohon ${speciesName}`}
            width={640}
            height={360}
            onError={handleImageError}
            className="aspect-video w-full object-cover transition-opacity duration-150 group-hover:opacity-90"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-ink/80 px-2.5 py-1 text-[0.6875rem] font-medium text-white transition-colors duration-150 group-hover:bg-forest"
          >
            <ZoomIn className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Perbesar</span>
          </span>
        </button>
      ) : (
        <div
          role="status"
          aria-live="polite"
          className="flex aspect-video w-full items-center justify-center rounded-[var(--radius-surface)] border border-border bg-surface-muted px-4 text-center text-xs text-ink-secondary"
        >
          {photoState === 'loading' ? 'Memuat foto...' : 'Foto gagal dimuat.'}
        </div>
      )}

      {lightboxOpen ? (
        <PhotoLightbox
          signedUrl={signedUrl}
          photoState={photoState}
          speciesName={speciesName}
          onClose={handleCloseLightbox}
          onReload={handleReload}
          onImageError={handleImageError}
        />
      ) : null}
    </>
  )
}

export interface TreeReviewDetailDrawerProps {
  record: TreeRecord | null
  reviewerNames?: AdminDisplayNameMap | undefined
  onClose: () => void
  onStatusUpdated: (updated: AdminSetTreeStatusResult) => void
}

function DrawerContent({
  record,
  reviewerNames,
  onStatusUpdated,
}: {
  record: TreeRecord
  reviewerNames?: AdminDisplayNameMap | undefined
  onStatusUpdated: (updated: AdminSetTreeStatusResult) => void
}) {
  const [pendingAction, setPendingAction] = useState<AdminReviewStatus | null>(null)
  const [reviewNote, setReviewNote] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const statusMeta = TREE_STATUS_META[record.status]

  function openAction(nextStatus: AdminReviewStatus) {
    setActionError(null)
    setReviewNote(nextStatus === 'rejected' ? record.reviewNote ?? '' : '')
    setPendingAction(nextStatus)
  }

  function cancelAction() {
    setActionError(null)
    setReviewNote('')
    setPendingAction(null)
  }

  async function confirmStatusChange() {
    if (!pendingAction) return

    const trimmedNote = reviewNote.trim()
    if (pendingAction === 'rejected' && trimmedNote.length === 0) {
      setActionError('Masukkan alasan penolakan sebelum mengonfirmasi.')
      return
    }
    if (trimmedNote.length > MAX_REVIEW_NOTE_LENGTH) {
      setActionError(`Alasan maksimal ${MAX_REVIEW_NOTE_LENGTH} karakter.`)
      return
    }

    setActionError(null)
    setIsSubmitting(true)

    try {
      const updated = await adminSetTreeStatus(
        record.id,
        pendingAction,
        trimmedNote.length > 0 ? trimmedNote : null,
      )
      setPendingAction(null)
      setReviewNote('')
      onStatusUpdated(updated)
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Gagal memperbarui status dokumentasi.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold text-ink-muted">Kode Pelacakan</p>
          <p className="break-all font-mono text-base font-medium text-ink">
            {record.trackingCode}
          </p>
        </div>
        <Badge tone={statusMeta.tone} shape={statusMeta.shape}>
          {statusMeta.label}
        </Badge>
      </div>

      <section aria-label="Foto Dokumentasi" className="space-y-2">
        <h3 className="text-xs font-semibold text-ink-secondary">Foto Dokumentasi</h3>
        <TreePhotoPreview
          key={record.photoStoragePath}
          photoStoragePath={record.photoStoragePath}
          speciesName={record.speciesCommonName}
        />
      </section>

      <section aria-label="Informasi dokumentasi" className="border-t border-border pt-4">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Nama Peserta</dt>
            <dd className="mt-0.5 break-words font-semibold text-ink">{record.fullName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">NIM</dt>
            <dd className="mt-0.5 break-words font-mono text-xs text-ink">{record.nim}</dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-ink-muted">Program Studi</dt>
            <dd className="mt-0.5 break-words text-ink">{record.studyProgram}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Jenis Pohon</dt>
            <dd className="mt-0.5 font-semibold text-ink">{record.speciesCommonName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Tanggal Penanaman</dt>
            <dd className="mt-0.5 text-ink tabular-nums">{record.plantedAt}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Koordinat GPS</dt>
            <dd className="mt-0.5 break-words font-mono text-xs text-ink">
              {formatDecimalDegrees(record.coordinates.latitude, record.coordinates.longitude)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-ink-muted">Akurasi GPS</dt>
            <dd className="mt-0.5 font-mono text-xs text-ink">
              +/- {record.coordinates.accuracyMeters} m
            </dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-ink-muted">Waktu Pengambilan GPS</dt>
            <dd className="mt-0.5 font-mono text-xs text-ink">
              {formatDateTimeId(record.gpsCapturedAt, 'medium')}
            </dd>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-xs font-semibold text-ink-muted">Catatan Tambahan</dt>
            <dd className="mt-0.5 break-words text-ink-secondary">
              {record.notes?.trim() ? record.notes : 'Tidak ada catatan tambahan.'}
            </dd>
          </div>
        </dl>
      </section>

      {record.reviewedBy || record.reviewedAt || record.reviewNote || record.status === 'rejected' ? (
        <section
          aria-label="Riwayat pemeriksaan"
          className="space-y-2 border-t border-border pt-4 text-sm"
        >
          <h3 className="text-xs font-semibold text-ink-secondary">
            {record.status === 'rejected' ? 'Alasan Penolakan' : 'Pemeriksaan terakhir'}
          </h3>
          {record.reviewedBy ? (
            <p className="text-xs text-ink-muted">
              Pemeriksa:{' '}
              <span className="font-semibold text-ink">
                {reviewerNames?.[record.reviewedBy] ?? 'Admin'}
              </span>
            </p>
          ) : null}
          {record.reviewedAt ? (
            <p className="font-mono text-xs text-ink-muted">
              Diperiksa: {formatDateTimeId(record.reviewedAt, 'medium')}
            </p>
          ) : null}
          {record.reviewNote?.trim() ? (
            <p className="rounded-[var(--radius-control)] border border-border bg-canvas p-3 text-xs leading-5 text-ink">
              {record.reviewNote}
            </p>
          ) : record.status === 'rejected' ? (
            <p className="rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg p-3 text-xs leading-5 text-status-warning">
              Tidak ada alasan penolakan tercatat.
            </p>
          ) : null}
        </section>
      ) : null}

      <section aria-label="Tindakan admin" className="space-y-3 border-t border-border pt-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-ink">Ubah status dokumentasi</h3>
          <p className="text-xs leading-5 text-ink-muted">
            Perubahan status dan waktu pemeriksaan tercatat otomatis. Data Ditolak tidak tampil di
            peta publik.
          </p>
        </div>

        {pendingAction ? (
          <div className="space-y-3 rounded-[var(--radius-surface)] border border-border-strong bg-canvas p-4">
            <p className="text-sm font-semibold text-ink">
              {pendingAction === 'rejected'
                ? `Konfirmasi: ubah ${record.trackingCode} menjadi Ditolak?`
                : `Konfirmasi: ubah ${record.trackingCode} menjadi Terverifikasi?`}
            </p>
            <p className="text-xs leading-5 text-ink-secondary">
              {pendingAction === 'rejected'
                ? 'Dokumentasi akan disembunyikan dari peta publik.'
                : 'Dokumentasi akan kembali tampil pada peta publik.'}
            </p>

            <FormField
              id="review-note-input"
              label={pendingAction === 'rejected' ? 'Alasan penolakan' : 'Catatan pemeriksaan'}
              optional={pendingAction === 'verified'}
              error={actionError ?? undefined}
            >
              <Textarea
                id="review-note-input"
                rows={3}
                value={reviewNote}
                disabled={isSubmitting}
                hasError={Boolean(actionError)}
                onChange={(event) => {
                  setReviewNote(event.target.value)
                  if (actionError) setActionError(null)
                }}
                placeholder={
                  pendingAction === 'rejected'
                    ? 'Jelaskan alasan penolakan (contoh: foto buram atau tidak sesuai lokasi).'
                    : 'Tambahkan catatan pemeriksaan jika diperlukan...'
                }
                aria-describedby={actionError ? 'review-note-input-error' : undefined}
              />
            </FormField>

            <div className="flex flex-wrap gap-2.5">
              <Button
                variant={pendingAction === 'rejected' ? 'danger' : 'primary'}
                isLoading={isSubmitting}
                onClick={() => void confirmStatusChange()}
              >
                {isSubmitting
                  ? 'Menyimpan...'
                  : pendingAction === 'rejected'
                    ? 'Ya, Tolak Data'
                    : 'Ya, Verifikasi Data'}
              </Button>
              <Button variant="secondary" disabled={isSubmitting} onClick={cancelAction}>
                Batal
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {record.status !== 'rejected' ? (
              <Button variant="danger" onClick={() => openAction('rejected')}>
                Tolak dokumentasi
              </Button>
            ) : null}
            {record.status !== 'verified' ? (
              <Button variant="primary" onClick={() => openAction('verified')}>
                Ubah ke Terverifikasi
              </Button>
            ) : null}
          </div>
        )}
      </section>
    </div>
  )
}

export function TreeReviewDetailDrawer({
  record,
  reviewerNames,
  onClose,
  onStatusUpdated,
}: TreeReviewDetailDrawerProps) {
  return (
    <Drawer
      open={record !== null}
      title="Detail Dokumentasi"
      side="right"
      className="max-w-lg"
      onClose={onClose}
    >
      {record ? (
        <DrawerContent
          key={record.id}
          record={record}
          reviewerNames={reviewerNames}
          onStatusUpdated={onStatusUpdated}
        />
      ) : null}
    </Drawer>
  )
}
