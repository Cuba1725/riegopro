import { useEffect, useState } from 'react';
import { useScopedLiveQuery } from '../hooks/useActiveDb';
import {
  ArrowLeft,
  CheckCircle2,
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
  convertEstimateToMaintenanceDraft,
  deleteService,
  duplicateServiceAsDraft,
  getService,
  reopenServiceAsDraft,
  saveService,
  updateEstimateStatus,
} from '../db/servicesRepo';
import { calculateEstimate } from '../services/estimateCalculations';
import { resolveEstimateLaborItems } from '../services/estimateCompatibility';
import { formatArsMinor } from '../services/currencyFormatting';
import {
  ESTIMATE_STATUS_LIST,
  ESTIMATE_STATUS_LABELS,
  resolveEstimateStatus,
} from '../services/estimateStatus';
import { generateDocumentReport, documentShareTextFor, documentTitleFor } from '../pdf/generateDocument';
import type { GeneratedPdf } from '../pdf/generateServiceReport';
import type { EstimateStatus, ServiceRecord } from '../types/domain';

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
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmConvert, setConfirmConvert] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const photos = useScopedLiveQuery(() => listPhotosByService(serviceId), [serviceId]) ?? [];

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
    if (!service || generatingPdf) return;
    setGeneratingPdf(true);
    setPdfError(null);
    try {
      const latestPhotos = await listPhotosByService(service.id);
      const includedContent = selectIncludedReportContent(service, latestPhotos);
      const generated = await generateDocumentReport(includedContent.service, includedContent.photos);
      setPdfPreview(generated);
    } catch (error) {
      setPdfError(
        error instanceof Error
          ? `No se pudo generar el PDF: ${error.message}`
          : 'No se pudo generar el PDF. Vuelve a intentar.'
      );
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleEstimateStatusChange = async (status: EstimateStatus) => {
    if (!service || statusBusy) return;
    setStatusBusy(true);
    try {
      const updated = await updateEstimateStatus(service.id, status);
      setService(updated);
    } finally {
      setStatusBusy(false);
    }
  };

  const handleConvertToMaintenance = async () => {
    if (!service) return;
    setConfirmConvert(false);
    const draft = await convertEstimateToMaintenanceDraft(service.id);
    onEditDraft(draft.id);
  };

  const handleNextMaintenanceChange = async (value: string) => {
    if (!service) return;
    const updated = await saveService({
      ...service,
      nextMaintenanceDate: value || undefined,
    });
    setService(updated);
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
        <p className="font-display font-semibold text-xl text-[#262626]">
          Servicio no encontrado
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-12 rounded-xl bg-[#FF8C00] px-6 text-sm font-semibold text-[#262626] active:bg-[#E07B00]"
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
        className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#DADADA] bg-[#F4F4F4] px-3 py-3 text-[#262626]"
        style={{ paddingTop: 'calc(0.75rem + var(--rp-safe-top))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label="Volver"
            onClick={onBack}
            className="flex min-h-10 min-w-10 items-center justify-center rounded-xl active:bg-[#E8E8E8]"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display font-semibold text-lg tabular-nums">
                {service.code}
              </h1>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FF8C00] text-[#262626] text-[10px] font-semibold ">
                <Lock className="w-3 h-3" />
                Finalizado
              </span>
            </div>
            <p className="truncate text-xs text-neutral-500">
              {service.clientName || 'Sin cliente'} · {formatDisplayDate(service.date)}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Eliminar servicio"
          onClick={() => setConfirmDelete(true)}
          className="flex min-h-10 min-w-10 items-center justify-center rounded-xl text-neutral-500 active:bg-red-50 active:text-red-600"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </header>

      <main className="px-4 py-4 max-w-2xl mx-auto space-y-4">
        {/* Acciones principales */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={generatingPdf}
            onClick={() => void handleGeneratePdf()}
            className="w-full min-h-14 rounded-xl bg-[#FF8C00] text-[#262626] font-semibold text-sm flex items-center justify-center gap-2 active:bg-[#E07B00]"
          >
            <FileText className="w-5 h-5" />
            {generatingPdf
              ? 'Generando PDF…'
              : resolveDocumentMode(service.documentMode) === 'presupuesto'
                ? 'Generar / compartir presupuesto'
                : 'Generar / compartir PDF'}
          </button>
          {pdfError && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {pdfError}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleDuplicate()}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D4D4D4] bg-[#F4F4F4] text-xs font-semibold text-[#262626] active:bg-[#E8E8E8]"
            >
              <Copy className="w-4 h-4" />
              Duplicar servicio
            </button>
            <button
              type="button"
              onClick={() => setConfirmReopen(true)}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D4D4D4] bg-[#F4F4F4] text-xs font-semibold text-[#262626] active:bg-[#E8E8E8]"
            >
              <FileEdit className="w-4 h-4 text-[#B25E00]" />
              Reabrir borrador
            </button>
          </div>
        </div>

        {/* Datos generales */}
        <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-1.5 text-sm">
          <h2 className="font-display font-semibold text-lg text-[#262626] border-b border-[#DADADA] pb-1.5 mb-2">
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

        {resolveDocumentMode(service.documentMode) === 'presupuesto' && (() => {
          const estimate = service.estimate ?? { currency: 'ARS' as const, items: [] };
          const calculation = calculateEstimate(estimate);
          const status = resolveEstimateStatus(service);
          const laborItems = resolveEstimateLaborItems(estimate).filter((item) => item.includedInDocument ?? true);
          const items = estimate.items.filter((item) => item.includedInDocument ?? true);
          const history = service.estimateStatusHistory ?? [];
          return (
            <>
              <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display font-semibold text-lg text-[#262626]">Estado del presupuesto</h2>
                  <span className="rounded bg-[#FF8C00] px-2 py-0.5 text-[10px] font-semibold text-[#262626]">
                    {ESTIMATE_STATUS_LABELS[status]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {ESTIMATE_STATUS_LIST.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      disabled={statusBusy}
                      onClick={() => void handleEstimateStatusChange(option.value)}
                      className={`min-h-10 rounded border px-2 text-[11px] font-semibold ${
                        status === option.value
                          ? 'border-[#FF8C00]/60 bg-[#FFF1DF] text-[#8A4B00] ring-1 ring-[#FF8C00]/50'
                          : 'border-[#DADADA] bg-[#F4F4F4] text-[#262626] active:bg-[#E8E8E8]'
                      } disabled:opacity-60`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {history.length > 0 && (
                  <p className="text-[11px] text-neutral-500 tabular-nums">
                    Último cambio: {formatDisplayDate(history[history.length - 1].at.slice(0, 10))}
                  </p>
                )}
                {status === 'aprobado' && (
                  <button
                    type="button"
                    onClick={() => setConfirmConvert(true)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FF8C00] px-3 text-xs font-semibold text-[#262626] active:bg-[#E07B00]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Crear servicio de mantenimiento desde este presupuesto
                  </button>
                )}
              </section>

              <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-3 text-sm">
                <h2 className="font-display font-semibold text-lg text-[#262626] border-b border-[#DADADA] pb-1.5">
                  Detalle del presupuesto
                </h2>
                {estimate.workDescription?.trim() && (
                  <p className="whitespace-pre-wrap text-[#262626]">{estimate.workDescription}</p>
                )}
                {items.length === 0 && laborItems.length === 0 ? (
                  <p className="text-neutral-500 italic">Sin conceptos incluidos.</p>
                ) : (
                  <div className="divide-y divide-[#DADADA]">
                    {items.map((item) => {
                      const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
                      return (
                        <div key={item.id} className="py-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#262626]">{item.description || '—'}</p>
                            <p className="text-xs text-neutral-500">
                              {item.kind === 'material' ? 'Material' : 'Trabajo'} · {item.quantity} {item.unit}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums whitespace-nowrap text-[#262626]">
                            {formatArsMinor(line?.subtotalMinor ?? 0)}
                          </span>
                        </div>
                      );
                    })}
                    {laborItems.map((item) => {
                      const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
                      return (
                        <div key={item.id} className="py-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#262626]">{item.description || '—'}</p>
                            <p className="text-xs text-neutral-500">Mano de obra</p>
                          </div>
                          <span className="font-semibold tabular-nums whitespace-nowrap text-[#262626]">
                            {formatArsMinor(line?.subtotalMinor ?? 0)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                <dl className="space-y-1.5 border-t border-[#DADADA] pt-2 text-sm tabular-nums">
                  <div className="flex justify-between gap-3"><dt className="text-neutral-600">Subtotal</dt><dd>{formatArsMinor(calculation.subtotalMinor)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-neutral-600">Descuento</dt><dd>− {formatArsMinor(calculation.discountMinor)}</dd></div>
                  {calculation.taxMinor > 0 && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-neutral-600">{estimate.taxLabel?.trim() || 'Impuestos'} ({calculation.taxPercentBasisPoints / 100} %)</dt>
                      <dd>{formatArsMinor(calculation.taxMinor)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 border-t border-[#DADADA] pt-2 text-base font-semibold">
                    <dt>Total</dt><dd>{formatArsMinor(calculation.totalMinor)}</dd>
                  </div>
                  {calculation.advanceMinor > 0 && (
                    <>
                      <div className="flex justify-between gap-3"><dt className="text-neutral-600">Seña / anticipo</dt><dd>− {formatArsMinor(calculation.advanceMinor)}</dd></div>
                      <div className="flex justify-between gap-3 font-semibold"><dt>Saldo a abonar</dt><dd>{formatArsMinor(calculation.balanceMinor)}</dd></div>
                    </>
                  )}
                </dl>
                {estimate.paymentTerms?.trim() && (
                  <p className="text-xs text-neutral-600"><strong>Forma de pago:</strong> {estimate.paymentTerms}</p>
                )}
                {estimate.commercialObservations?.trim() && (
                  <p className="text-xs text-neutral-600 whitespace-pre-wrap"><strong>Observaciones:</strong> {estimate.commercialObservations}</p>
                )}
                {estimate.validityDays ? (
                  <p className="text-xs text-neutral-600">Validez: {estimate.validityDays} días</p>
                ) : null}
              </section>
            </>
          );
        })()}

        <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-2">
          <h2 className="font-display font-semibold text-lg text-[#262626]">Próximo mantenimiento</h2>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Fecha del próximo mantenimiento"
              value={service.nextMaintenanceDate ?? ''}
              onChange={(event) => void handleNextMaintenanceChange(event.target.value)}
              className="flex-1 min-h-11 rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 text-sm tabular-nums focus:border-[#FF8C00] focus:bg-[#F4F4F4] focus:outline-none"
            />
            {service.nextMaintenanceDate && (
              <button
                type="button"
                onClick={() => void handleNextMaintenanceChange('')}
                className="min-h-11 rounded-xl border border-[#DADADA] px-3 text-xs font-semibold text-neutral-600 active:bg-neutral-100"
              >
                Quitar
              </button>
            )}
          </div>
        </section>

        {service.clientSignature?.dataUrl && (
          <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-2">
            <h2 className="font-display font-semibold text-lg text-[#262626]">Conformidad del cliente</h2>
            <img src={service.clientSignature.dataUrl} alt="Firma del cliente" className="h-28 w-full max-w-xs rounded-xl border border-[#DADADA] bg-[#F4F4F4] object-contain" />
            <p className="text-xs text-neutral-600">
              {service.clientSignature.signerName || 'Cliente'} · {formatDisplayDate(service.clientSignature.signedAt.slice(0, 10))}
            </p>
          </section>
        )}

        {/* Métricas */}
        <section className="space-y-2" aria-label="Resumen del checklist">
          <ChecklistStatusSummary counts={summary} />
          <p className="text-right text-xs font-semibold text-neutral-600 tabular-nums">
            Progreso revisado: {summary.reviewed}/{summary.total} · {summary.percentReviewed}%
          </p>
        </section>

        {/* Checklist resumen */}
        <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl overflow-hidden">
          <div className="border-b border-[#DADADA] bg-[#EEEEEE] px-3.5 py-2.5 text-[#262626]">
            <h2 className="font-display text-lg font-semibold">Checklist técnico</h2>
          </div>
          <div className="divide-y divide-[#DADADA]">
            {service.checklist.map((cat) => {
              const categoryStats = computeCategoryStats(cat);
              return (
                <div key={cat.key} className="p-3 space-y-2">
                  <p className="font-display font-semibold text-base text-[#262626]">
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
                <p className="font-display font-semibold text-base text-[#262626]">
                  E. Sectores ({service.sectors.length})
                </p>
                {service.sectors.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[#DADADA] bg-[#EEEEEE] p-2.5 text-xs space-y-1"
                  >
                    <p className="font-semibold text-sm text-[#262626]">{s.nameOrNumber}</p>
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
        <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-3 text-sm">
          <h2 className="font-display font-semibold text-lg text-[#262626] border-b border-[#DADADA] pb-1.5">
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
              <p className="text-xs font-semibold text-neutral-500">{label}</p>
              <p className="text-[#262626] whitespace-pre-wrap mt-0.5">
                {text.trim() || 'Sin observaciones registradas.'}
              </p>
            </div>
          ))}
        </section>

        {/* Materiales */}
        <section className="bg-[#F4F4F4] border border-[#DADADA] rounded-2xl p-3.5 space-y-2 text-sm">
          <h2 className="font-display font-semibold text-lg text-[#262626] border-b border-[#DADADA] pb-1.5">
            Materiales utilizados ({service.materials.length})
          </h2>
          {service.materials.length === 0 ? (
            <p className="text-neutral-500 italic">No se registraron materiales.</p>
          ) : (
            <div className="divide-y divide-[#DADADA]">
              {service.materials.map((m) => (
                <div key={m.id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#262626]">{m.description}</p>
                    {m.observation && <p className="text-xs text-neutral-600">{m.observation}</p>}
                  </div>
                  <span className="font-semibold tabular-nums text-[#262626] whitespace-nowrap">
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
            <h2 className="font-display font-semibold text-lg text-[#262626]">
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
        title={documentTitleFor(service)}
        shareText={documentShareTextFor(service)}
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
        open={confirmConvert}
        title="Crear servicio de mantenimiento"
        destructive={false}
        message="Se creará un nuevo borrador de mantenimiento con los datos del cliente, la descripción del trabajo y los materiales del presupuesto. El presupuesto original se conserva sin cambios."
        confirmLabel="Crear borrador"
        onConfirm={() => void handleConvertToMaintenance()}
        onCancel={() => setConfirmConvert(false)}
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
