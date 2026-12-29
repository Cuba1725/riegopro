import { CHECK_STATUS_META } from '../constants/checklist';
import type { ChecklistStatusCounts, CheckStatus } from '../types/domain';


const SUMMARY_STATUS_CLASSES: Record<CheckStatus, string> = {
  correcto: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  requiere_ajuste: 'border-[#FFD2A6] bg-[#FFF1DF] text-[#8A4B00]',
  requiere_reparacion: 'border-red-200 bg-red-50 text-red-800',
  corregido: 'border-[#D4D4D4] bg-[#EAEAEA] text-[#262626]',
  no_revisado: 'border-[#DADADA] bg-[#EEEEEE] text-neutral-700',
  no_aplica: 'border-[#DADADA] bg-[#F4F4F4] text-neutral-500',
};

const STATUS_COUNT_KEYS: ReadonlyArray<{ status: CheckStatus; key: keyof ChecklistStatusCounts }> = [
  { status: 'correcto', key: 'correct' },
  { status: 'requiere_ajuste', key: 'needsAdjustment' },
  { status: 'requiere_reparacion', key: 'needsRepair' },
  { status: 'corregido', key: 'corrected' },
  { status: 'no_revisado', key: 'notReviewed' },
  { status: 'no_aplica', key: 'notApplicable' },
];

interface ChecklistStatusSummaryProps {
  counts: ChecklistStatusCounts;
  compact?: boolean;
  label?: string;
}

export function ChecklistStatusSummary({
  counts,
  compact = false,
  label = 'Resumen de estados técnicos',
}: ChecklistStatusSummaryProps) {
  return (
    <dl
      aria-label={label}
      className={`grid grid-cols-3 gap-1.5 ${compact ? 'text-[9px]' : 'text-xs'}`}
    >
      {STATUS_COUNT_KEYS.map(({ status, key }) => {
        const meta = CHECK_STATUS_META[status];
        return (
          <div
            key={status}
            className={`flex items-center justify-between gap-1 rounded border ${compact ? 'min-h-8 px-1.5 py-1' : 'min-h-10 px-2 py-1.5'} ${SUMMARY_STATUS_CLASSES[status]}`}
          >
            <dt className="font-semibold leading-tight">{meta.label}</dt>
            <dd className="font-semibold tabular-nums">{counts[key]}</dd>
          </div>
        );
      })}
    </dl>
  );
}
