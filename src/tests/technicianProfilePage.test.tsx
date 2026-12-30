import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as technicianProfileRepo from '../db/technicianProfileRepo';
import { legacyDb as db } from '../db/database';
import { TechnicianProfilePage } from '../pages/TechnicianProfilePage';
import type { TechnicianProfile } from '../types/domain';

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

async function waitFor(predicate: () => boolean) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (predicate()) return;
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  }
  throw new Error('La condición esperada no se cumplió a tiempo.');
}

function inputFor(labelText: string): HTMLInputElement {
  const label = Array.from(container?.querySelectorAll('label') ?? []).find((item) =>
    item.textContent?.includes(labelText)
  );
  const input = label?.querySelector('input');
  if (!input) throw new Error(`No se encontró el campo ${labelText}.`);
  return input;
}

function maybeInputFor(labelText: string): HTMLInputElement | null {
  const label = Array.from(container?.querySelectorAll('label') ?? []).find((item) =>
    item.textContent?.includes(labelText)
  );
  return label?.querySelector('input') ?? null;
}

function saveButton(): HTMLButtonElement {
  const button = Array.from(container?.querySelectorAll('button') ?? []).find((item) =>
    item.textContent?.includes('Guardar perfil')
  );
  if (!button) throw new Error('No se encontró el botón para guardar el perfil.');
  return button;
}

function changeInput(input: HTMLInputElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function click(button: HTMLButtonElement) {
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

function profile(overrides: Partial<TechnicianProfile> = {}): TechnicianProfile {
  return { ...technicianProfileRepo.createEmptyTechnicianProfile(), ...overrides };
}

beforeEach(async () => {
  await db.settings.clear();
});

afterEach(async () => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.restoreAllMocks();
  await db.settings.clear();
});

describe('pantalla de perfil del técnico', () => {
  it('carga un perfil existente desde el repositorio', async () => {
    await technicianProfileRepo.saveTechnicianProfile(profile({ firstName: 'Lucía', email: 'lucia@example.com' }));
    const view = render(<TechnicianProfilePage onBack={vi.fn()} />);
    await waitFor(() => maybeInputFor('Nombre')?.value === 'Lucía');
    expect(inputFor('Correo electrónico').value).toBe('lucia@example.com');
    expect(view.textContent).toContain('Presencia digital');
  });

  it('muestra un formulario vacío cuando el perfil no existe', async () => {
    render(<TechnicianProfilePage onBack={vi.fn()} />);
    await waitFor(() => !container?.textContent?.includes('Cargando perfil'));
    expect(inputFor('Nombre').value).toBe('');
    expect(inputFor('Apellido').value).toBe('');
    expect(container?.textContent).toContain('Otras redes sociales');
  });

  it('permite editar campos, agregar y eliminar redes adicionales', async () => {
    render(<TechnicianProfilePage onBack={vi.fn()} />);
    await waitFor(() => !container?.textContent?.includes('Cargando perfil'));
    changeInput(inputFor('Nombre'), 'Mateo');
    changeInput(inputFor('Especialidad o descripción profesional'), 'Riego residencial');
    click(Array.from(container?.querySelectorAll('button') ?? []).find((button) => button.textContent?.includes('Agregar'))!);

    const networkInputs = container?.querySelectorAll('input[placeholder="Usuario o enlace"]');
    expect(networkInputs).toHaveLength(1);
    changeInput(networkInputs![0] as HTMLInputElement, 'https://example.com/mateo');
    const networkName = container?.querySelector<HTMLInputElement>('input[placeholder="LinkedIn"]');
    expect(networkName).not.toBeNull();
    changeInput(networkName!, 'LinkedIn');
    click(container?.querySelector<HTMLButtonElement>('[aria-label="Eliminar red social 1"]')!);
    expect(container?.querySelectorAll('input[placeholder="Usuario o enlace"]')).toHaveLength(0);
    expect(inputFor('Nombre').value).toBe('Mateo');
  });

  it('guarda cambios y conserva los campos existentes que no se editaron', async () => {
    await technicianProfileRepo.saveTechnicianProfile(profile({
      firstName: 'Carla', lastName: 'Díaz', phone: '11 5555-0000', email: 'carla@example.com',
      otherSocialNetworks: [{ name: 'LinkedIn', value: 'carla-diaz' }],
    }));
    const view = render(<TechnicianProfilePage onBack={vi.fn()} />);
    await waitFor(() => maybeInputFor('Nombre')?.value === 'Carla');
    changeInput(inputFor('Nombre'), 'Carolina');
    click(saveButton());
    await waitFor(() => view.textContent?.includes('Perfil guardado en este dispositivo.') ?? false);

    expect(await technicianProfileRepo.getTechnicianProfile()).toEqual(profile({
      firstName: 'Carolina', lastName: 'Díaz', phone: '11 5555-0000', email: 'carla@example.com',
      otherSocialNetworks: [{ name: 'LinkedIn', value: 'carla-diaz' }],
    }));
  });

  it('muestra un error claro cuando falla la persistencia', async () => {
    vi.spyOn(technicianProfileRepo, 'saveTechnicianProfile').mockRejectedValueOnce(new Error('IndexedDB no disponible'));
    const view = render(<TechnicianProfilePage onBack={vi.fn()} />);
    await waitFor(() => !view.textContent?.includes('Cargando perfil'));
    click(saveButton());
    await waitFor(() => view.querySelector('[role="alert"]') !== null);
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('IndexedDB no disponible');
  });

  it('advierte antes de descartar cambios sin guardar', async () => {
    const onBack = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const view = render(<TechnicianProfilePage onBack={onBack} />);
    await waitFor(() => !view.textContent?.includes('Cargando perfil'));
    changeInput(inputFor('Nombre'), 'Sin guardar');
    click(view.querySelector<HTMLButtonElement>('[aria-label="Volver"]')!);
    expect(confirm).toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    click(view.querySelector<HTMLButtonElement>('[aria-label="Volver"]')!);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
