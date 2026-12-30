import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createClient, createProperty } from '../db/clientsRepo';
import { legacyDb as db } from '../db/database';
import type { Client, Property } from '../types/domain';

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

function click(button: HTMLButtonElement) {
  act(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
}

beforeEach(async () => {
  await db.services.clear();
  await db.clients.clear();
  await db.properties.clear();
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(async () => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.unstubAllGlobals();
  await db.services.clear();
  await db.clients.clear();
  await db.properties.clear();
});

async function chooseMode(mode: 'mantenimiento' | 'presupuesto') {
  const button = Array.from(container?.querySelectorAll<HTMLButtonElement>('[role="dialog"] button') ?? [])
    .find((item) => item.textContent?.toLowerCase().includes(mode));
  if (!button) throw new Error(`No se encontró modalidad ${mode}.`);
  click(button);
  await waitFor(() => container?.querySelector('[role="dialog"]') === null);
}

describe('creación de documentos por modalidad', () => {
  it('mantiene la creación de mantenimiento disponible desde Inicio', async () => {
    const view = render(<App />);
    await waitFor(() => view.textContent?.includes('Nuevo documento') ?? false);
    click(Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('Nuevo documento'))!);
    await chooseMode('mantenimiento');
    await waitFor(() => view.textContent?.includes('Checklist:') ?? false);
    const services = await db.services.toArray();
    expect(services).toHaveLength(1);
    expect(services[0].documentMode).toBe('mantenimiento');
    expect(services[0].status).toBe('borrador');
  });

  it('crea un presupuesto desde Inicio', async () => {
    const view = render(<App />);
    await waitFor(() => view.textContent?.includes('Nuevo documento') ?? false);
    click(Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes('Nuevo documento'))!);
    await chooseMode('presupuesto');
    await waitFor(() => view.textContent?.includes('Presupuesto de trabajo') ?? false);
    const services = await db.services.toArray();
    expect(services).toHaveLength(1);
    expect(services[0].documentMode).toBe('presupuesto');
    expect(services[0].status).toBe('borrador');
  });

  it('conserva cliente y propiedad al iniciar el presupuesto desde un cliente', async () => {
    const client: Client = await createClient({ name: 'Club Las Palmas', phone: '11 5555-1111' });
    const property: Property = await createProperty({
      clientId: client.id,
      label: 'Cancha principal',
      address: 'Ruta 9 km 40',
      locality: 'Tigre',
    });
    const view = render(<App />);
    await waitFor(() => view.textContent?.includes('Nuevo documento') ?? false);
    click(Array.from(view.querySelectorAll<HTMLButtonElement>('nav button')).find((button) => button.textContent?.includes('Clientes'))!);
    await waitFor(() => view.textContent?.includes(client.name) ?? false);
    click(Array.from(view.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.includes(client.name))!);
    await waitFor(() => view.querySelector('[aria-label="Nuevo servicio en esta propiedad"]') !== null);
    click(view.querySelector<HTMLButtonElement>('[aria-label="Nuevo servicio en esta propiedad"]')!);
    await chooseMode('presupuesto');
    await waitFor(() => view.textContent?.includes('Presupuesto de trabajo') ?? false);

    const services = await db.services.toArray();
    expect(services).toHaveLength(1);
    expect(services[0]).toMatchObject({
      documentMode: 'presupuesto',
      clientId: client.id,
      clientName: client.name,
      propertyId: property.id,
      propertyLabel: property.label,
      address: property.address,
      locality: property.locality,
    });
  });
});
