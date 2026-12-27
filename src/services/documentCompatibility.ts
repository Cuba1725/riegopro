import type { DocumentMode } from '../types/domain';

/** Mantiene los servicios previos a Fase 3 en la modalidad que ya representaban. */
export function resolveDocumentMode(mode?: DocumentMode): DocumentMode {
  return mode ?? 'mantenimiento';
}

/** La ausencia de la propiedad en datos históricos conserva el comportamiento actual. */
export function isIncludedInDocument(included?: boolean): boolean {
  return included ?? true;
}
