import { db } from './database';
import type { PhotoStage, ServicePhoto } from '../types/domain';

export interface SavePhotoInput {
  serviceId: string;
  stage: PhotoStage;
  caption?: string;
  mimeType: string;
  blob: Blob;
  width: number;
  height: number;
}

export async function saveServicePhoto(input: SavePhotoInput): Promise<ServicePhoto> {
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
  };
  await db.photos.add(photo);
  return photo;
}

export async function updatePhotoMeta(
  id: string,
  patch: { stage?: PhotoStage; caption?: string }
): Promise<void> {
  const existing = await db.photos.get(id);
  if (!existing) return;
  await db.photos.put({
    ...existing,
    stage: patch.stage ?? existing.stage,
    caption: patch.caption !== undefined ? patch.caption.trim() || undefined : existing.caption,
  });
}

export async function deleteServicePhoto(id: string): Promise<void> {
  await db.photos.delete(id);
}

export async function listPhotosByService(serviceId: string): Promise<ServicePhoto[]> {
  const items = await db.photos.where('serviceId').equals(serviceId).toArray();
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
