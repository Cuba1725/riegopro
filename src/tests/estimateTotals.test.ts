import { describe, expect, it } from 'vitest';
import { calculateEstimate } from '../services/estimateCalculations';
import type { WorkEstimate } from '../types/domain';

function base(overrides: Partial<WorkEstimate> = {}): WorkEstimate {
  return {
    currency: 'ARS',
    items: [
      { id: 'm1', kind: 'material', description: 'Tubería', quantity: '1', unit: 'm', unitPriceMinor: 10000 },
      { id: 'w1', kind: 'trabajo', description: 'Colocación', quantity: '1', unit: 'servicio', unitPriceMinor: 5000 },
    ],
    ...overrides,
  };
}

describe('impuestos y seña del presupuesto', () => {
  it('mantiene los totales históricos sin impuestos ni seña', () => {
    const result = calculateEstimate(base());
    expect(result.subtotalMinor).toBe(15000);
    expect(result.discountMinor).toBe(0);
    expect(result.taxMinor).toBe(0);
    expect(result.totalMinor).toBe(15000);
    expect(result.advanceMinor).toBe(0);
    expect(result.balanceMinor).toBe(15000);
    expect(result.isValid).toBe(true);
  });

  it('calcula impuesto sobre el subtotal con descuento y redondea mitad hacia arriba', () => {
    const result = calculateEstimate(base({
      discount: { kind: 'porcentaje', percentBasisPoints: 1000 },
      taxPercentBasisPoints: 2100,
    }));
    expect(result.taxableMinor).toBe(13500);
    expect(result.taxMinor).toBe(2835);
    expect(result.totalMinor).toBe(16335);
    expect(result.balanceMinor).toBe(16335);

    const halfCent = calculateEstimate({
      currency: 'ARS',
      items: [{ id: 'x', kind: 'material', description: 'X', quantity: '1', unit: 'u', unitPriceMinor: 1 }],
      taxPercentBasisPoints: 5000,
    });
    expect(halfCent.taxMinor).toBe(1);
    expect(halfCent.totalMinor).toBe(2);
  });

  it('descuenta la seña del total y calcula el saldo', () => {
    const result = calculateEstimate(base({
      taxPercentBasisPoints: 2100,
      advanceMinor: 5000,
    }));
    expect(result.totalMinor).toBe(18150);
    expect(result.advanceMinor).toBe(5000);
    expect(result.balanceMinor).toBe(13150);
  });

  it('valida seña mayor al total y textos parciales de impuesto y seña', () => {
    const excessive = calculateEstimate(base({ advanceMinor: 999999 }));
    expect(excessive.advanceMinor).toBe(15000);
    expect(excessive.balanceMinor).toBe(0);
    expect(excessive.errors).toContainEqual(expect.objectContaining({ field: 'advance' }));

    const partialTax = calculateEstimate(base({ taxPercentBasisPoints: 2100, taxInput: '21,' }));
    expect(partialTax.taxMinor).toBe(0);
    expect(partialTax.errors).toContainEqual(expect.objectContaining({ field: 'tax' }));
    expect(partialTax.isValid).toBe(false);

    const partialAdvance = calculateEstimate(base({ advanceMinor: 5000, advanceInput: '50,' }));
    expect(partialAdvance.advanceMinor).toBe(0);
    expect(partialAdvance.errors).toContainEqual(expect.objectContaining({ field: 'advance' }));
    expect(partialAdvance.isValid).toBe(false);

    const invalidStored = calculateEstimate(base({ taxPercentBasisPoints: 15000 }));
    expect(invalidStored.errors).toContainEqual(expect.objectContaining({ field: 'tax' }));
    expect(invalidStored.taxMinor).toBe(0);
  });
});
