import logoDataUrl from '../../public/assets/logo-riegopro.webp?inline';

interface BrandLogoProps {
  compact?: boolean;
  onDark?: boolean;
}

export function BrandLogo({ compact = false, onDark = true }: BrandLogoProps) {
  const iconSize = compact ? 30 : 38;
  return (
    <div className="flex items-center gap-2.5 select-none">
      <img
        src={logoDataUrl}
        alt=""
        width={iconSize}
        height={iconSize}
        aria-hidden="true"
        className="shrink-0 object-contain"
      />
      <div className="leading-none">
        <span
          className={`font-display font-semibold tracking-tight ${
            compact ? 'text-[22px]' : 'text-[26px]'
          } ${onDark ? 'text-white' : 'text-[#262626]'}`}
        >
          RIEGO<span className={onDark ? 'text-[#FF8C00]' : 'text-[#B25E00]'}>PRO</span>
        </span>
        {!compact && (
          <p
            className={`text-[10px] font-medium mt-0.5 ${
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
