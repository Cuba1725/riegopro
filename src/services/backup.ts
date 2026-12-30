import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { getActiveDb } from '../db/scope';
import { todayIsoDate } from '../constants/checklist';
import { blobToDataUrl, dataUrlToBase64 } from './imageUtils';
import { isNativePlatform } from './platform';
import { notifyLocalDataChanged } from './syncEvents';
import type {
  AppSetting,
  Client,
  Property,
  ServicePhoto,
  ServiceRecord,
} from '../types/domain';

export const BACKUP_APP_ID = 'RiegoPro';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupPhoto extends Omit<ServicePhoto, 'blob'> {
  dataUrl: string;
}

export interface BackupPayload {
  app: typeof BACKUP_APP_ID;
  formatVersion: number;
  exportedAt: string;
  data: {
    clients: Client[];
    properties: Property[];
    services: ServiceRecord[];
    photos: BackupPhoto[];
    settings: AppSetting[];
  };
}

export interface BackupSummary {
  clients: number;
  properties: number;
  services: number;
  photos: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isValidPhoto(value: unknown): value is BackupPhoto {
  if (!isRecord(value)) return false;
  return (
    isString(value.id) &&
    isString(value.serviceId) &&
    isString(value.stage) &&
    isString(value.mimeType) &&
    isString(value.createdAt) &&
    isString(value.dataUrl) &&
    /^data:[^;]+;base64,/.test(value.dataUrl) &&
    typeof value.width === 'number' &&
    typeof value.height === 'number'
  );
}

/**
 * Valida la estructura mínima del respaldo antes de tocar la base local.
 * Los campos opcionales de dominio se conservan sin normalizar para no perder datos.
 */
export function parseBackupJson(text: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un respaldo JSON válido.');
  }
  if (!isRecord(parsed) || parsed.app !== BACKUP_APP_ID) {
    throw new Error('El archivo no pertenece a un respaldo de RiegoPro.');
  }
  if (parsed.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new Error('La versión del respaldo no es compatible con esta aplicación.');
  }
  if (!isRecord(parsed.data)) {
    throw new Error('El respaldo no contiene datos legibles.');
  }
  const data = parsed.data;
  if (
    !Array.isArray(data.clients) ||
    !Array.isArray(data.properties) ||
    !Array.isArray(data.services) ||
    !Array.isArray(data.photos) ||
    !Array.isArray(data.settings)
  ) {
    throw new Error('El respaldo está incompleto: faltan colecciones de datos.');
  }
  if (!data.clients.every((item) => isRecord(item) && isString(item.id) && isString(item.name))) {
    throw new Error('Hay clientes con formato inválido en el respaldo.');
  }
  if (!data.properties.every((item) => isRecord(item) && isString(item.id) && isString(item.clientId))) {
    throw new Error('Hay propiedades con formato inválido en el respaldo.');
  }
  if (
    !data.services.every(
      (item) => isRecord(item) && isString(item.id) && isString(item.code) && isString(item.clientName)
    )
  ) {
    throw new Error('Hay servicios con formato inválido en el respaldo.');
  }
  if (!data.photos.every(isValidPhoto)) {
    throw new Error('Hay fotografías con formato inválido en el respaldo.');
  }
  if (!data.settings.every((item) => isRecord(item) && isString(item.key) && isString(item.value))) {
    throw new Error('La configuración del respaldo tiene formato inválido.');
  }

  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: isString(parsed.exportedAt) ? parsed.exportedAt : new Date().toISOString(),
    data: {
      clients: data.clients as Client[],
      properties: data.properties as Property[],
      services: data.services as ServiceRecord[],
      photos: data.photos as BackupPhoto[],
      settings: data.settings as AppSetting[],
    },
  };
}

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const base64 = dataUrlToBase64(dataUrl);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType || 'image/jpeg' });
}

export async function buildBackupPayload(): Promise<BackupPayload> {
  const db = getActiveDb();
  const [clients, properties, services, photos, settings] = await Promise.all([
    db.clients.toArray(),
    db.properties.toArray(),
    db.services.toArray(),
    db.photos.toArray(),
    db.settings.toArray(),
  ]);

  const serializedPhotos: BackupPhoto[] = [];
  for (const photo of photos) {
    const { blob, ...meta } = photo;
    serializedPhotos.push({
      ...meta,
      dataUrl: await blobToDataUrl(blob),
    });
  }

  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      clients,
      properties,
      services,
      photos: serializedPhotos,
      settings,
    },
  };
}

export function serializeBackup(payload: BackupPayload): string {
  return JSON.stringify(payload);
}

export function backupFileName(): string {
  return `RiegoPro_respaldo_${todayIsoDate()}.json`;
}

export interface BackupExportResult {
  mode: 'shared' | 'downloaded';
  fileName: string;
  message: string;
}

export async function exportBackup(): Promise<BackupExportResult> {
  const payload = await buildBackupPayload();
  const json = serializeBackup(payload);
  const fileName = backupFileName();

  if (isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: fileName,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: 'Respaldo de RiegoPro',
      text: 'Respaldo completo de clientes, servicios, fotos y configuración.',
      url: written.uri,
      dialogTitle: 'Guardar o compartir respaldo',
    });
    return { mode: 'shared', fileName, message: 'Respaldo listo para guardar o compartir.' };
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { mode: 'downloaded', fileName, message: `Respaldo descargado: ${fileName}` };
}

/** Reemplaza toda la base local por el contenido validado del respaldo. */
export async function restoreBackup(payload: BackupPayload): Promise<BackupSummary> {
  const db = getActiveDb();
  const photoRows: ServicePhoto[] = [];
  for (const { dataUrl, ...meta } of payload.data.photos) {
    photoRows.push({
      ...meta,
      blob: dataUrlToBlob(dataUrl, meta.mimeType),
    });
  }

  await db.transaction(
    'rw',
    [db.clients, db.properties, db.services, db.photos, db.settings, db.syncOutbox],
    async () => {
      await db.clients.clear();
      await db.properties.clear();
      await db.services.clear();
      await db.photos.clear();
      await db.settings.clear();
      if (payload.data.clients.length > 0) await db.clients.bulkAdd(payload.data.clients);
      if (payload.data.properties.length > 0) await db.properties.bulkAdd(payload.data.properties);
      if (payload.data.services.length > 0) await db.services.bulkAdd(payload.data.services);
      if (photoRows.length > 0) await db.photos.bulkAdd(photoRows);
      if (payload.data.settings.length > 0) await db.settings.bulkAdd(payload.data.settings);
      await db.syncOutbox.clear();
    }
  );
  notifyLocalDataChanged();

  return {
    clients: payload.data.clients.length,
    properties: payload.data.properties.length,
    services: payload.data.services.length,
    photos: photoRows.length,
  };
}

export async function importBackupFile(file: Blob): Promise<BackupSummary> {
  const text = await file.text();
  const payload = parseBackupJson(text);
  return restoreBackup(payload);
}
