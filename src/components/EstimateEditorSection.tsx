import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { IncludeInDocumentToggle } from './IncludeInDocumentToggle';
import {
  parsePercentToBasisPoints,
  parsePriceToMinor,
  type EstimateCalculation,
  type EstimateValidationError,
} from '../services/estimateCalculations';
import { resolveEstimateLaborItems } from '../services/estimateCompatibility';
import { formatArsInput, formatArsMinor } from '../services/currencyFormatting';
import type { EstimateItem, EstimateLaborItem, WorkEstimate } from '../types/domain';

interface EstimateEditorSectionProps {
  estimate: WorkEstimate;
  calculation: EstimateCalculation;
  validationErrors: EstimateValidationError[];
  onChange: (estimate: WorkEstimate) => void;
}

const inputClassName =
  'w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] placeholder:text-neutral-400 focus:border-[#FF8C00] focus:bg-white focus:outline-none';

function formatPercentInput(basisPoints: number): string {
  const whole = Math.floor(basisPoints / 100);
  const decimals = basisPoints % 100;
  if (decimals === 0) return String(whole);
  return `${whole}.${String(decimals).padStart(2, '0').replace(/0$/, '')}`;
}

function firstError(
  errors: EstimateValidationError[],
  itemId: string,
  field: EstimateValidationError['field']
): string | undefined {
  return errors.find((error) => error.itemId === itemId && error.field === field)?.message;
}

function FieldError({ message }: { message?: string }) {
  return message ? <p role="alert" className="mt-1 text-xs font-medium text-red-700">{message}</p> : null;
}

export function EstimateEditorSection({
  estimate,
  calculation,
  validationErrors,
  onChange,
}: EstimateEditorSectionProps) {
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [expandedLaborId, setExpandedLaborId] = useState<string | null>(null);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const laborItems = resolveEstimateLaborItems(estimate);

  const updateItem = (id: string, patch: Partial<EstimateItem>) => {
    onChange({ ...estimate, items: estimate.items.map((item) => item.id === id ? { ...item, ...patch } : item) });
  };

  const updateLabor = (id: string, patch: Partial<EstimateLaborItem>) => {
    const nextLaborItems = laborItems.map((item) => item.id === id ? { ...item, ...patch } : item);
    onChange({ ...estimate, laborItems: nextLaborItems });
  };

  const addItem = (kind: EstimateItem['kind']) => {
    const item: EstimateItem = {
      id: crypto.randomUUID(),
      kind,
      description: '',
      quantity: '1',
      unit: '',
      unitPriceMinor: 0,
      unitPriceInput: '0',
      includedInDocument: true,
    };
    onChange({ ...estimate, items: [...estimate.items, item] });
    setExpandedItemId(item.id);
  };

  const addLabor = () => {
    const item: EstimateLaborItem = {
      id: crypto.randomUUID(),
      description: '',
      amountMinor: 0,
      amountInput: '0',
      includedInDocument: true,
    };
    onChange({ ...estimate, laborItems: [...laborItems, item] });
    setExpandedLaborId(item.id);
  };

  const removeItem = (id: string) => {
    onChange({ ...estimate, items: estimate.items.filter((item) => item.id !== id) });
    if (expandedItemId === id) setExpandedItemId(null);
  };

  const removeLabor = (id: string) => {
    onChange({ ...estimate, laborItems: laborItems.filter((item) => item.id !== id) });
    if (expandedLaborId === id) setExpandedLaborId(null);
  };

  const discountInput = estimate.discountInput ?? (
    estimate.discount?.kind === 'importe'
      ? formatArsInput(estimate.discount.amountMinor)
      : estimate.discount?.kind === 'porcentaje'
        ? formatPercentInput(estimate.discount.percentBasisPoints)
        : ''
  );

  const setDiscountKind = (kind: string) => {
    if (kind === '') {
      onChange({ ...estimate, discount: undefined, discountInput: undefined });
    } else if (kind === 'importe') {
      onChange({ ...estimate, discount: { kind: 'importe', amountMinor: 0 }, discountInput: '0' });
    } else {
      onChange({ ...estimate, discount: { kind: 'porcentaje', percentBasisPoints: 0 }, discountInput: '0' });
    }
  };

  const handleDiscountInput = (value: string) => {
    if (!estimate.discount) return;
    if (estimate.discount.kind === 'importe') {
      const parsed = parsePriceToMinor(value);
      onChange({
        ...estimate,
        discountInput: value,
        discount: parsed.ok ? { kind: 'importe', amountMinor: parsed.value } : estimate.discount,
      });
    } else {
      const parsed = parsePercentToBasisPoints(value);
      onChange({
        ...estimate,
        discountInput: value,
        discount: parsed.ok ? { kind: 'porcentaje', percentBasisPoints: parsed.value } : estimate.discount,
      });
    }
  };

  const discountError = [...calculation.errors, ...validationErrors].find((error) => error.field === 'discount')?.message;
  const taxError = calculation.errors.find((error) => error.field === 'tax')?.message;
  const advanceError = calculation.errors.find((error) => error.field === 'advance')?.message;
  const taxPercentText = estimate.taxInput ?? (
    estimate.taxPercentBasisPoints !== undefined
      ? formatPercentInput(estimate.taxPercentBasisPoints)
      : ''
  );
  const advanceText = estimate.advanceInput ?? (
    estimate.advanceMinor !== undefined ? formatArsInput(estimate.advanceMinor) : ''
  );

  return (
    <div className="space-y-4">
      <section className="rounded-md border border-neutral-300 bg-white p-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#262626]">Presupuesto de trabajo</h2>
            <p className="mt-0.5 text-xs text-neutral-600">Los importes se guardan localmente mientras editas.</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Total</p>
            <p className="font-display text-lg font-bold tabular-nums text-[#262626]">{formatArsMinor(calculation.totalMinor)}</p>
          </div>
        </div>
      </section>

      <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold uppercase text-[#262626]">Conceptos</h3>
          <span className="text-xs tabular-nums text-neutral-500">{estimate.items.length}</span>
        </div>

        {estimate.items.length === 0 && (
          <p className="rounded border border-dashed border-neutral-300 bg-[#F9F9F9] p-3 text-sm text-neutral-600">
            Agrega materiales o trabajos para armar la propuesta.
          </p>
        )}

        <div className="space-y-2.5">
          {estimate.items.map((item) => {
            const included = item.includedInDocument ?? true;
            const expanded = expandedItemId === item.id;
            const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
            const descriptionError = firstError(validationErrors, item.id, 'description');
            const quantityError = firstError(calculation.errors, item.id, 'quantity');
            const priceError = firstError(calculation.errors, item.id, 'unitPriceMinor');
            const priceText = item.unitPriceInput ?? formatArsInput(item.unitPriceMinor);
            return (
              <article key={item.id} className={`rounded-md border ${included ? 'border-neutral-300 bg-white' : 'border-neutral-200 bg-[#F9F9F9]'}`}>
                <div className="flex items-start gap-2 p-2.5">
                  <button
                    type="button"
                    onClick={() => setExpandedItemId(expanded ? null : item.id)}
                    aria-expanded={expanded}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-bold text-[#262626]">{item.description.trim() || 'Nuevo concepto'}</span>
                    <span className="mt-0.5 block text-[11px] text-neutral-500">
                      {item.kind === 'material' ? 'Material' : 'Trabajo'} · {item.quantity || '—'} {item.unit}
                    </span>
                    <span className="mt-1 block text-xs font-bold tabular-nums text-[#262626]">
                      Subtotal: {formatArsMinor(line?.subtotalMinor ?? 0)}
                    </span>
                  </button>
                  <IncludeInDocumentToggle
                    compact
                    documentLabel="presupuesto"
                    included={included}
                    label={`Incluir ${item.description || 'concepto'} en el presupuesto`}
                    onChange={(includedInDocument) => updateItem(item.id, { includedInDocument })}
                  />
                  <button type="button" aria-label={`Eliminar concepto ${item.description || item.id}`} onClick={() => removeItem(item.id)} className="flex min-h-9 min-w-9 items-center justify-center rounded text-neutral-500 active:bg-red-50 active:text-red-700">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {expanded && (
                  <div className="grid grid-cols-2 gap-2.5 border-t border-neutral-200 p-2.5">
                    <label className="col-span-2">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Descripción</span>
                      <input autoFocus value={item.description} onChange={(event) => updateItem(item.id, { description: event.target.value })} placeholder="Ej.: Tubería de polietileno" className={inputClassName} />
                      <FieldError message={descriptionError} />
                    </label>
                    <label>
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Tipo</span>
                      <select value={item.kind} onChange={(event) => updateItem(item.id, { kind: event.target.value as EstimateItem['kind'] })} className={inputClassName}>
                        <option value="material">Material</option>
                        <option value="trabajo">Trabajo</option>
                      </select>
                    </label>
                    <label>
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Cantidad</span>
                      <input inputMode="decimal" value={item.quantity} onChange={(event) => updateItem(item.id, { quantity: event.target.value })} className={inputClassName} />
                      <FieldError message={included ? quantityError : undefined} />
                    </label>
                    <label>
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Unidad</span>
                      <input value={item.unit} onChange={(event) => updateItem(item.id, { unit: event.target.value })} placeholder="u, m, jornada" className={inputClassName} />
                    </label>
                    <label>
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Precio unitario (ARS)</span>
                      <input inputMode="decimal" value={priceText} onChange={(event) => {
                        const value = event.target.value;
                        const parsed = parsePriceToMinor(value);
                        updateItem(item.id, { unitPriceInput: value, ...(parsed.ok ? { unitPriceMinor: parsed.value } : {}) });
                      }} className={`${inputClassName} tabular-nums`} />
                      <FieldError message={included ? priceError : undefined} />
                    </label>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => addItem('material')} className="flex min-h-11 items-center justify-center gap-1.5 rounded border border-[#262626] bg-[#F4F4F4] px-2 text-xs font-bold uppercase text-[#262626] active:bg-neutral-200">
            <Plus className="h-4 w-4 text-[#FF8C00]" /> Material
          </button>
          <button type="button" onClick={() => addItem('trabajo')} className="flex min-h-11 items-center justify-center gap-1.5 rounded border border-[#262626] bg-[#F4F4F4] px-2 text-xs font-bold uppercase text-[#262626] active:bg-neutral-200">
            <Plus className="h-4 w-4 text-[#FF8C00]" /> Trabajo
          </button>
        </div>
      </section>

      <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold uppercase text-[#262626]">Mano de obra</h3>
            <p className="text-[11px] text-neutral-500">Cada línea se incluye y calcula por separado.</p>
          </div>
          <button type="button" onClick={addLabor} className="inline-flex min-h-10 items-center gap-1 rounded border border-[#262626] px-2.5 text-xs font-bold uppercase text-[#262626] active:bg-neutral-100">
            <Plus className="h-4 w-4 text-[#FF8C00]" /> Agregar
          </button>
        </div>
        {laborItems.length === 0 ? (
          <p className="text-xs text-neutral-500">Opcional. No hay líneas agregadas.</p>
        ) : (
          <div className="space-y-2">
            {laborItems.map((item) => {
              const included = item.includedInDocument ?? true;
              const expanded = expandedLaborId === item.id;
              const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
              const error = calculation.errors.find((entry) => entry.itemId === item.id)?.message;
              const descriptionError = firstError(validationErrors, item.id, 'description');
              return (
                <article key={item.id} className={`rounded-md border ${included ? 'border-neutral-300 bg-white' : 'border-neutral-200 bg-[#F9F9F9]'}`}>
                  <div className="flex items-center gap-2 p-2.5">
                    <button type="button" aria-expanded={expanded} onClick={() => setExpandedLaborId(expanded ? null : item.id)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-bold text-[#262626]">{item.description.trim() || 'Mano de obra'}</span>
                      <span className="text-xs tabular-nums text-neutral-600">{formatArsMinor(line?.subtotalMinor ?? 0)}</span>
                    </button>
                    <IncludeInDocumentToggle compact documentLabel="presupuesto" included={included} label={`Incluir mano de obra ${item.description || item.id}`} onChange={(includedInDocument) => updateLabor(item.id, { includedInDocument })} />
                    <button type="button" aria-label={`Eliminar mano de obra ${item.description || item.id}`} onClick={() => removeLabor(item.id)} className="flex min-h-9 min-w-9 items-center justify-center rounded text-neutral-500 active:bg-red-50 active:text-red-700">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {expanded && (
                    <div className="grid grid-cols-1 gap-2.5 border-t border-neutral-200 p-2.5 sm:grid-cols-2">
                      <label>
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Descripción</span>
                        <input autoFocus value={item.description} onChange={(event) => updateLabor(item.id, { description: event.target.value })} placeholder="Ej.: Instalación y pruebas" className={inputClassName} />
                        <FieldError message={descriptionError} />
                      </label>
                      <label>
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Importe (ARS)</span>
                        <input inputMode="decimal" value={item.amountInput ?? formatArsInput(item.amountMinor)} onChange={(event) => {
                          const value = event.target.value;
                          const parsed = parsePriceToMinor(value);
                          updateLabor(item.id, { amountInput: value, ...(parsed.ok ? { amountMinor: parsed.value } : {}) });
                        }} className={`${inputClassName} tabular-nums`} />
                        <FieldError message={included ? error : undefined} />
                      </label>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-3.5">
        <h3 className="font-display text-lg font-bold uppercase text-[#262626]">Descuento</h3>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-2">
          <label>
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Tipo</span>
            <select value={estimate.discount?.kind ?? ''} onChange={(event) => setDiscountKind(event.target.value)} className={inputClassName}>
              <option value="">Sin descuento</option>
              <option value="importe">Importe fijo</option>
              <option value="porcentaje">Porcentaje</option>
            </select>
          </label>
          {estimate.discount && (
            <label>
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">
                {estimate.discount.kind === 'importe' ? 'Importe (ARS)' : 'Porcentaje'}
              </span>
              <input inputMode="decimal" value={discountInput} onChange={(event) => handleDiscountInput(event.target.value)} className={`${inputClassName} tabular-nums`} />
              <FieldError message={discountError} />
            </label>
          )}
        </div>
      </section>

      <section className="space-y-3 rounded-md border border-neutral-300 bg-white p-3.5">
        <div>
          <h3 className="font-display text-lg font-bold uppercase text-[#262626]">Impuestos y seña</h3>
          <p className="text-[11px] text-neutral-500">Opcional. Se calcula sobre el subtotal con descuento.</p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Impuesto o recargo</span>
            <input
              type="text"
              value={estimate.taxLabel ?? ''}
              onChange={(event) => onChange({ ...estimate, taxLabel: event.target.value })}
              placeholder="Ej.: IVA, Recargo"
              className={inputClassName}
            />
          </label>
          <label>
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Alícuota (%)</span>
            <input
              inputMode="decimal"
              value={taxPercentText}
              onChange={(event) => {
                const value = event.target.value;
                if (value.trim() === '') {
                  onChange({ ...estimate, taxInput: undefined, taxPercentBasisPoints: undefined });
                  return;
                }
                const parsed = parsePercentToBasisPoints(value);
                onChange({
                  ...estimate,
                  taxInput: value,
                  ...(parsed.ok ? { taxPercentBasisPoints: parsed.value } : {}),
                });
              }}
              placeholder="0"
              className={`${inputClassName} tabular-nums`}
            />
            <FieldError message={taxError} />
          </label>
          <div className="sm:col-span-2">
            <label>
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-neutral-600">Seña o anticipo (ARS)</span>
              <input
                inputMode="decimal"
                value={advanceText}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value.trim() === '') {
                    onChange({ ...estimate, advanceInput: undefined, advanceMinor: undefined });
                    return;
                  }
                  const parsed = parsePriceToMinor(value);
                  onChange({
                    ...estimate,
                    advanceInput: value,
                    ...(parsed.ok ? { advanceMinor: parsed.value } : {}),
                  });
                }}
                placeholder="0"
                className={`${inputClassName} tabular-nums`}
              />
              <FieldError message={advanceError} />
            </label>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-md border border-neutral-300 bg-white">
        <div className="bg-[#262626] px-3.5 py-2.5 text-white">
          <h3 className="font-display text-lg font-bold uppercase">Resumen</h3>
        </div>
        <dl className="space-y-2 p-3.5 text-sm tabular-nums">
          <div className="flex justify-between gap-3"><dt className="text-neutral-600">Materiales</dt><dd className="font-medium">{formatArsMinor(calculation.materialsSubtotalMinor)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-neutral-600">Trabajos</dt><dd className="font-medium">{formatArsMinor(calculation.workSubtotalMinor)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-neutral-600">Mano de obra</dt><dd className="font-medium">{formatArsMinor(calculation.laborSubtotalMinor)}</dd></div>
          <div className="flex justify-between gap-3 border-t border-neutral-200 pt-2"><dt className="font-bold">Subtotal general</dt><dd className="font-bold">{formatArsMinor(calculation.subtotalMinor)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-neutral-600">Descuento aplicado</dt><dd className="font-medium">− {formatArsMinor(calculation.discountMinor)}</dd></div>
          {(calculation.taxMinor > 0 || calculation.taxPercentBasisPoints > 0) && (
            <div className="flex justify-between gap-3">
              <dt className="text-neutral-600">
                {estimate.taxLabel?.trim() || 'Impuestos'} ({(calculation.taxPercentBasisPoints / 100).toLocaleString('es-AR', { maximumFractionDigits: 2 })} %)
              </dt>
              <dd className="font-medium">{formatArsMinor(calculation.taxMinor)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3 border-t-2 border-[#FF8C00] pt-2 text-base"><dt className="font-display font-bold uppercase">Total final</dt><dd className="font-display font-bold">{formatArsMinor(calculation.totalMinor)}</dd></div>
          {calculation.advanceMinor > 0 && (
            <>
              <div className="flex justify-between gap-3"><dt className="text-neutral-600">Seña / anticipo</dt><dd className="font-medium">− {formatArsMinor(calculation.advanceMinor)}</dd></div>
              <div className="flex justify-between gap-3 border-t border-neutral-200 pt-2"><dt className="font-bold">Saldo a abonar</dt><dd className="font-bold">{formatArsMinor(calculation.balanceMinor)}</dd></div>
            </>
          )}
        </dl>
        {calculation.errors.filter((error) => error.field === 'subtotal').map((error, index) => (
          <p key={`summary-error-${index}`} role="alert" className="mx-3.5 mb-3 rounded border border-red-300 bg-red-50 p-2 text-xs text-red-800">{error.message}</p>
        ))}
      </section>

      <section className="overflow-hidden rounded-md border border-neutral-300 bg-white">
        <button type="button" aria-expanded={conditionsOpen} onClick={() => setConditionsOpen((open) => !open)} className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 text-left">
          <span>
            <span className="block font-display text-lg font-bold uppercase text-[#262626]">Condiciones y notas</span>
            <span className="block text-[11px] text-neutral-500">Opcional</span>
          </span>
          {conditionsOpen ? <ChevronUp className="h-5 w-5 text-[#FF8C00]" /> : <ChevronDown className="h-5 w-5 text-[#FF8C00]" />}
        </button>
        {conditionsOpen && (
          <div className="space-y-3 border-t border-neutral-200 p-3.5">
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-neutral-600">Descripción general del trabajo</span>
              <textarea rows={3} value={estimate.workDescription ?? ''} onChange={(event) => onChange({ ...estimate, workDescription: event.target.value })} placeholder="Alcance general de la propuesta" className={`${inputClassName} py-2.5`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-neutral-600">Observaciones comerciales</span>
              <textarea rows={3} value={estimate.commercialObservations ?? ''} onChange={(event) => onChange({ ...estimate, commercialObservations: event.target.value })} placeholder="Notas comerciales opcionales" className={`${inputClassName} py-2.5`} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-neutral-600">Validez (días)</span>
              <input inputMode="numeric" value={estimate.validityDays?.toString() ?? ''} onChange={(event) => {
                const raw = event.target.value;
                const parsed = raw === '' ? undefined : Number(raw);
                if (parsed === undefined || (Number.isSafeInteger(parsed) && parsed >= 0)) {
                  onChange({ ...estimate, validityDays: parsed });
                }
              }} placeholder="Sin límite indicado" className={inputClassName} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-neutral-600">Condiciones de pago</span>
              <textarea rows={2} value={estimate.paymentTerms ?? ''} onChange={(event) => onChange({ ...estimate, paymentTerms: event.target.value })} placeholder="Opcional" className={`${inputClassName} py-2.5`} />
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
