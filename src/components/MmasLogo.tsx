interface MmasLogoProps {
  className?: string;
}

/**
 * Maxus MIFA Assistant SG (MMAS) logo emblem featuring the Maxus MIFA
 * alongside Singapore's Marina Bay Sands and Merlion.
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
      <img
        src="/mmas-logo.webp"
        alt="Maxus MIFA Assistant SG (MMAS) Logo"
        width={48}
        height={48}
        className="h-11 w-11 shrink-0 object-contain"
      />
    </div>
  );
}
