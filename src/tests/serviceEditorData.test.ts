import { describe, expect, it } from 'vitest';
import { createInitialChecklist, createEmptyDiagnosis } from '../constants/checklist';
import { applyClientSelection, applyPropertySelection, saveBeforeExit } from '../services/serviceEditorData';
import type { Client, Property, ServiceRecord } from '../types/domain';

const baseService = (): ServiceRecord => ({
  id: 'service-1', code: 'RP-1', status: 'borrador', clientId: 'old', clientName: 'Anterior',
  phone: '111', propertyId: 'old-property', propertyLabel: 'Casa anterior', address: 'Calle Vieja 1',
  locality: 'Localidad vieja', date: '2026-12-26', technician: 'Técnico', workType: 'diagnostico',
  checklist: createInitialChecklist(), sectors: [], diagnosis: createEmptyDiagnosis(), materials: [],
  createdAt: '2026-12-26T00:00:00.000Z', updatedAt: '2026-12-26T00:00:00.000Z',
});

const client = (id: string): Client => ({ id, name: `Cliente ${id}`, phone: `Tel ${id}`, createdAt: '', updatedAt: '' });
const property = (id: string, clientId: string): Property => ({ id, clientId, label: `Prop ${id}`, address: `Calle ${id}`, locality: `Localidad ${id}`, createdAt: '', updatedAt: '' });

describe('integridad de datos del editor', () => {
  it('limpia propiedad, dirección y localidad al cambiar de cliente repetidamente', () => {
    const first = applyPropertySelection(applyClientSelection(baseService(), client('a')), property('pa', 'a'));
    const second = applyClientSelection(first, client('b'));
    expect(second).toMatchObject({ clientId: 'b', clientName: 'Cliente b', phone: 'Tel b', address: '', locality: '' });
    expect(second.propertyId).toBeUndefined();
    expect(second.propertyLabel).toBeUndefined();
    const third = applyClientSelection(applyPropertySelection(second, property('pb', 'b')), client('c'));
    expect(third).toMatchObject({ clientId: 'c', address: '', locality: '' });
    expect(third.propertyId).toBeUndefined();
  });

  it('rechaza una propiedad perteneciente a otro cliente', () => {
    const selected = applyPropertySelection(applyClientSelection(baseService(), client('new')), property('p-old', 'old'));
    expect(selected.propertyId).toBeUndefined();
    expect(selected.address).toBe('');
  });

  it('solo sale si el guardado pendiente termina correctamente', async () => {
    let left = false;
    await expect(saveBeforeExit(async () => { throw new Error('falló'); }, () => { left = true; })).rejects.toThrow('falló');
    expect(left).toBe(false);
    await saveBeforeExit(async () => undefined, () => { left = true; });
    expect(left).toBe(true);
  });
});
