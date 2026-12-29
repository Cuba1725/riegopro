import { resolveDocumentMode } from '../services/documentCompatibility';
import { generateEstimateReport } from './generateEstimateReport';
import { generateServiceReport, type GeneratedPdf } from './generateServiceReport';
import type { ServicePhoto, ServiceRecord } from '../types/domain';

/** Genera el PDF que corresponde a la modalidad del documento. */
export async function generateDocumentReport(
  service: ServiceRecord,
  photos: ServicePhoto[] = []
): Promise<GeneratedPdf> {
  if (resolveDocumentMode(service.documentMode) === 'presupuesto') {
    return generateEstimateReport(service);
  }
  return generateServiceReport(service, photos);
}

export function documentTitleFor(service: ServiceRecord): string {
  return resolveDocumentMode(service.documentMode) === 'presupuesto'
    ? `Presupuesto ${service.code}`
    : `Informe Técnico ${service.code}`;
}

export function documentShareTextFor(service: ServiceRecord): string {
  const client = service.clientName || 'Cliente';
  return resolveDocumentMode(service.documentMode) === 'presupuesto'
    ? `RiegoPro - Presupuesto ${service.code} (${client})`
    : `RiegoPro - Informe técnico ${service.code} (${client})`;
}
