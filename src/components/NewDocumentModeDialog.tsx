import { ClipboardCheck, FileText, X } from 'lucide-react';
import type { DocumentMode } from '../types/domain';

interface NewDocumentModeDialogProps {
  open: boolean;
  error?: string | null;
  busy?: boolean;
  onChoose: (mode: DocumentMode) => void;
  onCancel: () => void;
}

export function NewDocumentModeDialog({ open, error, busy = false, onChoose, onCancel }: NewDocumentModeDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onCancel();
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="new-document-title" className="w-full max-w-md overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] shadow-xl">
        <header className="flex items-center justify-between border-b border-[#FF8C00]/70 bg-[#262626] px-4 py-3 text-white">
          <div>
            <h2 id="new-document-title" className="font-display text-lg font-semibold ">Nuevo documento</h2>
            <p className="text-xs text-neutral-300">Selecciona la modalidad</p>
          </div>
          <button type="button" aria-label="Cerrar" disabled={busy} onClick={onCancel} className="flex min-h-10 min-w-10 items-center justify-center rounded text-neutral-300 active:bg-neutral-700 disabled:opacity-50">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="space-y-2.5 p-4">
          <button type="button" disabled={busy} onClick={() => onChoose('mantenimiento')} className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-neutral-200 bg-[#F4F4F4] px-3 text-left active:border-[#FF8C00] active:bg-[#FFF8EE] disabled:opacity-50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#262626] text-[#FF8C00]"><ClipboardCheck className="h-5 w-5" /></span>
            <span><span className="block font-display text-lg font-semibold ">Mantenimiento</span><span className="block text-xs text-neutral-600">Registrar una intervención técnica</span></span>
          </button>
          <button type="button" disabled={busy} onClick={() => onChoose('presupuesto')} className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-neutral-200 bg-[#F4F4F4] px-3 text-left active:border-[#FF8C00] active:bg-[#FFF8EE] disabled:opacity-50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-[#262626] text-[#FF8C00]"><FileText className="h-5 w-5" /></span>
            <span><span className="block font-display text-lg font-semibold ">Presupuesto</span><span className="block text-xs text-neutral-600">Preparar una propuesta de trabajo</span></span>
          </button>
          {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">{error}</p>}
          {busy && <p role="status" className="text-center text-xs text-neutral-500">Creando borrador…</p>}
        </div>
      </section>
    </div>
  );
}
