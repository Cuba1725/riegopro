import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import {
  createClient,
  createClientWithProperty,
  createProperty,
  deleteClient,
  listPropertiesByClient,
} from '../db/clientsRepo';
import { listPhotosByService, saveServicePhoto } from '../db/photosRepo';
import {
  createServiceDraft,
  deleteService,
  duplicateServiceAsDraft,
  finalizeService,
  getService,
  listServicesByClient,
  reopenServiceAsDraft,
  saveService,
} from '../db/servicesRepo';
import { createEmptySector } from '../constants/checklist';

describe('Persistencia offline en IndexedDB', () => {
  beforeEach(async () => {
    await db.clients.clear();
    await db.properties.clear();
    await db.services.clear();
    await db.photos.clear();
    await db.settings.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('permite crear cliente, múltiples propiedades y múltiples servicios con códigos únicos', async () => {
    const client = await createClient({ name: 'Estancia El Alba', phone: '11 4444-5555' });
    const prop1 = await createProperty({
      clientId: client.id,
      label: 'Parque frente',
      address: 'Ruta 8 km 42',
      locality: 'Pilar',
    });
    const prop2 = await createProperty({
      clientId: client.id,
      label: 'Jardín fondo',
      address: 'Ruta 8 km 42',
      locality: 'Pilar',
    });

    const props = await listPropertiesByClient(client.id);
    expect(props).toHaveLength(2);

    const s1 = await createServiceDraft({ client, property: prop1 });
    const s2 = await createServiceDraft({ client, property: prop2 });
    expect(s1.id).not.toBe(s2.id);
    expect(s1.code).not.toBe(s2.code);
    expect(s1.technician).toBe('Daniel Medina');

    const byClient = await listServicesByClient(client.id);
    expect(byClient).toHaveLength(2);
  });

  it('conserva el snapshot del servicio al eliminar el cliente', async () => {
    const client = await createClient({ name: 'Juan Pérez', phone: '11 2222-3333' });
    const service = await createServiceDraft({ client });
    await deleteClient(client.id);

    const persisted = await getService(service.id);
    expect(persisted?.clientName).toBe('Juan Pérez');
    expect(persisted?.phone).toBe('11 2222-3333');
  });

  it('revierte el alta del cliente si falla la creación de su propiedad', async () => {
    vi.spyOn(db.properties, 'add').mockRejectedValueOnce(new Error('falló IndexedDB'));
    await expect(createClientWithProperty({
      name: 'Alta incompleta',
      phone: '',
      property: { label: 'Principal', address: 'Ruta 1', locality: 'Pilar' },
    })).rejects.toThrow('falló IndexedDB');
    expect(await db.clients.where('name').equals('Alta incompleta').count()).toBe(0);
  });

  it('permite finalizar, reabrir y duplicar reiniciando checklist a no_revisado', async () => {
    const client = await createClient({ name: 'Club Náutico', phone: '11 9999-0000' });
    const draft = await createServiceDraft({ client });
    draft.checklist[0].items[0].status = 'correcto';
    draft.sectors = [{ ...createEmptySector(1), activation: 'correcto', pressure: '3 bar' }];
    await saveService(draft);

    const finalized = await finalizeService(draft);
    expect(finalized.status).toBe('finalizado');
    expect(finalized.finalizedAt).toBeTruthy();

    const duplicate = await duplicateServiceAsDraft(finalized.id);
    expect(duplicate.id).not.toBe(finalized.id);
    expect(duplicate.status).toBe('borrador');
    expect(duplicate.checklist[0].items[0].status).toBe('no_revisado');
    expect(duplicate.sectors[0].activation).toBe('no_revisado');
    expect(duplicate.sectors[0].pressure).toBe('');

    const reopened = await reopenServiceAsDraft(finalized.id);
    expect(reopened.status).toBe('borrador');
  });

  it('elimina fotografías asociadas al eliminar un servicio', async () => {
    const client = await createClient({ name: 'Hotel Verde', phone: '11 1111-1111' });
    const service = await createServiceDraft({ client });
    const fakeBlob = new Blob(['jpeg-data'], { type: 'image/jpeg' });
    await saveServicePhoto({
      serviceId: service.id,
      stage: 'antes',
      mimeType: 'image/jpeg',
      blob: fakeBlob,
      width: 100,
      height: 100,
    });
    expect(await listPhotosByService(service.id)).toHaveLength(1);

    await deleteService(service.id);
    expect(await listPhotosByService(service.id)).toHaveLength(0);
    expect(await getService(service.id)).toBeUndefined();
  });
});
