import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, FileText, Printer, Share2, X } from 'lucide-react';
import type { GeneratedPdf } from '../pdf/generateServiceReport';
import {
  isNativePlatform,
  openPdfFile,
  printPdfBlob,
  savePdfFile,
  sharePdfFile,
} from '../services/platform';

interface PdfPreviewModalProps {
  pdf: GeneratedPdf | null;
  title: string;
  shareText: string;
  onClose: () => void;
}

export function PdfPreviewModal({ pdf, title, shareText, onClose }: PdfPreviewModalProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isBudget = title.toLowerCase().includes('presupuesto');
  const heading = isBudget ? 'Presupuesto PDF listo' : 'Informe PDF listo';

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (pdf && !dialog.open) {
      dialog.showModal();
    } else if (!pdf && dialog.open) {
      dialog.close();
    }
  }, [pdf]);

  useEffect(() => {
    if (!pdf) {
      setBlobUrl(null);
      setFeedback(null);
      return;
    }
    const url = URL.createObjectURL(pdf.blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdf]);

  const handleSave = async () => {
    if (!pdf) return;
    setBusy(true);
    try {
      const result = await savePdfFile(pdf.blob, pdf.fileName);
      setFeedback(result.message);
    } catch {
      setFeedback('No se pudo guardar el archivo PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = () => {
    if (!pdf) return;
    try {
      const result = openPdfFile(pdf.blob, pdf.fileName);
      setFeedback(result.message);
    } catch {
      setFeedback('No se pudo abrir el PDF en una pestaña nueva.');
    }
  };

  const handleShare = async () => {
    if (!pdf) return;
    setBusy(true);
    try {
      const result = await sharePdfFile(pdf.blob, pdf.fileName, title, shareText);
      setFeedback(result.message);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (!message.toLowerCase().includes('cancel') && !message.toLowerCase().includes('abort')) {
        setFeedback('No se pudo compartir el PDF. Intenta con Guardar.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    if (!pdf) return;
    setBusy(true);
    try {
      const result = await printPdfBlob(pdf.blob, pdf.fileName, title);
      setFeedback(result.message);
    } catch {
      setFeedback('No se pudo iniciar la impresión.');
    } finally {
      setBusy(false);
    }
  };

  const sizeKb = pdf ? Math.max(1, Math.round(pdf.blob.size / 1024)) : 0;

  return (
    <dialog
      ref={ref}
      className="rp-dialog-fullscreen"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="flex flex-col h-full">
        <header
          className="bg-[#F4F4F4] text-[#262626] px-4 py-3 flex items-center justify-between gap-3 border-b border-[#DADADA] shrink-0"
          style={{ paddingTop: 'calc(0.75rem + var(--rp-safe-top))' }}
        >
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-lg truncate">{heading}</h2>
            {pdf && (
              <p className="text-[11px] text-neutral-500 truncate tabular-nums">
                {pdf.fileName} · {sizeKb} KB
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Cerrar vista PDF"
            onClick={onClose}
            className="min-h-10 min-w-10 flex items-center justify-center rounded-xl border border-[#DADADA] bg-[#F4F4F4] text-[#262626] active:bg-[#E8E8E8]"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-[#E8E8E8] p-2">
          {pdf && !isNativePlatform() && blobUrl ? (
            <iframe
              title="Vista previa PDF"
              src={blobUrl}
              className="h-full w-full rounded-xl border border-[#DADADA] bg-[#F4F4F4]"
            />
          ) : (
            <div className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF1DF] text-[#B25E00]">
                <FileText className="w-9 h-9" />
              </div>
              <h3 className="font-display font-semibold text-xl text-[#262626]">
                PDF generado offline
              </h3>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Usa <strong>Compartir</strong> para abrirlo con tu visor PDF, enviarlo por{' '}
                <strong>WhatsApp</strong>, <strong>correo</strong> o <strong>imprimirlo</strong>.
              </p>
              {pdf && (
                <p className="text-xs font-semibold text-neutral-500 tabular-nums break-all">
                  {pdf.fileName} ({sizeKb} KB)
                </p>
              )}
            </div>
          )}
        </div>

        <footer
          className="bg-[#F4F4F4] border-t border-[#DADADA] p-3 space-y-2 shrink-0"
          style={{ paddingBottom: 'calc(0.75rem + var(--rp-safe-bottom))' }}
        >
          {feedback && (
            <p role="status" className="text-xs text-center font-medium text-[#8A4B00] px-2">
              {feedback}
            </p>
          )}
          {!isNativePlatform() && (
            <button
              type="button"
              disabled={busy}
              onClick={handleOpen}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#DADADA] bg-[#F4F4F4] text-[#262626] font-semibold text-xs active:bg-[#E8E8E8] disabled:opacity-60"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir en pestaña nueva
            </button>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="min-h-12 rounded-xl border border-[#DADADA] bg-[#F4F4F4] text-[#262626] font-semibold text-xs flex flex-col items-center justify-center gap-0.5 active:bg-[#E8E8E8] disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              Guardar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleShare()}
              className="min-h-12 rounded-xl bg-[#FF8C00] text-[#262626] font-semibold text-xs flex flex-col items-center justify-center gap-0.5 active:bg-[#E07B00] disabled:opacity-60"
            >
              <Share2 className="w-4 h-4" />
              Compartir
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePrint()}
              className="min-h-12 rounded-xl border border-[#DADADA] bg-[#F4F4F4] text-[#262626] font-semibold text-xs flex flex-col items-center justify-center gap-0.5 active:bg-[#E8E8E8] disabled:opacity-60"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
