import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import { PHOTO_STAGE_LABELS, PHOTO_STAGES } from '../constants/checklist';
import { IncludeInDocumentToggle } from './IncludeInDocumentToggle';
import { deleteServicePhoto, saveServicePhoto, updatePhotoMeta } from '../db/photosRepo';
import { compressImageToBlob } from '../services/imageUtils';
import { isNativePlatform, pickPhotoNative } from '../services/platform';
import type { PhotoStage, ServicePhoto } from '../types/domain';
import { ConfirmDialog } from './ConfirmDialog';

interface PhotosSectionProps {
  serviceId: string;
  photos: ServicePhoto[];
  disabled?: boolean;
  onPhotosChanged: () => void;
}

export function PhotosSection({
  serviceId,
  photos,
  disabled = false,
  onPhotosChanged,
}: PhotosSectionProps) {
  const [selectedStage, setSelectedStage] = useState<PhotoStage>('antes');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [objectUrls, setObjectUrls] = useState<Record<string, string>>({});

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const p of photos) {
      next[p.id] = URL.createObjectURL(p.blob);
    }
    setObjectUrls(next);
    return () => {
      Object.values(next).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [photos]);

  const handleCapture = async (source: 'camera' | 'gallery') => {
    setError(null);
    if (isNativePlatform()) {
      try {
        setBusy(true);
        const processed = await pickPhotoNative(source);
        if (processed) {
          await saveServicePhoto({
            serviceId,
            stage: selectedStage,
            ...processed,
          });
          onPhotosChanged();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : '';
        if (!message.toLowerCase().includes('cancel')) {
          setError('No se pudo obtener la fotografía. Verifica los permisos de cámara.');
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (source === 'camera') {
      cameraInputRef.current?.click();
    } else {
      galleryInputRef.current?.click();
    }
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const processed = await compressImageToBlob(file);
        await saveServicePhoto({
          serviceId,
          stage: selectedStage,
          ...processed,
        });
      }
      onPhotosChanged();
    } catch {
      setError('No se pudo procesar una de las imágenes seleccionadas.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  const handleStageChange = async (photoId: string, nextStage: PhotoStage) => {
    await updatePhotoMeta(photoId, { stage: nextStage });
    onPhotosChanged();
  };

  const handleCaptionBlur = async (photoId: string, caption: string) => {
    await updatePhotoMeta(photoId, { caption });
    onPhotosChanged();
  };

  const handleInclusionChange = async (photoId: string, includedInDocument: boolean) => {
    await updatePhotoMeta(photoId, { includedInDocument });
    onPhotosChanged();
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await deleteServicePhoto(deleteId);
    setDeleteId(null);
    onPhotosChanged();
  };

  return (
    <div className="space-y-4">
      {!disabled && (
        <div className="bg-white border border-neutral-200/80 rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-3.5 space-y-3">
          <div>
            <p className="text-xs font-semibold text-neutral-600 mb-2">
              Clasificación de la próxima foto
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {PHOTO_STAGES.map((stage) => {
                const active = selectedStage === stage.value;
                return (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setSelectedStage(stage.value)}
                    className={`min-h-11 px-2 rounded border text-xs font-semibold leading-tight ${
                      active
                        ? 'bg-[#262626] text-[#FF8C00] border-[#262626]'
                        : 'bg-[#F4F4F4] text-[#262626] border-neutral-200'
                    }`}
                  >
                    {stage.value === 'antes'
                      ? 'Antes'
                      : stage.value === 'durante'
                      ? 'Durante'
                      : 'Después'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCapture('camera')}
              className="min-h-12 rounded-xl bg-[#FF8C00] text-[#262626] font-semibold text-sm flex items-center justify-center gap-2 active:bg-[#E07B00] disabled:opacity-60"
            >
              <Camera className="w-5 h-5" />
              Cámara
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCapture('gallery')}
              className="min-h-12 rounded-xl bg-[#262626] text-white font-semibold text-sm flex items-center justify-center gap-2 active:bg-neutral-700 disabled:opacity-60"
            >
              <ImagePlus className="w-5 h-5" />
              Galería
            </button>
          </div>

          {/* Inputs ocultos para entorno navegador */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFileSelected(e)}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFileSelected(e)}
          />

          {busy && (
            <p className="text-xs font-medium text-neutral-600 text-center">
              Optimizando y guardando fotografía localmente…
            </p>
          )}
          {error && <p className="text-xs font-semibold text-red-700">{error}</p>}
        </div>
      )}

      {photos.length === 0 ? (
        <div className="bg-white border border-dashed border-neutral-200 rounded-xl p-6 text-center text-sm text-neutral-600">
          No hay fotografías adjuntas en este servicio.
        </div>
      ) : (
        PHOTO_STAGES.map((stageDef) => {
          const group = photos.filter((p) => p.stage === stageDef.value);
          if (group.length === 0) return null;

          return (
            <div key={stageDef.value} className="space-y-2">
              <h3 className="font-display font-semibold text-base text-[#262626] flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#FF8C00]" />
                {PHOTO_STAGE_LABELS[stageDef.value]} ({group.length})
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {group.map((photo) => {
                  const url = objectUrls[photo.id];
                  return (
                    <div
                      key={photo.id}
                      className="bg-white border border-neutral-200/80 rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden"
                    >
                      {url && (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(url)}
                          className="w-full block bg-neutral-900"
                        >
                          <img
                            src={url}
                            alt={photo.caption || PHOTO_STAGE_LABELS[photo.stage]}
                            className="w-full h-48 object-cover"
                          />
                        </button>
                      )}
                      <div className="p-2.5 space-y-2">
                        <input
                          type="text"
                          disabled={disabled}
                          defaultValue={photo.caption ?? ''}
                          onBlur={(e) => void handleCaptionBlur(photo.id, e.target.value)}
                          placeholder="Descripción breve (opcional)"
                          className="w-full min-h-10 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
                        />
                        {!disabled && (
                          <IncludeInDocumentToggle
                            compact
                            included={photo.includedInDocument ?? true}
                            label={`Incluir fotografía ${photo.caption || photo.id} en el informe`}
                            onChange={(included) =>
                              void handleInclusionChange(photo.id, included)
                            }
                          />
                        )}
                        {!disabled && photo.includedInDocument === false && (
                          <p className="text-[10px] font-medium text-neutral-500">
                            Excluida del informe; la fotografía y su descripción se conservan.
                          </p>
                        )}
                        {!disabled && (
                          <div className="flex items-center justify-between gap-2">
                            <select
                              value={photo.stage}
                              onChange={(e) =>
                                void handleStageChange(photo.id, e.target.value as PhotoStage)
                              }
                              className="flex-1 min-h-9 rounded-xl border border-neutral-200 bg-white px-2 text-xs font-semibold text-[#262626]"
                            >
                              {PHOTO_STAGES.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              aria-label="Eliminar fotografía"
                              onClick={() => setDeleteId(photo.id)}
                              className="min-h-9 min-w-9 flex items-center justify-center rounded border border-red-200 bg-red-50 text-red-700"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      {/* Visor de imagen ampliada */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-3"
          onClick={() => setPreviewUrl(null)}
        >
          <button
            type="button"
            aria-label="Cerrar vista ampliada"
            onClick={() => setPreviewUrl(null)}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-[#262626] text-white flex items-center justify-center border border-[#FF8C00]"
          >
            <X className="w-6 h-6" />
          </button>
          <img src={previewUrl} alt="Vista ampliada" className="max-w-full max-h-[88vh] object-contain" />
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Eliminar fotografía"
        message="¿Seguro que quieres eliminar esta fotografía del servicio?"
        confirmLabel="Eliminar"
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
