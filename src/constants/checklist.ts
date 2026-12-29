import type {
  CheckStatus,
  ChecklistCategoryKey,
  ChecklistCategoryState,
  ChecklistStatusCounts,
  ChecklistSummary,
  MaterialItem,
  PhotoStage,
  SectorCheck,
  ServiceDiagnosis,
  WorkType,
} from '../types/domain';
import { DEFAULT_DOCUMENT_INCLUSION } from './document';

export const DEFAULT_TECHNICIAN = 'Daniel Medina';

export const WORK_TYPES: ReadonlyArray<{ value: WorkType; label: string; shortLabel: string }> = [
  { value: 'mantenimiento_preventivo', label: 'Mantenimiento preventivo', shortLabel: 'Mantenimiento' },
  { value: 'reparacion', label: 'Reparación', shortLabel: 'Reparación' },
  { value: 'inspeccion_tecnica', label: 'Inspección técnica', shortLabel: 'Inspección' },
  { value: 'puesta_en_marcha', label: 'Puesta en marcha', shortLabel: 'Puesta en marcha' },
  { value: 'diagnostico', label: 'Diagnóstico', shortLabel: 'Diagnóstico' },
  { value: 'instalacion', label: 'Instalación', shortLabel: 'Instalación' },
];

export const WORK_TYPE_LABELS: Record<WorkType, string> = WORK_TYPES.reduce(
  (acc, item) => {
    acc[item.value] = item.label;
    return acc;
  },
  {} as Record<WorkType, string>
);

export const CHECK_STATUS_LIST: ReadonlyArray<{
  value: CheckStatus;
  label: string;
  shortLabel: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  pdfFill: [number, number, number];
  pdfText: [number, number, number];
}> = [
  {
    value: 'correcto',
    label: 'Correcto',
    shortLabel: 'Correcto',
    bgClass: 'bg-emerald-700',
    textClass: 'text-white',
    borderClass: 'border-emerald-700',
    pdfFill: [223, 247, 235],
    pdfText: [6, 95, 70],
  },
  {
    value: 'requiere_ajuste',
    label: 'Requiere ajuste',
    shortLabel: 'Ajuste',
    bgClass: 'bg-[#FF8C00]',
    textClass: 'text-[#1F1F1F]',
    borderClass: 'border-[#FF8C00]',
    pdfFill: [255, 237, 213],
    pdfText: [138, 75, 0],
  },
  {
    value: 'requiere_reparacion',
    label: 'Requiere reparación',
    shortLabel: 'Reparación',
    bgClass: 'bg-red-700',
    textClass: 'text-white',
    borderClass: 'border-red-700',
    pdfFill: [254, 226, 226],
    pdfText: [153, 27, 27],
  },
  {
    value: 'corregido',
    label: 'Corregido',
    shortLabel: 'Corregido',
    bgClass: 'bg-[#262626]',
    textClass: 'text-[#FF8C00]',
    borderClass: 'border-[#262626]',
    pdfFill: [234, 234, 234],
    pdfText: [38, 38, 38],
  },
  {
    value: 'no_revisado',
    label: 'No revisado',
    shortLabel: 'No revisado',
    bgClass: 'bg-neutral-500',
    textClass: 'text-white',
    borderClass: 'border-neutral-500',
    pdfFill: [243, 244, 246],
    pdfText: [71, 85, 105],
  },
  {
    value: 'no_aplica',
    label: 'No aplica',
    shortLabel: 'N/A',
    bgClass: 'bg-neutral-200',
    textClass: 'text-neutral-800',
    borderClass: 'border-neutral-300',
    pdfFill: [244, 244, 244],
    pdfText: [115, 115, 115],
  },
];

export const CHECK_STATUS_META = CHECK_STATUS_LIST.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<CheckStatus, (typeof CHECK_STATUS_LIST)[number]>
);

export const PHOTO_STAGES: ReadonlyArray<{ value: PhotoStage; label: string }> = [
  { value: 'antes', label: 'Antes del trabajo' },
  { value: 'durante', label: 'Durante el trabajo' },
  { value: 'despues', label: 'Después del trabajo' },
];

export const PHOTO_STAGE_LABELS: Record<PhotoStage, string> = {
  antes: 'Antes del trabajo',
  durante: 'Durante el trabajo',
  despues: 'Después del trabajo',
};

export const MATERIAL_UNITS: ReadonlyArray<string> = [
  'u',
  'm',
  'cm',
  'l',
  'kg',
  'rollo',
  'bolsa',
  'kit',
  'juego',
  'par',
  'caja',
];

const CHECKLIST_TEMPLATE: ReadonlyArray<{
  key: ChecklistCategoryKey;
  title: string;
  items: ReadonlyArray<string>;
}> = [
  {
    key: 'A',
    title: 'Programador',
    items: [
      'Encendido y funcionamiento',
      'Fecha y hora correctas',
      'Programas configurados',
      'Horarios y frecuencias',
      'Estado de batería',
      'Conexiones eléctricas',
    ],
  },
  {
    key: 'B',
    title: 'Filtros',
    items: [
      'Inspección general',
      'Limpieza',
      'Obstrucciones',
      'Estado de conexiones',
      'Pérdidas de agua',
    ],
  },
  {
    key: 'C',
    title: 'Electroválvulas',
    items: [
      'Prueba individual',
      'Apertura correcta',
      'Cierre correcto',
      'Estado del solenoide',
      'Conexiones eléctricas',
      'Pérdidas de agua',
      'Estado de cajas de válvulas',
    ],
  },
  {
    key: 'D',
    title: 'Aspersores y toberas',
    items: [
      'Funcionamiento',
      'Limpieza',
      'Dirección de aspersión',
      'Alcance',
      'Cobertura',
      'Roturas',
      'Pérdidas',
    ],
  },
  {
    key: 'F',
    title: 'Cañerías y conexiones',
    items: [
      'Inspección de cañerías visibles',
      'Estado de conexiones',
      'Pérdidas',
      'Uniones',
      'Fugas',
    ],
  },
  {
    key: 'G',
    title: 'Riego por goteo',
    items: [
      'Estado de mangueras',
      'Funcionamiento de goteros',
      'Obstrucciones',
      'Conexiones',
      'Distribución del agua',
    ],
  },
  {
    key: 'H',
    title: 'Prueba final',
    items: [
      'Prueba general del sistema',
      'Verificación de todos los sectores',
      'Funcionamiento general',
      'Limpieza del área de trabajo',
      'Recomendaciones al cliente',
    ],
  },
];

export function createInitialChecklist(): ChecklistCategoryState[] {
  return CHECKLIST_TEMPLATE.map((cat) => ({
    key: cat.key,
    title: cat.title,
    items: cat.items.map((label, idx) => ({
      id: `${cat.key}.${idx + 1}`,
      label,
      status: 'no_revisado',
      observation: '',
      includedInDocument: DEFAULT_DOCUMENT_INCLUSION,
    })),
  }));
}

export function createEmptySector(index: number): SectorCheck {
  return {
    id: crypto.randomUUID(),
    nameOrNumber: `Sector ${index}`,
    activation: 'no_revisado',
    operation: 'no_revisado',
    pressure: '',
    flow: '',
    uniformity: 'no_revisado',
    observations: '',
    includedInDocument: DEFAULT_DOCUMENT_INCLUSION,
  };
}

export function createEmptyMaterialItem(): MaterialItem {
  return {
    id: crypto.randomUUID(),
    description: '',
    quantity: '1',
    unit: 'u',
    observation: '',
    includedInDocument: DEFAULT_DOCUMENT_INCLUSION,
  };
}

export function createEmptyDiagnosis(): ServiceDiagnosis {
  return {
    general: '',
    problemsDetected: '',
    repairsPerformed: '',
    pendingWork: '',
    recommendations: '',
    includedSections: {
      general: DEFAULT_DOCUMENT_INCLUSION,
      problemsDetected: DEFAULT_DOCUMENT_INCLUSION,
      repairsPerformed: DEFAULT_DOCUMENT_INCLUSION,
      pendingWork: DEFAULT_DOCUMENT_INCLUSION,
      recommendations: DEFAULT_DOCUMENT_INCLUSION,
    },
  };
}

export function computeChecklistSummary(
  checklist: ChecklistCategoryState[],
  sectors: SectorCheck[]
): ChecklistSummary {
  const statuses: CheckStatus[] = [];
  for (const category of checklist) {
    for (const item of category.items) {
      statuses.push(item.status);
    }
  }
  for (const sector of sectors) {
    statuses.push(sector.activation, sector.operation, sector.uniformity);
  }

  let correct = 0;
  let corrected = 0;
  let needsAdjustment = 0;
  let needsRepair = 0;
  let notApplicable = 0;
  let notReviewed = 0;

  for (const status of statuses) {
    switch (status) {
      case 'correcto':
        correct += 1;
        break;
      case 'corregido':
        corrected += 1;
        break;
      case 'requiere_ajuste':
        needsAdjustment += 1;
        break;
      case 'requiere_reparacion':
        needsRepair += 1;
        break;
      case 'no_aplica':
        notApplicable += 1;
        break;
      case 'no_revisado':
      default:
        notReviewed += 1;
        break;
    }
  }

  const total = statuses.length;
  const reviewed = total - notReviewed;
  const percentReviewed = total === 0 ? 0 : Math.round((reviewed / total) * 100);

  return {
    total,
    reviewed,
    correct,
    corrected,
    needsAdjustment,
    needsRepair,
    notApplicable,
    notReviewed,
    percentReviewed,
  };
}

export function computeCategoryStats(category: ChecklistCategoryState): ChecklistStatusCounts & {
  total: number;
  reviewed: number;
  warnings: number;
} {
  const total = category.items.length;
  let reviewed = 0;
  let warnings = 0;
  const counts: ChecklistStatusCounts = {
    correct: 0,
    needsAdjustment: 0,
    needsRepair: 0,
    corrected: 0,
    notReviewed: 0,
    notApplicable: 0,
  };
  for (const item of category.items) {
    if (item.status !== 'no_revisado') reviewed += 1;
    if (item.status === 'requiere_ajuste' || item.status === 'requiere_reparacion') {
      warnings += 1;
    }
    switch (item.status) {
      case 'correcto': counts.correct += 1; break;
      case 'requiere_ajuste': counts.needsAdjustment += 1; break;
      case 'requiere_reparacion': counts.needsRepair += 1; break;
      case 'corregido': counts.corrected += 1; break;
      case 'no_aplica': counts.notApplicable += 1; break;
      case 'no_revisado': counts.notReviewed += 1; break;
    }
  }
  return { total, reviewed, warnings, ...counts };
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimeShort(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}
