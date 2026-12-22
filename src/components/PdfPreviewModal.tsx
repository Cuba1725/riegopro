import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Printer, Share2, X } from 'lucide-react';
import type { GeneratedPdf } from '../pdf/generateServiceReport';
import {
  isNativePlatform,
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

  const handleShare = async () => {
    if (!pdf) return;
    setBusy(true);
    try {
      const result = await sharePdfFile(pdf.blob, pdf.fileName, title, shareText);
      setFeedback(result.message);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (!message.toLowerCase().includes('cancel')) {
        setFeedback('No se pudo compartir el informe PDF.');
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
          className="bg-[#262626] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#FF8C00] shrink-0"
          style={{ paddingTop: 'calc(0.75rem + var(--rp-safe-top))' }}
        >
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg uppercase tracking-wide truncate">
              Informe PDF listo
            </h2>
            {pdf && (
              <p className="text-[11px] text-neutral-300 truncate tabular-nums">
                {pdf.fileName} · {sizeKb} KB
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Cerrar vista PDF"
            onClick={onClose}
            className="min-h-10 min-w-10 flex items-center justify-center rounded bg-neutral-700 text-white active:bg-neutral-600"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-auto bg-neutral-200 flex items-center justify-center p-2">
          {pdf && !isNativePlatform() && blobUrl ? (
            <iframe
              title="Vista previa PDF"
              src={blobUrl}
              className="w-full h-full bg-white rounded border border-neutral-400"
            />
          ) : (
            <div className="bg-white border-2 border-[#262626] rounded-md p-6 max-w-sm w-full text-center space-y-3 shadow">
              <div className="w-16 h-16 rounded-md bg-[#262626] text-[#FF8C00] flex items-center justify-center mx-auto">
                <FileText className="w-9 h-9" />
              </div>
              <h3 className="font-display font-bold text-xl uppercase text-[#262626]">
                PDF generado offline
              </h3>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Usa <strong>Compartir</strong> para abrirlo con tu visor PDF, enviarlo por{' '}
                <strong>WhatsApp</strong>, <strong>correo</strong> o <strong>imprimirlo</strong>.
              </p>
              {pdf && (
                <p className="text-xs font-bold text-neutral-500 tabular-nums break-all">
                  {pdf.fileName} ({sizeKb} KB)
                </p>
              )}
            </div>
          )}
        </div>

        <footer
          className="bg-[#262626] p-3 space-y-2 border-t-2 border-[#FF8C00] shrink-0"
          style={{ paddingBottom: 'calc(0.75rem + var(--rp-safe-bottom))' }}
        >
          {feedback && (
            <p className="text-xs text-center font-medium text-[#FF8C00] px-2">{feedback}</p>
          )}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="min-h-12 rounded-md bg-white text-[#262626] font-bold text-xs uppercase tracking-wide flex flex-col items-center justify-center gap-0.5 active:bg-neutral-200 disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              Guardar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleShare()}
              className="min-h-12 rounded-md bg-[#FF8C00] text-[#262626] font-bold text-xs uppercase tracking-wide flex flex-col items-center justify-center gap-0.5 active:bg-[#E07B00] disabled:opacity-60"
            >
              <Share2 className="w-4 h-4" />
              Compartir
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePrint()}
              className="min-h-12 rounded-md bg-neutral-700 text-white font-bold text-xs uppercase tracking-wide flex flex-col items-center justify-center gap-0.5 active:bg-neutral-600 disabled:opacity-60"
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
