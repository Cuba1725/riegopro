import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, FileText, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ChecklistStatusSummary } from '../components/ChecklistStatusSummary';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import {
  WORK_TYPE_LABELS,
  computeChecklistSummary,
  formatDisplayDate,
  todayIsoDate,
} from '../constants/checklist';
import { db } from '../db/database';
import { listPhotosByService } from '../db/photosRepo';
import { deleteService } from '../db/servicesRepo';
import { selectIncludedReportContent } from '../services/documentInclusion';
import { resolveDocumentMode } from '../services/documentCompatibility';
import { generateDocumentReport, documentShareTextFor, documentTitleFor } from '../pdf/generateDocument';
import type { GeneratedPdf } from '../pdf/generateServiceReport';
import { calculateEstimate } from '../services/estimateCalculations';
import { formatArsMinor } from '../services/currencyFormatting';
import { ESTIMATE_STATUS_LABELS, resolveEstimateStatus } from '../services/estimateStatus';
import type { ServiceLifecycle, ServiceRecord } from '../types/domain';

interface HistoryPageProps {
  onOpenService: (service: ServiceRecord) => void;
}

export function HistoryPage({ onOpenService }: HistoryPageProps) {
  const [filter, setFilter] = useState<'todos' | ServiceLifecycle | 'proximas'>('todos');
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ServiceRecord | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdf | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfShareText, setPdfShareText] = useState('');

  const services =
    useLiveQuery(async () => {
      const all = await db.services.toArray();
      return all.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    }, []) ?? [];

  const q = query.trim().toLowerCase();
  const today = todayIsoDate();
  const filtered = services
    .filter((s) => {
      if (filter === 'proximas') {
        if (!s.nextMaintenanceDate || s.nextMaintenanceDate < today) return false;
      } else if (filter !== 'todos' && s.status !== filter) {
        return false;
      }
      if (!q) return true;
    return (
      s.code.toLowerCase().includes(q) ||
      s.clientName.toLowerCase().includes(q) ||
      s.address.toLowerCase().includes(q) ||
      s.locality.toLowerCase().includes(q) ||
      WORK_TYPE_LABELS[s.workType].toLowerCase().includes(q)
    );
  });
  const isProximas = filter === 'proximas';
  const visibleServices = isProximas
    ? [...filtered].sort((a, b) =>
        (a.nextMaintenanceDate ?? '').localeCompare(b.nextMaintenanceDate ?? '')
      )
    : filtered;

  const handleQuickPdf = async (service: ServiceRecord) => {
    const photos = await listPhotosByService(service.id);
    const includedContent = selectIncludedReportContent(service, photos);
    const pdf = await generateDocumentReport(includedContent.service, includedContent.photos);
    setPdfTitle(documentTitleFor(service));
    setPdfShareText(documentShareTextFor(service));
    setPdfPreview(pdf);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteService(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="min-h-screen pb-24">
      <header
        className="sticky top-0 z-20 bg-[#262626] text-white px-4 pb-3 border-b-2 border-[#FF8C00] space-y-3"
        style={{ paddingTop: 'calc(0.9rem + var(--rp-safe-top))' }}
      >
        <div>
          <h1 className="font-display font-bold text-2xl uppercase tracking-wide">Historial</h1>
          <p className="text-xs text-neutral-300 tabular-nums">
            {services.length} {services.length === 1 ? 'trabajo registrado' : 'trabajos registrados'}
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cliente, código, dirección o tipo…"
            className="w-full min-h-11 rounded bg-[#363636] text-white placeholder:text-neutral-400 pl-9 pr-3 text-sm border border-neutral-600 focus:border-[#FF8C00] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['todos', 'Todos'],
              ['borrador', 'Borradores'],
              ['finalizado', 'Finalizados'],
              ['proximas', 'Próximas'],
            ] as const
          ).map(([value, label]) => {
            const active = filter === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`min-h-10 rounded px-1 text-[11px] font-bold uppercase tracking-wide ${
                  active ? 'bg-[#FF8C00] text-[#262626]' : 'bg-[#363636] text-neutral-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="px-4 py-4 max-w-2xl mx-auto space-y-2.5">
        {visibleServices.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-md p-6 text-center space-y-2">
            <p className="font-display font-bold text-lg uppercase text-[#262626]">
              Sin resultados
            </p>
            <p className="text-sm text-neutral-600">
              {services.length === 0
                ? 'Todavía no registraste servicios técnicos.'
                : 'No hay trabajos que coincidan con el filtro actual.'}
            </p>
          </div>
        ) : (
          visibleServices.map((service) => {
            const summary = computeChecklistSummary(service.checklist, service.sectors);
            const isBudget = resolveDocumentMode(service.documentMode) === 'presupuesto';
            const estimateTotal = isBudget
              ? calculateEstimate(service.estimate ?? { currency: 'ARS', items: [] }).totalMinor
              : 0;
            return (
              <article
                key={service.id}
                className="bg-white border border-neutral-300 rounded-md overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onOpenService(service)}
                  className="w-full text-left p-3.5 flex items-center justify-between gap-3 active:bg-neutral-50"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-neutral-500 tabular-nums">
                        {service.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                          service.status === 'finalizado'
                            ? 'bg-[#FF8C00] text-[#262626]'
                            : 'bg-[#262626] text-white'
                        }`}
                      >
                        {service.status === 'finalizado' ? 'Finalizado' : 'Borrador'}
                      </span>
                    </div>
                    <p className="font-bold text-[15px] text-[#262626] truncate">
                      {service.clientName || 'Sin cliente asignado'}
                    </p>
                    <p className="text-xs text-neutral-600 truncate tabular-nums">
                      {WORK_TYPE_LABELS[service.workType]} · {formatDisplayDate(service.date)}
                    </p>
                    {isBudget ? (
                      <p className="text-[11px] font-bold text-neutral-600 tabular-nums">
                        {ESTIMATE_STATUS_LABELS[resolveEstimateStatus(service)]} · {formatArsMinor(estimateTotal)}
                      </p>
                    ) : (
                      <p className="text-[11px] text-neutral-500 tabular-nums">
                        Checklist: {summary.reviewed}/{summary.total} ·{' '}
                        {summary.needsRepair > 0 ? `${summary.needsRepair} repar.` : 'Sin reparaciones'}
                      </p>
                    )}
                    {service.nextMaintenanceDate && (
                      <p className="inline-flex items-center rounded bg-[#FFF1DF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#8A4B00] tabular-nums">
                        Próximo: {formatDisplayDate(service.nextMaintenanceDate)}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-neutral-400 shrink-0" />
                </button>

                {!isBudget && (
                  <div className="border-t border-neutral-200 px-3 py-2">
                    <ChecklistStatusSummary compact counts={summary} />
                  </div>
                )}

                <div className="border-t border-neutral-200 bg-[#FAFAFA] px-3 py-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleQuickPdf(service)}
                    className="min-h-9 px-3 rounded bg-[#262626] text-[#FF8C00] text-xs font-bold uppercase tracking-wide flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {isBudget ? 'PDF presupuesto' : 'Generar PDF'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar servicio ${service.code}`}
                    onClick={() => setDeleteTarget(service)}
                    className="min-h-9 px-2.5 rounded border border-red-200 bg-red-50 text-red-700 text-xs font-bold uppercase flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar
                  </button>
                </div>
              </article>
            );
          })
        )}
      </main>

      <PdfPreviewModal
        pdf={pdfPreview}
        title={pdfTitle}
        shareText={pdfShareText}
        onClose={() => setPdfPreview(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Eliminar servicio"
        message={`¿Seguro que quieres eliminar el servicio ${deleteTarget?.code ?? ''} y sus fotografías asociadas?`}
        confirmLabel="Eliminar"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
