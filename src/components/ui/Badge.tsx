import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type BadgeTone = 'neutral' | 'forest' | 'warning' | 'error'
export type BadgeShape = 'none' | 'solid' | 'ring' | 'dash'

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-muted text-ink-secondary border-border-strong/50',
  forest: 'bg-forest-tint text-forest border-forest/35',
  warning: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  error: 'bg-status-error-bg text-status-error border-status-error-border',
}

export interface BadgeProps {
  tone?: BadgeTone | undefined
  shape?: BadgeShape | undefined
  className?: string | undefined
  children: ReactNode
}

function ShapeMarker({ shape }: { shape: BadgeShape }) {
  if (shape === 'none') return null
  if (shape === 'solid') {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current"
      />
    )
  }
  if (shape === 'ring') {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-2 w-2 shrink-0 rounded-full border-[1.5px] border-current"
      />
    )
  }
  return (
    <span aria-hidden="true" className="inline-block h-[2px] w-2 shrink-0 bg-current" />
  )
}

export function Badge({
  tone = 'neutral',
  shape = 'none',
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-0.5 text-xs font-medium leading-5',
        TONE_CLASSES[tone],
        className,
      )}
    >
      <ShapeMarker shape={shape} />
      {children}
    </span>
  )
}
