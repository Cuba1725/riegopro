import { useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { MATERIAL_UNITS, createEmptyMaterialItem } from '../constants/checklist';
import type { MaterialItem } from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';
import { IncludeInDocumentToggle } from './IncludeInDocumentToggle';

interface MaterialsSectionProps {
  materials: MaterialItem[];
  disabled?: boolean;
  onChange: (next: MaterialItem[]) => void;
}

export function MaterialsSection({
  materials,
  disabled = false,
  onChange,
}: MaterialsSectionProps) {
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const addMaterial = () => {
    const next: MaterialItem = createEmptyMaterialItem();
    onChange([...materials, next]);
  };

  const updateMaterial = (id: string, patch: Partial<MaterialItem>) => {
    onChange(materials.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    onChange(materials.filter((m) => m.id !== deleteId));
    setDeleteId(null);
  };

  return (
    <div className="space-y-3">
      {materials.length === 0 ? (
        <div className="bg-white border border-dashed border-neutral-300 rounded-md p-6 text-center space-y-2">
          <Package className="w-8 h-8 text-neutral-400 mx-auto" />
          <p className="text-sm text-neutral-600">
            No se registraron materiales todavía en este servicio.
          </p>
        </div>
      ) : (
        materials.map((item, idx) => (
          <div
            key={item.id}
            className="bg-white border border-neutral-300 rounded-md p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-neutral-500 tabular-nums">
                Material #{idx + 1}
              </span>
              {!disabled && (
                <button
                  type="button"
                  aria-label="Eliminar material"
                  onClick={() => setDeleteId(item.id)}
                  className="p-2 rounded border border-red-200 bg-red-50 text-red-700 active:bg-red-100"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {!disabled && (
              <IncludeInDocumentToggle
                compact
                included={item.includedInDocument ?? true}
                label={`Incluir material ${idx + 1} en el informe`}
                onChange={(includedInDocument) => updateMaterial(item.id, { includedInDocument })}
              />
            )}
            {!disabled && item.includedInDocument === false && (
              <p className="text-[10px] font-medium text-neutral-500">
                Excluido del informe; descripción, cantidad y unidad se conservan.
              </p>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                Descripción *
              </label>
              <input
                type="text"
                disabled={disabled}
                value={item.description}
                onChange={(e) => updateMaterial(item.id, { description: e.target.value })}
                placeholder="Ej: Tobera Rain Bird 15-VAN, codo 25 mm..."
                className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                  Cantidad
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={disabled}
                  value={item.quantity}
                  onChange={(e) => updateMaterial(item.id, { quantity: e.target.value })}
                  placeholder="1"
                  className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm tabular-nums text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                  Unidad
                </label>
                <select
                  disabled={disabled}
                  value={item.unit}
                  onChange={(e) => updateMaterial(item.id, { unit: e.target.value })}
                  className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                >
                  {MATERIAL_UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-neutral-600 mb-1">
                Observación opcional
              </label>
              <input
                type="text"
                disabled={disabled}
                value={item.observation ?? ''}
                onChange={(e) => updateMaterial(item.id, { observation: e.target.value })}
                placeholder="Marca, medida o nota..."
                className="w-full min-h-11 rounded border border-neutral-300 bg-[#F9F9F9] px-3 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        ))
      )}

      {!disabled && (
        <button
          type="button"
          onClick={addMaterial}
          className="w-full min-h-12 rounded-md border-2 border-[#262626] bg-[#FF8C00] text-[#262626] font-bold text-sm uppercase tracking-wide flex items-center justify-center gap-2 active:bg-[#E07B00]"
        >
          <Plus className="w-5 h-5" strokeWidth={2.5} />
          Agregar material
        </button>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Eliminar material"
        message="¿Seguro que quieres quitar este material de la lista?"
        confirmLabel="Eliminar"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
