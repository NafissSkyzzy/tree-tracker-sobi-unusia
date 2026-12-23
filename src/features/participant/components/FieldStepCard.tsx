import type { ReactNode } from 'react'

export interface FieldStepCardProps {
  stepNumber: string
  title: string
  description?: string | undefined
  badge?: ReactNode | undefined
  children: ReactNode
}

export function FieldStepCard({
  stepNumber,
  title,
  description,
  badge,
  children,
}: FieldStepCardProps) {
  return (
    <section className="kv-form-card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[var(--kv-border)] pb-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="kv-step-circle mt-0.5" aria-hidden="true">
            {stepNumber}
          </span>
          <div className="min-w-0">
            <h2 className="kv-display text-[1.0625rem] font-semibold leading-snug text-[var(--kv-ink)] sm:text-[1.125rem]">
              {title}
            </h2>
            {description ? (
              <p className="mt-0.5 text-xs font-semibold leading-5 text-[var(--kv-ink-muted)]">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>

      {children}
    </section>
  )
}
