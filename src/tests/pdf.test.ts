import logoPngDataUrl from '../../public/assets/logo-riegopro-pdf.png?inline';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TECHNICIAN,
  createEmptyDiagnosis,
  createEmptySector,
  createInitialChecklist,
} from '../constants/checklist';
import { buildPdfFileName, generateServiceReport } from '../pdf/generateServiceReport';
import type { ServicePhoto, ServiceRecord } from '../types/domain';

function makeSampleService(): ServiceRecord {
  const checklist = createInitialChecklist();
  checklist[0].items[0].status = 'correcto';
  checklist[0].items[1].status = 'requiere_ajuste';
  checklist[0].items[1].observation = 'Horario adelantado 35 minutos.';
  checklist[2].items[3].status = 'requiere_reparacion';
  checklist[2].items[3].observation = 'Solenoide sector 2 sin continuidad.';

  return {
    id: 'svc-1',
    code: 'RP-2026-0001',
    status: 'finalizado',
    clientId: 'cli-1',
    clientName: 'Estancia San Pedro',
    phone: '11 5555-7777',
    address: 'Av. del Libertador 1234',
    locality: 'San Isidro',
    date: '2026-12-22',
    technician: DEFAULT_TECHNICIAN,
    workType: 'mantenimiento_preventivo',
    checklist,
    sectors: [
      {
        ...createEmptySector(1),
        nameOrNumber: 'Sector 1 - Frente',
        activation: 'correcto',
        operation: 'correcto',
        pressure: '2.9 bar',
        flow: '16 l/min',
        uniformity: 'correcto',
        observations: 'Cobertura correcta.',
      },
      {
        ...createEmptySector(2),
        nameOrNumber: 'Sector 2 - Fondo',
        activation: 'requiere_reparacion',
        operation: 'no_revisado',
        pressure: '0 bar',
        flow: '0 l/min',
        uniformity: 'no_revisado',
        observations: 'Requiere reemplazo de solenoide.',
      },
    ],
    diagnosis: {
      ...createEmptyDiagnosis(),
      general: 'Sistema operativo en 1 de 2 sectores.',
      problemsDetected: 'Solenoide quemado en electroválvula 2.',
      repairsPerformed: 'Ajuste de reloj del programador y limpieza de filtro.',
      pendingWork: 'Reemplazar solenoide 24V del sector 2.',
      recommendations: 'Revisar caja de válvulas después de lluvias intensas.',
    },
    materials: [
      {
        id: 'm1',
        description: 'Tobera 15-VAN',
        quantity: '2',
        unit: 'u',
        observation: 'Sector 1',
      },
    ],
    createdAt: '2026-12-22T15:00:00.000Z',
    updatedAt: '2026-12-22T17:00:00.000Z',
    finalizedAt: '2026-12-22T17:00:00.000Z',
  };
}

async function readPdfHeader(blob: Blob): Promise<string> {
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
  return new TextDecoder().decode(bytes.slice(0, 8));
}

describe('Motor PDF offline RiegoPro', () => {
  it('genera un archivo PDF válido sin modificar el servicio original', async () => {
    const service = makeSampleService();
    const snapshot = JSON.stringify(service);

    const result = await generateServiceReport(service, []);
    expect(result.fileName).toBe(buildPdfFileName(service));
    expect(result.fileName).toMatch(/\.pdf$/);
    expect(result.blob.size).toBeGreaterThan(2000);

    const header = await readPdfHeader(result.blob);
    expect(header.startsWith('%PDF-')).toBe(true);

    // Operación pura: no muta el objeto original
    expect(JSON.stringify(service)).toBe(snapshot);
  });

  it('funciona también para un borrador mínimo sin sectores ni materiales', async () => {
    const emptyDraft: ServiceRecord = {
      ...makeSampleService(),
      status: 'borrador',
      clientName: '',
      sectors: [],
      materials: [],
      diagnosis: createEmptyDiagnosis(),
    };
    const result = await generateServiceReport(emptyDraft, []);
    const header = await readPdfHeader(result.blob);
    expect(header.startsWith('%PDF-')).toBe(true);
    expect(result.blob.size).toBeGreaterThan(1000);
  });

  it('mantiene datos extensos en páginas adicionales e incorpora logo y fuentes locales', async () => {
    const longService: ServiceRecord = {
      ...makeSampleService(),
      clientName: `Razón social Ñandú ${'de Danny del Riego '.repeat(8)}`,
      address: `Dirección del establecimiento ${'sobre la avenida principal número '.repeat(12)}`,
      locality: `Localidad y partido ${'de la provincia de Buenos Aires '.repeat(8)}`,
      diagnosis: {
        general: `Diagnóstico hidráulico con presión variable y pérdidas en los ramales ${'Se recomienda inspeccionar válvulas y uniones. '.repeat(35)}`,
        problemsDetected: `Se detectaron pérdidas y desgaste en componentes ${'Revisar el funcionamiento antes de cada temporada. '.repeat(35)}`,
        repairsPerformed: `Se reemplazaron conexiones y se calibró el controlador ${'Se realizó una prueba completa con el sistema en marcha. '.repeat(35)}`,
        pendingWork: '',
        recommendations: '',
      },
      materials: [
        { id: 'm-long', description: `Electroválvula para sector ${'de la instalación principal '.repeat(8)}`, quantity: '12', unit: 'u', observation: `Reemplazo y prueba ${'Se validó estanqueidad al cierre. '.repeat(12)}` },
        { id: 'm-2', description: 'Tubería de polietileno', quantity: '32', unit: 'm', observation: 'Tramo norte' },
        { id: 'm-3', description: 'Conectores', quantity: '8', unit: 'u' },
      ],
      checklist: (() => {
        const checklist = createInitialChecklist();
        checklist[0].items[0].observation = `Observación extensa con ñ y acentos ${'Comprobar el sistema y documentar el resultado. '.repeat(45)}`;
        return checklist;
      })(),
    };

    const jpegBytes = Uint8Array.from(
      atob('/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwC+AnJs/9k='),
      (character) => character.charCodeAt(0)
    );
    const photoBlob = new Blob([jpegBytes], { type: 'image/jpeg' });
    const photos: ServicePhoto[] = [
      { id: 'photo-1', serviceId: longService.id, stage: 'antes', mimeType: 'image/jpeg', blob: photoBlob, width: 8, height: 6, caption: `Fotografía inicial ${'La imagen documenta el estado del sistema y sus componentes. '.repeat(35)}`, createdAt: longService.createdAt },
      { id: 'photo-2', serviceId: longService.id, stage: 'durante', mimeType: 'image/jpeg', blob: photoBlob, width: 8, height: 6, caption: 'Intervención en electroválvula del sector norte.', createdAt: longService.createdAt },
      { id: 'photo-3', serviceId: longService.id, stage: 'despues', mimeType: 'image/jpeg', blob: photoBlob, width: 8, height: 6, caption: 'Prueba final de funcionamiento.', createdAt: longService.createdAt },
    ];
    const snapshot = JSON.stringify(longService);
    const result = await generateServiceReport(longService, photos);
    const pdfText = await result.blob.text();
    const pageCount = (pdfText.match(/\/Type \/Page\b/g) ?? []).length;

    expect(pageCount).toBeGreaterThan(1);
    expect(pdfText).toContain('/FontFile2');
    expect(pdfText).toContain('/ToUnicode');
    expect(pdfText).toContain('/Subtype /Image');
    expect(pdfText).toContain('/SMask');
    expect(JSON.stringify(longService)).toBe(snapshot);
  });

  it('usa un PNG RGBA del logo para preservar la transparencia al incrustarlo', async () => {
    expect(logoPngDataUrl).toMatch(/^data:image\/png;base64,/i);
    const logoBytes = Uint8Array.from(
      atob(logoPngDataUrl.slice(logoPngDataUrl.indexOf(',') + 1)),
      (character) => character.charCodeAt(0)
    );
    expect([...logoBytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(logoBytes[25]).toBe(6);

    const result = await generateServiceReport(makeSampleService());
    expect(await result.blob.text()).toContain('/SMask');
  });
});
