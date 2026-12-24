import { useId } from 'react'
import { cn } from '@/lib/cn'
import './GlobalPageLoader.css'

export interface GlobalPageLoaderProps {
  label?: string | undefined
  className?: string | undefined
}

export function GlobalPageLoader({
  label = 'Menyiapkan halaman...',
  className,
}: GlobalPageLoaderProps) {
  const uid = useId().replace(/:/g, '')
  const id = (name: string) => `${uid}-${name}`

  const bladePath =
    'M30 85 C20 65, 25 36, 51 22 C67 14, 83 14, 94 14 C94 28, 92 48, 80 65 C67 84, 46 92, 30 85 Z'
  const leftHalfPath =
    'M30 85 C20 65, 25 36, 51 22 C67 14, 83 14, 94 14 C82 26, 68 40, 55 56 C44 68, 36 78, 30 85 Z'
  const rightHalfPath =
    'M30 85 C36 78, 44 68, 55 56 C68 40, 82 26, 94 14 C94 28, 92 48, 80 65 C67 84, 46 92, 30 85 Z'
  const midribPath = 'M20 97 C28 87, 40 73, 55 55 C69 39, 81 26, 91 17'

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

          {/* Soft subtle ground shadow beneath the floating 3D leaf */}
          <svg
            viewBox="0 0 120 120"
            width="74"
            height="74"
            className="relative h-[66px] w-[66px] overflow-visible sm:h-[74px] sm:w-[74px]"
            focusable="false"
          >
            <defs>
              <radialGradient id={id('ground-shadow')} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#173a1f" stopOpacity="0.16" />
                <stop offset="56%" stopColor="#173a1f" stopOpacity="0.065" />
                <stop offset="100%" stopColor="#173a1f" stopOpacity="0" />
              </radialGradient>

              <linearGradient id={id('blade-left')} x1="18%" y1="12%" x2="86%" y2="88%">
                <stop offset="0%" stopColor="#a7df59" />
                <stop offset="32%" stopColor="#65be37" />
                <stop offset="72%" stopColor="#358f29" />
                <stop offset="100%" stopColor="#236c21" />
              </linearGradient>

              <linearGradient id={id('blade-right')} x1="25%" y1="8%" x2="92%" y2="92%">
                <stop offset="0%" stopColor="#48a32f" />
                <stop offset="46%" stopColor="#267725" />
                <stop offset="82%" stopColor="#17541c" />
                <stop offset="100%" stopColor="#124118" />
              </linearGradient>

              <linearGradient id={id('rim-bevel')} x1="14%" y1="10%" x2="88%" y2="90%">
                <stop offset="0%" stopColor="#d8f89c" stopOpacity="0.92" />
                <stop offset="42%" stopColor="#8ed34c" stopOpacity="0.58" />
                <stop offset="78%" stopColor="#2d7b26" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#5fb33a" stopOpacity="0.6" />
              </linearGradient>

              <linearGradient id={id('gloss-main')} x1="16%" y1="14%" x2="72%" y2="86%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.62" />
                <stop offset="32%" stopColor="#eefce0" stopOpacity="0.3" />
                <stop offset="72%" stopColor="#d2f49c" stopOpacity="0.07" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>

              <linearGradient id={id('gloss-bounce')} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#d8f69e" stopOpacity="0.38" />
                <stop offset="55%" stopColor="#8ed34c" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#8ed34c" stopOpacity="0" />
              </linearGradient>

              <linearGradient id={id('midrib-grad')} x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#3c8326" />
                <stop offset="35%" stopColor="#8dd24b" />
                <stop offset="76%" stopColor="#c5f180" />
                <stop offset="100%" stopColor="#dcf8ab" stopOpacity="0.72" />
              </linearGradient>

              <clipPath id={id('blade-clip')}>
                <path d={bladePath} />
              </clipPath>

              <filter id={id('blur-soft')} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.4" />
              </filter>

              <filter id={id('blur-gloss')} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2" />
              </filter>

              <filter id={id('blade-shadow')} x="-25%" y="-25%" width="160%" height="160%">
                <feDropShadow
                  dx="0"
                  dy="4.5"
                  stdDeviation="4.5"
                  floodColor="#143c1d"
                  floodOpacity="0.18"
                />
              </filter>
            </defs>

            <ellipse
              cx="60"
              cy="102"
              rx="25"
              ry="6.5"
              fill={`url(#${id('ground-shadow')})`}
              className="gpl-leaf-shadow"
            />

            <g className="gpl-leaf-stage" filter={`url(#${id('blade-shadow')})`}>
              {/* Petiole stem */}
              <path
                d="M19 98 C24 93, 28 88, 33 82"
                fill="none"
                stroke="#164b1d"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              <path
                d="M19 98 C24 93, 28 88, 33 82"
                fill="none"
                stroke={`url(#${id('midrib-grad')})`}
                strokeWidth="2.6"
                strokeLinecap="round"
              />

              {/* Leaf body: split across midrib for volumetric 3D fold */}
              <path d={bladePath} fill={`url(#${id('blade-left')})`} />

              <g clipPath={`url(#${id('blade-clip')})`}>
                <path d={leftHalfPath} fill={`url(#${id('blade-left')})`} />
                <path d={rightHalfPath} fill={`url(#${id('blade-right')})`} />

                {/* Subtle trough beside the central vein */}
                <path
                  d={midribPath}
                  fill="none"
                  stroke="#113e18"
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  opacity="0.24"
                  transform="translate(1.1, 1.3)"
                />

                {/* Soft sculpted lateral veins */}
                <g fill="none" strokeLinecap="round" opacity="0.48">
                  <path d="M41 72 C37 61, 37 51, 42 41" stroke="#184f1f" strokeWidth="1.6" transform="translate(0.65, 0.75)" opacity="0.52" />
                  <path d="M41 72 C37 61, 37 51, 42 41" stroke="#c3ee7c" strokeWidth="1.1" />

                  <path d="M51 60 C48 48, 50 37, 56 27" stroke="#184f1f" strokeWidth="1.5" transform="translate(0.65, 0.75)" opacity="0.52" />
                  <path d="M51 60 C48 48, 50 37, 56 27" stroke="#ccf288" strokeWidth="1" />

                  <path d="M63 46 C61 36, 64 27, 71 21" stroke="#184f1f" strokeWidth="1.35" transform="translate(0.55, 0.65)" opacity="0.48" />
                  <path d="M63 46 C61 36, 64 27, 71 21" stroke="#d1f492" strokeWidth="0.92" />

                  <path d="M43 73 C53 75, 64 71, 73 62" stroke="#103917" strokeWidth="1.6" transform="translate(0.55, 0.85)" opacity="0.62" />
                  <path d="M43 73 C53 75, 64 71, 73 62" stroke="#7ec746" strokeWidth="0.95" opacity="0.7" />

                  <path d="M53 59 C63 61, 73 56, 80 46" stroke="#103917" strokeWidth="1.45" transform="translate(0.55, 0.75)" opacity="0.58" />
                  <path d="M53 59 C63 61, 73 56, 80 46" stroke="#80cb48" strokeWidth="0.92" opacity="0.65" />

                  <path d="M65 44 C73 45, 81 40, 87 32" stroke="#103917" strokeWidth="1.3" transform="translate(0.5, 0.65)" opacity="0.54" />
                  <path d="M65 44 C73 45, 81 40, 87 32" stroke="#85ce4c" strokeWidth="0.86" opacity="0.6" />
                </g>

                {/* Primary waxy glossy sheen sweeping smoothly across the upper-left face */}
                <path
                  d="M27 72 C24 51, 34 31, 56 21 C68 15, 79 15, 87 16 C70 21, 55 32, 44 47 C36 57, 31 65, 27 72 Z"
                  fill={`url(#${id('gloss-main')})`}
                  filter={`url(#${id('blur-gloss')})`}
                />

                {/* Smooth secondary specular ribbon along the curved upper crest */}
                <path
                  d="M32 54 C33 41, 41 31, 54 25 C61 22, 68 20, 74 19 C63 23, 52 29, 44 38 C39 44, 35 49, 32 54 Z"
                  fill="#ffffff"
                  opacity="0.34"
                  filter={`url(#${id('blur-soft')})`}
                />

                {/* Warm translucent rim light on the curved lower-right face */}
                <path
                  d="M38 85 C55 87, 71 78, 80 62 C86 52, 89 40, 91 29 C86 44, 79 58, 69 69 C58 79, 48 84, 38 85 Z"
                  fill={`url(#${id('gloss-bounce')})`}
                  filter={`url(#${id('blur-soft')})`}
                />

                {/* Raised cylindrical central midrib */}
                <path
                  d={midribPath}
                  fill="none"
                  stroke={`url(#${id('midrib-grad')})`}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M32 82 C41 71, 52 59, 64 45 C73 35, 80 27, 86 21"
                  fill="none"
                  stroke="#f1fde0"
                  strokeWidth="0.85"
                  strokeLinecap="round"
                  opacity="0.62"
                />
              </g>

              {/* Delicate cuticle rim bevel */}
              <path
                d={bladePath}
                fill="none"
                stroke={`url(#${id('rim-bevel')})`}
                strokeWidth="1.15"
              />
            </g>
          </svg>
        </div>

        <p className="text-center text-[0.9375rem] font-semibold tracking-[0.005em] text-[#1f3b26] sm:text-base">
          {label}
        </p>
      </div>
    </div>
  )
}
