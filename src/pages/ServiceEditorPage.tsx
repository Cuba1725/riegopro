import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MapPin,
  Package,
  Plus,
  Save,
  Stethoscope,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ChecklistSection } from '../components/ChecklistSection';
import { ChecklistStatusSummary } from '../components/ChecklistStatusSummary';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IncludeInDocumentToggle } from '../components/IncludeInDocumentToggle';
import { MaterialsSection } from '../components/MaterialsSection';
import { PdfPreviewModal } from '../components/PdfPreviewModal';
import { PhotosSection } from '../components/PhotosSection';
import {
  DEFAULT_TECHNICIAN,
  WORK_TYPES,
  WORK_TYPE_LABELS,
  computeChecklistSummary,
  formatTimeShort,
} from '../constants/checklist';
import { createClientWithProperty } from '../db/clientsRepo';
import { db } from '../db/database';
import { listPhotosByService } from '../db/photosRepo';
import { deleteService, finalizeService, getService } from '../db/servicesRepo';
import { useAutosave } from '../hooks/useAutosave';
import { selectIncludedReportContent } from '../services/documentInclusion';
import { applyClientSelection, applyPropertySelection, saveBeforeExit } from '../services/serviceEditorData';
import { generateServiceReport, type GeneratedPdf } from '../pdf/generateServiceReport';
import type {
  CheckStatus,
  ChecklistCategoryKey,
  Client,
  MaterialItem,
  Property,
  SectorCheck,
  ServiceDiagnosis,
  ServiceDiagnosisSection,
  ServiceEditorTab,
  ServiceRecord,
  WorkType,
} from '../types/domain';

interface ServiceEditorPageProps {
  serviceId: string;
  initialTab?: ServiceEditorTab;
  onBack: () => void;
  onFinalized: (serviceId: string) => void;
  onDeleted: () => void;
}

const EDITOR_TABS: ReadonlyArray<{
  key: ServiceEditorTab;
  label: string;
  Icon: typeof ClipboardCheck;
}> = [
  { key: 'datos', label: 'Datos', Icon: MapPin },
  { key: 'checklist', label: 'Checklist', Icon: ClipboardCheck },
  { key: 'diagnostico', label: 'Diagnóstico', Icon: Stethoscope },
  { key: 'materiales', label: 'Materiales', Icon: Package },
  { key: 'fotos', label: 'Fotos', Icon: Camera },
  { key: 'cierre', label: 'PDF', Icon: FileText },
];

export function ServiceEditorPage({
  serviceId,
  initialTab = 'datos',
  onBack,
  onFinalized,
  onDeleted,
}: ServiceEditorPageProps) {
  const [service, setService] = useState<ServiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ServiceEditorTab>(initialTab);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdf | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);

  // Creación rápida inline de cliente
  const [showNewClientForm, setShowNewClientForm] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientAddress, setNewClientAddress] = useState('');
  const [newClientLocality, setNewClientLocality] = useState('');
  const [creatingQuickClient, setCreatingQuickClient] = useState(false);
  const [leavingEditor, setLeavingEditor] = useState(false);

  // Fotos reactivas desde IndexedDB
  const [photoRefreshKey, setPhotoRefreshKey] = useState(0);
  const photos =
    useLiveQuery(
      () => listPhotosByService(serviceId),
      [serviceId, photoRefreshKey]
    ) ?? [];

  const clients =
    useLiveQuery(async () => {
      const all = await db.clients.toArray();
      return all.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, []) ?? [];

  const clientProperties =
    useLiveQuery(async () => {
      if (!service?.clientId) return [] as Property[];
      const items = await db.properties.where('clientId').equals(service.clientId).toArray();
      return items.sort((a, b) => a.label.localeCompare(b.label, 'es'));
    }, [service?.clientId]) ?? [];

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

  const { saveStatus, lastSavedAt, scheduleSave, flush } = useAutosave(
    service,
    service !== null && service.status === 'borrador'
  );

  const patchService = (updater: (prev: ServiceRecord) => ServiceRecord) => {
    setService((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      scheduleSave(next);
      return next;
    });
  };

  const handleSelectClient = (clientId: string) => {
    const found: Client | undefined = clients.find((c) => c.id === clientId);
    patchService((prev) => applyClientSelection(prev, found));
    setErrorMsg(null);
  };

  const handleSelectProperty = (propertyId: string) => {
    const found = clientProperties.find(
      (p) => p.id === propertyId && p.clientId === service?.clientId
    );
    patchService((prev) => applyPropertySelection(prev, found));
  };

  const handleCreateQuickClient = async () => {
    if (!newClientName.trim()) {
      setErrorMsg('Ingresa al menos el nombre del cliente.');
      return;
    }
    setErrorMsg(null);
    setCreatingQuickClient(true);
    try {
      const created = await createClientWithProperty({
        name: newClientName,
        phone: newClientPhone,
        property: newClientAddress.trim()
          ? { label: 'Principal', address: newClientAddress, locality: newClientLocality }
          : undefined,
      });
      patchService((prev) => ({
        ...prev,
        clientId: created.client.id,
        clientName: created.client.name,
        phone: created.client.phone,
        propertyId: created.property?.id,
        propertyLabel: created.property?.label,
        address: created.property?.address ?? '',
        locality: created.property?.locality ?? '',
      }));
      setNewClientName('');
      setNewClientPhone('');
      setNewClientAddress('');
      setNewClientLocality('');
      setShowNewClientForm(false);
    } catch (error) {
      setErrorMsg(error instanceof Error ? `No se pudo crear el cliente y su propiedad: ${error.message}. Puedes reintentar.` : 'No se pudo crear el cliente y su propiedad. Revisa los datos e intenta nuevamente.');
    } finally {
      setCreatingQuickClient(false);
    }
  };

  const handleChecklistStatus = (
    categoryKey: ChecklistCategoryKey,
    itemId: string,
    status: CheckStatus
  ) => {
    patchService((prev) => ({
      ...prev,
      checklist: prev.checklist.map((cat) =>
        cat.key !== categoryKey
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) => (item.id === itemId ? { ...item, status } : item)),
            }
      ),
    }));
  };

  const handleChecklistObservation = (
    categoryKey: ChecklistCategoryKey,
    itemId: string,
    observation: string
  ) => {
    patchService((prev) => ({
      ...prev,
      checklist: prev.checklist.map((cat) =>
        cat.key !== categoryKey
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId ? { ...item, observation } : item
              ),
            }
      ),
    }));
  };

  const handleChecklistInclusion = (
    categoryKey: ChecklistCategoryKey,
    itemId: string,
    includedInDocument: boolean
  ) => {
    patchService((prev) => ({
      ...prev,
      checklist: prev.checklist.map((cat) =>
        cat.key !== categoryKey
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId ? { ...item, includedInDocument } : item
              ),
            }
      ),
    }));
  };

  const handleSectorsChange = (nextSectors: SectorCheck[]) => {
    patchService((prev) => ({ ...prev, sectors: nextSectors }));
  };

  const handleDiagnosisChange = (field: keyof ServiceDiagnosis, value: string) => {
    patchService((prev) => ({
      ...prev,
      diagnosis: { ...prev.diagnosis, [field]: value },
    }));
  };

  const handleDiagnosisInclusion = (field: ServiceDiagnosisSection, included: boolean) => {
    patchService((prev) => ({
      ...prev,
      diagnosis: {
        ...prev.diagnosis,
        includedSections: {
          ...prev.diagnosis.includedSections,
          [field]: included,
        },
      },
    }));
  };

  const handleMaterialsChange = (materials: MaterialItem[]) => {
    patchService((prev) => ({ ...prev, materials }));
  };

  const handleGeneratePdf = async () => {
    if (!service) return;
    setErrorMsg(null);
    setGeneratingPdf(true);
    try {
      await flush();
      const latestPhotos = await listPhotosByService(service.id);
      const latestService = (await getService(service.id)) ?? service;
      const includedContent = selectIncludedReportContent(latestService, latestPhotos);
      const generated = await generateServiceReport(includedContent.service, includedContent.photos);
      setPdfPreview(generated);
    } catch (error) {
      setErrorMsg(error instanceof Error ? `No se pudo guardar o generar el PDF: ${error.message}. Reintenta la operación.` : 'No se pudo guardar o generar el PDF. Reintenta la operación.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleRequestFinalize = () => {
    if (!service) return;
    if (!service.clientId || !service.clientName.trim()) {
      setActiveTab('datos');
      setErrorMsg('Debes asignar o crear un cliente antes de finalizar el servicio.');
      return;
    }
    setErrorMsg(null);
    setConfirmFinalizeOpen(true);
  };

  const handleConfirmFinalize = async () => {
    if (!service) return;
    setConfirmFinalizeOpen(false);
    try {
      await flush();
      const finalized = await finalizeService(service);
      setService(finalized);
      onFinalized(finalized.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar el servicio.');
    }
  };

  const handleSaveAndBack = async () => {
    if (leavingEditor) return;
    setLeavingEditor(true);
    try {
      await saveBeforeExit(flush, onBack);
    } catch (error) {
      setErrorMsg(error instanceof Error ? `No se pudieron guardar los últimos cambios. Reintenta antes de salir. ${error.message}` : 'No se pudieron guardar los últimos cambios. Reintenta antes de salir.');
    } finally {
      setLeavingEditor(false);
    }
  };

  const handleRetrySave = async () => {
    try {
      await flush();
      setErrorMsg(null);
    } catch (error) {
      setErrorMsg(error instanceof Error ? `No se pudo guardar: ${error.message}. Puedes reintentar.` : 'No se pudo guardar. Puedes reintentar.');
    }
  };

  useEffect(() => {
    const requestExit = () => void handleSaveAndBack();
    window.addEventListener('riegopro:request-editor-exit', requestExit);
    return () => window.removeEventListener('riegopro:request-editor-exit', requestExit);
  }, [handleSaveAndBack]);

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    await deleteService(serviceId);
    onDeleted();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F4F4] text-sm font-medium text-neutral-600">
        Cargando servicio…
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F4F4] p-6 text-center space-y-4">
        <p className="font-display font-bold text-xl uppercase text-[#262626]">
          Servicio no encontrado
        </p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-12 px-6 rounded-md bg-[#262626] text-white font-bold uppercase text-sm"
        >
          Volver
        </button>
      </div>
    );
  }

  const summary = computeChecklistSummary(service.checklist, service.sectors);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F4F4]">
      {/* Header fijo con progreso y estado de autoguardado */}
      <header
        className="sticky top-0 z-20 bg-[#262626] text-white border-b-2 border-[#FF8C00]"
        style={{ paddingTop: 'var(--rp-safe-top)' }}
      >
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Volver"
              disabled={leavingEditor}
              onClick={() => void handleSaveAndBack()}
              className="min-h-10 min-w-10 rounded flex items-center justify-center text-white active:bg-neutral-700 shrink-0 disabled:opacity-50"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-lg uppercase tracking-wide tabular-nums">
                  {service.code}
                </h1>
                <span className="px-1.5 py-0.5 rounded bg-[#FF8C00] text-[#262626] text-[10px] font-bold uppercase">
                  Borrador
                </span>
              </div>
              <p className="text-[11px] text-neutral-300 truncate">
                {saveStatus === 'saving' && 'Guardando cambios…'}
                {saveStatus === 'saved' &&
                  `Guardado offline${lastSavedAt ? ` · ${formatTimeShort(lastSavedAt)}` : ''}`}
                {saveStatus === 'error' && 'Error al guardar en dispositivo · reintentar'}
                {saveStatus === 'idle' && 'Autoguardado local activo'}
              </p>
              {saveStatus === 'error' && (
                <button
                  type="button"
                  onClick={() => void handleRetrySave()}
                  className="text-[11px] font-bold text-[#FF8C00] underline"
                >
                  Reintentar guardado
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            aria-label="Eliminar borrador"
            onClick={() => setConfirmDeleteOpen(true)}
            className="min-h-10 min-w-10 rounded flex items-center justify-center text-neutral-300 active:bg-red-900/50 active:text-red-300 shrink-0"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de progreso del checklist */}
        <div className="px-3 pb-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-neutral-300 tabular-nums">
            <span>
              Checklist: <strong className="text-white">{summary.reviewed}</strong>/{summary.total}{' '}
              revisados
            </span>
            <span className="font-bold text-[#FF8C00]">{summary.percentReviewed}%</span>
          </div>
          <div className="h-1.5 bg-neutral-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF8C00] transition-all duration-200"
              style={{ width: `${summary.percentReviewed}%` }}
            />
          </div>
        </div>

        {/* Pestañas de navegación del editor */}
        <div className="flex overflow-x-auto no-scrollbar border-t border-neutral-700 bg-[#1F1F1F]">
          {EDITOR_TABS.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  void flush().catch((error) => {
                    setErrorMsg(error instanceof Error ? `No se pudieron guardar los cambios: ${error.message}. Puedes reintentar.` : 'No se pudieron guardar los cambios. Puedes reintentar.');
                  });
                  setActiveTab(key);
                }}
                className={`flex-1 min-w-[74px] min-h-[50px] px-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold uppercase tracking-wide border-b-2 transition-colors ${
                  active
                    ? 'border-[#FF8C00] text-[#FF8C00] bg-[#262626]'
                    : 'border-transparent text-neutral-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="whitespace-nowrap">
                  {label}
                  {key === 'fotos' && photos.length > 0 ? ` (${photos.length})` : ''}
                  {key === 'materiales' && service.materials.length > 0
                    ? ` (${service.materials.length})`
                    : ''}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Contenido de la pestaña activa */}
      <main
        className="flex-1 px-4 py-4 max-w-2xl w-full mx-auto space-y-4"
        style={{ paddingBottom: 'calc(2.5rem + var(--rp-safe-bottom))' }}
      >
        {errorMsg && (
          <div className="bg-red-50 border-l-4 border-red-700 rounded p-3 text-sm font-medium text-red-800 flex items-start gap-2">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* TAB 1: DATOS */}
        {activeTab === 'datos' && (
          <div className="space-y-4">
            <section className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg uppercase text-[#262626]">
                  Cliente
                </h2>
                <button
                  type="button"
                  disabled={creatingQuickClient}
                  onClick={() => setShowNewClientForm((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#262626] text-[#FF8C00] text-xs font-bold uppercase tracking-wide disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showNewClientForm ? 'Cerrar' : 'Nuevo rápido'}
                </button>
              </div>

              {showNewClientForm ? (
                <div className="rounded border-2 border-[#FF8C00] bg-[#FFF8EE] p-3 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#262626]">
                    Registrar cliente y propiedad
                  </p>
                  <input
                    type="text"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="Nombre o razón social *"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="tel"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    placeholder="Teléfono"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={newClientAddress}
                    onChange={(e) => setNewClientAddress(e.target.value)}
                    placeholder="Dirección de la propiedad"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="text"
                    value={newClientLocality}
                    onChange={(e) => setNewClientLocality(e.target.value)}
                    placeholder="Localidad"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm"
                  />
                  <button
                    type="button"
                    disabled={creatingQuickClient}
                    onClick={() => void handleCreateQuickClient()}
                    className="w-full min-h-11 rounded bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    {creatingQuickClient ? 'Guardando…' : 'Guardar y asignar'}
                  </button>
                </div>
              ) : (
                <select
                  value={service.clientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                  className="w-full min-h-12 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm font-medium text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                >
                  <option value="">Seleccionar cliente…</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? ` · ${c.phone}` : ''}
                    </option>
                  ))}
                </select>
              )}

              {clientProperties.length > 0 && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Propiedad registrada
                  </label>
                  <select
                    value={service.propertyId ?? ''}
                    onChange={(e) => handleSelectProperty(e.target.value)}
                    className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                  >
                    <option value="">Elegir propiedad guardada…</option>
                    {clientProperties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} — {p.address}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    value={service.phone}
                    onChange={(e) => patchService((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="Ej: 11 5555-1234"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm tabular-nums focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Localidad
                  </label>
                  <input
                    type="text"
                    value={service.locality}
                    onChange={(e) => patchService((p) => ({ ...p, locality: e.target.value }))}
                    placeholder="Ciudad / barrio"
                    className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                  Dirección del trabajo
                </label>
                <input
                  type="text"
                  value={service.address}
                  onChange={(e) => patchService((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Calle y altura"
                  className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                />
              </div>
            </section>

            <section className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-3">
              <h2 className="font-display font-bold text-lg uppercase text-[#262626]">
                Datos del servicio
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={service.date}
                    onChange={(e) => patchService((p) => ({ ...p, date: e.target.value }))}
                    className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm tabular-nums focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Técnico responsable
                  </label>
                  <input
                    type="text"
                    value={DEFAULT_TECHNICIAN}
                    readOnly
                    className="w-full min-h-11 rounded border border-neutral-300 bg-neutral-100 px-3 text-sm font-bold text-[#262626] cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-2">
                  Tipo de trabajo
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {WORK_TYPES.map((wt) => {
                    const selected = service.workType === wt.value;
                    return (
                      <button
                        key={wt.value}
                        type="button"
                        onClick={() =>
                          patchService((p) => ({ ...p, workType: wt.value as WorkType }))
                        }
                        className={`min-h-12 px-2.5 py-2 rounded border text-xs font-bold leading-tight text-center transition-colors ${
                          selected
                            ? 'bg-[#262626] text-[#FF8C00] border-[#262626] ring-2 ring-[#FF8C00]'
                            : 'bg-[#F4F4F4] text-[#262626] border-neutral-300'
                        }`}
                      >
                        {wt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <button
              type="button"
              onClick={() => setActiveTab('checklist')}
              className="w-full min-h-12 rounded-md bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide"
            >
              Continuar al Checklist →
            </button>
          </div>
        )}

        {/* TAB 2: CHECKLIST */}
        {activeTab === 'checklist' && (
          <div className="space-y-3">
            <ChecklistSection
              checklist={service.checklist}
              sectors={service.sectors}
              onUpdateItemStatus={handleChecklistStatus}
              onUpdateItemObservation={handleChecklistObservation}
              onUpdateItemInclusion={handleChecklistInclusion}
              onChangeSectors={handleSectorsChange}
            />
            <button
              type="button"
              onClick={() => setActiveTab('diagnostico')}
              className="w-full min-h-12 rounded-md bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide"
            >
              Continuar a Diagnóstico →
            </button>
          </div>
        )}

        {/* TAB 3: DIAGNÓSTICO */}
        {activeTab === 'diagnostico' && (
          <div className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-4">
            <h2 className="font-display font-bold text-lg uppercase text-[#262626]">
              Diagnóstico y observaciones
            </h2>

            {(
              [
                ['general', 'Diagnóstico general', 'Estado general del sistema de riego...'],
                [
                  'problemsDetected',
                  'Problemas detectados',
                  'Fugas, fallas de presión, válvulas trabadas...',
                ],
                [
                  'repairsPerformed',
                  'Reparaciones realizadas',
                  'Ajustes, recambios o limpiezas efectuadas...',
                ],
                [
                  'pendingWork',
                  'Trabajos pendientes',
                  'Intervenciones recomendadas para próxima visita...',
                ],
                [
                  'recommendations',
                  'Recomendaciones técnicas',
                  'Sugerencias de uso, programación o mantenimiento...',
                ],
              ] as const
            ).map(([field, label, placeholder]) => (
              <div key={field} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600">
                    {label}
                  </label>
                  <IncludeInDocumentToggle
                    compact
                    included={service.diagnosis.includedSections?.[field] ?? true}
                    label={`Incluir ${label.toLowerCase()} en el informe`}
                    onChange={(included) => handleDiagnosisInclusion(field, included)}
                  />
                </div>
                {service.diagnosis.includedSections?.[field] === false && (
                  <p className="text-[10px] font-medium text-neutral-500">
                    Excluido del informe; el texto se conserva.
                  </p>
                )}
                <textarea
                  rows={3}
                  value={service.diagnosis[field]}
                  onChange={(e) => handleDiagnosisChange(field, e.target.value)}
                  placeholder={placeholder}
                  className="w-full rounded border border-neutral-300 bg-[#F9F9F9] px-3 py-2.5 text-[15px] leading-relaxed text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() => setActiveTab('materiales')}
              className="w-full min-h-12 rounded-md bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide"
            >
              Continuar a Materiales →
            </button>
          </div>
        )}

        {/* TAB 4: MATERIALES */}
        {activeTab === 'materiales' && (
          <div className="space-y-4">
            <MaterialsSection
              materials={service.materials}
              onChange={handleMaterialsChange}
            />
            <button
              type="button"
              onClick={() => setActiveTab('fotos')}
              className="w-full min-h-12 rounded-md bg-[#262626] text-white font-bold text-sm uppercase tracking-wide"
            >
              Continuar a Fotos →
            </button>
          </div>
        )}

        {/* TAB 5: FOTOS */}
        {activeTab === 'fotos' && (
          <div className="space-y-4">
            <PhotosSection
              serviceId={service.id}
              photos={photos}
              onPhotosChanged={() => setPhotoRefreshKey((k) => k + 1)}
            />
            <button
              type="button"
              onClick={() => setActiveTab('cierre')}
              className="w-full min-h-12 rounded-md bg-[#262626] text-white font-bold text-sm uppercase tracking-wide"
            >
              Ir a Cierre e Informe PDF →
            </button>
          </div>
        )}

        {/* TAB 6: CIERRE Y PDF */}
        {activeTab === 'cierre' && (
          <div className="space-y-4">
            <section className="bg-white border border-neutral-300 rounded-md p-4 space-y-3">
              <h2 className="font-display font-bold text-xl uppercase text-[#262626]">
                Resumen del servicio
              </h2>

              <div className="text-sm space-y-1 text-[#262626]">
                <p>
                  <span className="text-neutral-500">Cliente:</span>{' '}
                  <strong>{service.clientName || 'Sin asignar'}</strong>
                </p>
                <p>
                  <span className="text-neutral-500">Propiedad:</span>{' '}
                  {service.address
                    ? `${service.address}${service.locality ? `, ${service.locality}` : ''}`
                    : 'Sin dirección'}
                </p>
                <p>
                  <span className="text-neutral-500">Tipo:</span>{' '}
                  {WORK_TYPE_LABELS[service.workType]}
                </p>
                <p>
                  <span className="text-neutral-500">Técnico:</span> {service.technician}
                </p>
              </div>

              <ChecklistStatusSummary counts={summary} />

              <div className="flex items-center justify-between text-xs text-neutral-600 pt-1 tabular-nums">
                <span>Sectores: {service.sectors.length}</span>
                <span>Materiales: {service.materials.length}</span>
                <span>Fotos: {photos.length}</span>
              </div>
            </section>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={generatingPdf}
                onClick={() => void handleGeneratePdf()}
                className="w-full min-h-14 rounded-md bg-[#262626] text-white font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 border-2 border-[#262626] active:bg-neutral-700 disabled:opacity-60"
              >
                <FileText className="w-5 h-5 text-[#FF8C00]" />
                {generatingPdf ? 'Generando informe PDF…' : 'Generar vista previa PDF'}
              </button>

              <button
                type="button"
                onClick={handleRequestFinalize}
                className="w-full min-h-14 rounded-md bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 border-2 border-[#262626] active:bg-[#E07B00]"
              >
                <CheckCircle2 className="w-5 h-5" strokeWidth={2.5} />
                Finalizar servicio
              </button>

              <button
                type="button"
                disabled={leavingEditor}
                onClick={() => void handleSaveAndBack()}
                className="w-full min-h-12 rounded-md bg-white text-[#262626] border border-neutral-400 font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 active:bg-neutral-100 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                Guardar borrador y salir
              </button>
            </div>
          </div>
        )}
      </main>

      <PdfPreviewModal
        pdf={pdfPreview}
        title={`Informe Técnico ${service.code}`}
        shareText={`RiegoPro - Informe técnico ${service.code} (${service.clientName || 'Cliente'})`}
        onClose={() => setPdfPreview(null)}
      />

      <ConfirmDialog
        open={confirmFinalizeOpen}
        title="Finalizar servicio"
        destructive={false}
        message="El servicio pasará a modo lectura para proteger el historial. Podrás generar el PDF cuantas veces quieras, duplicarlo o reabrirlo como borrador con confirmación."
        confirmLabel="Finalizar"
        onConfirm={() => void handleConfirmFinalize()}
        onCancel={() => setConfirmFinalizeOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Eliminar borrador"
        message="Se eliminará este borrador junto con sus fotografías asociadas. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
