import {
  createScopedDatabase,
  legacyDb,
  type RiegoProDatabase,
  type SyncOutboxEntry,
} from './database';
import type { AppSetting, Client, Property, ServicePhoto, ServiceRecord } from '../types/domain';

export type StorageScope = { kind: 'local' } | { kind: 'account'; uid: string };

export const LOCAL_SCOPE: StorageScope = { kind: 'local' };

export const LEGACY_CLAIM_STORAGE_KEY = 'riegopro:legacy-claim';
export const ACTIVE_SCOPE_STORAGE_KEY = 'riegopro:active-scope';
export const MIGRATION_STATE_SETTING_KEY = 'riegopro:legacy_migration_state';
const LEGACY_DECISION_PREFIX = 'riegopro:legacy-decision:';

export interface LegacyClaim {
  uid: string;
  claimedAt: string;
}

export interface LegacyDataCounts {
  clients: number;
  properties: number;
  services: number;
  photos: number;
  settings: number;
  syncOutbox: number;
  total: number;
}

export interface LegacyMigrationResult {
  copied: boolean;
  skipped?: 'already-completed' | 'destination-not-empty';
  counts: LegacyDataCounts;
}

export class StorageScopeError extends Error {
  constructor(message = 'El ámbito de almacenamiento todavía no fue resuelto.') {
    super(message);
    this.name = 'StorageScopeError';
  }
}

export class LegacyClaimConflictError extends Error {
  constructor() {
    super('Los datos locales de la versión anterior ya fueron adoptados por otra cuenta.');
    this.name = 'LegacyClaimConflictError';
  }
}

function isTestEnvironment(): boolean {
  return import.meta.env.MODE === 'test';
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function sanitizeUid(uid: string): string {
  return uid.replace(/[^A-Za-z0-9_-]/g, '_');
}

/** Nombre aislado de IndexedDB para cada ámbito. */
export function scopeDatabaseName(scope: StorageScope): string {
  return scope.kind === 'local' ? 'RiegoProDB__local' : `RiegoProDB__${sanitizeUid(scope.uid)}`;
}

export function scopeKey(scope: StorageScope): string {
  return scope.kind === 'local' ? 'local' : `account:${scope.uid}`;
}

export function isSameScope(a: StorageScope | null, b: StorageScope | null): boolean {
  if (a === null || b === null) return a === b;
  return scopeKey(a) === scopeKey(b);
}

const scopedDatabases = new Map<string, RiegoProDatabase>();
const scopeListeners = new Set<() => void>();

let activeScope: StorageScope | null = null;
let scopeInitialized = false;
/** Respaldo en memoria cuando localStorage no está disponible (p. ej. WebView restringido). */
let memoryClaim: LegacyClaim | null = null;
const memoryDecisions = new Map<string, 'adopted' | 'declined'>();

function emitScopeChange(): void {
  for (const listener of scopeListeners) listener();
}

export function subscribeToScopeChanges(listener: () => void): () => void {
  scopeListeners.add(listener);
  return () => scopeListeners.delete(listener);
}

export function getActiveScope(): StorageScope | null {
  return activeScope;
}

function getOrCreateScopedDatabase(scope: StorageScope): RiegoProDatabase {
  const key = scopeKey(scope);
  let instance = scopedDatabases.get(key);
  if (!instance) {
    instance = createScopedDatabase(scopeDatabaseName(scope));
    scopedDatabases.set(key, instance);
  }
  return instance;
}

/**
 * Devuelve la base del ámbito activo. En entorno de test, si todavía no se
 * activó ningún ámbito, usa la base legada para conservar los fixtures
 * existentes; en producción sin ámbito resuelto lanza un error.
 */
export function getActiveDb(): RiegoProDatabase {
  if (activeScope) return getOrCreateScopedDatabase(activeScope);
  if (isTestEnvironment() && !scopeInitialized) return legacyDb;
  throw new StorageScopeError();
}

export function getActiveDbOrNull(): RiegoProDatabase | null {
  try {
    return getActiveDb();
  } catch {
    return null;
  }
}

/** Cierra la conexión activa y libera el ámbito sin borrar ningún dato. */
export function deactivateScope(): void {
  const previous = activeScope ? scopedDatabases.get(scopeKey(activeScope)) : undefined;
  previous?.close();
  activeScope = null;
  scopeInitialized = true;
  emitScopeChange();
}

/**
 * Activa el almacenamiento del ámbito indicado, cerrando primero la conexión
 * anterior si pertenece a otro ámbito. Nunca comparte instancias entre UIDs.
 */
export function activateScope(scope: StorageScope): RiegoProDatabase {
  if (activeScope && !isSameScope(activeScope, scope)) {
    activeScope ? scopedDatabases.get(scopeKey(activeScope))?.close() : undefined;
  }
  const db = getOrCreateScopedDatabase(scope);
  // Tras un cierre previo, Dexie requiere reabrir la conexión antes de operar.
  void db.open().catch(() => {});
  activeScope = scope;
  scopeInitialized = true;
  safeStorage()?.setItem(ACTIVE_SCOPE_STORAGE_KEY, JSON.stringify(scope));
  emitScopeChange();
  return db;
}

/** Lee el último ámbito activo persistido, para recuperación offline. */
export function readPersistedScope(): StorageScope | null {
  const raw = safeStorage()?.getItem(ACTIVE_SCOPE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as { kind?: unknown; uid?: unknown };
    if (candidate.kind === 'local') return LOCAL_SCOPE;
    if (candidate.kind === 'account' && typeof candidate.uid === 'string' && candidate.uid.trim()) {
      return { kind: 'account', uid: candidate.uid };
    }
    return null;
  } catch {
    return null;
  }
}

export function readLegacyClaim(): LegacyClaim | null {
  if (memoryClaim) return memoryClaim;
  const raw = safeStorage()?.getItem(LEGACY_CLAIM_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as { uid?: unknown; claimedAt?: unknown };
    if (typeof candidate.uid === 'string' && candidate.uid.trim()) {
      return {
        uid: candidate.uid,
        claimedAt: typeof candidate.claimedAt === 'string' ? candidate.claimedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Registra la adopción (o el rechazo explícito) de la base legada por un UID. */
export function claimLegacyDataForAccount(uid: string): void {
  const existing = readLegacyClaim();
  if (existing && existing.uid !== uid) {
    throw new LegacyClaimConflictError();
  }
  if (existing) return;
  const claim: LegacyClaim = { uid, claimedAt: new Date().toISOString() };
  memoryClaim = claim;
  safeStorage()?.setItem(LEGACY_CLAIM_STORAGE_KEY, JSON.stringify(claim));
}

export async function inspectLegacyData(): Promise<LegacyDataCounts> {
  const [clients, properties, services, photos, settings, syncOutbox] = await Promise.all([
    legacyDb.clients.count(),
    legacyDb.properties.count(),
    legacyDb.services.count(),
    legacyDb.photos.count(),
    legacyDb.settings.count(),
    legacyDb.syncOutbox.count(),
  ]);
  return {
    clients,
    properties,
    services,
    photos,
    settings,
    syncOutbox,
    total: clients + properties + services + photos + settings + syncOutbox,
  };
}

async function hasAccountData(db: RiegoProDatabase): Promise<boolean> {
  const [clients, properties, services, photos, settings] = await Promise.all([
    db.clients.count(),
    db.properties.count(),
    db.services.count(),
    db.photos.count(),
    db.settings.count(),
  ]);
  return clients + properties + services + photos + settings > 0;
}

function legacyDecisionKey(uid: string): string {
  return `${LEGACY_DECISION_PREFIX}${sanitizeUid(uid)}`;
}

function readLegacyDecision(uid: string): 'adopted' | 'declined' | null {
  const memory = memoryDecisions.get(uid);
  if (memory) return memory;
  const raw = safeStorage()?.getItem(legacyDecisionKey(uid));
  if (raw === 'adopted' || raw === 'declined') return raw;
  return null;
}

function writeLegacyDecision(uid: string, decision: 'adopted' | 'declined'): void {
  memoryDecisions.set(uid, decision);
  safeStorage()?.setItem(legacyDecisionKey(uid), decision);
}

async function hasLegacyDecision(uid: string): Promise<boolean> {
  if (readLegacyDecision(uid) !== null) return true;
  const target = getOrCreateScopedDatabase({ kind: 'account', uid });
  const marker = await target.settings.get(MIGRATION_STATE_SETTING_KEY);
  try {
    const state = marker?.value ? (JSON.parse(marker.value) as { status?: unknown }) : null;
    return state?.status === 'completed' || state?.status === 'declined';
  } catch {
    return false;
  }
}

export interface AdoptionInfo {
  requiresAdoption: boolean;
  migrationPending: boolean;
  counts: LegacyDataCounts;
}

/** Determina si la primera cuenta debe decidir explícitamente qué hacer con la base legada. */
export async function getLegacyAdoptionInfo(uid: string): Promise<AdoptionInfo> {
  const claim = readLegacyClaim();
  if (claim && claim.uid !== uid) {
    return {
      requiresAdoption: false,
      migrationPending: false,
      counts: await inspectLegacyData(),
    };
  }
  const counts = await inspectLegacyData();
  if (counts.total === 0) {
    return { requiresAdoption: false, migrationPending: false, counts };
  }
  if (await hasLegacyDecision(uid)) {
    return { requiresAdoption: false, migrationPending: false, counts };
  }
  if (claim?.uid === uid) {
    return { requiresAdoption: false, migrationPending: true, counts };
  }
  return { requiresAdoption: true, migrationPending: false, counts };
}

/**
 * Copia transaccionalmente todos los datos de la base legada al espacio del UID.
 * El reclamo se registra antes de copiar y el marcador de finalización se
 * escribe dentro de la misma transacción destino, por lo que reintentar tras
 * una interrupción nunca duplica registros ni sobrescribe datos de la cuenta.
 */
export async function migrateLegacyIntoAccount(uid: string): Promise<LegacyMigrationResult> {
  claimLegacyDataForAccount(uid);

  if (readLegacyDecision(uid) !== null) {
    const counts = await inspectLegacyData();
    return { copied: false, skipped: 'already-completed', counts };
  }

  const [clients, properties, services, photos, settings, syncOutbox] = await Promise.all([
    legacyDb.clients.toArray() as Promise<Client[]>,
    legacyDb.properties.toArray() as Promise<Property[]>,
    legacyDb.services.toArray() as Promise<ServiceRecord[]>,
    legacyDb.photos.toArray() as Promise<ServicePhoto[]>,
    legacyDb.settings.toArray() as Promise<AppSetting[]>,
    legacyDb.syncOutbox.toArray() as Promise<SyncOutboxEntry[]>,
  ]);
  const counts: LegacyDataCounts = {
    clients: clients.length,
    properties: properties.length,
    services: services.length,
    photos: photos.length,
    settings: settings.length,
    syncOutbox: syncOutbox.length,
    total: clients.length + properties.length + services.length + photos.length + settings.length + syncOutbox.length,
  };

  const target = getOrCreateScopedDatabase({ kind: 'account', uid });
  return target.transaction(
    'rw',
    [target.clients, target.properties, target.services, target.photos, target.settings, target.syncOutbox],
    async () => {
      const marker = await target.settings.get(MIGRATION_STATE_SETTING_KEY);
      let previousStatus: string | null = null;
      try {
        previousStatus = marker?.value
          ? ((JSON.parse(marker.value) as { status?: string }).status ?? null)
          : null;
      } catch {
        previousStatus = null;
      }
      if (previousStatus === 'completed' || previousStatus === 'declined') {
        return { copied: false, skipped: 'already-completed', counts };
      }
      if (await hasAccountData(target)) {
        return { copied: false, skipped: 'destination-not-empty', counts };
      }

      if (clients.length > 0) await target.clients.bulkPut(clients);
      if (properties.length > 0) await target.properties.bulkPut(properties);
      if (services.length > 0) await target.services.bulkPut(services);
      if (photos.length > 0) await target.photos.bulkPut(photos);
      if (settings.length > 0) await target.settings.bulkPut(settings);
      if (syncOutbox.length > 0) await target.syncOutbox.bulkPut(syncOutbox);

      await target.settings.put({
        key: MIGRATION_STATE_SETTING_KEY,
        value: JSON.stringify({
          status: 'completed',
          claimedBy: uid,
          completedAt: new Date().toISOString(),
          sourceCounts: counts,
        }),
      });
      writeLegacyDecision(uid, 'adopted');
      return { copied: counts.total > 0, counts };
    }
  );
}

/** La cuenta rechaza explícitamente los datos legados y arranca con un espacio limpio. */
export async function declineLegacyDataForAccount(uid: string): Promise<void> {
  claimLegacyDataForAccount(uid);
  writeLegacyDecision(uid, 'declined');
  const target = getOrCreateScopedDatabase({ kind: 'account', uid });
  await target.settings.put({
    key: MIGRATION_STATE_SETTING_KEY,
    value: JSON.stringify({ status: 'declined', declinedAt: new Date().toISOString(), uid }),
  });
}

/** Utilidades para tests: reinician el estado del administrador de ámbitos. */
export function resetScopeForTests(): void {
  for (const instance of scopedDatabases.values()) instance.close();
  scopedDatabases.clear();
  activeScope = null;
  scopeInitialized = false;
  memoryClaim = null;
  memoryDecisions.clear();
  safeStorage()?.removeItem(LEGACY_CLAIM_STORAGE_KEY);
  emitScopeChange();
}

export function setActiveScopeForTests(scope: StorageScope): RiegoProDatabase {
  resetScopeForTests();
  return activateScope(scope);
}

/** Cierra todas las conexiones de ámbitos abiertas sin borrar sus datos. */
export function closeAllScopedDatabases(): void {
  for (const instance of scopedDatabases.values()) instance.close();
  scopedDatabases.clear();
  activeScope = null;
  scopeInitialized = true;
  emitScopeChange();
}
