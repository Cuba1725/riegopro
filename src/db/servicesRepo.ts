import { db } from './database';
import {
  DEFAULT_TECHNICIAN,
  createEmptyDiagnosis,
  createInitialChecklist,
  todayIsoDate,
} from '../constants/checklist';
import type { Client, Property, ServiceRecord, WorkType } from '../types/domain';

async function generateServiceCode(dateIso: string): Promise<string> {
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
}

export async function createServiceDraft(
  options: CreateServiceOptions = {}
): Promise<ServiceRecord> {
  const now = new Date().toISOString();
  const date = todayIsoDate();
  const code = await generateServiceCode(date);

  const service: ServiceRecord = {
    id: crypto.randomUUID(),
    code,
    status: 'borrador',
    clientId: options.client?.id ?? '',
    propertyId: options.property?.id,
    propertyLabel: options.property?.label,
    clientName: options.client?.name ?? '',
    phone: options.client?.phone ?? '',
    address: options.property?.address ?? '',
    locality: options.property?.locality ?? '',
    date,
    technician: DEFAULT_TECHNICIAN,
    workType: options.workType ?? 'mantenimiento_preventivo',
    checklist: createInitialChecklist(),
    sectors: [],
    diagnosis: createEmptyDiagnosis(),
    materials: [],
    createdAt: now,
    updatedAt: now,
  };

  await db.services.add(service);
  return service;
}

export async function saveService(service: ServiceRecord): Promise<ServiceRecord> {
  const updated: ServiceRecord = {
    ...service,
    technician: DEFAULT_TECHNICIAN,
    updatedAt: new Date().toISOString(),
  };
  await db.services.put(updated);
  return updated;
}

export async function finalizeService(service: ServiceRecord): Promise<ServiceRecord> {
  if (!service.clientId || !service.clientName.trim()) {
    throw new Error('Debes seleccionar o registrar un cliente antes de finalizar el servicio.');
  }
  const now = new Date().toISOString();
  const finalized: ServiceRecord = {
    ...service,
    status: 'finalizado',
    technician: DEFAULT_TECHNICIAN,
    updatedAt: now,
    finalizedAt: service.finalizedAt ?? now,
  };
  await db.services.put(finalized);
  return finalized;
}

export async function reopenServiceAsDraft(id: string): Promise<ServiceRecord> {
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
  return reopened;
}

export async function duplicateServiceAsDraft(sourceId: string): Promise<ServiceRecord> {
  const source = await db.services.get(sourceId);
  if (!source) {
    throw new Error('Servicio original no encontrado.');
  }
  const now = new Date().toISOString();
  const date = todayIsoDate();
  const code = await generateServiceCode(date);

  const duplicate: ServiceRecord = {
    ...source,
    id: crypto.randomUUID(),
    code,
    status: 'borrador',
    date,
    technician: DEFAULT_TECHNICIAN,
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
    })),
    diagnosis: createEmptyDiagnosis(),
    materials: [],
    createdAt: now,
    updatedAt: now,
    finalizedAt: undefined,
  };
  await db.services.add(duplicate);
  return duplicate;
}

export async function deleteService(id: string): Promise<void> {
  await db.transaction('rw', db.services, db.photos, async () => {
    await db.photos.where('serviceId').equals(id).delete();
    await db.services.delete(id);
  });
}

export async function getService(id: string): Promise<ServiceRecord | undefined> {
  return db.services.get(id);
}

export async function listServices(): Promise<ServiceRecord[]> {
  const all = await db.services.toArray();
  return all.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export async function listServicesByClient(clientId: string): Promise<ServiceRecord[]> {
  const items = await db.services.where('clientId').equals(clientId).toArray();
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
