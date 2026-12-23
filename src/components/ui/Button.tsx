import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'lg'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-forest text-surface border-forest hover:bg-forest-hover active:bg-forest-active disabled:bg-surface-muted disabled:border-border disabled:text-ink-muted',
  secondary:
    'bg-surface text-ink border-border-strong hover:bg-forest-tint hover:border-forest active:bg-surface-muted disabled:bg-surface-muted disabled:border-border disabled:text-ink-muted',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface-muted hover:text-ink active:bg-border/60 disabled:text-ink-muted',
  danger:
    'bg-status-error text-surface border-status-error hover:opacity-90 active:opacity-80 disabled:bg-surface-muted disabled:border-border disabled:text-ink-muted',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-[44px] px-4 py-2 text-sm',
  lg: 'min-h-[48px] px-5 py-2.5 text-[0.9375rem]',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant | undefined
  size?: ButtonSize | undefined
  iconOnly?: boolean | undefined
  isLoading?: boolean | undefined
  children: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  iconOnly = false,
  isLoading = false,
  disabled = false,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border font-medium transition-colors duration-150',
        VARIANT_CLASSES[variant],
        iconOnly ? 'min-h-[44px] min-w-[44px] p-0' : SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
