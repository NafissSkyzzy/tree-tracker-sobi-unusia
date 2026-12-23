import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface ErrorStateProps {
  title: string
  message: string
  action?: ReactNode | undefined
  className?: string | undefined
}

export function ErrorState({ title, message, action, className }: ErrorStateProps) {
  return (
    <section
      role="alert"
      className={cn(
        'rounded-[var(--radius-surface)] border border-status-error-border bg-status-error-bg p-5 sm:p-6',
        className,
      )}
    >
      <h2 className="text-[0.9375rem] font-semibold text-status-error">{title}</h2>
      <p className="mt-1.5 text-sm leading-6 text-ink">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  )
}
