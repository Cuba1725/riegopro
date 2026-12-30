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
      return {
        exists: () => value !== undefined,
        data: () => value,
      };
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

vi.mock('../services/firebase', () => ({ firestore: {} }));

import type { RiegoProDatabase } from '../db/database';
import { setActiveScopeForTests } from '../db/scope';
import { deleteClient } from '../db/clientsRepo';
import {
  createEmptyTechnicianProfile,
  getTechnicianProfile,
  getTechnicianProfileUpdatedAt,
  saveTechnicianProfile,
} from '../db/technicianProfileRepo';
import type { Client, Property } from '../types/domain';
import {
  CloudOfflineError,
  seedProfileFromGoogleUser,
  syncAccountWithGoogleUser,
  syncWithCloud,
} from '../services/cloudSync';

let db: RiegoProDatabase;

const user: CloudUser = {
  uid: 'uid-test',
  email: 'daniel@example.com',
  displayName: 'Daniel Medina',
  photoURL: null,
  phoneNumber: null,
};

function client(overrides: Partial<Client> = {}): Client {
  return {
    id: 'client-1',
    name: 'Casa Pérez',
    phone: '11 5555-0000',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function property(overrides: Partial<Property> = {}): Property {
  return {
    id: 'property-1',
    clientId: 'client-1',
    label: 'Jardín',
    address: 'Av. Siempre Viva 123',
    locality: 'Rosario',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

async function clearLocalDatabase() {
  await Promise.all([
    db.clients.clear(),
    db.properties.clear(),
    db.services.clear(),
    db.photos.clear(),
    db.settings.clear(),
    db.syncOutbox.clear(),
  ]);
}

beforeEach(async () => {
  firestoreState.docs.clear();
  db = setActiveScopeForTests({ kind: 'account', uid: user.uid });
  await clearLocalDatabase();
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sincronización con Firestore', () => {
  it('sube registros locales nuevos a la carpeta del usuario', async () => {
    await db.clients.put(client());
    await db.properties.put(property());

    const result = await syncWithCloud(user);

    expect(result.pushed).toBe(2);
    expect(result.pulled).toBe(0);
    expect(firestoreState.docs.get('users/uid-test/clients/client-1')).toMatchObject({
      name: 'Casa Pérez',
      phone: '11 5555-0000',
    });
    expect(firestoreState.docs.get('users/uid-test/properties/property-1')).toMatchObject({
      clientId: 'client-1',
      locality: 'Rosario',
    });
  });

  it('descarga registros remotos más recientes y conserva los locales más nuevos', async () => {
    await db.clients.bulkPut([
      client({ id: 'local-newer', updatedAt: '2026-02-02T10:00:00.000Z', name: 'Local nuevo' }),
      client({ id: 'cloud-newer', updatedAt: '2026-01-01T10:00:00.000Z', name: 'Viejo local' }),
    ]);
    firestoreState.docs.set('users/uid-test/clients/cloud-newer', {
      ...client({ id: 'cloud-newer', updatedAt: '2026-03-03T10:00:00.000Z', name: 'Actualizado en nube' }),
    });

    const result = await syncWithCloud(user);

    expect(result.pushed).toBe(1);
    expect(result.pulled).toBe(1);
    expect((await db.clients.get('cloud-newer'))?.name).toBe('Actualizado en nube');
    expect(firestoreState.docs.get('users/uid-test/clients/local-newer')).toMatchObject({
      name: 'Local nuevo',
    });
  });

  it('propaga borrados locales con tombstones y elimina en nube', async () => {
    await db.clients.put(client());

    await deleteClient('client-1');
    expect(await db.syncOutbox.count()).toBe(1);

    await syncWithCloud(user);

    expect(await db.syncOutbox.count()).toBe(0);
    expect(firestoreState.docs.has('users/uid-test/clients/client-1')).toBe(false);
    expect(firestoreState.docs.get('users/uid-test/tombstones/clients_client-1')).toMatchObject({
      entity: 'clients',
      recordId: 'client-1',
    });
  });

  it('aplica tombstones remotos sobre registros locales más antiguos', async () => {
    await db.clients.put(client({ updatedAt: '2026-01-01T10:00:00.000Z' }));
    firestoreState.docs.set('users/uid-test/tombstones/clients_client-1', {
      entity: 'clients',
      recordId: 'client-1',
      deletedAt: '2026-02-01T10:00:00.000Z',
    });

    await syncWithCloud(user);

    expect(await db.clients.get('client-1')).toBeUndefined();
  });

  it('fusiona el perfil usando updatedAt y conserva el más reciente', async () => {
    const localProfile = { ...createEmptyTechnicianProfile(), firstName: 'Local', email: 'local@example.com' };
    const cloudProfile = { ...createEmptyTechnicianProfile(), firstName: 'Nube', email: 'nube@example.com' };

    await saveTechnicianProfile(localProfile);
    const localUpdatedAt = await getTechnicianProfileUpdatedAt();
    firestoreState.docs.set('users/uid-test/settings/technician_profile', {
      profile: cloudProfile,
      updatedAt: '2020-01-01T00:00:00.000Z',
    });

    await syncWithCloud(user);
    expect((await getTechnicianProfile()).firstName).toBe('Local');
    expect(firestoreState.docs.get('users/uid-test/settings/technician_profile')).toMatchObject({
      updatedAt: localUpdatedAt,
    });

    firestoreState.docs.set('users/uid-test/settings/technician_profile', {
      profile: cloudProfile,
      updatedAt: '2030-01-01T00:00:00.000Z',
    });
    await syncWithCloud(user);
    expect((await getTechnicianProfile()).firstName).toBe('Nube');
  });

  it('completa solo los campos vacíos del perfil con la identidad de Google', async () => {
    await saveTechnicianProfile({
      ...createEmptyTechnicianProfile(),
      firstName: 'Daniel',
      lastName: '',
      email: '',
    });

    const changed = await seedProfileFromGoogleUser({
      ...user,
      displayName: 'Otro Nombre',
      email: 'google@example.com',
      phoneNumber: '+5491111111111',
    });

    expect(changed).toBe(true);
    const profile = await getTechnicianProfile();
    expect(profile.firstName).toBe('Daniel');
    expect(profile.lastName).toBe('');
    expect(profile.email).toBe('google@example.com');
    expect(profile.phone).toBe('+5491111111111');
  });

  it('al iniciar sesión en un dispositivo nuevo conserva el perfil remoto y completa datos faltantes', async () => {
    const cloudProfile = {
      ...createEmptyTechnicianProfile(),
      firstName: 'Nube',
      lastName: 'Técnico',
      email: '',
      phone: '',
    };
    firestoreState.docs.set('users/uid-test/settings/technician_profile', {
      profile: cloudProfile,
      updatedAt: '2020-01-01T00:00:00.000Z',
    });

    await syncAccountWithGoogleUser({
      ...user,
      displayName: 'Daniel Google',
      email: 'google@example.com',
      phoneNumber: '+5491111111111',
    });

    const local = await getTechnicianProfile();
    expect(local.firstName).toBe('Nube');
    expect(local.lastName).toBe('Técnico');
    expect(local.email).toBe('google@example.com');
    expect(local.phone).toBe('+5491111111111');
    expect(firestoreState.docs.get('users/uid-test/settings/technician_profile')).toMatchObject({
      profile: {
        firstName: 'Nube',
        lastName: 'Técnico',
        email: 'google@example.com',
        phone: '+5491111111111',
      },
    });
  });

  it('no intenta sincronizar sin conexión', async () => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    await expect(syncWithCloud(user)).rejects.toBeInstanceOf(CloudOfflineError);
  });
});
