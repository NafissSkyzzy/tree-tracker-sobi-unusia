import type { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean | undefined
}

export function Input({ hasError = false, className, ...props }: InputProps) {
  return (
    <input
      aria-invalid={hasError || props['aria-invalid']}
      className={cn(
        'min-h-[44px] w-full rounded-[var(--radius-control)] border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150',
        'disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border',
        hasError
          ? 'border-status-error bg-status-error-bg/30 focus-visible:outline-status-error'
          : 'border-border-strong hover:border-ink focus-visible:border-forest',
        className,
      )}
      {...props}
    />
  )
}
