import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface FormFieldProps {
  id: string
  label: string
  optional?: boolean | undefined
  hint?: string | undefined
  error?: string | undefined
  className?: string | undefined
  children: ReactNode
}

export function FormField({
  id,
  label,
  optional = false,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {optional ? <span className="ml-1.5 font-normal text-ink-muted">(opsional)</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium leading-5 text-status-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}
