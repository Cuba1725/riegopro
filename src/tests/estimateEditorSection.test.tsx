import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EstimateEditorSection } from '../components/EstimateEditorSection';
import { calculateEstimate } from '../services/estimateCalculations';
import { resolveEstimateLaborItems } from '../services/estimateCompatibility';
import type { WorkEstimate } from '../types/domain';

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

function inputFor(view: HTMLElement, labelText: string): HTMLInputElement {
  const label = Array.from(view.querySelectorAll('label')).find((item) => item.textContent?.includes(labelText));
  const input = label?.querySelector('input');
  if (!input) throw new Error(`No se encontró el campo ${labelText}.`);
  return input;
}

function setInput(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  act(() => {
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function click(button: HTMLButtonElement) {
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

const baseEstimate: WorkEstimate = { currency: 'ARS', items: [], laborItems: [] };

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

describe('editor de presupuesto', () => {
  it('agrega conceptos con ids estables y conserva su información al pasar OFF/ON', () => {
    const onChange = vi.fn();
    const view = render(<EstimateEditorSection estimate={baseEstimate} calculation={calculateEstimate(baseEstimate)} validationErrors={[]} onChange={onChange} />);
    click(Array.from(view.querySelectorAll('button')).find((button) => button.textContent?.includes('Material'))!);
    const added = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(added.items).toHaveLength(1);
    expect(added.items[0].id).toBeTruthy();
    expect(added.items[0].kind).toBe('material');

    const toggles = view.querySelectorAll('[role="switch"]');
    expect(toggles).toHaveLength(0); // el render conserva props; actualizamos el componente abajo
    const rerenderEstimate = { ...added, items: [{ ...added.items[0], description: 'Tubería', includedInDocument: false }] };
    act(() => root?.render(<EstimateEditorSection estimate={rerenderEstimate} calculation={calculateEstimate(rerenderEstimate)} validationErrors={[]} onChange={onChange} />));
    const toggle = view.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(toggle?.getAttribute('aria-checked')).toBe('false');
    click(toggle!);
    const reenabled = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(reenabled.items[0]).toMatchObject({ id: added.items[0].id, description: 'Tubería', includedInDocument: true });
  });

  it('mantiene texto parcial de precio en el modelo hasta que se completa y no pierde el anterior', () => {
    const onChange = vi.fn();
    const estimate: WorkEstimate = {
      currency: 'ARS',
      items: [{ id: 'item', kind: 'material', description: 'Válvula', quantity: '1', unit: 'u', unitPriceMinor: 1200 }],
    };
    const view = render(<EstimateEditorSection estimate={estimate} calculation={calculateEstimate(estimate)} validationErrors={[]} onChange={onChange} />);
    click(view.querySelector<HTMLButtonElement>('article button[aria-expanded="false"]')!);
    setInput(inputFor(view, 'Precio unitario (ARS)'), '12,');
    const partial = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(partial.items[0].unitPriceInput).toBe('12,');
    expect(partial.items[0].unitPriceMinor).toBe(1200);
    expect(calculateEstimate(partial).isValid).toBe(false);

    setInput(inputFor(view, 'Precio unitario (ARS)'), '12,50');
    const complete = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(complete.items[0].unitPriceInput).toBe('12,50');
    expect(complete.items[0].unitPriceMinor).toBe(1250);
    expect(calculateEstimate(complete).isValid).toBe(true);
  });

  it('agrega y edita varias líneas de mano de obra de forma independiente', () => {
    const onChange = vi.fn();
    const legacy: WorkEstimate = { currency: 'ARS', items: [], labor: { description: 'Visita', amountMinor: 5000 } };
    const view = render(<EstimateEditorSection estimate={legacy} calculation={calculateEstimate(legacy)} validationErrors={[]} onChange={onChange} />);
    expect(resolveEstimateLaborItems(legacy)).toHaveLength(1);
    click(Array.from(view.querySelectorAll('button')).find((button) => button.textContent?.includes('Agregar'))!);
    const added = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(added.laborItems).toHaveLength(2);
    expect(added.labor).toEqual(legacy.labor);
    expect(added.laborItems?.[0].id).toBe('legacy-labor');
    expect(added.laborItems?.[1].id).not.toBe(added.laborItems?.[0].id);
    act(() => root?.render(<EstimateEditorSection estimate={added} calculation={calculateEstimate(added)} validationErrors={[]} onChange={onChange} />));

    click(Array.from(view.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')).find((button) => button.textContent?.includes('Visita'))!);
    setInput(inputFor(view, 'Importe (ARS)'), '80,25');
    const edited = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(edited.laborItems?.[0].amountMinor).toBe(8025);
    expect(edited.laborItems?.[1].amountMinor).toBe(0);
  });

  it('guarda condiciones opcionales y el descuento mediante cambios tipados', () => {
    const onChange = vi.fn();
    const view = render(<EstimateEditorSection estimate={baseEstimate} calculation={calculateEstimate(baseEstimate)} validationErrors={[]} onChange={onChange} />);
    click(Array.from(view.querySelectorAll('button')).find((button) => button.textContent?.includes('Condiciones y notas'))!);
    const description = Array.from(view.querySelectorAll('textarea')).find((textarea) => textarea.placeholder?.includes('Alcance'))!;
    setInput(description, 'Instalación por sectores');
    const changed = onChange.mock.calls.at(-1)?.[0] as WorkEstimate;
    expect(changed.workDescription).toBe('Instalación por sectores');
  });
});
