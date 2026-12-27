import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TECHNICIAN,
  computeCategoryStats,
  computeChecklistSummary,
  createEmptySector,
  createInitialChecklist,
} from '../constants/checklist';

describe('Checklist técnico RiegoPro', () => {
  it('incluye las categorías fijas A, B, C, D, F, G y H con 40 ítems totales', () => {
    const checklist = createInitialChecklist();
    expect(checklist.map((c) => c.key)).toEqual(['A', 'B', 'C', 'D', 'F', 'G', 'H']);
    const totalItems = checklist.reduce((sum, cat) => sum + cat.items.length, 0);
    expect(totalItems).toBe(40);
  });

  it('nunca marca ningún ítem como correcto al inicializar', () => {
    const checklist = createInitialChecklist();
    for (const category of checklist) {
      for (const item of category.items) {
        expect(item.status).toBe('no_revisado');
        expect(item.observation).toBe('');
      }
    }
  });

  it('inicializa sectores dinámicos en no_revisado', () => {
    const sector = createEmptySector(1);
    expect(sector.nameOrNumber).toBe('Sector 1');
    expect(sector.activation).toBe('no_revisado');
    expect(sector.operation).toBe('no_revisado');
    expect(sector.uniformity).toBe('no_revisado');
  });

  it('calcula correctamente el resumen incluyendo sectores', () => {
    const checklist = createInitialChecklist();
    checklist[0].items[0].status = 'correcto';
    checklist[0].items[1].status = 'requiere_ajuste';
    checklist[0].items[2].status = 'requiere_reparacion';
    checklist[0].items[3].status = 'no_aplica';

    const sector = createEmptySector(1);
    sector.activation = 'correcto';

    const summary = computeChecklistSummary(checklist, [sector]);
    expect(summary.total).toBe(43); // 40 fijos + 3 estados del sector
    expect(summary.correct).toBe(2);
    expect(summary.corrected).toBe(0);
    expect(summary.needsAdjustment).toBe(1);
    expect(summary.needsRepair).toBe(1);
    expect(summary.notApplicable).toBe(1);
    expect(summary.notReviewed).toBe(38);
    expect(summary.reviewed).toBe(5);
  });

  it('cuenta Corregido como revisado y lo mantiene separado de Correcto', () => {
    const checklist = createInitialChecklist();
    checklist[0].items[0].status = 'correcto';
    checklist[0].items[1].status = 'corregido';

    const summary = computeChecklistSummary(checklist, []);
    expect(summary.correct).toBe(1);
    expect(summary.corrected).toBe(1);
    expect(summary.reviewed).toBe(2);
    expect(summary.notReviewed).toBe(summary.total - 2);
    expect(summary.percentReviewed).toBe(5);
  });

  it('incluye Corregido en el resumen de categoría sin contarlo como advertencia pendiente', () => {
    const checklist = createInitialChecklist();
    checklist[0].items[0].status = 'requiere_reparacion';
    checklist[0].items[1].status = 'corregido';

    const stats = computeCategoryStats(checklist[0]);
    expect(stats.reviewed).toBe(2);
    expect(stats.needsRepair).toBe(1);
    expect(stats.corrected).toBe(1);
    expect(stats.warnings).toBe(1);
  });

  it('incluye los estados de sectores en sus contadores técnicos sin alterar los campos del sector', () => {
    const sector = createEmptySector(1);
    sector.activation = 'corregido';
    sector.operation = 'requiere_ajuste';
    sector.uniformity = 'no_aplica';

    const summary = computeChecklistSummary([], [sector]);
    expect(summary.corrected).toBe(1);
    expect(summary.needsAdjustment).toBe(1);
    expect(summary.notApplicable).toBe(1);
    expect(summary.reviewed).toBe(3);
    expect(sector.pressure).toBe('');
    expect(sector.flow).toBe('');
  });

  it('define Daniel Medina como técnico por defecto', () => {
    expect(DEFAULT_TECHNICIAN).toBe('Daniel Medina');
  });
});
