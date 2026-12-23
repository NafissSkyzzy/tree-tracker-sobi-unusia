import { Badge, Drawer } from '@/components/ui'
import { TREE_STATUS_META } from '@/features/admin/constants/statusMeta'
import type { ParticipantSummary } from '@/features/admin/utils/participants'

export interface ParticipantDetailDrawerProps {
  participant: ParticipantSummary | null
  onClose: () => void
}

export function ParticipantDetailDrawer({
  participant,
  onClose,
}: ParticipantDetailDrawerProps) {
  return (
    <Drawer
      open={participant !== null}
      title="Detail Peserta"
      side="right"
      className="max-w-lg"
      onClose={onClose}
    >
      {participant ? (
        <div className="space-y-6 p-5">
          <section aria-label="Identitas peserta" className="space-y-3 border-b border-border pb-4">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs font-semibold text-ink-muted">Nama Peserta</dt>
                <dd className="mt-0.5 break-words text-base font-semibold text-ink">
                  {participant.fullName}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-ink-muted">NIM</dt>
                <dd className="mt-0.5 break-words font-mono text-xs text-ink">
                  {participant.nim}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-ink-muted">Program Studi</dt>
                <dd className="mt-0.5 break-words text-ink">{participant.studyProgram}</dd>
              </div>
            </dl>

            {participant.nameVariants.length > 1 || participant.studyProgramVariants.length > 1 ? (
              <p className="rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs leading-5 text-status-warning">
                Terdapat perbedaan penulisan nama atau program studi pada riwayat NIM ini. Nilai di
                atas diambil dari kiriman terbaru.
              </p>
            ) : null}
          </section>

          <section aria-label="Ringkasan status pohon">
            <dl
              className={`grid divide-border rounded-[var(--radius-surface)] border border-border bg-canvas ${
                participant.pendingTrees > 0
                  ? 'grid-cols-2 sm:grid-cols-4 sm:divide-x'
                  : 'grid-cols-3 divide-x'
              }`}
            >
              <div className="px-3 py-3 text-center">
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Total Pohon</dt>
                <dd className="mt-1 text-lg font-bold text-ink tabular-nums">
                  {participant.totalTrees}
                </dd>
              </div>
              <div
                className={`px-3 py-3 text-center ${
                  participant.pendingTrees > 0 ? 'border-l border-border sm:border-l-0' : ''
                }`}
              >
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Terverifikasi</dt>
                <dd className="mt-1 text-lg font-bold text-forest tabular-nums">
                  {participant.verifiedTrees}
                </dd>
              </div>
              <div
                className={`px-3 py-3 text-center ${
                  participant.pendingTrees > 0 ? 'border-t border-border sm:border-t-0' : ''
                }`}
              >
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Ditolak</dt>
                <dd className="mt-1 text-lg font-bold text-status-error tabular-nums">
                  {participant.rejectedTrees}
                </dd>
              </div>
              {participant.pendingTrees > 0 ? (
                <div className="border-l border-t border-border px-3 py-3 text-center sm:border-l-0 sm:border-t-0">
                  <dt className="text-[0.6875rem] font-semibold text-ink-muted">Menunggu</dt>
                  <dd className="mt-1 text-lg font-bold text-status-warning tabular-nums">
                    {participant.pendingTrees}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section aria-labelledby="participant-history-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="participant-history-heading" className="text-sm font-semibold text-ink">
                Riwayat dokumentasi
              </h3>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {participant.trees.length} data
              </span>
            </div>

            <ul className="divide-y divide-border rounded-[var(--radius-surface)] border border-border bg-surface">
              {participant.trees.map((tree) => {
                const statusMeta = TREE_STATUS_META[tree.status]
                return (
                  <li key={tree.id} className="space-y-2 px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="break-all font-mono text-xs font-medium text-ink">
                        {tree.trackingCode}
                      </span>
                      <Badge tone={statusMeta.tone} shape={statusMeta.shape}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                      <span>{tree.speciesCommonName}</span>
                      <span className="tabular-nums">{tree.plantedAt}</span>
                    </div>
                  </li>
                )
              })}
            </ul>

            <p className="text-xs leading-5 text-ink-muted">
              Pemeriksaan foto dan perubahan status dilakukan di menu Dokumentasi Pohon.
            </p>
          </section>
        </div>
      ) : null}
    </Drawer>
  )
}
