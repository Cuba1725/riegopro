import { describe, expect, it } from 'vitest';
import { validateEstimateForFinalization } from '../services/estimateValidation';
import type { WorkEstimate } from '../types/domain';

const estimate = (overrides: Partial<WorkEstimate> = {}): WorkEstimate => ({
  currency: 'ARS',
  items: [],
  laborItems: [],
  ...overrides,
});

describe('validación de finalización de presupuesto', () => {
  it('no permite finalizar un presupuesto sin conceptos incluidos', () => {
    const result = validateEstimateForFinalization(estimate());
    expect(result.errors).toContainEqual(expect.objectContaining({ field: 'content' }));
  });

  it('exige descripción para conceptos y mano de obra incluidos, sin bloquear OFF', () => {
    const result = validateEstimateForFinalization(estimate({
      items: [
        { id: 'item-on', kind: 'material', description: ' ', quantity: '1', unit: 'u', unitPriceMinor: 0 },
        { id: 'item-off', kind: 'trabajo', description: '', quantity: '', unit: '', unitPriceMinor: -1, includedInDocument: false },
      ],
      laborItems: [
        { id: 'labor-on', description: '', amountMinor: 0 },
        { id: 'labor-off', description: '', amountMinor: -1, includedInDocument: false },
      ],
    }));
    expect(result.errors.map(({ itemId, field }) => [itemId, field])).toEqual([
      ['item-on', 'description'],
      ['labor-on', 'description'],
    ]);
  });

  it('acepta una propuesta incluida válida y condiciones comerciales ausentes', () => {
    const result = validateEstimateForFinalization(estimate({
      items: [{ id: 'item', kind: 'trabajo', description: 'Reparación', quantity: '1,5', unit: 'jornada', unitPriceMinor: 250000 }],
    }));
    expect(result.errors).toEqual([]);
    expect(result.calculation.totalMinor).toBe(375000);
  });

  it('bloquea importes parciales preservados en el borrador', () => {
    const result = validateEstimateForFinalization(estimate({
      items: [{ id: 'item', kind: 'material', description: 'Válvula', quantity: '1', unit: 'u', unitPriceMinor: 1000, unitPriceInput: '12,' }],
    }));
    expect(result.errors).toContainEqual(expect.objectContaining({ itemId: 'item', field: 'unitPriceMinor' }));
  });
});
