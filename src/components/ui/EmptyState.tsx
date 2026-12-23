import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface EmptyStateProps {
  title: string
  description: string
  action?: ReactNode | undefined
  className?: string | undefined
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <section
      className={cn(
        'rounded-[var(--radius-surface)] border border-dashed border-border-strong bg-surface p-6 text-center sm:p-8',
        className,
      )}
    >
      <h2 className="text-[0.9375rem] font-semibold text-ink">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-ink-muted">{description}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </section>
  )
}
