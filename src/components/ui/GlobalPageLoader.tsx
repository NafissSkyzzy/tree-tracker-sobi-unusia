import { cn } from '@/lib/cn'
import { BotanicalLeaf3D } from './BotanicalLeaf3D'
import './GlobalPageLoader.css'

export interface GlobalPageLoaderProps {
  label?: string | undefined
  className?: string | undefined
}

export function GlobalPageLoader({
  label = 'Menyiapkan halaman...',
  className,
}: GlobalPageLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'gpl-surface fixed inset-0 z-50 flex min-h-dvh w-full flex-col items-center justify-center px-6 py-10',
        className,
      )}
    >
      <div className="flex flex-col items-center gap-6">
        <div
          className="relative flex h-[112px] w-[112px] items-center justify-center sm:h-[124px] sm:w-[124px]"
          aria-hidden="true"
        >
          {/* Minimal Material Design 3 circular progress indicator */}
          <svg
            viewBox="0 0 112 112"
            width="112"
            height="112"
            className="gpl-ring-spinner absolute inset-0 h-full w-full"
            focusable="false"
          >
            <circle
              cx="56"
              cy="56"
              r="51"
              fill="none"
              stroke="#d9e5d5"
              strokeWidth="3.5"
            />
            <circle
              cx="56"
              cy="56"
              r="51"
              fill="none"
              stroke="#266b2f"
              strokeWidth="3.5"
              strokeLinecap="round"
              className="gpl-ring-arc"
            />
          </svg>

          <BotanicalLeaf3D
            showGroundShadow
            width={74}
            height={74}
            className="relative h-[66px] w-[66px] sm:h-[74px] sm:w-[74px]"
            leafClassName="gpl-leaf-stage"
            shadowClassName="gpl-leaf-shadow"
          />
        </div>

        <p className="text-center text-[0.9375rem] font-semibold tracking-[0.005em] text-[#1f3b26] sm:text-base">
          {label}
        </p>
      </div>
    </div>
  )
}
