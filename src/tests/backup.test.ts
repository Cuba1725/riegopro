import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { legacyDb as db } from '../db/database';
import { createClient } from '../db/clientsRepo';
import { createServiceDraft } from '../db/servicesRepo';
import { listPhotosByService, saveServicePhoto } from '../db/photosRepo';
import { saveTechnicianProfile, createEmptyTechnicianProfile } from '../db/technicianProfileRepo';
import {
  buildBackupPayload,
  exportBackup,
  parseBackupJson,
  restoreBackup,
  serializeBackup,
} from '../services/backup';

describe('respaldo y restauración de datos', () => {
  beforeEach(async () => {
    await db.clients.clear();
    await db.properties.clear();
    await db.services.clear();
    await db.photos.clear();
    await db.settings.clear();
  });

  afterEach(() => {
    delete (globalThis as { __backupDownload?: unknown }).__backupDownload;
  });

  it('exporta todos los datos con fotos y los restaura íntegros', async () => {
    const client = await createClient({ name: 'Club Norte', phone: '11 5555-0000' });
    const service = await createServiceDraft({ client, documentMode: 'presupuesto' });
    service.estimate = {
      currency: 'ARS',
      items: [{ id: 'i1', kind: 'trabajo', description: 'Instalación', quantity: '1', unit: 'servicio', unitPriceMinor: 100000 }],
      taxPercentBasisPoints: 2100,
      advanceMinor: 30000,
    };
    await db.services.put(service);
    await saveServicePhoto({
      serviceId: service.id,
      stage: 'antes',
      mimeType: 'image/jpeg',
      blob: new Blob(['foto-respaldo'], { type: 'image/jpeg' }),
      width: 12,
      height: 10,
    });
    const storedPhotos = await db.photos.toArray();
    expect(storedPhotos).toHaveLength(1);
    // jsdom + fake-indexeddb no conservan los métodos nativos de Blob al leer;
    // se inyecta un Blob real para probar la serialización base64.
    const photoSpy = vi.spyOn(db.photos, 'toArray').mockResolvedValueOnce([
      {
        ...storedPhotos[0],
        blob: new Blob(['foto-respaldo'], { type: 'image/jpeg' }),
      },
    ]);
    await saveTechnicianProfile({ ...createEmptyTechnicianProfile(), firstName: 'Ana', lastName: 'Pérez' });

    const payload = await buildBackupPayload();
    photoSpy.mockRestore();
    expect(payload.app).toBe('RiegoPro');
    expect(payload.data.clients).toHaveLength(1);
    expect(payload.data.services).toHaveLength(1);
    expect(payload.data.photos[0].dataUrl).toBe(
      `data:image/jpeg;base64,${btoa('foto-respaldo')}`
    );

    await db.clients.clear();
    await db.properties.clear();
    await db.services.clear();
    await db.photos.clear();
    await db.settings.clear();

    const parsed = parseBackupJson(serializeBackup(payload));
    const summary = await restoreBackup(parsed);
    expect(summary).toMatchObject({ clients: 1, services: 1, photos: 1 });

    const restoredService = await db.services.get(service.id);
    expect(restoredService?.estimate?.taxPercentBasisPoints).toBe(2100);
    expect(restoredService?.estimate?.advanceMinor).toBe(30000);
    const restoredPhotos = await listPhotosByService(service.id);
    expect(restoredPhotos).toHaveLength(1);
    expect(restoredPhotos[0]).toMatchObject({
      serviceId: service.id,
      stage: 'antes',
      mimeType: 'image/jpeg',
      width: 12,
      height: 10,
    });
    const profileSetting = await db.settings.get('technician_profile');
    expect(profileSetting?.value).toContain('Ana');
  });

  it('rechaza archivos que no son respaldos válidos de RiegoPro', () => {
    expect(() => parseBackupJson('no es json')).toThrow(/JSON válido/);
    expect(() => parseBackupJson(JSON.stringify({ app: 'OtraApp' }))).toThrow(/RiegoPro/);
    expect(() =>
      parseBackupJson(JSON.stringify({ app: 'RiegoPro', formatVersion: 99, data: {} }))
    ).toThrow(/versión/);
    expect(() =>
      parseBackupJson(JSON.stringify({
        app: 'RiegoPro',
        formatVersion: 1,
        data: { clients: [], properties: [], services: [], photos: [{ id: 'x' }], settings: [] },
      }))
    ).toThrow(/fotografías/);
  });

  it('exporta en navegador como archivo JSON descargable', async () => {
    const clicked: string[] = [];
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const originalClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = () => 'blob:respaldo';
    URL.revokeObjectURL = () => undefined;
    HTMLAnchorElement.prototype.click = function click() {
      clicked.push(this.download);
    };
    try {
      const result = await exportBackup();
      expect(result.mode).toBe('downloaded');
      expect(result.fileName).toMatch(/^RiegoPro_respaldo_\d{4}-\d{2}-\d{2}\.json$/);
      expect(clicked).toEqual([result.fileName]);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      HTMLAnchorElement.prototype.click = originalClick;
    }
  });
});
