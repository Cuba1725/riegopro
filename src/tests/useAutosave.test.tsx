import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from '../hooks/useAutosave';
import type { ServiceRecord } from '../types/domain';

const { saveServiceMock } = vi.hoisted(() => ({ saveServiceMock: vi.fn() }));
vi.mock('../db/servicesRepo', () => ({ saveService: saveServiceMock }));

const record = (clientName: string): ServiceRecord => ({
  id: 'service-1', code: 'RP-1', status: 'borrador', documentMode: 'presupuesto', clientId: '', clientName, phone: '', address: '', locality: '',
  date: '2026-12-26', technician: 'Técnico', workType: 'diagnostico', checklist: [{
    key: 'A', title: 'Prueba', items: [{ id: 'A.1', label: 'Elemento', status: 'corregido', observation: '', includedInDocument: false }],
  }], sectors: [],
  diagnosis: { general: '', problemsDetected: '', repairsPerformed: '', pendingWork: '', recommendations: '' },
  materials: [],
  estimate: {
    currency: 'ARS', items: [{ id: 'q-1', kind: 'trabajo', description: 'Propuesta', quantity: '1', unit: 'servicio', unitPriceMinor: 12500 }],
    labor: { description: 'Mano de obra', amountMinor: 5000 }, paymentTerms: 'Contado',
  },
  createdAt: '2026-12-26T00:00:00.000Z', updatedAt: '2026-12-26T00:00:00.000Z',
});

let root: Root;
let container: HTMLDivElement;
let controls: ReturnType<typeof useAutosave>;

function Harness() {
  const [service, setService] = useState(record('initial'));
  controls = useAutosave(service, true);
  return <button onClick={() => setService(record('latest'))}>change</button>;
}

describe('useAutosave', () => {
  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    saveServiceMock.mockReset();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('flush informa el guardado exitoso', async () => {
    saveServiceMock.mockResolvedValue({ ...record('latest'), updatedAt: 'saved-time' });
    await act(async () => root.render(<Harness />));
    await act(async () => controls.scheduleSave(record('latest')));
    await act(async () => { await controls.flush(); });
    expect(saveServiceMock).toHaveBeenCalledTimes(1);
    expect(controls.saveStatus).toBe('saved');
    expect(controls.lastSavedAt).toBe('saved-time');
  });

  it('autoguarda modalidad, presupuesto y estados nuevos sin perder campos extendidos', async () => {
    saveServiceMock.mockImplementation(async (saved) => saved);
    await act(async () => root.render(<Harness />));
    const extended = record('latest');
    await act(async () => controls.scheduleSave(extended));
    await act(async () => { await controls.flush(); });

    expect(saveServiceMock).toHaveBeenCalledWith(expect.objectContaining({
      documentMode: 'presupuesto',
      estimate: expect.objectContaining({ items: expect.arrayContaining([
        expect.objectContaining({ description: 'Propuesta', unitPriceMinor: 12500 }),
      ]) }),
      checklist: [expect.objectContaining({ items: [expect.objectContaining({ status: 'corregido', includedInDocument: false })] })],
    }));
  });

  it('persiste textos monetarios parciales para poder reanudar la edición después de navegar o reabrir', async () => {
    saveServiceMock.mockImplementation(async (saved) => saved);
    await act(async () => root.render(<Harness />));
    const draft = record('latest');
    draft.estimate = {
      ...draft.estimate!,
      items: [{ ...draft.estimate!.items[0], unitPriceInput: '12,' }],
      laborItems: [{ id: 'labor-2', description: 'Instalación', amountMinor: 1250, amountInput: '12,5', includedInDocument: true }],
      discount: { kind: 'importe', amountMinor: 500 },
      discountInput: '5,',
    };
    await act(async () => controls.scheduleSave(draft));
    await act(async () => { await controls.flush(); });

    expect(saveServiceMock).toHaveBeenCalledWith(expect.objectContaining({
      estimate: expect.objectContaining({
        items: [expect.objectContaining({ unitPriceInput: '12,' })],
        laborItems: [expect.objectContaining({ amountInput: '12,5' })],
        discountInput: '5,',
      }),
    }));
  });

  it('propaga el error y deja los cambios disponibles para reintentar', async () => {
    saveServiceMock.mockRejectedValueOnce(new Error('sin espacio')).mockResolvedValueOnce(record('latest'));
    await act(async () => root.render(<Harness />));
    await act(async () => controls.scheduleSave(record('latest')));
    let flushError: unknown;
    await act(async () => {
      try {
        await controls.flush();
      } catch (error) {
        flushError = error;
      }
    });
    expect(flushError).toEqual(new Error('sin espacio'));
    expect(controls.saveStatus).toBe('error');
    await act(async () => { await controls.flush(); });
    expect(saveServiceMock).toHaveBeenCalledTimes(2);
    expect(controls.saveStatus).toBe('saved');
  });

  it('no deja que un fallo anterior marque error si ya hay una versión más reciente pendiente', async () => {
    let rejectOld: ((error: Error) => void) | undefined;
    saveServiceMock.mockImplementationOnce(() => new Promise((_resolve, reject) => {
      rejectOld = reject;
    })).mockResolvedValueOnce(record('new'));
    await act(async () => root.render(<Harness />));
    await act(async () => controls.scheduleSave(record('old')));
    let flushing!: Promise<void>;
    await act(async () => { flushing = controls.flush(); await Promise.resolve(); });
    await act(async () => controls.scheduleSave(record('new')));
    let flushError: unknown;
    await act(async () => {
      rejectOld?.(new Error('falló versión anterior'));
      try {
        await flushing;
      } catch (error) {
        flushError = error;
      }
    });
    expect(flushError).toEqual(new Error('falló versión anterior'));
    expect(controls.saveStatus).toBe('saving');
    await act(async () => { await controls.flush(); });
    expect(saveServiceMock.mock.calls.map(([saved]) => saved.clientName)).toEqual(['old', 'new']);
    expect(controls.saveStatus).toBe('saved');
  });

  it('guarda la versión más reciente si cambia mientras otra escritura está en curso', async () => {
    let release: (() => void) | undefined;
    saveServiceMock.mockImplementationOnce(() => new Promise((resolve) => {
      release = () => resolve(record('old'));
    })).mockResolvedValueOnce(record('new'));
    await act(async () => root.render(<Harness />));
    await act(async () => controls.scheduleSave(record('old')));
    let flushing!: Promise<void>;
    await act(async () => { flushing = controls.flush(); await Promise.resolve(); });
    await act(async () => controls.scheduleSave(record('new')));
    await act(async () => { release?.(); await flushing; });
    expect(saveServiceMock.mock.calls.map(([saved]) => saved.clientName)).toEqual(['old', 'new']);
  });
});
