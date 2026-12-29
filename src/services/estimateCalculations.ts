import type {
  EstimateDiscount,
  EstimateItem,
  EstimateItemKind,
  WorkEstimate,
} from '../types/domain';
import { resolveEstimateLaborItems } from './estimateCompatibility';

const QUANTITY_SCALE = 1_000n;
const BASIS_POINT_SCALE = 10_000n;
const MAX_SAFE_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

export type EstimateValidationField =
  | 'description'
  | 'content'
  | 'kind'
  | 'quantity'
  | 'unitPriceMinor'
  | 'labor.amountMinor'
  | 'laborItems.amountMinor'
  | 'discount'
  | 'tax'
  | 'advance'
  | 'subtotal';

export interface EstimateValidationError {
  itemId?: string;
  field: EstimateValidationField;
  message: string;
}

export interface EstimateLineSubtotal {
  itemId: string;
  kind: EstimateItemKind | 'mano_obra';
  included: boolean;
  /** null indica que no se pudo calcular por un dato inválido. */
  subtotalMinor: number | null;
}

export interface EstimateCalculation {
  lineSubtotals: EstimateLineSubtotal[];
  materialsSubtotalMinor: number;
  workSubtotalMinor: number;
  laborSubtotalMinor: number;
  subtotalMinor: number;
  discountMinor: number;
  taxableMinor: number;
  taxPercentBasisPoints: number;
  taxMinor: number;
  totalMinor: number;
  advanceMinor: number;
  balanceMinor: number;
  errors: EstimateValidationError[];
  isValid: boolean;
}

export type EstimateCalculationInput = WorkEstimate;

export type DecimalParseResult = { ok: true; value: number } | { ok: false; error: string };

/**
 * Parsea una cantidad decimal en milésimos exactos. Admite coma o punto,
 * pero no separadores de miles, signos ni más de tres decimales.
 */
export function parseQuantityDecimal(input: string): DecimalParseResult {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d{1,3})?$/.test(value)) {
    return { ok: false, error: 'Ingresa una cantidad positiva con hasta tres decimales.' };
  }
  const normalized = value.replace(',', '.');
  const [whole, fraction = ''] = normalized.split('.');
  const scaled = BigInt(whole) * QUANTITY_SCALE + BigInt(fraction.padEnd(3, '0') || '0');
  if (scaled <= 0n || scaled > MAX_SAFE_MINOR) {
    return { ok: false, error: 'La cantidad debe ser mayor que cero y estar dentro del rango permitido.' };
  }
  return { ok: true, value: Number(scaled) };
}

/** Parsea pesos ingresados por el usuario y los convierte a centavos ARS exactos. */
export function parsePriceToMinor(input: string): DecimalParseResult {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) {
    return { ok: false, error: 'Ingresa un precio no negativo con hasta dos decimales.' };
  }
  const normalized = value.replace(',', '.');
  const [whole, fraction = ''] = normalized.split('.');
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
  if (minor > MAX_SAFE_MINOR) {
    return { ok: false, error: 'El precio supera el importe máximo permitido.' };
  }
  return { ok: true, value: Number(minor) };
}

/** Parsea un porcentaje expresado en puntos porcentuales con hasta dos decimales. */
export function parsePercentToBasisPoints(input: string): DecimalParseResult {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value)) {
    return { ok: false, error: 'Ingresa un porcentaje entre 0 % y 100 % con hasta dos decimales.' };
  }
  const normalized = value.replace(',', '.');
  const [whole, fraction = ''] = normalized.split('.');
  const basisPoints = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
  if (basisPoints > 10_000n) {
    return { ok: false, error: 'El porcentaje no puede superar el 100 %.' };
  }
  return { ok: true, value: Number(basisPoints) };
}

/** Redondea una razón no negativa al entero más próximo; los medios suben. */
function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator / 2n) / denominator;
}

function validStoredMinor(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function safeMinor(value: bigint): number {
  return Number(value > MAX_SAFE_MINOR ? MAX_SAFE_MINOR : value);
}

type LineCalculationResult = { ok: true; value: number } | {
  ok: false;
  error: string;
  field: 'quantity' | 'unitPriceMinor';
};

function calculateLine(item: EstimateItem): LineCalculationResult {
  let unitPriceMinor = item.unitPriceMinor;
  if (item.unitPriceInput !== undefined) {
    const parsedPrice = parsePriceToMinor(item.unitPriceInput);
    if (!parsedPrice.ok) {
      return { ok: false, field: 'unitPriceMinor', error: parsedPrice.error };
    }
    unitPriceMinor = parsedPrice.value;
  }
  if (!validStoredMinor(unitPriceMinor)) {
    return {
      ok: false,
      field: 'unitPriceMinor',
      error: 'El precio unitario debe ser un entero no negativo de centavos ARS dentro del rango seguro.',
    };
  }
  const parsedQuantity = parseQuantityDecimal(item.quantity);
  if (!parsedQuantity.ok) return { ok: false, field: 'quantity', error: parsedQuantity.error };
  const subtotal = roundHalfUp(
    BigInt(parsedQuantity.value) * BigInt(unitPriceMinor),
    QUANTITY_SCALE
  );
  if (subtotal > MAX_SAFE_MINOR) {
    return { ok: false, field: 'unitPriceMinor', error: 'El subtotal del concepto supera el importe máximo permitido.' };
  }
  return { ok: true, value: Number(subtotal) };
}

function calculateDiscount(
  discount: EstimateDiscount | undefined,
  discountInput: string | undefined,
  subtotal: bigint,
  errors: EstimateValidationError[]
): bigint {
  if (!discount) return 0n;

  if (discount.kind === 'importe') {
    const parsedInput = discountInput === undefined ? undefined : parsePriceToMinor(discountInput);
    if (parsedInput && !parsedInput.ok) {
      errors.push({ field: 'discount', message: parsedInput.error });
      return 0n;
    }
    const amountMinor = parsedInput?.ok ? parsedInput.value : discount.amountMinor;
    if (!validStoredMinor(amountMinor)) {
      errors.push({ field: 'discount', message: 'El descuento fijo debe ser un entero no negativo de centavos ARS dentro del rango seguro.' });
      return 0n;
    }
    if (BigInt(amountMinor) > subtotal) {
      errors.push({ field: 'discount', message: 'El descuento fijo no puede superar el subtotal incluido.' });
      return subtotal;
    }
    return BigInt(amountMinor);
  }

  if (discount.kind === 'porcentaje') {
    const parsedInput = discountInput === undefined ? undefined : parsePercentToBasisPoints(discountInput);
    if (parsedInput && !parsedInput.ok) {
      errors.push({ field: 'discount', message: parsedInput.error });
      return subtotal;
    }
    const percentBasisPoints = parsedInput?.ok ? parsedInput.value : discount.percentBasisPoints;
    if (!Number.isSafeInteger(percentBasisPoints) || percentBasisPoints < 0 || percentBasisPoints > 10_000) {
      errors.push({ field: 'discount', message: 'El descuento porcentual debe estar entre 0 % y 100 %.' });
      return subtotal;
    }
    return roundHalfUp(subtotal * BigInt(percentBasisPoints), BASIS_POINT_SCALE);
  }

  errors.push({ field: 'discount', message: 'El tipo de descuento no es válido.' });
  return 0n;
}

function calculateTax(
  estimate: EstimateCalculationInput,
  taxable: bigint,
  errors: EstimateValidationError[]
): { percentBasisPoints: number; tax: bigint } {
  const parsedInput = estimate.taxInput === undefined ? undefined : parsePercentToBasisPoints(estimate.taxInput);
  if (parsedInput && !parsedInput.ok) {
    errors.push({ field: 'tax', message: parsedInput.error });
    return { percentBasisPoints: 0, tax: 0n };
  }
  const basisPoints = parsedInput?.ok
    ? parsedInput.value
    : (estimate.taxPercentBasisPoints ?? 0);
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0 || basisPoints > 10_000) {
    errors.push({ field: 'tax', message: 'El porcentaje de impuestos debe estar entre 0 % y 100 %.' });
    return { percentBasisPoints: 0, tax: 0n };
  }
  const rawTax = roundHalfUp(taxable * BigInt(basisPoints), BASIS_POINT_SCALE);
  if (rawTax > MAX_SAFE_MINOR) {
    errors.push({ field: 'tax', message: 'El importe de impuestos supera el máximo permitido.' });
    return { percentBasisPoints: basisPoints, tax: 0n };
  }
  return { percentBasisPoints: basisPoints, tax: rawTax };
}

function calculateAdvance(
  estimate: EstimateCalculationInput,
  total: bigint,
  errors: EstimateValidationError[]
): bigint {
  const parsedInput = estimate.advanceInput === undefined ? undefined : parsePriceToMinor(estimate.advanceInput);
  if (parsedInput && !parsedInput.ok) {
    errors.push({ field: 'advance', message: parsedInput.error });
    return 0n;
  }
  const advanceMinor = parsedInput?.ok ? parsedInput.value : (estimate.advanceMinor ?? 0);
  if (!validStoredMinor(advanceMinor)) {
    errors.push({ field: 'advance', message: 'La seña debe ser un entero no negativo de centavos ARS dentro del rango seguro.' });
    return 0n;
  }
  if (BigInt(advanceMinor) > total) {
    errors.push({ field: 'advance', message: 'La seña no puede superar el total del presupuesto.' });
    return total;
  }
  return BigInt(advanceMinor);
}

/** Calcula importes derivados sin mutar ni persistir el presupuesto de entrada. */
export function calculateEstimate(estimate: EstimateCalculationInput): EstimateCalculation {
  const errors: EstimateValidationError[] = [];
  const lineSubtotals: EstimateLineSubtotal[] = [];
  let materialsSubtotal = 0n;
  let workSubtotal = 0n;

  for (const item of estimate.items ?? []) {
    const included = item.includedInDocument ?? true;
    if (item.kind !== 'material' && item.kind !== 'trabajo') {
      errors.push({ itemId: item.id, field: 'kind', message: 'El tipo de concepto debe ser material o trabajo.' });
      lineSubtotals.push({ itemId: item.id, kind: item.kind, included, subtotalMinor: null });
      continue;
    }
    if (!included) {
      lineSubtotals.push({ itemId: item.id, kind: item.kind, included: false, subtotalMinor: 0 });
      continue;
    }

    const calculated = calculateLine(item);
    if (!calculated.ok) {
      errors.push({ itemId: item.id, field: calculated.field, message: calculated.error });
      lineSubtotals.push({ itemId: item.id, kind: item.kind, included: true, subtotalMinor: null });
      continue;
    }

    const amount = BigInt(calculated.value);
    if (item.kind === 'material') materialsSubtotal += amount;
    else workSubtotal += amount;
    lineSubtotals.push({ itemId: item.id, kind: item.kind, included: true, subtotalMinor: calculated.value });
  }

  let laborSubtotal = 0n;
  const laborItems = resolveEstimateLaborItems(estimate);
  for (const labor of laborItems) {
    const included = labor.includedInDocument ?? true;
    if (!included) {
      lineSubtotals.push({ itemId: labor.id, kind: 'mano_obra', included: false, subtotalMinor: 0 });
      continue;
    }
    const parsedInput = labor.amountInput === undefined ? undefined : parsePriceToMinor(labor.amountInput);
    const amountMinor = parsedInput?.ok ? parsedInput.value : labor.amountMinor;
    if ((parsedInput && !parsedInput.ok) || !validStoredMinor(amountMinor)) {
      errors.push({
        itemId: labor.id,
        field: estimate.laborItems === undefined ? 'labor.amountMinor' : 'laborItems.amountMinor',
        message: parsedInput && !parsedInput.ok
          ? parsedInput.error
          : 'La mano de obra debe ser un entero no negativo de centavos ARS dentro del rango seguro.',
      });
      lineSubtotals.push({ itemId: labor.id, kind: 'mano_obra', included: true, subtotalMinor: null });
      continue;
    }
    const amount = BigInt(amountMinor);
    laborSubtotal += amount;
    lineSubtotals.push({ itemId: labor.id, kind: 'mano_obra', included: true, subtotalMinor: amountMinor });
  }

  const rawSubtotal = materialsSubtotal + workSubtotal + laborSubtotal;
  if (rawSubtotal > MAX_SAFE_MINOR) {
    errors.push({ field: 'subtotal', message: 'El subtotal general supera el importe máximo seguro.' });
  }
  const subtotal = rawSubtotal > MAX_SAFE_MINOR ? MAX_SAFE_MINOR : rawSubtotal;
  const discount = calculateDiscount(estimate.discount, estimate.discountInput, subtotal, errors);
  const taxable = subtotal - discount;
  const { percentBasisPoints: taxPercentBasisPoints, tax } = calculateTax(estimate, taxable, errors);
  const rawTotal = taxable + tax;
  if (rawTotal > MAX_SAFE_MINOR) {
    errors.push({ field: 'subtotal', message: 'El total general supera el importe máximo seguro.' });
  }
  const total = rawTotal > MAX_SAFE_MINOR ? MAX_SAFE_MINOR : rawTotal;
  const advance = calculateAdvance(estimate, total, errors);
  const balance = total - advance;

  return {
    lineSubtotals,
    materialsSubtotalMinor: safeMinor(materialsSubtotal),
    workSubtotalMinor: safeMinor(workSubtotal),
    laborSubtotalMinor: safeMinor(laborSubtotal),
    subtotalMinor: safeMinor(subtotal),
    discountMinor: safeMinor(discount),
    taxableMinor: safeMinor(taxable),
    taxPercentBasisPoints,
    taxMinor: safeMinor(tax),
    totalMinor: safeMinor(total),
    advanceMinor: safeMinor(advance),
    balanceMinor: safeMinor(balance),
    errors,
    isValid: errors.length === 0,
  };
}
