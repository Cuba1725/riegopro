import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { legacyDb as db } from '../db/database';
import { createClient } from '../db/clientsRepo';
import {
  convertEstimateToMaintenanceDraft,
  createServiceDraft,
  finalizeService,
  getService,
  updateEstimateStatus,
} from '../db/servicesRepo';
import { resolveEstimateStatus } from '../services/estimateStatus';
import { generateDocumentReport } from '../pdf/generateDocument';
import { generateEstimateReport } from '../pdf/generateEstimateReport';

describe('ciclo comercial del presupuesto', () => {
  beforeEach(async () => {
    await db.clients.clear();
    await db.properties.clear();
    await db.services.clear();
    await db.photos.clear();
    await db.settings.clear();
  });

  afterEach(() => {
    db.close();
    db.open();
  });

  it('finaliza el presupuesto como enviado y registra cambios de estado con historial', async () => {
    const client = await createClient({ name: 'Cliente Presupuesto', phone: '' });
    const draft = await createServiceDraft({ client, documentMode: 'presupuesto' });
    draft.estimate = {
      currency: 'ARS',
      items: [{ id: 'i1', kind: 'trabajo', description: 'Cambio de válvulas', quantity: '1', unit: 'servicio', unitPriceMinor: 50000 }],
      taxPercentBasisPoints: 2100,
      advanceMinor: 10000,
    };
    draft.clientSignature = {
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      signerName: 'Juan Pérez',
      signedAt: '2026-12-28T10:00:00.000Z',
    };
    await db.services.put(draft);

    expect(resolveEstimateStatus(draft)).toBe('borrador');
    const finalized = await finalizeService(draft);
    expect(finalized.estimateStatus).toBe('enviado');
    expect(finalized.estimateStatusHistory).toHaveLength(1);
    expect(finalized.clientSignature?.signerName).toBe('Juan Pérez');

    const approved = await updateEstimateStatus(finalized.id, 'aprobado');
    expect(approved.estimateStatus).toBe('aprobado');
    expect(approved.estimateStatusHistory?.map((event) => event.status)).toEqual(['enviado', 'aprobado']);
    expect(resolveEstimateStatus(approved)).toBe('aprobado');
  });

  it('convierte un presupuesto aprobado en borrador de mantenimiento sin alterar el original', async () => {
    const client = await createClient({ name: 'Estancia Sur', phone: '11 4444-1111' });
    const source = await createServiceDraft({ client, documentMode: 'presupuesto' });
    source.address = 'Ruta 2 km 10';
    source.locality = 'La Plata';
    source.estimate = {
      currency: 'ARS',
      workDescription: 'Reemplazo de electroválvulas del sector 2.',
      items: [
        { id: 'm1', kind: 'material', description: 'Electroválvula 24V', quantity: '2', unit: 'u', unitPriceMinor: 25000, includedInDocument: true },
        { id: 'w1', kind: 'trabajo', description: 'Instalación', quantity: '1', unit: 'servicio', unitPriceMinor: 40000, includedInDocument: true },
      ],
    };
    source.estimateStatus = 'aprobado';
    await db.services.put(source);
    const snapshot = JSON.stringify(await getService(source.id));

    const draft = await convertEstimateToMaintenanceDraft(source.id);
    expect(draft.documentMode).toBe('mantenimiento');
    expect(draft.status).toBe('borrador');
    expect(draft.clientId).toBe(client.id);
    expect(draft.address).toBe('Ruta 2 km 10');
    expect(draft.diagnosis.general).toBe('Reemplazo de electroválvulas del sector 2.');
    expect(draft.materials).toHaveLength(1);
    expect(draft.materials[0]).toMatchObject({ description: 'Electroválvula 24V', quantity: '2', includedInDocument: false });
    expect(draft.checklist.flatMap((category) => category.items).every((item) => item.status === 'no_revisado')).toBe(true);
    expect(draft.clientSignature).toBeUndefined();
    expect(draft.estimateStatus).toBeUndefined();
    expect(JSON.stringify(await getService(source.id))).toBe(snapshot);
  });

  it('genera un PDF de presupuesto con firma y totales', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.clientName = 'Cliente PDF';
    service.status = 'finalizado';
    service.estimate = {
      currency: 'ARS',
      workDescription: 'Instalación completa de riego.',
      items: [{ id: 'i1', kind: 'trabajo', description: 'Instalación', quantity: '1', unit: 'servicio', unitPriceMinor: 100000 }],
      taxPercentBasisPoints: 2100,
      advanceMinor: 20000,
      paymentTerms: 'Transferencia',
    };
    service.estimateStatus = 'enviado';
    const result = await generateEstimateReport(service);
    expect(result.fileName).toMatch(/^RiegoPro_Presupuesto_/);
    const text = await result.blob.text();
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(result.blob.size).toBeGreaterThan(2000);

    const dispatched = await generateDocumentReport(service);
    expect(dispatched.fileName).toBe(result.fileName);
  });

  it('incrusta una firma PNG real en el PDF de presupuesto', async () => {
    const service = await createServiceDraft({ documentMode: 'presupuesto' });
    service.clientName = 'Cliente Firma';
    service.status = 'finalizado';
    service.estimate = {
      currency: 'ARS',
      items: [{ id: 'i1', kind: 'trabajo', description: 'Instalación', quantity: '1', unit: 'servicio', unitPriceMinor: 100000 }],
    };
    service.estimateStatus = 'aprobado';

    const withoutSignature = await generateEstimateReport(service);
    const withoutText = await withoutSignature.blob.text();
    const imagesWithout = (withoutText.match(/\/Subtype \/Image\b/g) ?? []).length;

    const signed = {
      ...service,
      clientSignature: {
        dataUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAAAoCAYAAAA16j4lAAAAfElEQVR42u3Wuw0AIAhAQaZh/w21stbG+OFewgJeUCMWysw2JnS8bR6g70QGbZtB22bQtbcZdJFtBn0X9NtXhqbn/8fboCKfAIEWaIEWaIEGDRq0QAu0tkP9PoABAwYsbzRogRZogRZogRZogRZo0KBBC7RAC7RAC7Teh+5qPMHIe338nAAAAABJRU5ErkJggg==',
        signerName: 'María López',
        signedAt: '2026-12-28T10:00:00.000Z',
      },
    };
    const withSignature = await generateEstimateReport(signed);
    const withText = await withSignature.blob.text();
    const imagesWith = (withText.match(/\/Subtype \/Image\b/g) ?? []).length;

    expect(withSignature.fileName).toBe(withoutSignature.fileName);
    expect(withText.startsWith('%PDF-')).toBe(true);
    expect(imagesWith).toBeGreaterThan(imagesWithout);
    expect(withSignature.blob.size).toBeGreaterThan(withoutSignature.blob.size);
  });
});
