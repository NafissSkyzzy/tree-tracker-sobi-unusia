/* Two-layer sticker display wordmark adapted from FigCraft SOBAT BUMI Banner 4:2 node 1153.
   - Mobile (< 640px): crisp clamp() two-layer Fredoka sticker for punchy smartphone proportions.
   - Tablet/Desktop (>= 640px): exact two-layer SVG display sticker preserving desktop KV fidelity. */
export function StickerDisplayWordmark() {
  return (
    <h1 className="mx-auto w-full max-w-[920px] select-none">
      <span className="sr-only">Tree Tracker Sobat Bumi</span>

      <span aria-hidden="true" className="tt-sticker-mobile sm:hidden">
        <span className="tt-sticker-line">
          <span className="tt-sticker-line-rim">TREE TRACKER</span>
          <span className="tt-sticker-line-face tt-sticker-face-cream">TREE TRACKER</span>
        </span>
        <span className="tt-sticker-line">
          <span className="tt-sticker-line-rim">SOBAT BUMI</span>
          <span className="tt-sticker-line-face tt-sticker-face-lime">SOBAT BUMI</span>
        </span>
      </span>

      <svg
        viewBox="0 0 1120 278"
        className="hidden h-auto w-full overflow-visible sm:block"
        aria-hidden="true"
        role="presentation"
      >
        <defs>
          <linearGradient id="tt-rim-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8CD044" />
            <stop offset="100%" stopColor="#4B9F2D" />
          </linearGradient>
          <linearGradient id="tt-cream-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFF4" />
            <stop offset="100%" stopColor="#FFF9D9" />
          </linearGradient>
          <linearGradient id="tt-lime-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E2FC67" />
            <stop offset="100%" stopColor="#A8E72B" />
          </linearGradient>
          <linearGradient id="tt-inner-stroke" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#358D26" />
            <stop offset="100%" stopColor="#1F7120" />
          </linearGradient>
        </defs>

        {/* Layer 1: Hard offset shadow + outer botanical rim contour */}
        <g transform="translate(0 9)" fill="#124B20" stroke="#124B20" strokeLinejoin="round">
          <text
            x="560"
            y="120"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="118"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="30"
          >
            TREE TRACKER
          </text>
          <text
            x="560"
            y="240"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="120"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="30"
          >
            SOBAT BUMI
          </text>
        </g>

        <g fill="#298523" stroke="url(#tt-rim-grad)" strokeLinejoin="round">
          <text
            x="560"
            y="120"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="118"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="28"
          >
            TREE TRACKER
          </text>
          <text
            x="560"
            y="240"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="120"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="28"
          >
            SOBAT BUMI
          </text>
        </g>

        {/* Layer 2: Inner forest stroke + cream/lime front fill */}
        <g stroke="url(#tt-inner-stroke)" strokeLinejoin="round" paintOrder="stroke fill">
          <text
            x="560"
            y="120"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="118"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="12"
            fill="url(#tt-cream-grad)"
          >
            TREE TRACKER
          </text>
          <text
            x="560"
            y="240"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontSize="120"
            fontWeight="700"
            letterSpacing="-2"
            strokeWidth="12"
            fill="url(#tt-lime-grad)"
          >
            SOBAT BUMI
          </text>
        </g>
      </svg>
    </h1>
  )
}
