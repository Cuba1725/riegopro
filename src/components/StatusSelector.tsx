import { CHECK_STATUS_LIST } from '../constants/checklist';
import type { CheckStatus } from '../types/domain';

interface StatusSelectorProps {
  value: CheckStatus;
  onChange: (next: CheckStatus) => void;
  compact?: boolean;
  disabled?: boolean;
}

export function StatusSelector({
  value,
  onChange,
  compact = false,
  disabled = false,
}: StatusSelectorProps) {
  return (
    <div
      className={`grid ${compact ? 'grid-cols-3 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-5'} gap-1.5`}
      role="radiogroup"
    >
      {CHECK_STATUS_LIST.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={disabled}
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={`min-h-[42px] px-2 rounded border text-xs font-bold leading-tight transition-colors ${
              selected
                ? `${opt.bgClass} ${opt.textClass} ${opt.borderClass} ring-2 ring-offset-1 ring-[#262626]`
                : 'bg-[#F4F4F4] text-[#262626] border-neutral-300 active:bg-neutral-200'
            } ${disabled ? 'opacity-65 pointer-events-none' : ''}`}
          >
            {compact ? opt.shortLabel : opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function StatusBadge({ status }: { status: CheckStatus }) {
  const meta = CHECK_STATUS_LIST.find((s) => s.value === status) ?? CHECK_STATUS_LIST[3];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide whitespace-nowrap ${meta.bgClass} ${meta.textClass}`}
    >
      {meta.label}
    </span>
  );
}
