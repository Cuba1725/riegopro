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
  | 'corregido'
  | 'no_revisado'
  | 'no_aplica';

export type ServiceLifecycle = 'borrador' | 'finalizado';

/** Modalidad documental del servicio. Los registros históricos sin este campo son mantenimiento. */
export type DocumentMode = 'mantenimiento' | 'presupuesto';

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
  /** Ausente equivale a incluido; se conserva el contenido aunque sea false. */
  includedInDocument?: boolean;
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
  /** Ausente equivale a incluido; se conserva el contenido aunque sea false. */
  includedInDocument?: boolean;
}

export interface MaterialItem {
  id: string;
  description: string;
  quantity: string;
  unit: string;
  observation?: string;
  /** Precio opcional del material utilizado, expresado en centavos de ARS. */
  unitPriceMinor?: number;
  /** Ausente equivale a incluido; se conserva el contenido aunque sea false. */
  includedInDocument?: boolean;
}

export type ServiceDiagnosisSection =
  | 'general'
  | 'problemsDetected'
  | 'repairsPerformed'
  | 'pendingWork'
  | 'recommendations';

export interface ServiceDiagnosis {
  general: string;
  problemsDetected: string;
  repairsPerformed: string;
  pendingWork: string;
  recommendations: string;
  /** Inclusión documental opcional por bloque; los valores ausentes equivalen a true. */
  includedSections?: Partial<Record<ServiceDiagnosisSection, boolean>>;
}

export type EstimateItemKind = 'trabajo' | 'material';

export interface EstimateItem {
  id: string;
  kind: EstimateItemKind;
  description: string;
  /** Se conserva como texto para permitir edición decimal; se validará al calcular. */
  quantity: string;
  unit: string;
  /** Precio unitario en centavos de ARS. */
  unitPriceMinor: number;
  /** Texto de entrada que permite recuperar importes parciales mientras se edita. */
  unitPriceInput?: string;
  /** Ausente equivale a incluido; se conserva el concepto aunque sea false. */
  includedInDocument?: boolean;
}

export interface EstimateLabor {
  description: string;
  /** Importe total de mano de obra en centavos de ARS. */
  amountMinor: number;
  /** Texto de entrada opcional para preservar valores incompletos en el borrador. */
  amountInput?: string;
  /** Ausente equivale a incluido. */
  includedInDocument?: boolean;
}

export interface EstimateLaborItem extends EstimateLabor {
  id: string;
}

export type EstimateDiscount =
  | { kind: 'importe'; amountMinor: number }
  /** Porcentaje expresado en puntos básicos: 10000 equivale a 100 %. */
  | { kind: 'porcentaje'; percentBasisPoints: number };

/** Estado comercial del presupuesto, independiente del ciclo del documento. */
export type EstimateStatus = 'borrador' | 'enviado' | 'aprobado' | 'rechazado' | 'vencido';

export interface EstimateStatusEvent {
  status: EstimateStatus;
  at: string;
}

/** Firma de conformidad capturada en pantalla (PNG en data URL). */
export interface ClientSignature {
  dataUrl: string;
  signerName: string;
  signedAt: string;
}

/** Datos independientes del registro de materiales utilizados en mantenimiento. */
export interface WorkEstimate {
  currency: 'ARS';
  items: EstimateItem[];
  /** Formato legado de una sola línea; se conserva para leer presupuestos existentes. */
  labor?: EstimateLabor;
  /** Formato actual. Si existe, tiene prioridad sobre labor aunque esté vacío. */
  laborItems?: EstimateLaborItem[];
  discount?: EstimateDiscount;
  /** Texto de entrada del descuento; puede quedar incompleto en un borrador. */
  discountInput?: string;
  workDescription?: string;
  commercialObservations?: string;
  validityDays?: number;
  paymentTerms?: string;
  /** Porcentaje de impuesto/recargo en puntos básicos (2100 = 21 %). */
  taxPercentBasisPoints?: number;
  taxInput?: string;
  taxLabel?: string;
  /** Seña o anticipo en centavos de ARS. */
  advanceMinor?: number;
  advanceInput?: string;
}

export interface ServiceRecord {
  id: string;
  code: string;
  status: ServiceLifecycle;
  /** Ausente en servicios históricos; resolver con resolveDocumentMode(). */
  documentMode?: DocumentMode;
  clientId: string;
  propertyId?: string;
  propertyLabel?: string;
  clientName: string;
  phone: string;
  address: string;
  locality: string;
  date: string; // YYYY-MM-DD
  technician: string;
  /** Copia del perfil usado al finalizar; ausente en documentos históricos. */
  technicianSnapshot?: TechnicianProfile;
  workType: WorkType;
  checklist: ChecklistCategoryState[];
  sectors: SectorCheck[];
  diagnosis: ServiceDiagnosis;
  materials: MaterialItem[];
  /** Conceptos presupuestados independientes de materials. */
  estimate?: WorkEstimate;
  estimateStatus?: EstimateStatus;
  estimateStatusHistory?: EstimateStatusEvent[];
  /** Fecha sugerida para la próxima visita de mantenimiento (YYYY-MM-DD). */
  nextMaintenanceDate?: string;
  /** Firma de conformidad del cliente (presupuestos y actas). */
  clientSignature?: ClientSignature;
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
  /** Ausente equivale a incluido; la foto permanece almacenada aunque sea false. */
  includedInDocument?: boolean;
}

export interface AppSetting {
  key: string;
  value: string;
}

/** Perfil local configurable del técnico. Las redes adicionales se guardan como pares editables. */
export interface TechnicianSocialNetwork {
  name: string;
  value: string;
}

export interface TechnicianProfile {
  firstName: string;
  lastName: string;
  phone: string;
  whatsapp: string;
  instagram: string;
  otherSocialNetworks: TechnicianSocialNetwork[];
  email: string;
  website: string;
  specialty: string;
}

export interface ChecklistStatusCounts {
  correct: number;
  needsAdjustment: number;
  needsRepair: number;
  corrected: number;
  notReviewed: number;
  notApplicable: number;
}

export interface ChecklistSummary extends ChecklistStatusCounts {
  total: number;
  reviewed: number;
  percentReviewed: number;
}

export type AppRoute =
  | { view: 'home' }
  | { view: 'clients' }
  | { view: 'history' }
  | { view: 'technician-profile' }
  | { view: 'service-edit'; serviceId: string; initialTab?: ServiceEditorTab }
  | { view: 'service-detail'; serviceId: string };

export type ServiceEditorTab =
  | 'datos'
  | 'presupuesto'
  | 'checklist'
  | 'diagnostico'
  | 'materiales'
  | 'fotos'
  | 'cierre';
