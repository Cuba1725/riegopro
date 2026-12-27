import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { computeChecklistSummary, createEmptySector } from '../constants/checklist';
import { ChecklistStatusSummary } from './ChecklistStatusSummary';
import { IncludeInDocumentToggle } from './IncludeInDocumentToggle';
import type { SectorCheck } from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusSelector } from './StatusSelector';

interface SectorsSectionProps {
  sectors: SectorCheck[];
  isOpen: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onChange: (next: SectorCheck[]) => void;
}

export function SectorsSection({
  sectors,
  isOpen,
  disabled = false,
  onToggle,
  onChange,
}: SectorsSectionProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const addSector = () => {
    const next = [...sectors, createEmptySector(sectors.length + 1)];
    onChange(next);
  };

  const updateSector = (id: string, patch: Partial<SectorCheck>) => {
    onChange(sectors.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    onChange(sectors.filter((s) => s.id !== deleteId));
    setDeleteId(null);
  };

  return (
    <section className="bg-white border border-neutral-300 rounded-md overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={`w-full min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
          isOpen ? 'bg-[#262626] text-white' : 'bg-white text-[#262626] active:bg-neutral-100'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-7 h-7 rounded shrink-0 flex items-center justify-center font-display font-bold text-base ${
              isOpen ? 'bg-[#FF8C00] text-[#262626]' : 'bg-[#262626] text-white'
            }`}
          >
            E
          </span>
          <span className="font-display font-bold text-lg uppercase tracking-wide truncate">
            Sectores
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`px-2 py-0.5 rounded text-xs font-bold tabular-nums ${
              isOpen ? 'bg-neutral-700 text-neutral-100' : 'bg-[#F4F4F4] text-[#262626]'
            }`}
          >
            {sectors.length} {sectors.length === 1 ? 'sector' : 'sectores'}
          </span>
          {isOpen ? (
            <ChevronDown className="w-5 h-5 text-[#FF8C00]" />
          ) : (
            <ChevronRight className="w-5 h-5 text-neutral-500" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="p-3 space-y-3">
          {sectors.length > 0 && (
            <ChecklistStatusSummary
              compact
              counts={computeChecklistSummary([], sectors)}
              label="Estados técnicos de los sectores"
            />
          )}
          {sectors.length === 0 ? (
            <div className="rounded border border-dashed border-neutral-300 bg-[#F4F4F4] p-4 text-center text-sm text-neutral-600">
              No hay sectores cargados todavía. Agrega cada sector del sistema para registrar
              activación, presión, caudal y uniformidad.
            </div>
          ) : (
            sectors.map((sector, idx) => (
              <div
                key={sector.id}
                className="rounded-md border border-neutral-300 bg-[#FAFAFA] p-3 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-1 rounded bg-[#262626] text-[#FF8C00] font-display font-bold text-sm tabular-nums shrink-0">
                    #{idx + 1}
                  </span>
                  <input
                    type="text"
                    disabled={disabled}
                    value={sector.nameOrNumber}
                    onChange={(e) => updateSector(sector.id, { nameOrNumber: e.target.value })}
                    placeholder="Nombre o número del sector"
                    className="flex-1 min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm font-bold text-[#262626] focus:border-[#FF8C00] focus:outline-none"
                  />
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={`Eliminar ${sector.nameOrNumber || 'sector'}`}
                      onClick={() => setDeleteId(sector.id)}
                      className="min-h-11 min-w-11 flex items-center justify-center rounded border border-red-200 bg-red-50 text-red-700 active:bg-red-100"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {!disabled && (
                  <IncludeInDocumentToggle
                    compact
                    included={sector.includedInDocument ?? true}
                    label={`Incluir ${sector.nameOrNumber} en el informe`}
                    onChange={(includedInDocument) =>
                      updateSector(sector.id, { includedInDocument })
                    }
                  />
                )}
                {!disabled && sector.includedInDocument === false && (
                  <p className="text-[10px] font-medium text-neutral-500">
                    Excluido del informe; estados y mediciones se conservan.
                  </p>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600">
                    Activación
                  </label>
                  <StatusSelector
                    compact
                    disabled={disabled}
                    label={`Estado de activación de ${sector.nameOrNumber}`}
                    value={sector.activation}
                    onChange={(next) => updateSector(sector.id, { activation: next })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600">
                    Funcionamiento
                  </label>
                  <StatusSelector
                    compact
                    disabled={disabled}
                    label={`Estado de funcionamiento de ${sector.nameOrNumber}`}
                    value={sector.operation}
                    onChange={(next) => updateSector(sector.id, { operation: next })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                      Presión
                    </label>
                    <input
                      type="text"
                      disabled={disabled}
                      value={sector.pressure}
                      onChange={(e) => updateSector(sector.id, { pressure: e.target.value })}
                      placeholder="Ej: 2.8 bar"
                      className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm tabular-nums text-[#262626] focus:border-[#FF8C00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                      Caudal
                    </label>
                    <input
                      type="text"
                      disabled={disabled}
                      value={sector.flow}
                      onChange={(e) => updateSector(sector.id, { flow: e.target.value })}
                      placeholder="Ej: 18 l/min"
                      className="w-full min-h-11 rounded border border-neutral-300 bg-white px-3 text-sm tabular-nums text-[#262626] focus:border-[#FF8C00] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600">
                    Uniformidad
                  </label>
                  <StatusSelector
                    compact
                    disabled={disabled}
                    label={`Estado de uniformidad de ${sector.nameOrNumber}`}
                    value={sector.uniformity}
                    onChange={(next) => updateSector(sector.id, { uniformity: next })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                    Observaciones y anomalías
                  </label>
                  <textarea
                    rows={2}
                    disabled={disabled}
                    value={sector.observations}
                    onChange={(e) => updateSector(sector.id, { observations: e.target.value })}
                    placeholder="Detalles técnicos del sector..."
                    className="w-full rounded border border-neutral-300 bg-white px-3 py-2 text-sm text-[#262626] focus:border-[#FF8C00] focus:outline-none"
                  />
                </div>
              </div>
            ))
          )}

          {!disabled && (
            <button
              type="button"
              onClick={addSector}
              className="w-full min-h-12 rounded-md border-2 border-[#262626] bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 active:bg-[#E07B00]"
            >
              <Plus className="w-5 h-5" strokeWidth={2.5} />
              Agregar sector
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Eliminar sector"
        message="¿Seguro que quieres eliminar este sector y sus mediciones del servicio?"
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </section>
  );
}
