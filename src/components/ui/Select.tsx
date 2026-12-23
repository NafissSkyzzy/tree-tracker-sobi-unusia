import type { SelectHTMLAttributes, ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean | undefined
  children: ReactNode
}

export function Select({ hasError = false, className, children, ...props }: SelectProps) {
  return (
    <div className="relative w-full">
      <select
        aria-invalid={hasError || props['aria-invalid']}
        className={cn(
          'min-h-[44px] w-full appearance-none rounded-[var(--radius-control)] border bg-surface py-2 pl-3 pr-10 text-sm text-ink transition-colors duration-150',
          'disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border',
          hasError
            ? 'border-status-error bg-status-error-bg/30 focus-visible:outline-status-error'
            : 'border-border-strong hover:border-ink focus-visible:border-forest',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
        strokeWidth={1.75}
      />
    </div>
  )
}
