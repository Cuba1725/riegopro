import { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, MessageSquarePlus } from 'lucide-react';
import { computeCategoryStats } from '../constants/checklist';
import { ChecklistStatusSummary } from './ChecklistStatusSummary';
import { IncludeInDocumentToggle } from './IncludeInDocumentToggle';
import type { CheckStatus, ChecklistCategoryKey, ChecklistCategoryState, SectorCheck } from '../types/domain';
import { StatusSelector } from './StatusSelector';
import { SectorsSection } from './SectorsSection';

interface ChecklistSectionProps {
  checklist: ChecklistCategoryState[];
  sectors: SectorCheck[];
  disabled?: boolean;
  onUpdateItemStatus: (categoryKey: ChecklistCategoryKey, itemId: string, status: CheckStatus) => void;
  onUpdateItemObservation: (
    categoryKey: ChecklistCategoryKey,
    itemId: string,
    observation: string
  ) => void;
  onUpdateItemInclusion: (categoryKey: ChecklistCategoryKey, itemId: string, included: boolean) => void;
  onChangeSectors: (next: SectorCheck[]) => void;
}

export function ChecklistSection({
  checklist,
  sectors,
  disabled = false,
  onUpdateItemStatus,
  onUpdateItemObservation,
  onUpdateItemInclusion,
  onChangeSectors,
}: ChecklistSectionProps) {
  const [openKey, setOpenKey] = useState<string>('A');
  const [expandedObs, setExpandedObs] = useState<Record<string, boolean>>({});

  const toggleCategory = (key: string) => {
    setOpenKey((prev) => (prev === key ? '' : key));
  };

  const renderCategory = (category: ChecklistCategoryState) => {
    const isOpen = openKey === category.key;
    const stats = computeCategoryStats(category);
    const complete = stats.reviewed === stats.total;

    return (
      <section
        key={category.key}
        className="bg-white border border-neutral-200/80 rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleCategory(category.key)}
          aria-expanded={isOpen}
          className={`w-full min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
            isOpen ? 'bg-[#262626] text-white' : 'bg-white text-[#262626] active:bg-neutral-100'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-7 h-7 rounded shrink-0 flex items-center justify-center font-display font-semibold text-base ${
                isOpen ? 'bg-[#FF8C00] text-[#262626]' : 'bg-[#262626] text-white'
              }`}
            >
              {category.key}
            </span>
            <span className="font-display font-semibold text-lg truncate">
              {category.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stats.warnings > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-700 text-white text-[11px] font-semibold tabular-nums">
                <AlertCircle className="w-3.5 h-3.5" />
                {stats.warnings}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded text-xs font-semibold tabular-nums ${
                complete
                  ? 'bg-emerald-700 text-white'
                  : isOpen
                  ? 'bg-neutral-700 text-neutral-100'
                  : 'bg-[#F4F4F4] text-[#262626]'
              }`}
            >
              {stats.reviewed}/{stats.total}
            </span>
            {isOpen ? (
              <ChevronDown className="w-5 h-5 text-[#FF8C00]" />
            ) : (
              <ChevronRight className="w-5 h-5 text-neutral-500" />
            )}
          </div>
        </button>

        {isOpen && (
          <div className="divide-y divide-neutral-200 p-3 space-y-3">
            <ChecklistStatusSummary
              compact
              counts={stats}
              label={`Estados técnicos de ${category.title}`}
            />
            {category.items.map((item) => {
              const showObs = Boolean(expandedObs[item.id] || item.observation.trim());
              return (
                <div key={item.id} className="pt-3 first:pt-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-medium text-[#262626] leading-snug">
                      <span className="text-xs font-semibold text-neutral-500 mr-1.5 tabular-nums">
                        {item.id}
                      </span>
                      {item.label}
                    </p>
                    {!disabled && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedObs((prev) => ({ ...prev, [item.id]: !showObs }))
                        }
                        aria-label={`Agregar observación para ${item.label}`}
                        className={`shrink-0 p-1.5 rounded border text-xs ${
                          showObs
                            ? 'bg-[#FFF1DF] border-[#FF8C00] text-[#262626]'
                            : 'bg-[#F4F4F4] border-neutral-200 text-neutral-600'
                        }`}
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <StatusSelector
                    value={item.status}
                    label={`Estado técnico de ${item.label}`}
                    disabled={disabled}
                    onChange={(next) => {
                      if (
                        next === 'requiere_ajuste' ||
                        next === 'requiere_reparacion' ||
                        next === 'corregido'
                      ) {
                        setExpandedObs((prev) => ({ ...prev, [item.id]: true }));
                      }
                      onUpdateItemStatus(category.key, item.id, next);
                    }}
                  />

                  {!disabled && (
                    <IncludeInDocumentToggle
                      compact
                      included={item.includedInDocument ?? true}
                      label={`Incluir ${item.label} en el informe`}
                      onChange={(included) =>
                        onUpdateItemInclusion(category.key, item.id, included)
                      }
                    />
                  )}
                  {!disabled && item.includedInDocument === false && (
                    <p className="text-[10px] font-medium text-neutral-500">
                      Excluido del informe; los datos técnicos se conservan.
                    </p>
                  )}

                  {showObs && (
                    <textarea
                      rows={2}
                      disabled={disabled}
                      value={item.observation}
                      onChange={(e) =>
                        onUpdateItemObservation(category.key, item.id, e.target.value)
                      }
                      placeholder="Observación opcional..."
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-[#262626] placeholder:text-neutral-400 focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const beforeE = checklist.filter((c) => ['A', 'B', 'C', 'D'].includes(c.key));
  const afterE = checklist.filter((c) => ['F', 'G', 'H'].includes(c.key));

  return (
    <div className="space-y-3">
      {beforeE.map(renderCategory)}

      {/* Categoría E: Sectores dinámicos */}
      <SectorsSection
        sectors={sectors}
        isOpen={openKey === 'E'}
        disabled={disabled}
        onToggle={() => toggleCategory('E')}
        onChange={onChangeSectors}
      />

      {afterE.map(renderCategory)}
    </div>
  );
}
