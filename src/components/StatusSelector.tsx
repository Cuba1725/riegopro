import { CHECK_STATUS_LIST, CHECK_STATUS_META } from '../constants/checklist';
import type { CheckStatus } from '../types/domain';

interface StatusSelectorProps {
  value: CheckStatus;
  onChange: (next: CheckStatus) => void;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
}

export function StatusSelector({
  value,
  onChange,
  label = 'Estado técnico',
  compact = false,
  disabled = false,
}: StatusSelectorProps) {
  const selected = CHECK_STATUS_META[value];

  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as CheckStatus)}
      className={`w-full ${compact ? 'min-h-[42px]' : 'min-h-11'} rounded border px-3 pr-9 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#FF8C00] disabled:cursor-not-allowed disabled:opacity-60 ${selected.bgClass} ${selected.textClass} ${selected.borderClass}`}
    >
      {CHECK_STATUS_LIST.map((opt) => {
        return (
          <option key={opt.value} value={opt.value} className={`${opt.bgClass} ${opt.textClass}`}>
            {opt.label}
          </option>
        );
      })}
    </select>
  );
}

export function StatusBadge({ status }: { status: CheckStatus }) {
  const meta = CHECK_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide whitespace-nowrap ${meta.bgClass} ${meta.textClass}`}
    >
      {meta.label}
    </span>
  );
}
