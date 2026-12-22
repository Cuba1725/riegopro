import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TECHNICIAN,
  createEmptyDiagnosis,
  createEmptySector,
  createInitialChecklist,
} from '../constants/checklist';
import { buildPdfFileName, generateServiceReport } from '../pdf/generateServiceReport';
import type { ServiceRecord } from '../types/domain';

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
});
