import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  errorMessage?: string | null;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  destructive = true,
  errorMessage,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="rp-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          if (!busy) onCancel();
        }
      }}
    >
      <div className="bg-[#262626] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#FF8C00]">
        <div className="flex items-center gap-2">
          {destructive && <AlertTriangle className="w-5 h-5 text-[#FF8C00] shrink-0" />}
          <h3 className="font-display text-lg uppercase tracking-wide font-bold">{title}</h3>
        </div>
        <button
          type="button"
          aria-label="Cerrar diálogo"
          onClick={onCancel}
          disabled={busy}
          className="p-1 text-neutral-300 active:text-white disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 text-[15px] leading-relaxed text-[#262626]">{message}</div>
      {errorMessage && <p role="alert" className="mx-4 mb-3 rounded bg-red-50 p-2 text-sm text-red-800">{errorMessage}</p>}

      <div className="px-4 pb-4 flex gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex-1 min-h-12 rounded-md border-2 border-[#262626] bg-white text-[#262626] font-bold text-sm uppercase tracking-wide active:bg-neutral-100"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`flex-1 min-h-12 rounded-md font-bold text-sm uppercase tracking-wide disabled:opacity-60 ${
            destructive
              ? 'bg-red-700 text-white active:bg-red-800'
              : 'bg-[#FF8C00] text-[#262626] active:bg-[#E07B00]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
