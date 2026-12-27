import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChecklistSection } from '../components/ChecklistSection';
import { IncludeInDocumentToggle } from '../components/IncludeInDocumentToggle';
import { MaterialsSection } from '../components/MaterialsSection';
import { SectorsSection } from '../components/SectorsSection';
import { createEmptyDiagnosis, createEmptyMaterialItem, createEmptySector, createInitialChecklist, computeChecklistSummary } from '../constants/checklist';
import { selectIncludedReportContent } from '../services/documentInclusion';
import type { MaterialItem, ServicePhoto, ServiceRecord } from '../types/domain';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function render(node: ReactNode) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

function clickSwitch(view: HTMLElement, label: string) {
  const control = view.querySelector<HTMLButtonElement>(`[role="switch"][aria-label="${label}"]`);
  expect(control).not.toBeNull();
  act(() => control?.click());
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

function sampleService(): ServiceRecord {
  const checklist = createInitialChecklist();
  checklist[0].items[0].observation = 'Se observó pérdida leve.';
  checklist[0].items[0].status = 'requiere_ajuste';
  checklist[0].items[0].includedInDocument = false;
  checklist[0].items[1].includedInDocument = true;
  const sectorOff = { ...createEmptySector(1), observations: 'Detalle sector excluido.', includedInDocument: false };
  const sectorOn = { ...createEmptySector(2), observations: 'Detalle sector incluido.', includedInDocument: undefined };
  const diagnosis = {
    ...createEmptyDiagnosis(),
    general: 'Diagnóstico excluido.',
    problemsDetected: 'Problema incluido.',
    includedSections: { general: false, problemsDetected: true },
  };
  const materials: MaterialItem[] = [
    { id: 'mat-off', description: 'Material excluido', quantity: '4', unit: 'u', observation: 'Conservar esto', includedInDocument: false },
    { id: 'mat-on', description: 'Material incluido', quantity: '2', unit: 'm' },
  ];

  return {
    id: 'svc-inclusion', code: 'RP-INCLUSION', status: 'borrador', documentMode: 'mantenimiento',
    clientId: 'client-1', clientName: 'Cliente', phone: '', address: '', locality: '',
    date: '2026-12-26', technician: 'Técnico', workType: 'mantenimiento_preventivo',
    checklist, sectors: [sectorOff, sectorOn], diagnosis, materials,
    createdAt: '2026-12-26T00:00:00.000Z', updatedAt: '2026-12-26T00:00:00.000Z',
  };
}

describe('inclusión independiente en documentos', () => {
  it('crea elementos y bloques nuevos con inclusión OFF', () => {
    expect(createInitialChecklist().flatMap((category) => category.items).every((item) => item.includedInDocument === false)).toBe(true);
    expect(createEmptySector(1).includedInDocument).toBe(false);
    expect(createEmptyMaterialItem().includedInDocument).toBe(false);
    expect(Object.values(createEmptyDiagnosis().includedSections ?? {})).toEqual([
      false, false, false, false, false,
    ]);
  });

  it('expone ON/OFF como switch táctil y comunica el cambio sin confirmación', () => {
    const onChange = vi.fn();
    const view = render(
      <IncludeInDocumentToggle included label="Incluir elemento en el informe" onChange={onChange} />
    );
    const control = view.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(control?.getAttribute('aria-checked')).toBe('true');
    expect(view.textContent).toContain('ON');
    expect(view.textContent).toContain('En informe');

    clickSwitch(view, 'Incluir elemento en el informe');
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('cablea switches independientes para ítems del checklist y conserva el estado técnico', () => {
    const checklist = createInitialChecklist();
    const item = checklist[0].items[0];
    item.status = 'corregido';
    item.observation = 'Se reparó durante la visita.';
    const onUpdateItemInclusion = vi.fn();
    const view = render(
      <ChecklistSection
        checklist={checklist}
        sectors={[]}
        onUpdateItemStatus={vi.fn()}
        onUpdateItemObservation={vi.fn()}
        onUpdateItemInclusion={onUpdateItemInclusion}
        onChangeSectors={vi.fn()}
      />
    );

    clickSwitch(view, `Incluir ${item.label} en el informe`);
    expect(onUpdateItemInclusion).toHaveBeenCalledWith('A', item.id, true);
    expect(item.status).toBe('corregido');
    expect(item.observation).toBe('Se reparó durante la visita.');
  });

  it('cablea un switch por sector sin cambiar sus estados ni mediciones', () => {
    const sector = { ...createEmptySector(1), activation: 'requiere_reparacion' as const, pressure: '2.4 bar' };
    const onChange = vi.fn();
    const view = render(
      <SectorsSection sectors={[sector]} isOpen onToggle={vi.fn()} onChange={onChange} />
    );

    clickSwitch(view, 'Incluir Sector 1 en el informe');
    const nextSector = onChange.mock.calls[0][0][0];
    expect(nextSector).toMatchObject({ includedInDocument: true, activation: 'requiere_reparacion', pressure: '2.4 bar' });
  });

  it('cablea un switch por material sin tocar descripción, cantidad o unidad', () => {
    const material: MaterialItem = {
      id: 'material-1', description: 'Conector', quantity: '3', unit: 'u', observation: 'Sector norte',
    };
    const onChange = vi.fn();
    const view = render(<MaterialsSection materials={[material]} onChange={onChange} />);

    clickSwitch(view, 'Incluir material 1 en el informe');
    expect(onChange).toHaveBeenCalledWith([
      { ...material, includedInDocument: false },
    ]);
  });

  it('filtra solo la proyección del informe y trata campos históricos ausentes como ON', () => {
    const service = sampleService();
    const photos: ServicePhoto[] = [
      { id: 'photo-off', serviceId: service.id, stage: 'antes', caption: 'Foto excluida', mimeType: 'image/jpeg', blob: new Blob(['1']), width: 10, height: 10, createdAt: '1', includedInDocument: false },
      { id: 'photo-on', serviceId: service.id, stage: 'despues', caption: 'Foto incluida', mimeType: 'image/jpeg', blob: new Blob(['2']), width: 10, height: 10, createdAt: '2' },
    ];
    const before = {
      checklistStatus: service.checklist[0].items[0].status,
      observation: service.checklist[0].items[0].observation,
      sector: { ...service.sectors[0] },
      material: { ...service.materials[0] },
      diagnosis: { ...service.diagnosis },
    };
    const content = selectIncludedReportContent(service, photos);

    expect(content.service.checklist[0].items.map((item) => item.id)).toEqual(['A.2']);
    expect(content.service.sectors.map((sector) => sector.id)).toEqual([service.sectors[1].id]);
    expect(content.service.materials.map((material) => material.id)).toEqual(['mat-on']);
    expect(content.service.diagnosis.general).toBe('');
    expect(content.service.diagnosis.problemsDetected).toBe('Problema incluido.');
    expect(content.photos.map((photo) => photo.id)).toEqual(['photo-on']);
    expect(service.checklist[0].items[0].status).toBe(before.checklistStatus);
    expect(service.checklist[0].items[0].observation).toBe(before.observation);
    expect(service.sectors[0]).toEqual(before.sector);
    expect(service.materials[0]).toEqual(before.material);
    expect(service.diagnosis).toEqual(before.diagnosis);
  });

  it('omite del informe los elementos vacíos aunque su inclusión sea ON', () => {
    const service = sampleService();
    service.checklist = [{ ...service.checklist[0], items: [{ ...service.checklist[0].items[0], label: '', includedInDocument: true, status: 'no_revisado', observation: '' }] }];
    service.sectors = [{ ...createEmptySector(1), includedInDocument: true }];
    service.materials = [{ ...createEmptyMaterialItem(), includedInDocument: true }];
    service.diagnosis = { ...createEmptyDiagnosis(), includedSections: { general: true } };
    const emptyPhoto: ServicePhoto = {
      id: 'empty-photo', serviceId: service.id, stage: 'antes', mimeType: 'image/jpeg',
      blob: new Blob([]), width: 0, height: 0, createdAt: '1', includedInDocument: true,
    };

    const projection = selectIncludedReportContent(service, [emptyPhoto]);
    expect(projection.service.checklist).toEqual([]);
    expect(projection.service.sectors).toEqual([]);
    expect(projection.service.materials).toEqual([]);
    expect(projection.service.diagnosis.general).toBe('');
    expect(projection.photos).toEqual([]);
  });

  it('no hace que ON/OFF altere el progreso técnico del checklist', () => {
    const service = sampleService();
    const before = computeChecklistSummary(service.checklist, service.sectors);
    service.checklist[0].items[1].includedInDocument = false;
    service.sectors[1].includedInDocument = false;
    const after = computeChecklistSummary(service.checklist, service.sectors);
    expect(after).toEqual(before);
  });
});
