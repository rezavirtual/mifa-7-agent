interface MmasLogoProps {
  className?: string;
}

/**
 * Minimalist Maxus MIFA Assistant SG (MMAS) emblem:
 * Combines the sleek Maxus MIFA electric MPV silhouette with Singapore's
 * red/white split and crescent + 5 stars motif.
 */
export default function MmasLogo({ className = "" }: MmasLogoProps) {
  return (
    <div
      className={`inline-flex items-center gap-2 select-none ${className}`}
      aria-label="Maxus MIFA Assistant SG (MMAS) logo"
    >
      <div className="text-right leading-none hidden sm:block">
        <span className="block text-[11px] font-bold tracking-wider text-slate-900">
          MMAS
        </span>
        <span className="block text-[9px] font-semibold uppercase tracking-widest text-[#EF3340]">
          SG
        </span>
      </div>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 72 46"
        className="h-9 w-auto shrink-0 rounded-xl shadow-xs ring-1 ring-slate-200/90"
        role="img"
        aria-label="MMAS Singapore MIFA MPV Logo"
      >
        <defs>
          <clipPath id="mmas-badge-clip">
            <rect x="0" y="0" width="72" height="46" rx="10" />
          </clipPath>
        </defs>

        <g clipPath="url(#mmas-badge-clip)">
          {/* Singapore red & white split backdrop */}
          <rect x="0" y="0" width="72" height="24" fill="#EF3340" />
          <rect x="0" y="24" width="72" height="22" fill="#FFFFFF" />

          {/* Singapore Crescent Moon (top-left) */}
          <circle cx="11.5" cy="9.5" r="4.6" fill="#FFFFFF" />
          <circle cx="13.3" cy="9.5" r="4.1" fill="#EF3340" />

          {/* Five Stars in pentagon formation */}
          <g fill="#FFFFFF">
            <circle cx="16.4" cy="6.6" r="0.9" />
            <circle cx="18.7" cy="8.2" r="0.9" />
            <circle cx="17.8" cy="10.9" r="0.9" />
            <circle cx="15.0" cy="10.9" r="0.9" />
            <circle cx="14.1" cy="8.2" r="0.9" />
          </g>

          {/* Sleek Maxus MIFA MPV Silhouette (facing right) */}
          {/* Main body */}
          <path
            d="M11 33.5 L11 24.5 C11 21.5 13 18.8 16.5 18.5 L42.5 18.5 C46.2 18.5 49.4 20.4 52.8 23.6 L59.8 25.0 C61.8 25.5 62.6 27.0 62.6 29.2 L62.6 33.5 C62.6 34.4 61.9 35 61 35 L12.5 35 C11.6 35 11 34.4 11 33.5 Z"
            fill="#0F172A"
          />

          {/* MIFA panoramic side glasshouse */}
          <path
            d="M15.8 24.8 L16.2 21.0 C16.3 20.5 16.8 20.2 17.4 20.2 L41.8 20.2 C44.5 20.2 46.8 21.6 49.6 24.2 L50.1 24.8 Z"
            fill="#E2E8F0"
          />

          {/* Subtle B & C pillar dividers */}
          <line
            x1="28"
            y1="20.1"
            x2="27.6"
            y2="24.9"
            stroke="#0F172A"
            strokeWidth="1.4"
          />
          <line
            x1="39.5"
            y1="20.1"
            x2="39.1"
            y2="24.9"
            stroke="#0F172A"
            strokeWidth="1.4"
          />

          {/* Signature MIFA EV front LED light bar accent */}
          <rect x="57.2" y="26.4" width="5.2" height="1.8" rx="0.9" fill="#34D399" />

          {/* Rear taillight accent */}
          <rect x="11.2" y="26.4" width="3.2" height="1.8" rx="0.8" fill="#EF3340" />

          {/* Wheel arches & alloy wheels */}
          <circle cx="22.5" cy="35" r="5.2" fill="#FFFFFF" />
          <circle cx="22.5" cy="35" r="4.0" fill="#0F172A" />
          <circle cx="22.5" cy="35" r="1.7" fill="#CBD5E1" />

          <circle cx="51.5" cy="35" r="5.2" fill="#FFFFFF" />
          <circle cx="51.5" cy="35" r="4.0" fill="#0F172A" />
          <circle cx="51.5" cy="35" r="1.7" fill="#CBD5E1" />
        </g>
      </svg>
    </div>
  );
}
