import type { TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean | undefined
}

export function Textarea({ hasError = false, className, rows = 3, ...props }: TextareaProps) {
  return (
    <textarea
      rows={rows}
      aria-invalid={hasError || props['aria-invalid']}
      className={cn(
        'w-full resize-y rounded-[var(--radius-control)] border bg-surface px-3 py-2.5 text-sm leading-6 text-ink placeholder:text-ink-muted transition-colors duration-150',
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
