import type { EstimateLaborItem, WorkEstimate } from '../types/domain';

/**
 * Resuelve las líneas de mano de obra sin combinar formatos. Un arreglo
 * presente, incluso vacío, siempre prevalece sobre el campo legado labor.
 */
export function resolveEstimateLaborItems(estimate: Pick<WorkEstimate, 'labor' | 'laborItems'>): EstimateLaborItem[] {
  if (estimate.laborItems !== undefined) {
    return estimate.laborItems.map((item) => ({ ...item }));
  }
  if (!estimate.labor) return [];

  return [{
    id: 'legacy-labor',
    description: estimate.labor.description,
    amountMinor: estimate.labor.amountMinor,
    amountInput: estimate.labor.amountInput,
    includedInDocument: estimate.labor.includedInDocument,
  }];
}
