import { resolveDocumentMode } from './documentCompatibility';
import type { EstimateStatus, ServiceRecord } from '../types/domain';

export const ESTIMATE_STATUS_LIST: ReadonlyArray<{
  value: EstimateStatus;
  label: string;
  description: string;
}> = [
  { value: 'borrador', label: 'Borrador', description: 'En preparación, aún no enviado.' },
  { value: 'enviado', label: 'Enviado', description: 'Entregado al cliente, esperando respuesta.' },
  { value: 'aprobado', label: 'Aprobado', description: 'El cliente aceptó la propuesta.' },
  { value: 'rechazado', label: 'Rechazado', description: 'El cliente no aceptó la propuesta.' },
  { value: 'vencido', label: 'Vencido', description: 'Pasó la validez sin respuesta.' },
];

export const ESTIMATE_STATUS_LABELS: Record<EstimateStatus, string> = ESTIMATE_STATUS_LIST.reduce(
  (acc, item) => {
    acc[item.value] = item.label;
    return acc;
  },
  {} as Record<EstimateStatus, string>
);

/** Los presupuestos finalizados históricos se consideran enviados. */
export function resolveEstimateStatus(service: ServiceRecord): EstimateStatus {
  if (service.estimateStatus) return service.estimateStatus;
  if (resolveDocumentMode(service.documentMode) !== 'presupuesto') return 'borrador';
  return service.status === 'finalizado' ? 'enviado' : 'borrador';
}
