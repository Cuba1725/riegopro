import { type SyncEntity, type SyncOutboxEntry } from './database';
import { getActiveDb } from './scope';
import { notifyLocalDataChanged } from '../services/syncEvents';

export function syncOutboxId(entity: SyncEntity, recordId: string): string {
  return `${entity}:${recordId}`;
}

/** Registra una eliminación local para propagarla a Firestore en la próxima sincronización. */
export async function enqueueSyncDelete(entity: SyncEntity, recordId: string): Promise<void> {
  const db = getActiveDb();
  const entry: SyncOutboxEntry = {
    id: syncOutboxId(entity, recordId),
    entity,
    recordId,
    op: 'delete',
    queuedAt: new Date().toISOString(),
  };
  await db.syncOutbox.put(entry);
  notifyLocalDataChanged();
}
