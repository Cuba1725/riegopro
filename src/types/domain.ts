export type WorkType =
  | 'mantenimiento_preventivo'
  | 'reparacion'
  | 'inspeccion_tecnica'
  | 'puesta_en_marcha'
  | 'diagnostico'
  | 'instalacion';

export type CheckStatus =
  | 'correcto'
  | 'requiere_ajuste'
  | 'requiere_reparacion'
  | 'no_revisado'
  | 'no_aplica';

export type ServiceLifecycle = 'borrador' | 'finalizado';

export type PhotoStage = 'antes' | 'durante' | 'despues';

export type ChecklistCategoryKey = 'A' | 'B' | 'C' | 'D' | 'F' | 'G' | 'H';

export interface Client {
  id: string;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Property {
  id: string;
  clientId: string;
  label: string;
  address: string;
  locality: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChecklistItemState {
  id: string;
  label: string;
  status: CheckStatus;
  observation: string;
}

export interface ChecklistCategoryState {
  key: ChecklistCategoryKey;
  title: string;
  items: ChecklistItemState[];
}

export interface SectorCheck {
  id: string;
  nameOrNumber: string;
  activation: CheckStatus;
  operation: CheckStatus;
  pressure: string;
  flow: string;
  uniformity: CheckStatus;
  observations: string;
}

export interface MaterialItem {
  id: string;
  description: string;
  quantity: string;
  unit: string;
  observation?: string;
}

export interface ServiceDiagnosis {
  general: string;
  problemsDetected: string;
  repairsPerformed: string;
  pendingWork: string;
  recommendations: string;
}

export interface ServiceRecord {
  id: string;
  code: string;
  status: ServiceLifecycle;
  clientId: string;
  propertyId?: string;
  propertyLabel?: string;
  clientName: string;
  phone: string;
  address: string;
  locality: string;
  date: string; // YYYY-MM-DD
  technician: string;
  workType: WorkType;
  checklist: ChecklistCategoryState[];
  sectors: SectorCheck[];
  diagnosis: ServiceDiagnosis;
  materials: MaterialItem[];
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
}

export interface ServicePhoto {
  id: string;
  serviceId: string;
  stage: PhotoStage;
  caption?: string;
  mimeType: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: string;
}

export interface AppSetting {
  key: string;
  value: string;
}

export interface ChecklistSummary {
  total: number;
  reviewed: number;
  correct: number;
  needsAdjustment: number;
  needsRepair: number;
  notApplicable: number;
  notReviewed: number;
  percentReviewed: number;
}

export type AppRoute =
  | { view: 'home' }
  | { view: 'clients' }
  | { view: 'history' }
  | { view: 'service-edit'; serviceId: string; initialTab?: ServiceEditorTab }
  | { view: 'service-detail'; serviceId: string };

export type ServiceEditorTab =
  | 'datos'
  | 'checklist'
  | 'diagnostico'
  | 'materiales'
  | 'fotos'
  | 'cierre';
