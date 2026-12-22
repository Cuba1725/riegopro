interface BrandLogoProps {
  compact?: boolean;
  onDark?: boolean;
}

export function BrandLogo({ compact = false, onDark = true }: BrandLogoProps) {
  const iconSize = compact ? 30 : 38;
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="10" fill="#FF8C00" />
        <path d="M32 10L45 33C45 40.18 39.18 46 32 46C24.82 46 19 40.18 19 33L32 10Z" fill="#262626" />
        <path d="M32 23V46" stroke="#FF8C00" strokeWidth="3.5" strokeLinecap="square" />
        <path d="M24.5 34L32 26.5L39.5 34" stroke="#FF8C00" strokeWidth="3.5" strokeLinecap="square" />
        <path d="M12 53H52" stroke="#262626" strokeWidth="4.5" strokeLinecap="square" />
      </svg>
      <div className="leading-none">
        <span
          className={`font-display font-bold tracking-tight uppercase ${
            compact ? 'text-[22px]' : 'text-[26px]'
          } ${onDark ? 'text-white' : 'text-[#262626]'}`}
        >
          RIEGO<span className="text-[#FF8C00]">PRO</span>
        </span>
        {!compact && (
          <p
            className={`text-[10px] font-medium uppercase tracking-[0.14em] mt-0.5 ${
              onDark ? 'text-neutral-300' : 'text-neutral-600'
            }`}
          >
            Sistemas de riego
          </p>
        )}
      </div>
    </div>
  );
}
