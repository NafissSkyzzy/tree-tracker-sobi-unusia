import { cn } from '@/lib/cn'

export interface LoadingStateProps {
  label: string
  className?: string | undefined
}

export function LoadingState({ label, className }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'rounded-[var(--radius-surface)] border border-border bg-surface p-5 text-sm text-ink-secondary sm:p-6',
        className,
      )}
    >
      {label}
    </div>
  )
}
