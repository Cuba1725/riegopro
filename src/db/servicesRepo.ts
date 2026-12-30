import { getActiveDb } from './scope';
import {
  DEFAULT_TECHNICIAN,
  createEmptyDiagnosis,
  createInitialChecklist,
  todayIsoDate,
} from '../constants/checklist';
import type { Client, DocumentMode, EstimateStatus, Property, ServiceRecord, WorkType } from '../types/domain';
import { DEFAULT_DOCUMENT_INCLUSION } from '../constants/document';
import {
  getTechnicianDisplayName,
  parseTechnicianProfileSetting,
  TECHNICIAN_PROFILE_SETTING_KEY,
} from './technicianProfileRepo';
import { notifyLocalDataChanged } from '../services/syncEvents';
import { enqueueSyncDelete } from './syncQueue';

async function generateServiceCode(dateIso: string): Promise<string> {
  const db = getActiveDb();
  const year = dateIso.slice(0, 4) || String(new Date().getFullYear());
  const counterKey = `service_seq_${year}`;

  const nextNum = await db.transaction('rw', db.settings, async () => {
    const row = await db.settings.get(counterKey);
    const current = row ? Number.parseInt(row.value, 10) : 0;
    const next = Number.isFinite(current) ? current + 1 : 1;
    await db.settings.put({ key: counterKey, value: String(next) });
    return next;
  });

  return `RP-${year}-${String(nextNum).padStart(4, '0')}`;
}

export interface CreateServiceOptions {
  client?: Client;
  property?: Property;
  workType?: WorkType;
  documentMode?: DocumentMode;
}

export async function createServiceDraft(
  options: CreateServiceOptions = {}
): Promise<ServiceRecord> {
  const db = getActiveDb();
  const now = new Date().toISOString();
  const date = todayIsoDate();
  const code = await generateServiceCode(date);
  const technician = await getTechnicianDisplayName();

  const service: ServiceRecord = {
    id: crypto.randomUUID(),
    code,
    status: 'borrador',
    documentMode: options.documentMode ?? 'mantenimiento',
    clientId: options.client?.id ?? '',
    propertyId: options.property?.id,
    propertyLabel: options.property?.label,
    clientName: options.client?.name ?? '',
    phone: options.client?.phone ?? '',
    address: options.property?.address ?? '',
    locality: options.property?.locality ?? '',
    date,
    technician,
    workType: options.workType ?? 'mantenimiento_preventivo',
    checklist: createInitialChecklist(),
    sectors: [],
    diagnosis: createEmptyDiagnosis(),
    materials: [],
    createdAt: now,
    updatedAt: now,
  };

  await db.services.add(service);
  notifyLocalDataChanged();
  return service;
}

export async function saveService(service: ServiceRecord): Promise<ServiceRecord> {
  const db = getActiveDb();
  const updated: ServiceRecord = {
    ...service,
    updatedAt: new Date().toISOString(),
  };
  await db.services.put(updated);
  notifyLocalDataChanged();
  return updated;
}

export async function finalizeService(service: ServiceRecord): Promise<ServiceRecord> {
  const db = getActiveDb();
  if (!service.clientId || !service.clientName.trim()) {
    throw new Error('Debes seleccionar o registrar un cliente antes de finalizar el servicio.');
  }
  const finalized = await db.transaction('rw', db.services, db.settings, async () => {
    const profileSetting = await db.settings.get(TECHNICIAN_PROFILE_SETTING_KEY);
    const now = new Date().toISOString();
    const isBudget = (service.documentMode ?? 'mantenimiento') === 'presupuesto';
    const nextEstimateStatus = isBudget ? (service.estimateStatus ?? 'enviado') : service.estimateStatus;
    const estimateStatusHistory = isBudget
      ? [
          ...(service.estimateStatusHistory ?? []),
          { status: nextEstimateStatus ?? 'enviado', at: now },
        ]
      : service.estimateStatusHistory;
    const next: ServiceRecord = {
      ...service,
      status: 'finalizado',
      // Preserve the legacy field; new profile data lives only in the historical snapshot.
      technicianSnapshot: parseTechnicianProfileSetting(profileSetting?.value),
      estimateStatus: nextEstimateStatus,
      estimateStatusHistory,
      updatedAt: now,
      finalizedAt: now,
    };
    await db.services.put(next);
    return next;
  });
  notifyLocalDataChanged();
  return finalized;
}

export async function reopenServiceAsDraft(id: string): Promise<ServiceRecord> {
  const db = getActiveDb();
  const existing = await db.services.get(id);
  if (!existing) {
    throw new Error('Servicio no encontrado.');
  }
  const reopened: ServiceRecord = {
    ...existing,
    status: 'borrador',
    updatedAt: new Date().toISOString(),
  };
  await db.services.put(reopened);
  notifyLocalDataChanged();
  return reopened;
}

export async function duplicateServiceAsDraft(sourceId: string): Promise<ServiceRecord> {
  const db = getActiveDb();
  const source = await db.services.get(sourceId);
  if (!source) {
    throw new Error('Servicio original no encontrado.');
  }
  const now = new Date().toISOString();
  const date = todayIsoDate();
  const code = await generateServiceCode(date);

  const { technicianSnapshot: _previousTechnicianSnapshot, ...sourceWithoutTechnicianSnapshot } = source;
  const duplicate: ServiceRecord = {
    ...sourceWithoutTechnicianSnapshot,
    id: crypto.randomUUID(),
    code,
    status: 'borrador',
    date,
    technician: source.technician || DEFAULT_TECHNICIAN,
    // Regla de negocio: el checklist de un servicio nuevo nunca arranca marcado como correcto
    checklist: createInitialChecklist(),
    sectors: source.sectors.map((s) => ({
      ...s,
      id: crypto.randomUUID(),
      activation: 'no_revisado',
      operation: 'no_revisado',
      pressure: '',
      flow: '',
      uniformity: 'no_revisado',
      observations: '',
      includedInDocument: DEFAULT_DOCUMENT_INCLUSION,
    })),
    diagnosis: createEmptyDiagnosis(),
    materials: [],
    estimate: source.estimate
      ? {
          ...source.estimate,
          items: source.estimate.items.map((item) => ({
            ...item,
            id: crypto.randomUUID(),
          })),
          labor: source.estimate.labor ? { ...source.estimate.labor } : undefined,
          laborItems: source.estimate.laborItems?.map((item) => ({
            ...item,
            id: crypto.randomUUID(),
          })),
          discount: source.estimate.discount ? { ...source.estimate.discount } : undefined,
        }
      : undefined,
    estimateStatus: source.estimateStatus,
    estimateStatusHistory: source.estimateStatusHistory?.map((event) => ({ ...event })),
    nextMaintenanceDate: undefined,
    createdAt: now,
    updatedAt: now,
    finalizedAt: undefined,
  };
  await db.services.add(duplicate);
  notifyLocalDataChanged();
  return duplicate;
}

export async function deleteService(id: string): Promise<void> {
  const db = getActiveDb();
  await db.transaction('rw', db.services, db.photos, async () => {
    await db.photos.where('serviceId').equals(id).delete();
    await db.services.delete(id);
  });
  await enqueueSyncDelete('services', id);
}

export async function getService(id: string): Promise<ServiceRecord | undefined> {
  const db = getActiveDb();
  return db.services.get(id);
}

export async function listServices(): Promise<ServiceRecord[]> {
  const db = getActiveDb();
  const all = await db.services.toArray();
  return all.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export async function listServicesByClient(clientId: string): Promise<ServiceRecord[]> {
  const db = getActiveDb();
  const items = await db.services.where('clientId').equals(clientId).toArray();
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}


/** Registra un cambio de estado comercial del presupuesto con historial. */
export async function updateEstimateStatus(
  id: string,
  status: EstimateStatus
): Promise<ServiceRecord> {
  const db = getActiveDb();
  const existing = await db.services.get(id);
  if (!existing) throw new Error('Servicio no encontrado.');
  const now = new Date().toISOString();
  const updated: ServiceRecord = {
    ...existing,
    estimateStatus: status,
    estimateStatusHistory: [...(existing.estimateStatusHistory ?? []), { status, at: now }],
    updatedAt: now,
  };
  await db.services.put(updated);
  notifyLocalDataChanged();
  return updated;
}

/** Crea un borrador de mantenimiento a partir de un presupuesto aprobado, sin alterar el original. */
export async function convertEstimateToMaintenanceDraft(sourceId: string): Promise<ServiceRecord> {
  const db = getActiveDb();
  const source = await db.services.get(sourceId);
  if (!source) throw new Error('Presupuesto original no encontrado.');
  const now = new Date().toISOString();
  const date = todayIsoDate();
  const code = await generateServiceCode(date);
  const technician = await getTechnicianDisplayName();
  const estimate = source.estimate;

  const draft: ServiceRecord = {
    id: crypto.randomUUID(),
    code,
    status: 'borrador',
    documentMode: 'mantenimiento',
    clientId: source.clientId,
    propertyId: source.propertyId,
    propertyLabel: source.propertyLabel,
    clientName: source.clientName,
    phone: source.phone,
    address: source.address,
    locality: source.locality,
    date,
    technician,
    workType: 'mantenimiento_preventivo',
    checklist: createInitialChecklist(),
    sectors: [],
    diagnosis: {
      ...createEmptyDiagnosis(),
      general: estimate?.workDescription ?? '',
    },
    materials: (estimate?.items ?? [])
      .filter((item) => item.kind === 'material' && item.description.trim())
      .map((item) => ({
        id: crypto.randomUUID(),
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        observation: '',
        includedInDocument: DEFAULT_DOCUMENT_INCLUSION,
      })),
    estimate: estimate
      ? {
          ...estimate,
          items: estimate.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
          labor: estimate.labor ? { ...estimate.labor } : undefined,
          laborItems: estimate.laborItems?.map((item) => ({
            ...item,
            id: crypto.randomUUID(),
          })),
          discount: estimate.discount ? { ...estimate.discount } : undefined,
        }
      : undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.services.add(draft);
  notifyLocalDataChanged();
  return draft;
}
