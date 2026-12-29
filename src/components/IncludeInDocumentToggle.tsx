interface IncludeInDocumentToggleProps {
  included: boolean;
  label: string;
  onChange: (included: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
  documentLabel?: string;
}

export function IncludeInDocumentToggle({
  included,
  label,
  onChange,
  disabled = false,
  compact = false,
  documentLabel = 'informe',
}: IncludeInDocumentToggleProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={included}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!included)}
        className={`inline-flex min-h-9 items-center gap-2 rounded border px-2.5 font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#FF8C00] disabled:cursor-not-allowed disabled:opacity-60 ${compact ? 'text-[10px]' : 'text-xs'} ${included ? 'border-[#FF8C00]/60 bg-[#FFF1DF] text-[#8A4B00]' : 'border-[#DADADA] bg-[#F4F4F4] text-neutral-600'}`}
      >
        <span
          aria-hidden="true"
          className={`relative h-4 w-7 rounded-full transition-colors ${included ? 'bg-[#FF8C00]' : 'bg-neutral-400'}`}
        >
          <span
            className={`absolute top-0.5 h-3 w-3 rounded-full bg-[#F4F4F4] transition-transform ${included ? 'translate-x-3.5' : 'translate-x-0.5'}`}
          />
        </span>
        <span>{included ? 'ON' : 'OFF'}</span>
      </button>
      <span className={`font-medium ${compact ? 'text-[10px]' : 'text-xs'} ${included ? 'text-neutral-600' : 'text-neutral-500'}`}>
        {included ? `En ${documentLabel}` : `Excluido del ${documentLabel}`}
      </span>
    </div>
  );
}
