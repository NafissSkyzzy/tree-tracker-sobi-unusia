import { cn } from '@/lib/cn'

export interface BrandMarkProps {
  showWordmark?: boolean | undefined
  wordmarkClassName?: string | undefined
  className?: string | undefined
}

export function BrandMark({
  showWordmark = true,
  wordmarkClassName,
  className,
}: BrandMarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 text-ink', className)}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="square"
        aria-hidden="true"
        className="shrink-0 text-forest"
      >
        <circle cx="12" cy="10" r="6" />
        <line x1="12" y1="2" x2="12" y2="5.5" />
        <line x1="12" y1="14.5" x2="12" y2="22" />
        <line x1="3.5" y1="10" x2="6.5" y2="10" />
        <line x1="17.5" y1="10" x2="20.5" y2="10" />
        <circle cx="12" cy="10" r="1.5" fill="currentColor" stroke="none" />
      </svg>
      {showWordmark ? (
        <span
          className={cn(
            'text-[0.8125rem] font-semibold tracking-[0.12em] uppercase text-ink',
            wordmarkClassName,
          )}
        >
          Tree Tracker
        </span>
      ) : null}
    </span>
  )
}
