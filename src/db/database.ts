import Dexie, { type Table } from 'dexie';
import type { AppSetting, Client, Property, ServicePhoto, ServiceRecord } from '../types/domain';

export type SyncEntity = 'clients' | 'properties' | 'services';

export interface SyncOutboxEntry {
  id: string;
  entity: SyncEntity;
  recordId: string;
  op: 'delete';
  queuedAt: string;
}

export class RiegoProDatabase extends Dexie {
  clients!: Table<Client, string>;
  properties!: Table<Property, string>;
  services!: Table<ServiceRecord, string>;
  photos!: Table<ServicePhoto, string>;
  settings!: Table<AppSetting, string>;
  syncOutbox!: Table<SyncOutboxEntry, string>;

  constructor(name = 'RiegoProDB') {
    super(name);
    this.version(1).stores({
      clients: 'id, name, phone, updatedAt',
      properties: 'id, clientId, locality, updatedAt',
      services: 'id, code, status, clientId, propertyId, date, workType, updatedAt',
      photos: 'id, serviceId, stage, createdAt',
      settings: 'key',
    });
    this.version(2).stores({
      syncOutbox: 'id, entity, queuedAt',
    });
  }
}

export const db = new RiegoProDatabase();

/**
 * Solicita almacenamiento persistente al navegador/WebView para minimizar
 * el riesgo de que Android limpie IndexedDB bajo presión de espacio.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Silencioso: no todos los WebViews implementan StorageManager.persist()
  }
  return false;
}
