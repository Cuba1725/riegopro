import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Copy,
  FileEdit,
  FileText,
  Lock,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ChecklistStatusSummary } from '../components/ChecklistStatusSummary';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { PhotosSection } from '../components/PhotosSection';
import { StatusBadge } from '../components/StatusSelector';
import {
  WORK_TYPE_LABELS,
  computeCategoryStats,
  computeChecklistSummary,
  formatDisplayDate,
} from '../constants/checklist';
import { listPhotosByService } from '../db/photosRepo';
import { selectIncludedReportContent } from '../services/documentInclusion';
import { resolveDocumentMode } from '../services/documentCompatibility';
import {
  deleteService,
  duplicateServiceAsDraft,
  getService,
  reopenServiceAsDraft,
} from '../db/servicesRepo';
import { generateServiceReport, type GeneratedPdf } from '../pdf/generateServiceReport';
import type { ServiceRecord } from '../types/domain';

interface ServiceDetailPageProps {
  serviceId: string;
  onBack: () => void;
  onEditDraft: (serviceId: string) => void;
  onDeleted: () => void;
}

export function ServiceDetailPage({
  serviceId,
  onBack,
  onEditDraft,
  onDeleted,
}: ServiceDetailPageProps) {
  const [service, setService] = useState<ServiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdf | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const photos = useLiveQuery(() => listPhotosByService(serviceId), [serviceId]) ?? [];

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getService(serviceId).then((loaded) => {
      if (!active) return;
      setService(loaded ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [serviceId]);

  const handleGeneratePdf = async () => {
    if (!service) return;
    if (resolveDocumentMode(service.documentMode) === 'presupuesto') return;
    setGeneratingPdf(true);
    try {
      const latestPhotos = await listPhotosByService(service.id);
      const includedContent = selectIncludedReportContent(service, latestPhotos);
      const generated = await generateServiceReport(includedContent.service, includedContent.photos);
      setPdfPreview(generated);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleReopen = async () => {
    setConfirmReopen(false);
    const reopened = await reopenServiceAsDraft(serviceId);
    onEditDraft(reopened.id);
  };

  const handleDuplicate = async () => {
    const duplicate = await duplicateServiceAsDraft(serviceId);
    onEditDraft(duplicate.id);
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    await deleteService(serviceId);
    onDeleted();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F4F4] text-sm text-neutral-600">
        Cargando informe…
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F4F4] p-6 space-y-4">
        <p className="font-display font-bold text-xl uppercase text-[#262626]">
          Servicio no encontrado
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-12 px-6 rounded bg-[#262626] text-white font-bold text-sm uppercase"
        >
          Volver
        </button>
      </div>
    );
  }

  const summary = computeChecklistSummary(service.checklist, service.sectors);

  return (
    <div className="min-h-screen bg-[#F4F4F4] pb-24">
      <header
        className="sticky top-0 z-20 bg-[#262626] text-white px-3 py-3 border-b-2 border-[#FF8C00] flex items-center justify-between gap-2"
        style={{ paddingTop: 'calc(0.75rem + var(--rp-safe-top))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label="Volver"
            onClick={onBack}
            className="min-h-10 min-w-10 rounded flex items-center justify-center active:bg-neutral-700"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display font-bold text-lg uppercase tabular-nums">
                {service.code}
              </h1>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FF8C00] text-[#262626] text-[10px] font-bold uppercase">
                <Lock className="w-3 h-3" />
                Finalizado
              </span>
            </div>
            <p className="text-xs text-neutral-300 truncate">
              {service.clientName || 'Sin cliente'} · {formatDisplayDate(service.date)}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Eliminar servicio"
          onClick={() => setConfirmDelete(true)}
          className="min-h-10 min-w-10 rounded flex items-center justify-center text-neutral-300 active:text-red-300"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </header>

      <main className="px-4 py-4 max-w-2xl mx-auto space-y-4">
        {/* Acciones principales */}
        <div className="space-y-2.5">
          {resolveDocumentMode(service.documentMode) === 'presupuesto' ? (
            <p className="rounded border border-neutral-300 bg-white p-3 text-center text-xs font-medium text-neutral-600">El PDF de presupuesto se incorporará en una implementación posterior.</p>
          ) : (
            <button
              type="button"
              disabled={generatingPdf}
              onClick={() => void handleGeneratePdf()}
              className="w-full min-h-14 rounded-md bg-[#FF8C00] text-[#262626] border-2 border-[#262626] font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 active:bg-[#E07B00]"
            >
              <FileText className="w-5 h-5" />
              {generatingPdf ? 'Generando PDF…' : 'Generar / compartir PDF'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleDuplicate()}
              className="min-h-11 rounded-md bg-white border border-neutral-400 text-[#262626] font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 active:bg-neutral-100"
            >
              <Copy className="w-4 h-4" />
              Duplicar servicio
            </button>
            <button
              type="button"
              onClick={() => setConfirmReopen(true)}
              className="min-h-11 rounded-md bg-[#262626] text-white font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 active:bg-neutral-700"
            >
              <FileEdit className="w-4 h-4 text-[#FF8C00]" />
              Reabrir borrador
            </button>
          </div>
        </div>

        {/* Datos generales */}
        <section className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-1.5 text-sm">
          <h2 className="font-display font-bold text-lg uppercase text-[#262626] border-b border-neutral-200 pb-1.5 mb-2">
            Datos de la intervención
          </h2>
          <p>
            <span className="text-neutral-500">Cliente:</span> <strong>{service.clientName}</strong>
          </p>
          <p>
            <span className="text-neutral-500">Teléfono:</span> {service.phone || '—'}
          </p>
          <p>
            <span className="text-neutral-500">Dirección:</span> {service.address || '—'}
            {service.locality ? `, ${service.locality}` : ''}
          </p>
          <p>
            <span className="text-neutral-500">Tipo:</span> {WORK_TYPE_LABELS[service.workType]}
          </p>
          <p>
            <span className="text-neutral-500">Técnico:</span> {service.technician}
          </p>
        </section>

        {/* Métricas */}
        <section className="space-y-2" aria-label="Resumen del checklist">
          <ChecklistStatusSummary counts={summary} />
          <p className="text-right text-xs font-bold text-neutral-600 tabular-nums">
            Progreso revisado: {summary.reviewed}/{summary.total} · {summary.percentReviewed}%
          </p>
        </section>

        {/* Checklist resumen */}
        <section className="bg-white border border-neutral-300 rounded-md overflow-hidden">
          <div className="bg-[#262626] text-white px-3.5 py-2.5">
            <h2 className="font-display font-bold text-lg uppercase">Checklist técnico</h2>
          </div>
          <div className="divide-y divide-neutral-200">
            {service.checklist.map((cat) => {
              const categoryStats = computeCategoryStats(cat);
              return (
                <div key={cat.key} className="p-3 space-y-2">
                  <p className="font-display font-bold text-base uppercase text-[#262626]">
                    {cat.key}. {cat.title} · {categoryStats.reviewed}/{categoryStats.total}
                  </p>
                  <ChecklistStatusSummary
                    compact
                    counts={categoryStats}
                    label={`Estados técnicos de ${cat.title}`}
                  />
                  <div className="space-y-1.5">
                    {cat.items.map((item) => (
                      <div key={item.id} className="text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#262626]">
                            <strong className="text-neutral-500 mr-1">{item.id}</strong>
                            {item.label}
                          </span>
                          <StatusBadge status={item.status} />
                        </div>
                        {item.observation && (
                          <p className="text-neutral-600 italic pl-4">{item.observation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {service.sectors.length > 0 && (
              <div className="p-3 space-y-2">
                <p className="font-display font-bold text-base uppercase text-[#262626]">
                  E. Sectores ({service.sectors.length})
                </p>
                {service.sectors.map((s) => (
                  <div
                    key={s.id}
                    className="rounded border border-neutral-200 bg-[#FAFAFA] p-2.5 text-xs space-y-1"
                  >
                    <p className="font-bold text-sm text-[#262626]">{s.nameOrNumber}</p>
                    <p className="text-neutral-600 tabular-nums">
                      Presión: {s.pressure || '—'} · Caudal: {s.flow || '—'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <span className="text-neutral-500">Activación:</span>
                      <StatusBadge status={s.activation} />
                      <span className="text-neutral-500">Func.:</span>
                      <StatusBadge status={s.operation} />
                      <span className="text-neutral-500">Unif.:</span>
                      <StatusBadge status={s.uniformity} />
                    </div>
                    {s.observations && <p className="text-neutral-600 italic">{s.observations}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Diagnóstico */}
        <section className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-3 text-sm">
          <h2 className="font-display font-bold text-lg uppercase text-[#262626] border-b border-neutral-200 pb-1.5">
            Diagnóstico y observaciones
          </h2>
          {(
            [
              ['Diagnóstico general', service.diagnosis.general],
              ['Problemas detectados', service.diagnosis.problemsDetected],
              ['Reparaciones realizadas', service.diagnosis.repairsPerformed],
              ['Trabajos pendientes', service.diagnosis.pendingWork],
              ['Recomendaciones técnicas', service.diagnosis.recommendations],
            ] as const
          ).map(([label, text]) => (
            <div key={label}>
              <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">{label}</p>
              <p className="text-[#262626] whitespace-pre-wrap mt-0.5">
                {text.trim() || 'Sin observaciones registradas.'}
              </p>
            </div>
          ))}
        </section>

        {/* Materiales */}
        <section className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-2 text-sm">
          <h2 className="font-display font-bold text-lg uppercase text-[#262626] border-b border-neutral-200 pb-1.5">
            Materiales utilizados ({service.materials.length})
          </h2>
          {service.materials.length === 0 ? (
            <p className="text-neutral-500 italic">No se registraron materiales.</p>
          ) : (
            <div className="divide-y divide-neutral-200">
              {service.materials.map((m) => (
                <div key={m.id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#262626]">{m.description}</p>
                    {m.observation && <p className="text-xs text-neutral-600">{m.observation}</p>}
                  </div>
                  <span className="font-bold tabular-nums text-[#262626] whitespace-nowrap">
                    {m.quantity} {m.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Fotos */}
        {photos.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg uppercase text-[#262626]">
              Fotografías ({photos.length})
            </h2>
            <PhotosSection
              serviceId={service.id}
              photos={photos}
              disabled
              onPhotosChanged={() => undefined}
            />
          </section>
        )}
      </main>

      <PdfPreviewModal
        pdf={pdfPreview}
        title={`Informe Técnico ${service.code}`}
        shareText={`RiegoPro - Informe técnico ${service.code} (${service.clientName})`}
        onClose={() => setPdfPreview(null)}
      />

      <ConfirmDialog
        open={confirmReopen}
        title="Reabrir como borrador"
        destructive={false}
        message="Este servicio volverá a ser editable para realizar correcciones. ¿Deseas reabrirlo?"
        confirmLabel="Reabrir"
        onConfirm={() => void handleReopen()}
        onCancel={() => setConfirmReopen(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar servicio"
        message="Se eliminará definitivamente este servicio y sus fotografías asociadas."
        confirmLabel="Eliminar"
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
