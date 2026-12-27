import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHECK_STATUS_LIST, createEmptySector, createInitialChecklist } from '../constants/checklist';
import { ChecklistSection } from '../components/ChecklistSection';
import { SectorsSection } from '../components/SectorsSection';
import { StatusBadge, StatusSelector } from '../components/StatusSelector';
import type { CheckStatus } from '../types/domain';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function render(node: ReactNode) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container;
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

describe('selector de estados del checklist', () => {
  it('muestra las seis opciones, el valor actual y su identificación visual', () => {
    const onChange = vi.fn<(next: CheckStatus) => void>();
    const view = render(
      <StatusSelector value="corregido" label="Estado del programador" onChange={onChange} />
    );
    const select = view.querySelector('select');

    expect(select).not.toBeNull();
    expect(select?.getAttribute('aria-label')).toBe('Estado del programador');
    expect(select?.options).toHaveLength(6);
    expect(select?.selectedOptions[0].textContent).toBe('Corregido');
    expect(select?.className).toContain('bg-[#262626]');
    expect(select?.className).toContain('text-[#FF8C00]');
    expect(CHECK_STATUS_LIST.map((item) => item.value)).toEqual([
      'correcto',
      'requiere_ajuste',
      'requiere_reparacion',
      'corregido',
      'no_revisado',
      'no_aplica',
    ]);
  });

  it('muestra cada estado histórico y el nuevo estado en los badges', () => {
    const view = render(<StatusBadge status="correcto" />);
    CHECK_STATUS_LIST.forEach((status) => {
      act(() => root?.render(<StatusBadge status={status.value} />));
      expect(view.textContent).toBe(status.label);
    });
  });

  it('al seleccionar un estado que requiere contexto abre observaciones y las conserva', () => {
    const checklist = createInitialChecklist();
    const existingObservation = checklist[0].items[0];
    existingObservation.observation = 'Se detectó una pérdida menor.';
    const item = checklist[0].items[1];
    const onUpdateItemStatus = vi.fn();
    const view = render(
      <ChecklistSection
        checklist={checklist}
        sectors={[]}
        onUpdateItemStatus={onUpdateItemStatus}
        onUpdateItemObservation={vi.fn()}
        onUpdateItemInclusion={vi.fn()}
        onChangeSectors={vi.fn()}
      />
    );
    const select = view.querySelector(`select[aria-label="Estado técnico de ${item.label}"]`);
    expect(select).not.toBeNull();
    expect(view.querySelectorAll('textarea')).toHaveLength(1);
    expect(view.querySelector('textarea')?.value).toBe(existingObservation.observation);

    act(() => {
      const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
      nativeSetter?.call(select, 'corregido');
      select?.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(onUpdateItemStatus).toHaveBeenCalledWith('A', item.id, 'corregido');
    expect(view.querySelectorAll('textarea')).toHaveLength(2);
    expect(view.querySelectorAll('textarea')[0].value).toBe('Se detectó una pérdida menor.');
  });

  it('mantiene activación, funcionamiento y uniformidad como selectores independientes del sector', () => {
    const sector = createEmptySector(1);
    const view = render(
      <SectorsSection
        sectors={[sector]}
        isOpen
        disabled
        onToggle={vi.fn()}
        onChange={vi.fn()}
      />
    );

    for (const field of ['activación', 'funcionamiento', 'uniformidad']) {
      const select = view.querySelector<HTMLSelectElement>(
        `select[aria-label="Estado de ${field} de Sector 1"]`
      );
      expect(select?.value).toBe('no_revisado');
      expect(select?.options).toHaveLength(6);
    }
  });
});
