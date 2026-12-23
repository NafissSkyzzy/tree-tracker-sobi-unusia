import { cn } from '@/lib/cn'
import type { AdminLoadStatus } from '../constants/statusMeta'

export type AdminKpiTone = 'default' | 'forest' | 'error' | 'warning'

export interface AdminKpiItem {
  label: string
  value: number | string | null
  caption?: string | undefined
  tone?: AdminKpiTone | undefined
}

export interface AdminKpiGridProps {
  ariaLabel: string
  items: readonly AdminKpiItem[]
  status: AdminLoadStatus
  className?: string | undefined
}

const VALUE_TONE_CLASSES: Record<AdminKpiTone, string> = {
  default: 'text-ink',
  forest: 'text-forest',
  error: 'text-status-error',
  warning: 'text-status-warning',
}

const DOT_TONE_CLASSES: Record<AdminKpiTone, string> = {
  default: 'bg-border-strong',
  forest: 'bg-lime-bright ring-1 ring-forest',
  error: 'bg-status-error',
  warning: 'bg-status-warning',
}

export function AdminKpiGrid({
  ariaLabel,
  items,
  status,
  className,
}: AdminKpiGridProps) {
  const colClass = items.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-4'

  return (
    <section aria-label={ariaLabel} aria-busy={status === 'loading'} className={className}>
      <dl className={cn('grid grid-cols-2 gap-3', colClass)}>
        {items.map((item) => {
          const tone = item.tone ?? 'default'
          const displayValue =
            status === 'loading'
              ? 'Memuat'
              : status === 'error'
                ? 'Tidak tersedia'
                : (item.value ?? '-')

          return (
            <div
              key={item.label}
              className="rounded-[var(--radius-surface)] border border-border bg-surface px-4 py-3.5 sm:px-5 sm:py-4"
            >
              <dt className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-muted">
                <span className="truncate">{item.label}</span>
                {tone !== 'default' ? (
                  <span
                    aria-hidden="true"
                    className={cn('h-2 w-2 shrink-0 rounded-full', DOT_TONE_CLASSES[tone])}
                  />
                ) : null}
              </dt>
              <dd
                className={cn(
                  'mt-1.5 font-sans text-2xl font-bold leading-tight tracking-tight tabular-nums',
                  status === 'synced' ? VALUE_TONE_CLASSES[tone] : 'text-ink-muted text-base font-semibold',
                )}
              >
                {displayValue}
              </dd>
              {item.caption ? (
                <p className="mt-1 text-[0.6875rem] leading-4 text-ink-muted">{item.caption}</p>
              ) : null}
            </div>
          )
        })}
      </dl>
    </section>
  )
}
