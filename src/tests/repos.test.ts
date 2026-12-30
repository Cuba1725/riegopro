import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { legacyDb as db } from '../db/database';
import {
  createClient,
  createClientWithProperty,
  createProperty,
  deleteClient,
  listPropertiesByClient,
} from '../db/clientsRepo';
import { listPhotosByService, saveServicePhoto, updatePhotoMeta } from '../db/photosRepo';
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
import { createEmptyMaterialItem, createEmptySector } from '../constants/checklist';
import { isIncludedInDocument, resolveDocumentMode } from '../services/documentCompatibility';
import { resolveEstimateLaborItems } from '../services/estimateCompatibility';
import {
  createEmptyTechnicianProfile,
  getTechnicianProfile,
  saveTechnicianProfile,
  TECHNICIAN_PROFILE_SETTING_KEY,
} from '../db/technicianProfileRepo';
import type { CheckStatus, TechnicianProfile } from '../types/domain';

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
    expect(s1.documentMode).toBe('mantenimiento');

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

  it('resuelve perfil vacío, guarda, edita y recupera campos opcionales', async () => {
    expect(await getTechnicianProfile()).toEqual(createEmptyTechnicianProfile());
    const profile: TechnicianProfile = {
      ...createEmptyTechnicianProfile(),
      firstName: '  Ana ',
      lastName: ' Pérez  ',
      whatsapp: '+54 11 1234-5678',
      otherSocialNetworks: [{ name: ' LinkedIn ', value: ' ana-perez ' }],
    };
    const saved = await saveTechnicianProfile(profile);
    expect(saved.firstName).toBe('Ana');
    expect(saved.lastName).toBe('Pérez');
    expect(saved.otherSocialNetworks).toEqual([{ name: 'LinkedIn', value: 'ana-perez' }]);
    expect(await getTechnicianProfile()).toEqual(saved);
    expect(await db.settings.get(TECHNICIAN_PROFILE_SETTING_KEY)).toBeTruthy();

    const edited = await saveTechnicianProfile({ ...saved, phone: '11 4444-5555', email: 'a@b.com' });
    expect(await getTechnicianProfile()).toEqual(edited);
    expect(edited.phone).toBe('11 4444-5555');
    expect(edited.email).toBe('a@b.com');
    expect(edited.website).toBe('');
  });

  it('resuelve datos inválidos de perfil como vacío sin romper la configuración', async () => {
    await db.settings.put({ key: TECHNICIAN_PROFILE_SETTING_KEY, value: '{ JSON roto' });
    expect(await getTechnicianProfile()).toEqual(createEmptyTechnicianProfile());
    await db.settings.put({
      key: TECHNICIAN_PROFILE_SETTING_KEY,
      value: JSON.stringify({ firstName: 12, otherSocialNetworks: 'no es una lista' }),
    });
    expect(await getTechnicianProfile()).toEqual(createEmptyTechnicianProfile());
  });

  it('interpreta registros históricos sin modalidad ni flags sin reescribirlos', async () => {
    const draft = await createServiceDraft();
    const historical = { ...draft };
    delete historical.documentMode;
    delete historical.estimate;
    historical.checklist[0].items[0] = {
      ...historical.checklist[0].items[0],
      includedInDocument: undefined,
    };
    await db.services.put(historical);

    const loaded = await getService(draft.id);
    expect(loaded?.documentMode).toBeUndefined();
    expect(resolveDocumentMode(loaded?.documentMode)).toBe('mantenimiento');
    expect(isIncludedInDocument(loaded?.checklist[0].items[0].includedInDocument)).toBe(true);

    if (!loaded) throw new Error('El servicio histórico no se recuperó.');
    await saveService(loaded);
    const savedAgain = await getService(draft.id);
    expect(savedAgain?.documentMode).toBeUndefined();
    expect(savedAgain?.estimate).toBeUndefined();
  });

  it('persiste y recupera modalidad, presupuesto e inclusiones sin mezclar materiales', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.checklist[0].items[0].status = 'corregido';
    service.checklist[0].items[0].includedInDocument = false;
    service.sectors = [{ ...createEmptySector(1), includedInDocument: false }];
    service.diagnosis.includedSections = { general: false, repairsPerformed: true };
    service.materials = [{
      id: 'used-material', description: 'Material utilizado', quantity: '2', unit: 'u',
      unitPriceMinor: 1250, includedInDocument: false,
    }];
    service.estimate = {
      currency: 'ARS',
      items: [{
        id: 'estimate-work', kind: 'trabajo', description: 'Trabajo propuesto', quantity: '1',
        unit: 'servicio', unitPriceMinor: 250000, includedInDocument: true,
      }],
      labor: { description: 'Mano de obra', amountMinor: 80000, includedInDocument: false },
      discount: { kind: 'porcentaje', percentBasisPoints: 500 },
      validityDays: 15,
      paymentTerms: '50 % de anticipo',
    };
    await saveService(service);

    const loaded = await getService(service.id);
    expect(loaded?.documentMode).toBe('presupuesto');
    expect(resolveDocumentMode(loaded?.documentMode)).toBe('presupuesto');
    expect(loaded?.checklist[0].items[0]).toMatchObject({ status: 'corregido', includedInDocument: false });
    expect(loaded?.sectors[0].includedInDocument).toBe(false);
    expect(loaded?.diagnosis.includedSections).toEqual({ general: false, repairsPerformed: true });
    expect(loaded?.materials[0]).toMatchObject({ description: 'Material utilizado', unitPriceMinor: 1250 });
    expect(loaded?.estimate?.items[0].description).toBe('Trabajo propuesto');
    expect(loaded?.estimate?.labor?.amountMinor).toBe(80000);
    expect(loaded?.estimate?.discount).toEqual({ kind: 'porcentaje', percentBasisPoints: 500 });
    expect(isIncludedInDocument(loaded?.estimate?.labor?.includedInDocument)).toBe(false);
    expect(loaded?.materials[0].description).not.toBe(loaded?.estimate?.items[0].description);
  });

  it('recupera una línea histórica labor sin reescribirla al leer el servicio', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.estimate = {
      currency: 'ARS',
      items: [],
      labor: { description: 'Instalación histórica', amountMinor: 34500, includedInDocument: false },
    };
    await saveService(service);

    const loaded = await getService(service.id);
    expect(loaded?.estimate?.laborItems).toBeUndefined();
    expect(resolveEstimateLaborItems(loaded!.estimate!)).toEqual([{
      id: 'legacy-labor',
      description: 'Instalación histórica',
      amountMinor: 34500,
      includedInDocument: false,
    }]);
  });

  it('prioriza laborItems cuando existe, incluso si también quedó labor legado', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.estimate = {
      currency: 'ARS',
      items: [],
      labor: { description: 'Legado no sumable', amountMinor: 999999 },
      laborItems: [
        { id: 'labor-a', description: 'Montaje', amountMinor: 12000, includedInDocument: true },
        { id: 'labor-b', description: 'Puesta en marcha', amountMinor: 8000, includedInDocument: false },
      ],
    };
    await saveService(service);

    const loaded = await getService(service.id);
    const resolved = resolveEstimateLaborItems(loaded!.estimate!);
    expect(resolved).toEqual(service.estimate!.laborItems);
    expect(resolved).toHaveLength(2);
    expect(resolved.map((line) => line.amountMinor)).toEqual([12000, 8000]);
  });

  it('permite ausencia de mano de obra y campos comerciales en presupuestos nuevos e históricos', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.estimate = { currency: 'ARS', items: [] };
    await saveService(service);
    const loaded = await getService(service.id);

    expect(loaded?.estimate?.labor).toBeUndefined();
    expect(loaded?.estimate?.laborItems).toBeUndefined();
    expect(loaded?.estimate?.workDescription).toBeUndefined();
    expect(loaded?.estimate?.commercialObservations).toBeUndefined();
    expect(loaded?.estimate?.validityDays).toBeUndefined();
    expect(loaded?.estimate?.paymentTerms).toBeUndefined();
    expect(resolveEstimateLaborItems(loaded!.estimate!)).toEqual([]);
  });

  it('crea materiales agregados y fotografías nuevas en OFF por defecto', async () => {
    expect(createEmptyMaterialItem().includedInDocument).toBe(false);
    const service = await createServiceDraft();
    const photo = await saveServicePhoto({
      serviceId: service.id,
      stage: 'antes',
      mimeType: 'image/jpeg',
      blob: new Blob(['photo']),
      width: 1,
      height: 1,
    });
    expect(photo.includedInDocument).toBe(false);
    expect((await listPhotosByService(service.id))[0].includedInDocument).toBe(false);
  });

  it('conserva los cinco estados históricos al guardar y recuperar', async () => {
    const service = await createServiceDraft();
    const historicalStatuses: CheckStatus[] = [
      'correcto', 'requiere_ajuste', 'requiere_reparacion', 'no_revisado', 'no_aplica',
    ];
    historicalStatuses.forEach((status, index) => {
      service.checklist[0].items[index].status = status;
    });
    await saveService(service);

    const loaded = await getService(service.id);
    expect(loaded?.checklist[0].items.slice(0, 5).map((item) => item.status)).toEqual(historicalStatuses);
  });

  it('conserva inclusiones ON/OFF independientes al guardar, cerrar conceptualmente y reabrir', async () => {
    const service = await createServiceDraft();
    service.checklist[0].items[0].status = 'corregido';
    service.checklist[0].items[0].observation = 'Reparado en la visita.';
    service.checklist[0].items[0].includedInDocument = false;
    service.sectors = [{ ...createEmptySector(1), activation: 'correcto', pressure: '2.5 bar', includedInDocument: false }];
    service.diagnosis.general = 'Diagnóstico guardado.';
    service.diagnosis.includedSections = { general: false };
    service.materials = [{ id: 'm-off', description: 'Válvula', quantity: '2', unit: 'u', includedInDocument: false }];
    await saveService(service);

    const reopened = await getService(service.id);
    expect(reopened?.checklist[0].items[0]).toMatchObject({
      status: 'corregido', observation: 'Reparado en la visita.', includedInDocument: false,
    });
    expect(reopened?.sectors[0]).toMatchObject({
      activation: 'correcto', pressure: '2.5 bar', includedInDocument: false,
    });
    expect(reopened?.diagnosis).toMatchObject({
      general: 'Diagnóstico guardado.', includedSections: { general: false },
    });
    expect(reopened?.materials[0]).toMatchObject({
      description: 'Válvula', quantity: '2', unit: 'u', includedInDocument: false,
    });

    if (!reopened) throw new Error('El servicio no se recuperó.');
    reopened.checklist[0].items[0].includedInDocument = true;
    reopened.sectors[0].includedInDocument = true;
    reopened.diagnosis.includedSections = { general: true };
    reopened.materials[0].includedInDocument = true;
    await saveService(reopened);
    const reactivated = await getService(service.id);
    expect(reactivated?.checklist[0].items[0].includedInDocument).toBe(true);
    expect(reactivated?.sectors[0].includedInDocument).toBe(true);
    expect(reactivated?.diagnosis.includedSections?.general).toBe(true);
    expect(reactivated?.materials[0].includedInDocument).toBe(true);
    expect(reactivated?.checklist[0].items[0].status).toBe('corregido');
    expect(reactivated?.checklist[0].items[0].observation).toBe('Reparado en la visita.');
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
    draft.documentMode = 'presupuesto';
    draft.estimate = {
      currency: 'ARS',
      items: [{ id: 'quote-line', kind: 'material', description: 'Concepto cotizado', quantity: '3', unit: 'u', unitPriceMinor: 2500 }],
      labor: { description: 'Colocación', amountMinor: 15000 },
      paymentTerms: 'Transferencia',
    };
    draft.materials = [{ id: 'used-line', description: 'Material usado', quantity: '1', unit: 'u' }];
    draft.checklist[0].items[0].includedInDocument = true;
    draft.checklist[0].items[0].status = 'correcto';
    draft.sectors = [{ ...createEmptySector(1), activation: 'correcto', pressure: '3 bar', includedInDocument: true }];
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
    expect(duplicate.sectors[0].includedInDocument).toBe(false);
    expect(duplicate.checklist[0].items[0].includedInDocument).toBe(false);
    expect(duplicate.estimate?.items[0].includedInDocument).toBeUndefined();
    expect(duplicate.estimate?.labor?.includedInDocument).toBeUndefined();
    expect(duplicate.documentMode).toBe('presupuesto');
    expect(duplicate.estimate?.items[0].description).toBe('Concepto cotizado');
    expect(duplicate.materials).toEqual([]);

    const reopened = await reopenServiceAsDraft(finalized.id);
    expect(reopened.status).toBe('borrador');
    expect(reopened.documentMode).toBe('presupuesto');
    expect(reopened.estimate?.items[0].description).toBe('Concepto cotizado');
    expect(reopened.materials[0].description).toBe('Material usado');
    expect(reopened.sectors[0].includedInDocument).toBe(true);
    expect(reopened.checklist[0].items[0].includedInDocument).toBe(true);
  });

  it('captura el perfil al finalizar y una edición posterior no cambia el snapshot guardado', async () => {
    const client = await createClient({ name: 'Cliente Snapshot', phone: '' });
    const draft = await createServiceDraft({ client });
    draft.technician = 'Nombre legado preservado';
    const firstProfile = await saveTechnicianProfile({
      ...createEmptyTechnicianProfile(), firstName: 'Técnica', lastName: 'Inicial', phone: '111',
    });

    const finalized = await finalizeService(draft);
    expect(finalized.technician).toBe('Nombre legado preservado');
    expect(finalized.technicianSnapshot).toEqual(firstProfile);
    expect((await getService(draft.id))?.technicianSnapshot).toEqual(firstProfile);

    await saveTechnicianProfile({ ...firstProfile, phone: '222', email: 'nuevo@example.com' });
    expect((await getService(draft.id))?.technicianSnapshot).toEqual(firstProfile);
  });

  it('no completa documentos históricos sin snapshot al leerlos o guardarlos', async () => {
    const draft = await createServiceDraft({ client: await createClient({ name: 'Cliente antiguo', phone: '' }) });
    const historical = { ...draft, status: 'finalizado' as const, finalizedAt: new Date().toISOString() };
    delete historical.technicianSnapshot;
    await db.services.put(historical);
    await saveTechnicianProfile({ ...createEmptyTechnicianProfile(), firstName: 'Perfil nuevo' });

    const loaded = await getService(draft.id);
    expect(loaded?.technicianSnapshot).toBeUndefined();
    expect(loaded?.technician).toBe(draft.technician);
  });

  it('duplica trabajo y presupuesto sin conservar el snapshot del técnico', async () => {
    const client = await createClient({ name: 'Cliente duplicado', phone: '' });
    const draft = await createServiceDraft({ client, documentMode: 'presupuesto' });
    draft.estimate = {
      currency: 'ARS',
      items: [{ id: 'concepto', kind: 'trabajo', description: 'Instalación', quantity: '1', unit: 'servicio', unitPriceMinor: 1000 }],
      labor: { description: 'Armado', amountMinor: 2000 },
      paymentTerms: 'Efectivo',
    };
    const finalized = await finalizeService(draft);
    const duplicate = await duplicateServiceAsDraft(finalized.id);
    expect(duplicate.technicianSnapshot).toBeUndefined();
    expect(duplicate.estimate?.items[0].description).toBe('Instalación');
    expect(duplicate.documentMode).toBe('presupuesto');
  });

  it('duplica todos los datos comerciales, conceptos y estados de mano de obra con objetos independientes', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.status = 'finalizado';
    service.finalizedAt = new Date().toISOString();
    service.technicianSnapshot = {
      firstName: 'Técnico', lastName: 'Anterior', phone: '111', whatsapp: '', instagram: '',
      otherSocialNetworks: [], email: '', website: '', specialty: '',
    };
    service.estimate = {
      currency: 'ARS',
      items: [
        { id: 'material-off', kind: 'material', description: 'Tubería', quantity: '12.5', unit: 'm', unitPriceMinor: 12500, includedInDocument: false },
        { id: 'work-on', kind: 'trabajo', description: 'Zanjeo', quantity: '1', unit: 'servicio', unitPriceMinor: 40000, includedInDocument: true },
      ],
      labor: { description: 'Formato legado preservado', amountMinor: 5000, includedInDocument: false },
      laborItems: [
        { id: 'labor-off', description: 'Visita', amountMinor: 7000, includedInDocument: false },
        { id: 'labor-on', description: 'Instalación', amountMinor: 90000, includedInDocument: true },
      ],
      discount: { kind: 'importe', amountMinor: 2500 },
      workDescription: 'Instalación completa de riego.',
      commercialObservations: 'Incluye prueba hidráulica.',
      validityDays: 20,
      paymentTerms: '50 % al iniciar',
    };
    await db.services.put(service);

    const duplicate = await duplicateServiceAsDraft(service.id);
    expect(duplicate.technicianSnapshot).toBeUndefined();
    expect(duplicate.status).toBe('borrador');
    expect(duplicate.finalizedAt).toBeUndefined();
    expect(duplicate.estimate).toMatchObject({
      currency: 'ARS',
      workDescription: 'Instalación completa de riego.',
      commercialObservations: 'Incluye prueba hidráulica.',
      validityDays: 20,
      paymentTerms: '50 % al iniciar',
      discount: { kind: 'importe', amountMinor: 2500 },
      labor: { description: 'Formato legado preservado', amountMinor: 5000, includedInDocument: false },
      laborItems: [
        { description: 'Visita', amountMinor: 7000, includedInDocument: false },
        { description: 'Instalación', amountMinor: 90000, includedInDocument: true },
      ],
      items: [
        { kind: 'material', description: 'Tubería', quantity: '12.5', unit: 'm', unitPriceMinor: 12500, includedInDocument: false },
        { kind: 'trabajo', description: 'Zanjeo', quantity: '1', unit: 'servicio', unitPriceMinor: 40000, includedInDocument: true },
      ],
    });
    expect(duplicate.estimate?.items.map((item) => item.id)).not.toEqual(service.estimate!.items.map((item) => item.id));
    expect(duplicate.estimate?.laborItems?.map((item) => item.id)).not.toEqual(service.estimate!.laborItems?.map((item) => item.id));

    duplicate.estimate!.items[0].description = 'Editado en copia';
    duplicate.estimate!.laborItems![0].amountMinor = 1;
    duplicate.estimate!.discount = { kind: 'importe', amountMinor: 0 };
    expect(service.estimate!.items[0].description).toBe('Tubería');
    expect(service.estimate!.laborItems?.[0].amountMinor).toBe(7000);
    expect(service.estimate!.discount).toEqual({ kind: 'importe', amountMinor: 2500 });
    expect((await getService(service.id))?.technicianSnapshot?.lastName).toBe('Anterior');
  });

  it('al reabrir conserva el snapshot anterior y al finalizar de nuevo captura el perfil vigente', async () => {
    const client = await createClient({ name: 'Cliente reapertura', phone: '' });
    const draft = await createServiceDraft({ client });
    await saveTechnicianProfile({ ...createEmptyTechnicianProfile(), firstName: 'Primero' });
    const finalized = await finalizeService(draft);
    const reopened = await reopenServiceAsDraft(finalized.id);
    expect(reopened.technicianSnapshot?.firstName).toBe('Primero');

    await saveTechnicianProfile({ ...createEmptyTechnicianProfile(), firstName: 'Actualizado' });
    const finalizedAgain = await finalizeService(reopened);
    expect(finalizedAgain.technicianSnapshot?.firstName).toBe('Actualizado');
    expect(finalizedAgain.finalizedAt).toBeTruthy();
  });

  it('no guarda una finalización parcial si falla la escritura del documento', async () => {
    const client = await createClient({ name: 'Cliente transacción', phone: '' });
    const draft = await createServiceDraft({ client });
    await saveTechnicianProfile({ ...createEmptyTechnicianProfile(), firstName: 'Snapshot' });
    vi.spyOn(db.services, 'put').mockRejectedValueOnce(new Error('falló IndexedDB'));
    await expect(finalizeService(draft)).rejects.toThrow('falló IndexedDB');
    expect((await getService(draft.id))?.status).toBe('borrador');
    expect((await getService(draft.id))?.technicianSnapshot).toBeUndefined();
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
      includedInDocument: false,
    });
    const photos = await listPhotosByService(service.id);
    expect(photos).toHaveLength(1);
    expect(photos[0].includedInDocument).toBe(false);
    expect(isIncludedInDocument(photos[0].includedInDocument)).toBe(false);
    await updatePhotoMeta(photos[0].id, { includedInDocument: true });
    expect((await listPhotosByService(service.id))[0].includedInDocument).toBe(true);

    await deleteService(service.id);
    expect(await listPhotosByService(service.id)).toHaveLength(0);
    expect(await getService(service.id)).toBeUndefined();
  });
});
