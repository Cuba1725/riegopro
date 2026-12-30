import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CloudUser } from '../services/firebase';

type StoreRecord = Record<string, unknown>;

const firestoreState = vi.hoisted(() => ({
  docs: new Map<string, StoreRecord>(),
}));

vi.mock('firebase/firestore', () => {
  const docRef = (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') });
  const collectionRef = (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') });
  return {
    collection: collectionRef,
    doc: docRef,
    getDoc: async (ref: { path: string }) => {
      const value = firestoreState.docs.get(ref.path);
      return { exists: () => value !== undefined, data: () => value };
    },
    getDocs: async (ref: { path: string }) => {
      const prefix = `${ref.path}/`;
      const entries = Array.from(firestoreState.docs.entries()).filter(([key]) =>
        key.startsWith(prefix) && !key.slice(prefix.length).includes('/')
      );
      return {
        forEach: (callback: (item: { id: string; data: () => StoreRecord }) => void) => {
          for (const [key, value] of entries) {
            callback({ id: key.slice(prefix.length), data: () => value });
          }
        },
      };
    },
    setDoc: async (ref: { path: string }, data: StoreRecord) => {
      firestoreState.docs.set(ref.path, JSON.parse(JSON.stringify(data)) as StoreRecord);
    },
    deleteDoc: async (ref: { path: string }) => {
      firestoreState.docs.delete(ref.path);
    },
  };
});

// subscribeToAuthState nunca notifica: permite probar la apertura offline con
// el último ámbito persistido sin depender de Firebase Auth real.
vi.mock('../services/firebase', () => ({
  firestore: {},
  subscribeToAuthState: () => () => {},
  signInWithGoogleAccount: async () => null,
  signOutAccount: async () => {},
  describeAuthError: (error: unknown) => String(error),
}));

import { createClient } from '../db/clientsRepo';
import { legacyDb, type RiegoProDatabase } from '../db/database';
import { saveServicePhoto } from '../db/photosRepo';
import {
  activateScope,
  closeAllScopedDatabases,
  deactivateScope,
  declineLegacyDataForAccount,
  getActiveScope,
  getLegacyAdoptionInfo,
  LEGACY_CLAIM_STORAGE_KEY,
  LOCAL_SCOPE,
  migrateLegacyIntoAccount,
  MIGRATION_STATE_SETTING_KEY,
  readPersistedScope,
  resetScopeForTests,
  scopeDatabaseName,
  type StorageScope,
} from '../db/scope';
import { listClients } from '../db/clientsRepo';
import { useCloudAccount } from '../hooks/useCloudAccount';
import { useScopedLiveQuery } from '../hooks/useActiveDb';
import {
  CloudScopeMismatchError,
  syncAccountWithGoogleUser,
  syncWithCloud,
} from '../services/cloudSync';
import { createServiceDraft, getService } from '../db/servicesRepo';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const scopeA: StorageScope = { kind: 'account', uid: 'uid-a' };
const scopeB: StorageScope = { kind: 'account', uid: 'uid-b' };

const userA: CloudUser = {
  uid: 'uid-a',
  email: 'a@example.com',
  displayName: 'Cuenta A',
  photoURL: null,
  phoneNumber: null,
};

const userB: CloudUser = {
  uid: 'uid-b',
  email: 'b@example.com',
  displayName: 'Cuenta B',
  photoURL: null,
  phoneNumber: null,
};

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function render(node: ReactNode): HTMLDivElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  }
  throw new Error('La condición esperada no se cumplió a tiempo.');
}

async function clearDb(db: RiegoProDatabase): Promise<void> {
  await Promise.all([
    db.clients.clear(),
    db.properties.clear(),
    db.services.clear(),
    db.photos.clear(),
    db.settings.clear(),
    db.syncOutbox.clear(),
  ]);
}

async function openCleanScope(scope: StorageScope): Promise<RiegoProDatabase> {
  const db = activateScope(scope);
  await clearDb(db);
  return db;
}

function LiveClientsProbe(): ReactNode {
  const clients = useScopedLiveQuery((db) => db.clients.toArray());
  return <div>{(clients ?? []).map((item) => item.name).sort().join('|')}</div>;
}

function ScopeProbe(): ReactNode {
  const account = useCloudAccount();
  return <div>{`${account.scopeStatus}:${account.activeScopeKey ?? 'none'}`}</div>;
}

beforeEach(async () => {
  resetScopeForTests();
  localStorage.clear();
  firestoreState.docs.clear();
  await clearDb(legacyDb);
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  resetScopeForTests();
  localStorage.clear();
  vi.unstubAllEnvs();
});

describe('aislamiento de almacenamiento por UID', () => {
  it('cada ámbito usa una base IndexedDB independiente', () => {
    expect(scopeDatabaseName(scopeA)).toBe('RiegoProDB__uid-a');
    expect(scopeDatabaseName(scopeB)).toBe('RiegoProDB__uid-b');
    expect(scopeDatabaseName(LOCAL_SCOPE)).toBe('RiegoProDB__local');
    expect(scopeDatabaseName(scopeA)).not.toBe(legacyDb.name);
  });

  it('cuenta A crea datos y cuenta B no los ve', async () => {
    const dbA = await openCleanScope(scopeA);
    await createClient({ name: 'Cliente A', phone: '11 1111-1111' });
    expect(await dbA.clients.count()).toBe(1);

    const dbB = await openCleanScope(scopeB);
    expect(await dbB.clients.count()).toBe(0);
    expect(await listClients()).toEqual([]);

    activateScope(scopeA);
    expect(await listClients()).toMatchObject([{ name: 'Cliente A' }]);
  });

  it('cuenta B no sube datos de A a Firestore', async () => {
    await openCleanScope(scopeA);
    await createClient({ name: 'Cliente privado de A', phone: '11 1111-1111' });
    const draftA = await createServiceDraft();
    await saveServicePhoto({
      serviceId: draftA.id,
      stage: 'antes',
      mimeType: 'image/png',
      blob: new Blob(['foto-a'], { type: 'image/png' }),
      width: 10,
      height: 10,
    });

    await openCleanScope(scopeB);
    const result = await syncWithCloud(userB);

    expect(result.pushed).toBe(0);
    expect(result.pulled).toBe(0);
    expect(firestoreState.docs.size).toBe(0);

    // El perfil de Google se siembra solo con los datos de la cuenta B.
    await syncAccountWithGoogleUser(userB);
    expect(Array.from(firestoreState.docs.keys()).every((key) => key.startsWith('users/uid-b/'))).toBe(true);
    expect(firestoreState.docs.get('users/uid-b/settings/technician_profile')).toMatchObject({
      profile: { firstName: 'Cuenta', lastName: 'B', email: 'b@example.com' },
    });
  });

  it('volver a iniciar sesión con A recupera sus datos intactos', async () => {
    const dbA = await openCleanScope(scopeA);
    const clientA = await createClient({ name: 'Cliente A', phone: '11 1111-1111' });
    const draft = await createServiceDraft();
    await saveServicePhoto({
      serviceId: draft.id,
      stage: 'antes',
      mimeType: 'image/png',
      blob: new Blob(['foto-a'], { type: 'image/png' }),
      width: 4,
      height: 4,
    });

    await openCleanScope(scopeB);
    await createClient({ name: 'Cliente B', phone: '' });

    activateScope(scopeA);
    expect(await listClients()).toMatchObject([{ id: clientA.id, name: 'Cliente A' }]);
    expect((await getService(draft.id))?.id).toBe(draft.id);
    expect(await dbA.photos.count()).toBe(1);
  });

  it('cerrar sesión no mezcla el espacio local con el de la cuenta', async () => {
    await openCleanScope(scopeA);
    await createClient({ name: 'Cliente A', phone: '' });

    deactivateScope();
    const dbLocal = activateScope(LOCAL_SCOPE);
    await clearDb(dbLocal);
    expect(dbLocal.name).toBe('RiegoProDB__local');
    expect(await listClients()).toEqual([]);

    deactivateScope();
    await openCleanScope(scopeB);
    expect(await listClients()).toEqual([]);

    activateScope(scopeA);
    expect(await listClients()).toMatchObject([{ name: 'Cliente A' }]);
  });

  it('la sincronización se bloquea cuando el UID no coincide con el ámbito activo', async () => {
    await openCleanScope(scopeA);
    await createClient({ name: 'Cliente A', phone: '' });

    await expect(syncWithCloud(userB)).rejects.toBeInstanceOf(CloudScopeMismatchError);
    expect(firestoreState.docs.size).toBe(0);

    deactivateScope();
    await expect(syncWithCloud(userA)).rejects.toBeInstanceOf(CloudScopeMismatchError);
    expect(firestoreState.docs.size).toBe(0);
  });
});

describe('migración de la base legada', () => {
  async function seedLegacyData() {
    const photoBlob = new Blob(['contenido-foto'], { type: 'image/jpeg' });
    await legacyDb.clients.put({
      id: 'legacy-client',
      name: 'Cliente Legado',
      phone: '11 2222-3333',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });
    await legacyDb.properties.put({
      id: 'legacy-property',
      clientId: 'legacy-client',
      label: 'Patio',
      address: 'Calle 1',
      locality: 'Rosario',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });
    await legacyDb.services.put({
      id: 'legacy-service',
      code: 'RP-2026-0001',
      status: 'finalizado',
      documentMode: 'mantenimiento',
      date: '2026-01-01',
      workType: 'Mantenimiento',
      clientId: 'legacy-client',
      clientName: 'Cliente Legado',
      propertyId: 'legacy-property',
      propertyLabel: 'Patio',
      technician: 'Técnico Original',
      checklist: [],
      sectors: [],
      materials: [],
      photos: [],
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    } as never);
    await legacyDb.photos.put({
      id: 'legacy-photo',
      serviceId: 'legacy-service',
      stage: 'antes',
      mimeType: 'image/jpeg',
      blob: photoBlob,
      width: 20,
      height: 10,
      createdAt: '2026-01-01T10:00:00.000Z',
      includedInDocument: true,
    });
    await legacyDb.settings.bulkPut([
      { key: 'service_seq_2026', value: '7' },
      {
        key: 'riegopro:technician_profile',
        value: JSON.stringify({
          name: 'Técnico Legado',
          specialty: 'Riego',
          phone: '',
          whatsapp: '',
          instagram: '',
          email: '',
          web: '',
        }),
      },
    ]);
    await legacyDb.syncOutbox.put({
      id: 'clients:legacy-deleted',
      entity: 'clients',
      recordId: 'legacy-deleted',
      op: 'delete',
      queuedAt: '2026-01-01T11:00:00.000Z',
    });
  }

  it('la migración inicial conserva registros, fotografías, blobs, settings y contadores sin tocar la legada', async () => {
    await seedLegacyData();
    const legacyBefore = await legacyDb.clients.count();
    const info = await getLegacyAdoptionInfo(scopeA.uid);
    expect(info.requiresAdoption).toBe(true);
    expect(info.counts.total).toBe(7);

    const dbA = await openCleanScope(scopeA);
    const result = await migrateLegacyIntoAccount(scopeA.uid);
    expect(result.copied).toBe(true);

    expect(await dbA.clients.toArray()).toMatchObject([{ id: 'legacy-client', name: 'Cliente Legado' }]);
    expect(await dbA.properties.count()).toBe(1);
    expect(await dbA.services.count()).toBe(1);
    expect((await dbA.photos.get('legacy-photo'))?.blob).toBeDefined();
    expect(await dbA.photos.get('legacy-photo')).toMatchObject({
      id: 'legacy-photo',
      serviceId: 'legacy-service',
      mimeType: 'image/jpeg',
      width: 20,
      height: 10,
    });
    expect((await dbA.settings.get('service_seq_2026'))?.value).toBe('7');
    expect(await dbA.syncOutbox.count()).toBe(1);
    expect((await dbA.settings.get(MIGRATION_STATE_SETTING_KEY))?.value).toContain('"completed"');
    expect(await legacyDb.clients.count()).toBe(legacyBefore);
    expect((await getLegacyAdoptionInfo(scopeA.uid)).requiresAdoption).toBe(false);
  });

  it('una migración interrumpida puede reintentarse sin duplicar registros', async () => {
    await seedLegacyData();
    const dbA = await openCleanScope(scopeA);
    const spy = vi.spyOn(dbA.clients, 'bulkPut').mockRejectedValueOnce(new Error('Interrumpida'));

    await expect(migrateLegacyIntoAccount(scopeA.uid)).rejects.toThrow('Interrumpida');
    expect(await dbA.clients.count()).toBe(0);
    expect(await dbA.settings.get(MIGRATION_STATE_SETTING_KEY)).toBeUndefined();

    spy.mockRestore();
    const retry = await migrateLegacyIntoAccount(scopeA.uid);
    expect(retry.copied).toBe(true);
    expect(await dbA.clients.count()).toBe(1);
    expect(await dbA.photos.count()).toBe(1);
  });

  it('migrar repetidamente no duplica registros', async () => {
    await seedLegacyData();
    const dbA = await openCleanScope(scopeA);
    await migrateLegacyIntoAccount(scopeA.uid);
    const second = await migrateLegacyIntoAccount(scopeA.uid);

    expect(second.copied).toBe(false);
    expect(second.skipped).toBe('already-completed');
    expect(await dbA.clients.count()).toBe(1);
    expect(await dbA.services.count()).toBe(1);
    expect(await dbA.photos.count()).toBe(1);
    expect(await dbA.settings.count()).toBe(3);
  });

  it('una segunda cuenta no puede reclamar datos legados ya adoptados ni adoptarlos tras un rechazo', async () => {
    await seedLegacyData();
    await openCleanScope(scopeA);
    await migrateLegacyIntoAccount(scopeA.uid);

    expect((await getLegacyAdoptionInfo(scopeB.uid)).requiresAdoption).toBe(false);
    await expect(migrateLegacyIntoAccount(scopeB.uid)).rejects.toThrow(
      'ya fueron adoptados por otra cuenta'
    );
    const dbB = await openCleanScope(scopeB);
    expect(await dbB.clients.count()).toBe(0);

    // El rechazo explícito de la primera cuenta tampoco permite adoptar después.
    localStorage.removeItem(LEGACY_CLAIM_STORAGE_KEY);
    const dbA = await openCleanScope(scopeA);
    await clearDb(dbA);
    await declineLegacyDataForAccount(scopeA.uid);
    expect(await dbA.clients.count()).toBe(0);
    expect((await getLegacyAdoptionInfo(scopeA.uid)).migrationPending).toBe(false);
    await migrateLegacyIntoAccount(scopeA.uid);
    expect(await dbA.clients.count()).toBe(0);

    // Incluso si se restaurase un respaldo y se limpiasen los settings locales,
    // la decisión de no adoptar permanece registrada fuera de la base.
    await dbA.settings.clear();
    expect((await getLegacyAdoptionInfo(scopeA.uid)).migrationPending).toBe(false);
    await migrateLegacyIntoAccount(scopeA.uid);
    expect(await dbA.clients.count()).toBe(0);
  });
});

describe('consultas reactivas y apertura offline', () => {
  it('useLiveQuery se vuelve a conectar al cambiar de ámbito', async () => {
    const dbA = await openCleanScope(scopeA);
    await dbA.clients.put({
      id: 'a-1',
      name: 'Cliente A',
      phone: '',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });
    const dbB = await openCleanScope(scopeB);
    await dbB.clients.put({
      id: 'b-1',
      name: 'Cliente B',
      phone: '',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });
    const dbLocal = await openCleanScope(LOCAL_SCOPE);

    activateScope(scopeA);
    const view = render(<LiveClientsProbe />);
    await waitFor(() => view.textContent === 'Cliente A');

    act(() => {
      activateScope(scopeB);
    });
    await waitFor(() => view.textContent === 'Cliente B');

    act(() => {
      activateScope(LOCAL_SCOPE);
    });
    await waitFor(() => view.textContent === '');
    expect(dbLocal.name).toBe('RiegoProDB__local');
  });

  it('abre sin conexión el último ámbito previamente establecido', async () => {
    await openCleanScope(scopeA);
    await createClient({ name: 'Cliente offline de A', phone: '' });
    expect(readPersistedScope()).toEqual(scopeA);

    closeAllScopedDatabases();
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    // Activa el flujo real de resolución de ámbito (no el atajo de entorno de test).
    vi.stubEnv('MODE', 'production');

    const view = render(<ScopeProbe />);
    await waitFor(() => view.textContent === 'ready:account:uid-a', 3800);
    expect(getActiveScope()).toEqual(scopeA);
    expect(await listClients()).toMatchObject([{ name: 'Cliente offline de A' }]);
  });

  it('cierra el ámbito anterior antes de resolver otro UID', async () => {
    const dbA = await openCleanScope(scopeA);
    await createClient({ name: 'Cliente A', phone: '' });
    deactivateScope();
    expect(getActiveScope()).toBeNull();

    const dbB = await openCleanScope(scopeB);
    expect(dbB.name).toBe('RiegoProDB__uid-b');
    expect(await dbB.clients.count()).toBe(0);

    activateScope(scopeA);
    expect(await dbA.clients.count()).toBe(1);
  });
});
