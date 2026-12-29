import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { compressImageToBlob, dataUrlToBase64, blobToDataUrl, type ProcessedImage } from './imageUtils';

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function initializeNativeChrome(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: '#F4F4F4' });
  } catch {
    // Dispositivo sin soporte de StatusBar coloring
  }
  try {
    await SplashScreen.hide();
  } catch {
    // Splash ya oculto
  }
}

/**
 * Captura una foto desde cámara o galería usando @capacitor/camera en Android.
 * En navegador web devuelve null si se usa el selector HTML <input type="file">.
 */
export async function pickPhotoNative(
  source: 'camera' | 'gallery'
): Promise<ProcessedImage | null> {
  if (!isNativePlatform()) {
    return null;
  }

  const cameraSource = source === 'camera' ? CameraSource.Camera : CameraSource.Photos;
  const photo = await Camera.getPhoto({
    quality: 82,
    width: 1440,
    resultType: CameraResultType.DataUrl,
    source: cameraSource,
    allowEditing: false,
    correctOrientation: true,
    promptLabelHeader: 'Fotografía del servicio',
    promptLabelPhoto: 'Seleccionar de galería',
    promptLabelPicture: 'Tomar foto',
    promptLabelCancel: 'Cancelar',
  });

  if (!photo.dataUrl) {
    return null;
  }

  return compressImageToBlob(photo.dataUrl);
}

export interface PdfOutputResult {
  mode: 'shared' | 'saved' | 'downloaded' | 'opened';
  message: string;
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'AbortError' || /abort|cancel/i.test(error.message);
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Mantener la URL viva lo suficiente para que navegadores móviles completen la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Guarda un PDF en el dispositivo o lo descarga en entorno web.
 */
export async function savePdfFile(blob: Blob, fileName: string): Promise<PdfOutputResult> {
  if (isNativePlatform()) {
    const dataUrl = await blobToDataUrl(blob);
    const base64 = dataUrlToBase64(dataUrl);
    try {
      await Filesystem.writeFile({
        path: `RiegoPro/${fileName}`,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });
      return {
        mode: 'saved',
        message: `PDF guardado en Documentos/RiegoPro/${fileName}`,
      };
    } catch {
      // Algunos Android restringen Documents; Cache siempre está disponible para la app.
      await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      return {
        mode: 'saved',
        message: `PDF guardado en el almacenamiento de la app (${fileName}).`,
      };
    }
  }

  triggerBrowserDownload(blob, fileName);
  return {
    mode: 'downloaded',
    message: `Descargado ${fileName}`,
  };
}

/**
 * Abre el PDF en una pestaña nueva del navegador (con respaldo de descarga).
 */
export function openPdfFile(blob: Blob, fileName: string): PdfOutputResult {
  if (isNativePlatform()) {
    return {
      mode: 'opened',
      message: 'Usa Compartir para abrir el PDF en tu visor.',
    };
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  void fileName;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);

  return {
    mode: 'opened',
    message: 'PDF abierto en una pestaña nueva.',
  };
}

/**
 * Comparte el PDF offline mediante la hoja nativa de Android (WhatsApp, correo,
 * Drive, impresión, etc.) o Web Share API si está disponible en navegador.
 */
export async function sharePdfFile(
  blob: Blob,
  fileName: string,
  title: string,
  text: string
): Promise<PdfOutputResult> {
  if (isNativePlatform()) {
    const dataUrl = await blobToDataUrl(blob);
    const base64 = dataUrlToBase64(dataUrl);
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    try {
      await Share.share({
        title,
        text,
        files: [written.uri],
        dialogTitle: title.toLowerCase().includes('presupuesto')
          ? 'Compartir presupuesto PDF'
          : 'Compartir informe técnico PDF',
      });
    } catch (error) {
      if (isAbortError(error)) {
        return { mode: 'shared', message: 'Compartir cancelado.' };
      }
      // Respaldo para versiones antiguas del plugin que esperan `url`.
      await Share.share({
        title,
        text,
        url: written.uri,
        dialogTitle: 'Compartir PDF',
      });
    }
    return {
      mode: 'shared',
      message: 'Hoja de compartir abierta.',
    };
  }

  // Web Share API con archivos PDF si el navegador lo permite
  const file = new File([blob], fileName, { type: 'application/pdf' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ title, text, files: [file] });
      return {
        mode: 'shared',
        message: 'PDF compartido.',
      };
    } catch (error) {
      if (isAbortError(error)) {
        return { mode: 'shared', message: 'Compartir cancelado.' };
      }
      // Si el navegador rechaza el menú de compartir, descargamos como respaldo.
      const fallback = await savePdfFile(blob, fileName);
      return {
        ...fallback,
        message: `${fallback.message} (no se pudo abrir el menú para compartir)`,
      };
    }
  }

  // Sin Web Share con archivos: descargar para que el usuario lo adjunte manualmente
  const fallback = await savePdfFile(blob, fileName);
  return {
    ...fallback,
    message: `${fallback.message} · Adjúntalo para compartirlo.`,
  };
}

/**
 * Imprime un PDF en navegador web usando un iframe oculto.
 * En Android nativo se usa el menú compartir -> Imprimir del sistema.
 */
export async function printPdfBlob(
  blob: Blob,
  fileName: string,
  title: string
): Promise<PdfOutputResult> {
  if (isNativePlatform()) {
    return sharePdfFile(
      blob,
      fileName,
      title,
      'Selecciona "Imprimir" o un servicio de impresión para imprimir el informe.'
    );
  }

  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  document.body.appendChild(iframe);

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60_000);
    }
  };

  return {
    mode: 'shared',
    message: 'Abriendo diálogo de impresión…',
  };
}
