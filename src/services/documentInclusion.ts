import { isIncludedInDocument } from './documentCompatibility';
import type { ServicePhoto, ServiceRecord } from '../types/domain';

export interface IncludedReportContent {
  service: ServiceRecord;
  photos: ServicePhoto[];
}

function hasChecklistContent(item: ServiceRecord['checklist'][number]['items'][number]): boolean {
  return Boolean(item.label.trim() || item.observation.trim());
}

function hasSectorContent(sector: ServiceRecord['sectors'][number]): boolean {
  return (
    sector.activation !== 'no_revisado' ||
    sector.operation !== 'no_revisado' ||
    sector.uniformity !== 'no_revisado' ||
    Boolean(sector.pressure.trim() || sector.flow.trim() || sector.observations.trim())
  );
}

function hasMaterialContent(material: ServiceRecord['materials'][number]): boolean {
  return Boolean(material.description.trim() || material.observation?.trim());
}

/** Crea una proyección para generar el informe sin mutar el servicio guardado. */
export function selectIncludedReportContent(
  service: ServiceRecord,
  photos: ServicePhoto[]
): IncludedReportContent {
  const diagnosis = { ...service.diagnosis };
  const diagnosisSections = [
    'general',
    'problemsDetected',
    'repairsPerformed',
    'pendingWork',
    'recommendations',
  ] as const;

  for (const section of diagnosisSections) {
    if (!isIncludedInDocument(service.diagnosis.includedSections?.[section])) {
      diagnosis[section] = '';
    }
  }

  return {
    service: {
      ...service,
      checklist: service.checklist
        .map((category) => ({
          ...category,
          items: category.items.filter(
            (item) => isIncludedInDocument(item.includedInDocument) && hasChecklistContent(item)
          ),
        }))
        .filter((category) => category.items.length > 0),
      sectors: service.sectors.filter(
        (sector) => isIncludedInDocument(sector.includedInDocument) && hasSectorContent(sector)
      ),
      diagnosis,
      materials: service.materials.filter((material) =>
        isIncludedInDocument(material.includedInDocument) && hasMaterialContent(material)
      ),
    },
    photos: photos.filter(
      (photo) => isIncludedInDocument(photo.includedInDocument) && photo.blob.size > 0
    ),
  };
}
