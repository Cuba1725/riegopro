import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from '../hooks/useAutosave';
import type { ServiceRecord } from '../types/domain';

const { saveServiceMock } = vi.hoisted(() => ({ saveServiceMock: vi.fn() }));
vi.mock('../db/servicesRepo', () => ({ saveService: saveServiceMock }));

const record = (clientName: string): ServiceRecord => ({
  id: 'service-1', code: 'RP-1', status: 'borrador', clientId: '', clientName, phone: '', address: '', locality: '',
  date: '2026-12-26', technician: 'Técnico', workType: 'diagnostico', checklist: [], sectors: [],
  diagnosis: { general: '', problemsDetected: '', repairsPerformed: '', pendingWork: '', recommendations: '' },
  materials: [], createdAt: '2026-12-26T00:00:00.000Z', updatedAt: '2026-12-26T00:00:00.000Z',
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
