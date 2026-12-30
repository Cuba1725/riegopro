import { getActiveDb } from './scope';
import { DEFAULT_DOCUMENT_INCLUSION } from '../constants/document';
import type { PhotoStage, ServicePhoto } from '../types/domain';

export interface SavePhotoInput {
  serviceId: string;
  stage: PhotoStage;
  caption?: string;
  mimeType: string;
  blob: Blob;
  width: number;
  height: number;
  includedInDocument?: boolean;
}

export async function saveServicePhoto(input: SavePhotoInput): Promise<ServicePhoto> {
  const db = getActiveDb();
  const photo: ServicePhoto = {
    id: crypto.randomUUID(),
    serviceId: input.serviceId,
    stage: input.stage,
    caption: input.caption?.trim() || undefined,
    mimeType: input.mimeType,
    blob: input.blob,
    width: input.width,
    height: input.height,
    createdAt: new Date().toISOString(),
    includedInDocument: input.includedInDocument ?? DEFAULT_DOCUMENT_INCLUSION,
  };
  await db.photos.add(photo);
  return photo;
}

export async function updatePhotoMeta(
  id: string,
  patch: { stage?: PhotoStage; caption?: string; includedInDocument?: boolean }
): Promise<void> {
  const db = getActiveDb();
  const existing = await db.photos.get(id);
  if (!existing) return;
  await db.photos.put({
    ...existing,
    stage: patch.stage ?? existing.stage,
    caption: patch.caption !== undefined ? patch.caption.trim() || undefined : existing.caption,
    includedInDocument: patch.includedInDocument ?? existing.includedInDocument,
  });
}

export async function deleteServicePhoto(id: string): Promise<void> {
  const db = getActiveDb();
  await db.photos.delete(id);
}

export async function listPhotosByService(serviceId: string): Promise<ServicePhoto[]> {
  const db = getActiveDb();
  const items = await db.photos.where('serviceId').equals(serviceId).toArray();
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
