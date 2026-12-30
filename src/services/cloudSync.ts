import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import type { RiegoProDatabase, SyncEntity } from '../db/database';
import { getActiveDb, getActiveScope, isSameScope } from '../db/scope';
import {
  getTechnicianProfile,
  getTechnicianProfileUpdatedAt,
  hasTechnicianProfileContent,
  isTechnicianProfile,
  saveTechnicianProfileFromCloud,
} from '../db/technicianProfileRepo';
import type { Client, Property, ServiceRecord, TechnicianProfile } from '../types/domain';
import { firestore, type CloudUser } from './firebase';

type SyncRecord = Client | Property | ServiceRecord;

export class CloudOfflineError extends Error {
  constructor() {
    super('Sin conexión a internet.');
    this.name = 'CloudOfflineError';
  }
}

export class CloudScopeMismatchError extends Error {
  constructor() {
    super('El ámbito local activo no coincide con la cuenta autenticada.');
    this.name = 'CloudScopeMismatchError';
  }
}

/** Impide sincronizar datos locales de otra cuenta o del espacio local bajo un UID ajeno. */
export function assertScopeMatchesUid(uid: string): RiegoProDatabase {
  const activeScope = getActiveScope();
  if (!activeScope || activeScope.kind !== 'account' || !isSameScope(activeScope, { kind: 'account', uid })) {
    throw new CloudScopeMismatchError();
  }
  return getActiveDb();
}

export interface CloudSyncResult {
  pushed: number;
  pulled: number;
}

const COLLECTION_BY_ENTITY: Record<SyncEntity, string> = {
  clients: 'clients',
  properties: 'properties',
  services: 'services',
};

const SYNCABLE_ENTITIES: SyncEntity[] = ['clients', 'properties', 'services'];

function cleanRecord<T extends object>(record: T): Record<string, unknown> {
  return JSON.parse(JSON.stringify(record)) as Record<string, unknown>;
}

async function readLocalRecords(
  db: RiegoProDatabase,
  entity: SyncEntity
): Promise<Map<string, SyncRecord>> {
  const rows: SyncRecord[] =
    entity === 'clients'
      ? await db.clients.toArray()
      : entity === 'properties'
        ? await db.properties.toArray()
        : await db.services.toArray();
  return new Map(rows.map((record) => [record.id, record]));
}

async function putLocalRecord(
  db: RiegoProDatabase,
  entity: SyncEntity,
  record: SyncRecord
): Promise<void> {
  if (entity === 'clients') {
    await db.clients.put(record as Client);
  } else if (entity === 'properties') {
    await db.properties.put(record as Property);
  } else {
    await db.services.put(record as ServiceRecord);
  }
}

async function deleteLocalRecord(
  db: RiegoProDatabase,
  entity: SyncEntity,
  id: string
): Promise<void> {
  if (entity === 'clients') {
    await db.clients.delete(id);
  } else if (entity === 'properties') {
    await db.properties.delete(id);
  } else {
    await db.services.delete(id);
  }
}

async function flushPendingDeletes(db: RiegoProDatabase, uid: string): Promise<void> {
  const entries = await db.syncOutbox.toArray();
  for (const entry of entries) {
    assertScopeMatchesUid(uid);
    const collectionName = COLLECTION_BY_ENTITY[entry.entity];
    await deleteDoc(doc(firestore, 'users', uid, collectionName, entry.recordId));
    await setDoc(doc(firestore, 'users', uid, 'tombstones', `${entry.entity}_${entry.recordId}`), {
      entity: entry.entity,
      recordId: entry.recordId,
      deletedAt: entry.queuedAt,
    });
    await db.syncOutbox.delete(entry.id);
  }
}

async function syncProfile(uid: string): Promise<CloudSyncResult> {
  const localProfile = await getTechnicianProfile();
  const localHasContent = hasTechnicianProfileContent(localProfile);
  const localUpdatedAt = await getTechnicianProfileUpdatedAt();
  const ref = doc(firestore, 'users', uid, 'settings', 'technician_profile');
  const snapshot = await getDoc(ref);
  const cloudData = snapshot.exists()
    ? (snapshot.data() as { profile?: unknown; updatedAt?: unknown })
    : null;
  const cloudProfile = cloudData && isTechnicianProfile(cloudData.profile) ? cloudData.profile : null;
  const cloudUpdatedAt = typeof cloudData?.updatedAt === 'string' ? cloudData.updatedAt : '';

  if (cloudProfile) {
    if (localHasContent && localUpdatedAt && localUpdatedAt > cloudUpdatedAt) {
      await setDoc(ref, {
        profile: cleanRecord(localProfile),
        updatedAt: localUpdatedAt,
      });
      return { pushed: 1, pulled: 0 };
    }
    if (!localHasContent || (cloudUpdatedAt && cloudUpdatedAt >= localUpdatedAt)) {
      await saveTechnicianProfileFromCloud(
        cloudProfile,
        cloudUpdatedAt || new Date().toISOString()
      );
      return { pushed: 0, pulled: 1 };
    }
    await setDoc(ref, {
      profile: cleanRecord(localProfile),
      updatedAt: localUpdatedAt || new Date().toISOString(),
    });
    return { pushed: 1, pulled: 0 };
  }

  if (localHasContent) {
    const updatedAt = localUpdatedAt || new Date().toISOString();
    if (!localUpdatedAt) {
      await saveTechnicianProfileFromCloud(localProfile, updatedAt);
    }
    await setDoc(ref, {
      profile: cleanRecord(localProfile),
      updatedAt,
    });
    return { pushed: 1, pulled: 0 };
  }

  return { pushed: 0, pulled: 0 };
}

/**
 * Sincroniza los datos locales con Firestore usando updatedAt como criterio:
 * - Los borrados locales pendientes se propagan mediante tombstones.
 * - El registro más reciente (local o nube) gana en conflictos simples.
 * - Las fotos permanecen locales en el plan Spark.
 */
export async function syncWithCloud(user: CloudUser): Promise<CloudSyncResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new CloudOfflineError();
  }
  const uid = user.uid;
  const db = assertScopeMatchesUid(uid);
  let pushed = 0;
  let pulled = 0;

  await flushPendingDeletes(db, uid);

  const tombstoneSnapshot = await getDocs(collection(firestore, 'users', uid, 'tombstones'));
  const tombstones = new Map<string, string>();
  tombstoneSnapshot.forEach((item) => {
    const data = item.data() as { entity?: unknown; recordId?: unknown; deletedAt?: unknown };
    if (
      (data.entity === 'clients' || data.entity === 'properties' || data.entity === 'services') &&
      typeof data.recordId === 'string' &&
      typeof data.deletedAt === 'string'
    ) {
      tombstones.set(`${data.entity}:${data.recordId}`, data.deletedAt);
    }
  });

  for (const entity of SYNCABLE_ENTITIES) {
    assertScopeMatchesUid(uid);
    const collectionName = COLLECTION_BY_ENTITY[entity];
    const local = await readLocalRecords(db, entity);
    const cloudSnapshot = await getDocs(collection(firestore, 'users', uid, collectionName));
    const cloud = new Map<string, SyncRecord>();
    cloudSnapshot.forEach((item) => {
      const data = item.data() as Record<string, unknown>;
      cloud.set(item.id, { ...data, id: item.id } as unknown as SyncRecord);
    });

    // Aplicar borrados remotos (tombstones) que sean más recientes que el registro local.
    for (const [id, record] of Array.from(local.entries())) {
      const deletedAt = tombstones.get(`${entity}:${id}`);
      if (deletedAt && deletedAt >= (record.updatedAt ?? '')) {
        await deleteLocalRecord(db, entity, id);
        local.delete(id);
      }
    }

    for (const [id, record] of local) {
      const cloudRecord = cloud.get(id);
      if (!cloudRecord) {
        const deletedAt = tombstones.get(`${entity}:${id}`);
        if (deletedAt && deletedAt >= (record.updatedAt ?? '')) continue;
        await setDoc(
          doc(firestore, 'users', uid, collectionName, id),
          cleanRecord(record)
        );
        pushed += 1;
        continue;
      }
      const localStamp = record.updatedAt ?? '';
      const cloudStamp = cloudRecord.updatedAt ?? '';
      if (cloudStamp > localStamp) {
        await putLocalRecord(db, entity, cloudRecord);
        pulled += 1;
      } else if (localStamp > cloudStamp) {
        await setDoc(
          doc(firestore, 'users', uid, collectionName, id),
          cleanRecord(record)
        );
        pushed += 1;
      }
    }

    for (const [id, cloudRecord] of cloud) {
      if (local.has(id)) continue;
      const deletedAt = tombstones.get(`${entity}:${id}`);
      const cloudStamp = cloudRecord.updatedAt ?? '';
      if (deletedAt && deletedAt >= cloudStamp) {
        await deleteDoc(doc(firestore, 'users', uid, collectionName, id));
        continue;
      }
      await putLocalRecord(db, entity, cloudRecord);
      pulled += 1;
    }
  }

  assertScopeMatchesUid(uid);
  const profileResult = await syncProfile(uid);
  pushed += profileResult.pushed;
  pulled += profileResult.pulled;

  return { pushed, pulled };
}

/**
 * Completa los datos vacíos del perfil local con la identidad de Google.
 * No pisa datos existentes cargados por el técnico.
 */
export async function seedProfileFromGoogleUser(user: CloudUser): Promise<boolean> {
  assertScopeMatchesUid(user.uid);
  const profile = await getTechnicianProfile();
  const nameParts = (user.displayName ?? '').trim().split(/\s+/).filter(Boolean);
  const updates: Partial<TechnicianProfile> = {};
  if (!profile.firstName.trim() && !profile.lastName.trim() && nameParts.length > 0) {
    updates.firstName = nameParts[0];
    updates.lastName = nameParts.slice(1).join(' ');
  }
  if (!profile.email.trim() && user.email) {
    updates.email = user.email;
  }
  if (!profile.phone.trim() && user.phoneNumber) {
    updates.phone = user.phoneNumber;
  }
  if (Object.keys(updates).length === 0) return false;
  await saveTechnicianProfileFromCloud(
    { ...profile, ...updates },
    new Date().toISOString()
  );
  return true;
}

/**
 * Flujo de inicio de sesión/sincronización: primero fusiona con la nube para no
 * pisar un perfil remoto existente, luego completa datos vacíos con Google y
 * vuelve a subir solo si el perfil local cambió.
 */
export async function syncAccountWithGoogleUser(user: CloudUser): Promise<CloudSyncResult> {
  const base = await syncWithCloud(user);
  const seeded = await seedProfileFromGoogleUser(user);
  if (!seeded) return base;
  const afterSeed = await syncWithCloud(user);
  return {
    pushed: base.pushed + afterSeed.pushed,
    pulled: base.pulled + afterSeed.pulled,
  };
}
