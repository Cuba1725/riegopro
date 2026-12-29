import { calculateEstimate, type EstimateCalculation, type EstimateValidationError } from './estimateCalculations';
import { resolveEstimateLaborItems } from './estimateCompatibility';
import type { WorkEstimate } from '../types/domain';

export interface EstimateFinalizationValidation {
  calculation: EstimateCalculation;
  errors: EstimateValidationError[];
}

/** Aplica requisitos del documento además de las validaciones numéricas del motor. */
export function validateEstimateForFinalization(
  estimate: WorkEstimate,
  calculation = calculateEstimate(estimate)
): EstimateFinalizationValidation {
  const errors = [...calculation.errors];
  const includedItems = estimate.items.filter((item) => item.includedInDocument ?? true);
  const includedLabor = resolveEstimateLaborItems(estimate).filter((item) => item.includedInDocument ?? true);

  if (includedItems.length === 0 && includedLabor.length === 0) {
    errors.push({ field: 'content', message: 'Incluye al menos un concepto o una línea de mano de obra.' });
  }
  for (const item of includedItems) {
    if (!item.description.trim()) {
      errors.push({ itemId: item.id, field: 'description', message: 'Completa la descripción del concepto incluido.' });
    }
  }
  for (const item of includedLabor) {
    if (!item.description.trim()) {
      errors.push({ itemId: item.id, field: 'description', message: 'Completa la descripción de la mano de obra incluida.' });
    }
  }

  return { calculation, errors };
}
