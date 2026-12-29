export interface ProcessedImage {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1440;
const JPEG_QUALITY = 0.78;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
    img.src = src;
  });
}

/**
 * Redimensiona y comprime una imagen en cliente a JPEG para almacenamiento
 * eficiente en IndexedDB y rápida inserción en informes PDF offline.
 */
export async function compressImageToBlob(
  source: Blob | string,
  maxDimension = MAX_DIMENSION,
  quality = JPEG_QUALITY
): Promise<ProcessedImage> {
  let objectUrl: string | null = null;
  try {
    const src = typeof source === 'string' ? source : (objectUrl = URL.createObjectURL(source));
    const img = await loadImage(src);

    let { naturalWidth: width, naturalHeight: height } = img;
    if (!width || !height) {
      throw new Error('Dimensiones de imagen inválidas.');
    }

    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el procesador gráfico.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('No se pudo comprimir la imagen.'));
        },
        'image/jpeg',
        quality
      );
    });

    return {
      blob,
      mimeType: 'image/jpeg',
      width,
      height,
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fallback = () => {
      if (typeof blob.arrayBuffer !== 'function') {
        reject(new Error('No se pudo leer la imagen local.'));
        return;
      }
      blob
        .arrayBuffer()
        .then((buffer) => {
          const mimeType = blob.type || 'application/octet-stream';
          resolve(`data:${mimeType};base64,${arrayBufferToBase64(buffer)}`);
        })
        .catch(() => reject(new Error('No se pudo leer la imagen local.')));
    };
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => fallback();
      reader.readAsDataURL(blob);
    } catch {
      fallback();
    }
  });
}

export function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}
