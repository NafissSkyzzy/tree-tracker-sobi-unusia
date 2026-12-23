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
      className="max-w-md"
      onClose={onClose}
    >
      {participant ? (
        <div className="space-y-5 p-5">
          <section aria-label="Identitas peserta" className="space-y-3 border-b border-border pb-4">
            <div className="space-y-1">
              <h3 className="break-words text-lg font-bold leading-snug text-ink">
                {participant.fullName}
              </h3>
              <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <div className="inline-flex items-center gap-1.5">
                  <dt className="font-semibold text-ink-muted">NIM</dt>
                  <dd className="font-mono text-ink">{participant.nim}</dd>
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">Program Studi</dt>
                  <dd className="text-ink-secondary">{participant.studyProgram}</dd>
                </div>
              </dl>
            </div>

            {participant.nameVariants.length > 1 || participant.studyProgramVariants.length > 1 ? (
              <p className="rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3 py-2 text-xs leading-5 text-status-warning">
                Variasi penulisan nama atau program studi ditemukan. Menampilkan data kiriman
                terbaru.
              </p>
            ) : null}
          </section>

          <section aria-label="Ringkasan status pohon">
            <dl
              className={`grid gap-2.5 ${
                participant.pendingTrees > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
              }`}
            >
              <div className="rounded-[var(--radius-control)] border border-border bg-canvas px-3 py-2.5">
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Total</dt>
                <dd className="mt-0.5 text-lg font-bold text-ink tabular-nums">
                  {participant.totalTrees}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] border border-border bg-forest-tint/60 px-3 py-2.5">
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Terverifikasi</dt>
                <dd className="mt-0.5 text-lg font-bold text-forest tabular-nums">
                  {participant.verifiedTrees}
                </dd>
              </div>
              <div className="rounded-[var(--radius-control)] border border-border bg-canvas px-3 py-2.5">
                <dt className="text-[0.6875rem] font-semibold text-ink-muted">Ditolak</dt>
                <dd className="mt-0.5 text-lg font-bold text-status-error tabular-nums">
                  {participant.rejectedTrees}
                </dd>
              </div>
              {participant.pendingTrees > 0 ? (
                <div className="rounded-[var(--radius-control)] border border-status-warning-border bg-status-warning-bg px-3 py-2.5">
                  <dt className="text-[0.6875rem] font-semibold text-ink-muted">Menunggu</dt>
                  <dd className="mt-0.5 text-lg font-bold text-status-warning tabular-nums">
                    {participant.pendingTrees}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section aria-labelledby="participant-history-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 id="participant-history-heading" className="text-sm font-semibold text-ink">
                Riwayat Dokumentasi
              </h3>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {participant.trees.length}
              </span>
            </div>

            <ul className="divide-y divide-border rounded-[var(--radius-surface)] border border-border bg-surface">
              {participant.trees.map((tree) => {
                const statusMeta = TREE_STATUS_META[tree.status]
                return (
                  <li key={tree.id} className="space-y-1.5 px-3.5 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="break-all font-mono text-xs font-medium text-ink">
                        {tree.trackingCode}
                      </span>
                      <Badge tone={statusMeta.tone} shape={statusMeta.shape}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                      <span className="font-semibold">{tree.speciesCommonName}</span>
                      <span className="tabular-nums text-ink-muted">{tree.plantedAt}</span>
                    </div>
                  </li>
                )
              })}
            </ul>

            <p className="text-[0.6875rem] text-ink-muted">
              Perubahan status dilakukan di menu Dokumentasi Pohon.
            </p>
          </section>
        </div>
      ) : null}
    </Drawer>
  )
}
