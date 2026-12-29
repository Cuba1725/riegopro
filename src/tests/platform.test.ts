import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  isNative: vi.fn(() => false),
  writeFile: vi.fn(),
  share: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: mocks.isNative },
}));
vi.mock('@capacitor/camera', () => ({
  Camera: { getPhoto: vi.fn() },
  CameraResultType: { DataUrl: 'dataUrl' },
  CameraSource: { Camera: 'camera', Photos: 'photos' },
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS', Cache: 'CACHE' },
  Filesystem: { writeFile: mocks.writeFile },
}));
vi.mock('@capacitor/share', () => ({
  Share: { share: mocks.share },
}));
vi.mock('@capacitor/status-bar', () => ({
  StatusBar: { setStyle: vi.fn(), setBackgroundColor: vi.fn() },
  Style: { Dark: 'DARK' },
}));
vi.mock('@capacitor/splash-screen', () => ({
  SplashScreen: { hide: vi.fn() },
}));

import { openPdfFile, savePdfFile, sharePdfFile } from '../services/platform';

const pdfBlob = new Blob(['%PDF-1.4\nprueba'], { type: 'application/pdf' });

describe('servicios de PDF en plataforma', () => {
  let clickSpy: ReturnType<typeof vi.spyOn>;
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let clickedAnchors: HTMLAnchorElement[];

  beforeEach(() => {
    mocks.isNative.mockReturnValue(false);
    mocks.writeFile.mockReset();
    mocks.share.mockReset();
    clickedAnchors = [];
    createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pdf-test');
    revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedAnchors.push(this);
      });
  });

  afterEach(() => {
    clickSpy.mockRestore();
    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'canShare');
  });

  it('descarga el PDF en navegador con el nombre correcto', async () => {
    const result = await savePdfFile(pdfBlob, 'Presupuesto_RP-2026-0001.pdf');
    expect(result.mode).toBe('downloaded');
    expect(result.message).toContain('Presupuesto_RP-2026-0001.pdf');
    expect(clickedAnchors).toHaveLength(1);
    expect(clickedAnchors[0].download).toBe('Presupuesto_RP-2026-0001.pdf');
    expect(clickedAnchors[0].href).toBe('blob:pdf-test');
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();
  });

  it('abre el PDF en una pestaña nueva en navegador', () => {
    const result = openPdfFile(pdfBlob, 'Presupuesto.pdf');
    expect(result.mode).toBe('opened');
    expect(clickedAnchors[0].target).toBe('_blank');
    expect(clickedAnchors[0].rel).toContain('noopener');
  });

  it('en navegador sin Web Share con archivos descarga el PDF como respaldo', async () => {
    const result = await sharePdfFile(pdfBlob, 'Presupuesto.pdf', 'Presupuesto', 'Texto');
    expect(result.mode).toBe('downloaded');
    expect(clickedAnchors).toHaveLength(1);
    expect(result.message).toContain('Adjúntalo');
  });

  it('usa Web Share de archivos cuando el navegador lo soporta', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, 'share', { configurable: true, value: shareMock });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShareMock });

    const result = await sharePdfFile(pdfBlob, 'Presupuesto.pdf', 'Presupuesto', 'Texto');
    expect(result.mode).toBe('shared');
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Presupuesto',
        text: 'Texto',
        files: [expect.any(File)],
      })
    );
    expect(clickedAnchors).toHaveLength(0);
  });

  it('descarga el PDF si Web Share falla y no es cancelación', async () => {
    const shareMock = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    Object.defineProperty(navigator, 'share', { configurable: true, value: shareMock });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: vi.fn().mockReturnValue(true),
    });

    const result = await sharePdfFile(pdfBlob, 'Presupuesto.pdf', 'Presupuesto', 'Texto');
    expect(result.mode).toBe('downloaded');
    expect(clickedAnchors).toHaveLength(1);
  });

  it('en Android guarda en Documents y comparte usando files con URI de caché', async () => {
    mocks.isNative.mockReturnValue(true);
    mocks.writeFile.mockResolvedValue({ uri: 'file:///cache/Presupuesto.pdf' });
    mocks.share.mockResolvedValue(undefined);

    const saved = await savePdfFile(pdfBlob, 'Presupuesto.pdf');
    expect(saved.mode).toBe('saved');
    expect(mocks.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'RiegoPro/Presupuesto.pdf', directory: 'DOCUMENTS' })
    );

    mocks.writeFile.mockClear();
    const shared = await sharePdfFile(pdfBlob, 'Presupuesto.pdf', 'Presupuesto', 'Texto');
    expect(shared.mode).toBe('shared');
    expect(mocks.writeFile).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'Presupuesto.pdf', directory: 'CACHE' })
    );
    expect(mocks.share).toHaveBeenCalledWith(
      expect.objectContaining({
        files: ['file:///cache/Presupuesto.pdf'],
        dialogTitle: 'Compartir presupuesto PDF',
      })
    );
    expect(mocks.share.mock.calls[0][0]).not.toHaveProperty('url');
  });

  it('en Android usa caché como respaldo si Documents no está disponible', async () => {
    mocks.isNative.mockReturnValue(true);
    mocks.writeFile
      .mockRejectedValueOnce(new Error('Permission denied'))
      .mockResolvedValueOnce({ uri: 'file:///cache/Presupuesto.pdf' });

    const saved = await savePdfFile(pdfBlob, 'Presupuesto.pdf');
    expect(saved.mode).toBe('saved');
    expect(saved.message).toContain('almacenamiento de la app');
    expect(mocks.writeFile).toHaveBeenCalledTimes(2);
    expect(mocks.writeFile.mock.calls[1][0]).toEqual(
      expect.objectContaining({ directory: 'CACHE', path: 'Presupuesto.pdf' })
    );
  });
});
