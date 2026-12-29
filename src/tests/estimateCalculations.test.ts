import { describe, expect, it } from 'vitest';
import {
  calculateEstimate,
  parsePriceToMinor,
  parsePercentToBasisPoints,
  parseQuantityDecimal,
  type EstimateCalculationInput,
} from '../services/estimateCalculations';
import type { EstimateItem } from '../types/domain';

function item(overrides: Partial<EstimateItem> = {}): EstimateItem {
  return {
    id: 'line-1',
    kind: 'material',
    description: 'Tubería',
    quantity: '1',
    unit: 'm',
    unitPriceMinor: 1000,
    includedInDocument: true,
    ...overrides,
  };
}

function estimate(overrides: Partial<EstimateCalculationInput> = {}): EstimateCalculationInput {
  return { currency: 'ARS', items: [], paymentTerms: '', ...overrides };
}

describe('motor puro de cálculos de presupuesto', () => {
  it('calcula un concepto y devuelve subtotal individual sin mutar la entrada', () => {
    const input = estimate({ items: [item({ quantity: '2.5', unitPriceMinor: 125 })] });
    const before = JSON.stringify(input);
    const result = calculateEstimate(input);
    expect(result.lineSubtotals).toEqual([{ itemId: 'line-1', kind: 'material', included: true, subtotalMinor: 313 }]);
    expect(result.materialsSubtotalMinor).toBe(313);
    expect(result.subtotalMinor).toBe(313);
    expect(result.totalMinor).toBe(313);
    expect(result.isValid).toBe(true);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('agrupa múltiples materiales, trabajos y mano de obra', () => {
    const result = calculateEstimate(estimate({
      items: [
        item({ id: 'm1', quantity: '2', unitPriceMinor: 1000 }),
        item({ id: 'm2', quantity: '0,5', unitPriceMinor: 500, kind: 'material' }),
        item({ id: 'w1', kind: 'trabajo', quantity: '1.25', unitPriceMinor: 4000 }),
      ],
      labor: { description: 'Instalación', amountMinor: 2500 },
    }));
    expect(result.materialsSubtotalMinor).toBe(2250);
    expect(result.workSubtotalMinor).toBe(5000);
    expect(result.laborSubtotalMinor).toBe(2500);
    expect(result.subtotalMinor).toBe(9750);
  });

  it('calcula una línea histórica labor con el mismo subtotal de antes', () => {
    const result = calculateEstimate(estimate({
      items: [item({ quantity: '2', unitPriceMinor: 1500 })],
      labor: { description: 'Instalación histórica', amountMinor: 8250 },
    }));
    expect(result.lineSubtotals).toContainEqual({
      itemId: 'legacy-labor', kind: 'mano_obra', included: true, subtotalMinor: 8250,
    });
    expect(result.laborSubtotalMinor).toBe(8250);
    expect(result.subtotalMinor).toBe(11250);
    expect(result.isValid).toBe(true);
  });

  it('suma varias líneas de mano de obra ON como subtotales independientes', () => {
    const result = calculateEstimate(estimate({
      laborItems: [
        { id: 'labor-1', description: 'Montaje', amountMinor: 12000, includedInDocument: true },
        { id: 'labor-2', description: 'Puesta en marcha', amountMinor: 8750 },
      ],
    }));
    expect(result.lineSubtotals).toEqual([
      { itemId: 'labor-1', kind: 'mano_obra', included: true, subtotalMinor: 12000 },
      { itemId: 'labor-2', kind: 'mano_obra', included: true, subtotalMinor: 8750 },
    ]);
    expect(result.laborSubtotalMinor).toBe(20750);
    expect(result.subtotalMinor).toBe(20750);
  });

  it('excluye líneas OFF individualmente y no valida sus importes', () => {
    const mixed = calculateEstimate(estimate({
      laborItems: [
        { id: 'labor-on', description: 'Trabajo incluido', amountMinor: 5000, includedInDocument: true },
        { id: 'labor-off', description: 'Trabajo excluido', amountMinor: -2, includedInDocument: false },
      ],
    }));
    expect(mixed.laborSubtotalMinor).toBe(5000);
    expect(mixed.lineSubtotals).toContainEqual({
      itemId: 'labor-off', kind: 'mano_obra', included: false, subtotalMinor: 0,
    });
    expect(mixed.errors).toEqual([]);

    const allOff = calculateEstimate(estimate({
      laborItems: [
        { id: 'labor-a', description: 'A', amountMinor: Number.NaN, includedInDocument: false },
        { id: 'labor-b', description: 'B', amountMinor: -1, includedInDocument: false },
      ],
    }));
    expect(allOff.laborSubtotalMinor).toBe(0);
    expect(allOff.subtotalMinor).toBe(0);
    expect(allOff.errors).toEqual([]);
  });

  it('respeta laborItems vacío y no recupera labor legado ni lo suma dos veces', () => {
    const emptyNewList = calculateEstimate(estimate({
      labor: { description: 'Legado no usado', amountMinor: 99999 },
      laborItems: [],
    }));
    expect(emptyNewList.laborSubtotalMinor).toBe(0);
    expect(emptyNewList.lineSubtotals).toEqual([]);

    const bothFormats = calculateEstimate(estimate({
      labor: { description: 'Legado no sumable', amountMinor: 90000 },
      laborItems: [{ id: 'current', description: 'Actual', amountMinor: 7000 }],
    }));
    expect(bothFormats.laborSubtotalMinor).toBe(7000);
    expect(bothFormats.lineSubtotals).toHaveLength(1);
    expect(bothFormats.lineSubtotals[0].itemId).toBe('current');
  });

  it('asocia errores de importe a cada línea de mano de obra', () => {
    const result = calculateEstimate(estimate({
      laborItems: [
        { id: 'bad-negative', description: 'Negativo', amountMinor: -1 },
        { id: 'bad-fraction', description: 'Decimal', amountMinor: 1.5 },
        { id: 'good', description: 'Correcto', amountMinor: 4000 },
      ],
    }));
    expect(result.errors.map(({ itemId, field }) => [itemId, field])).toEqual([
      ['bad-negative', 'laborItems.amountMinor'],
      ['bad-fraction', 'laborItems.amountMinor'],
    ]);
    expect(result.lineSubtotals).toContainEqual({
      itemId: 'good', kind: 'mano_obra', included: true, subtotalMinor: 4000,
    });
    expect(result.laborSubtotalMinor).toBe(4000);
  });

  it('acepta coma y punto decimal y rechaza formatos inválidos o ambiguos', () => {
    expect(parseQuantityDecimal('12,375')).toEqual({ ok: true, value: 12375 });
    expect(parseQuantityDecimal('12.375')).toEqual({ ok: true, value: 12375 });
    expect(parsePriceToMinor('123,45')).toEqual({ ok: true, value: 12345 });
    expect(parsePriceToMinor('123.45')).toEqual({ ok: true, value: 12345 });
    expect(parseQuantityDecimal('1,234.5').ok).toBe(false);
    expect(parseQuantityDecimal('1.234,5').ok).toBe(false);
    expect(parseQuantityDecimal('1,2345').ok).toBe(false);
    expect(parseQuantityDecimal('-1').ok).toBe(false);
    expect(parseQuantityDecimal('0').ok).toBe(false);
    expect(parsePriceToMinor('1,234.56').ok).toBe(false);
    expect(parsePriceToMinor('1.234').ok).toBe(false);
    expect(parsePriceToMinor('-2').ok).toBe(false);
    expect(parsePercentToBasisPoints('12,5')).toEqual({ ok: true, value: 1250 });
    expect(parsePercentToBasisPoints('100,01').ok).toBe(false);
  });

  it('excluye materiales y trabajos OFF sin validar ni borrar sus datos', () => {
    const disabledMaterial = item({ id: 'm-off', quantity: 'inválida', unitPriceMinor: -1, includedInDocument: false });
    const disabledWork = item({ id: 'w-off', kind: 'trabajo', quantity: '2', unitPriceMinor: 5000, includedInDocument: false });
    const result = calculateEstimate(estimate({ items: [disabledMaterial, disabledWork] }));
    expect(result.lineSubtotals).toEqual([
      { itemId: 'm-off', kind: 'material', included: false, subtotalMinor: 0 },
      { itemId: 'w-off', kind: 'trabajo', included: false, subtotalMinor: 0 },
    ]);
    expect(result.subtotalMinor).toBe(0);
    expect(result.errors).toEqual([]);
    expect(disabledMaterial.quantity).toBe('inválida');
  });

  it('excluye la mano de obra OFF y permite que no exista', () => {
    const disabled = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 500 })],
      labor: { description: 'Trabajo', amountMinor: 9000, includedInDocument: false },
    }));
    expect(disabled.laborSubtotalMinor).toBe(0);
    expect(disabled.subtotalMinor).toBe(500);
    expect(calculateEstimate(estimate()).isValid).toBe(true);
    expect(calculateEstimate(estimate()).totalMinor).toBe(0);
  });

  it('aplica descuento fijo y limita uno superior al subtotal sin producir negativos', () => {
    const fixed = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 })],
      discount: { kind: 'importe', amountMinor: 2500 },
    }));
    expect(fixed.discountMinor).toBe(2500);
    expect(fixed.totalMinor).toBe(7500);

    const excessive = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 })],
      discount: { kind: 'importe', amountMinor: 12000 },
    }));
    expect(excessive.discountMinor).toBe(10000);
    expect(excessive.totalMinor).toBe(0);
    expect(excessive.errors.some((error) => error.field === 'discount')).toBe(true);

    const includesLabor = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 })],
      laborItems: [{ id: 'labor', description: 'Instalación', amountMinor: 5000 }],
      discount: { kind: 'importe', amountMinor: 3000 },
    }));
    expect(includesLabor.subtotalMinor).toBe(15000);
    expect(includesLabor.discountMinor).toBe(3000);
    expect(includesLabor.totalMinor).toBe(12000);
  });

  it('aplica porcentaje al subtotal incluido con mano de obra y redondea mitad hacia arriba', () => {
    const result = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 }), item({ id: 'work', kind: 'trabajo', unitPriceMinor: 5000 })],
      labor: { description: '', amountMinor: 2000 },
      discount: { kind: 'porcentaje', percentBasisPoints: 1000 },
    }));
    expect(result.subtotalMinor).toBe(17000);
    expect(result.discountMinor).toBe(1700);
    expect(result.totalMinor).toBe(15300);

    const halfCent = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 1 })],
      discount: { kind: 'porcentaje', percentBasisPoints: 5000 },
    }));
    expect(halfCent.discountMinor).toBe(1);
    expect(halfCent.totalMinor).toBe(0);

    const multipleLaborLines = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 })],
      laborItems: [
        { id: 'included-labor', description: 'Incluida', amountMinor: 2500 },
        { id: 'excluded-labor', description: 'OFF', amountMinor: 10000, includedInDocument: false },
      ],
      discount: { kind: 'porcentaje', percentBasisPoints: 1000 },
    }));
    expect(multipleLaborLines.subtotalMinor).toBe(12500);
    expect(multipleLaborLines.discountMinor).toBe(1250);
    expect(multipleLaborLines.totalMinor).toBe(11250);
  });

  it('rechaza cantidades y precios inválidos asociados al concepto', () => {
    const result = calculateEstimate(estimate({ items: [
      item({ id: 'bad-q', quantity: '1,2345' }),
      item({ id: 'bad-p', quantity: '1', unitPriceMinor: -1 }),
      item({ id: 'float-p', quantity: '1', unitPriceMinor: 10.5 }),
      item({ id: 'unsafe-p', quantity: '1', unitPriceMinor: Number.MAX_SAFE_INTEGER + 1 }),
    ] }));
    expect(result.isValid).toBe(false);
    expect(result.errors.map(({ itemId, field }) => [itemId, field])).toEqual([
      ['bad-q', 'quantity'],
      ['bad-p', 'unitPriceMinor'],
      ['float-p', 'unitPriceMinor'],
      ['unsafe-p', 'unitPriceMinor'],
    ]);
  });

  it('redondea subtotales de línea mitad hacia arriba y admite importes elevados seguros', () => {
    const rounded = calculateEstimate(estimate({ items: [item({ quantity: '0.5', unitPriceMinor: 1 })] }));
    expect(rounded.lineSubtotals[0].subtotalMinor).toBe(1);

    const high = calculateEstimate(estimate({ items: [item({ quantity: '1', unitPriceMinor: Number.MAX_SAFE_INTEGER })] }));
    expect(high.materialsSubtotalMinor).toBe(Number.MAX_SAFE_INTEGER);
    expect(high.totalMinor).toBe(Number.MAX_SAFE_INTEGER);
    expect(high.isValid).toBe(true);
  });

  it('valida mano de obra inválida y evita subtotales superiores al rango seguro', () => {
    const badLabor = calculateEstimate(estimate({ labor: { description: 'x', amountMinor: Number.NaN } }));
    expect(badLabor.errors[0]).toMatchObject({ field: 'labor.amountMinor' });
    expect(badLabor.laborSubtotalMinor).toBe(0);

    const overflow = calculateEstimate(estimate({ items: [
      item({ id: 'max', unitPriceMinor: Number.MAX_SAFE_INTEGER }),
      item({ id: 'extra', unitPriceMinor: 1 }),
    ] }));
    expect(overflow.subtotalMinor).toBe(Number.MAX_SAFE_INTEGER);
    expect(overflow.totalMinor).toBe(Number.MAX_SAFE_INTEGER);
    expect(overflow.isValid).toBe(false);
  });

  it('mantiene y valida textos monetarios parciales sin usar el último importe convertido', () => {
    const partialItem = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 1200, unitPriceInput: '12,' })],
    }));
    expect(partialItem.isValid).toBe(false);
    expect(partialItem.errors).toContainEqual(expect.objectContaining({ itemId: 'line-1', field: 'unitPriceMinor' }));
    expect(partialItem.materialsSubtotalMinor).toBe(0);

    for (const [input, expectedMinor] of [['12', 1200], ['12,5', 1250], ['12,50', 1250]] as const) {
      const valid = calculateEstimate(estimate({ items: [item({ unitPriceMinor: 999, unitPriceInput: input })] }));
      expect(valid.materialsSubtotalMinor).toBe(expectedMinor);
      expect(valid.isValid).toBe(true);
    }
  });

  it('valida importe parcial de mano de obra y descuento sin descartar el texto', () => {
    const partialLabor = calculateEstimate(estimate({
      laborItems: [{ id: 'labor-partial', description: 'Instalación', amountMinor: 1200, amountInput: '12,' }],
    }));
    expect(partialLabor.laborSubtotalMinor).toBe(0);
    expect(partialLabor.errors).toContainEqual(expect.objectContaining({ itemId: 'labor-partial', field: 'laborItems.amountMinor' }));

    const partialDiscount = calculateEstimate(estimate({
      items: [item({ unitPriceMinor: 10000 })],
      discount: { kind: 'importe', amountMinor: 2500 },
      discountInput: '25,',
    }));
    expect(partialDiscount.discountMinor).toBe(0);
    expect(partialDiscount.errors).toContainEqual(expect.objectContaining({ field: 'discount' }));
    expect(partialDiscount.isValid).toBe(false);
  });
});
