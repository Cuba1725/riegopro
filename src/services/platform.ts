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
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#262626' });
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
  mode: 'shared' | 'saved' | 'downloaded';
  message: string;
}

/**
 * Guarda un PDF en el dispositivo o lo descarga en entorno web.
 */
export async function savePdfFile(blob: Blob, fileName: string): Promise<PdfOutputResult> {
  if (isNativePlatform()) {
    const dataUrl = await blobToDataUrl(blob);
    const base64 = dataUrlToBase64(dataUrl);
    await Filesystem.writeFile({
      path: `RiegoPro/${fileName}`,
      data: base64,
      directory: Directory.Documents,
      recursive: true,
    });
    return {
      mode: 'saved',
      message: `Informe guardado en Documentos/RiegoPro/${fileName}`,
    };
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return {
    mode: 'downloaded',
    message: `Descargado ${fileName}`,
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
    await Share.share({
      title,
      text,
      url: written.uri,
      dialogTitle: 'Compartir informe técnico PDF',
    });
    return {
      mode: 'shared',
      message: 'Hoja de compartir abierta.',
    };
  }

  // Fallback web real si el navegador soporta compartir archivos PDF
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      return {
        mode: 'shared',
        message: 'Informe compartido.',
      };
    }
  }

  // Si no hay soporte de Web Share con archivos, descargar para que el usuario lo adjunte
  return savePdfFile(blob, fileName);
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
