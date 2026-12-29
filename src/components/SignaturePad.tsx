import { useEffect, useRef, useState } from 'react';
import { Check, Eraser } from 'lucide-react';
import type { ClientSignature } from '../types/domain';

interface SignaturePadProps {
  value?: ClientSignature;
  onChange: (signature: ClientSignature | undefined) => void;
  label?: string;
}

const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 190;

export function SignaturePad({
  value,
  onChange,
  label = 'Firma de conformidad del cliente',
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(Boolean(value?.dataUrl));
  const [signerName, setSignerName] = useState(value?.signerName ?? '');

  useEffect(() => {
    if (!value?.dataUrl) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return;
    const image = new Image();
    image.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      hasInkRef.current = true;
      setHasInk(true);
    };
    image.src = value.dataUrl;
  }, [value?.dataUrl]);

  const getContext = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.('2d');
    if (!canvas || !ctx) return null;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#262626';
    return ctx;
  };

  const pointFor = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = getContext();
    if (!ctx) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drawingRef.current = true;
    const point = pointFor(event);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
    ctx.lineTo(point.x + 0.1, point.y + 0.1);
    ctx.stroke();
    hasInkRef.current = true;
    setHasInk(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = getContext();
    if (!ctx) return;
    const point = pointFor(event);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const commitDrawing = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (!hasInkRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    onChange({
      dataUrl: canvas.toDataURL('image/png'),
      signerName: signerName.trim(),
      signedAt: new Date().toISOString(),
    });
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = getContext();
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInkRef.current = false;
    setHasInk(false);
    onChange(undefined);
  };

  return (
    <section className="space-y-3 rounded-2xl border border-neutral-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-3.5">
      <div>
        <h3 className="font-display text-lg font-semibold text-[#262626]">Conformidad del cliente</h3>
        <p className="mt-0.5 text-xs text-neutral-600">Opcional. La firma se guarda en el dispositivo y se imprime en el documento.</p>
      </div>
      <label className="block">
        <span className="mb-1 block text-[10px] font-semibold text-neutral-600">Nombre de quien firma</span>
        <input
          type="text"
          value={signerName}
          placeholder="Nombre y apellido"
          onChange={(event) => {
            const nextName = event.target.value;
            setSignerName(nextName);
            if (value?.dataUrl) {
              onChange({ ...value, signerName: nextName.trim() });
            }
          }}
          className="w-full min-h-11 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-[#262626] focus:border-[#FF8C00] focus:bg-white focus:outline-none"
        />
      </label>
      <div>
        <div className="relative overflow-hidden rounded border border-dashed border-neutral-400 bg-[#FAFAFA]">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-label={label}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={commitDrawing}
            onPointerCancel={commitDrawing}
            onPointerLeave={commitDrawing}
            className="block h-40 w-full touch-none"
          />
          {!hasInk && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-neutral-400">
              Firmá aquí con el dedo
            </span>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1 text-xs text-neutral-600">
            {hasInk && value ? (
              <>
                <Check className="h-4 w-4 text-emerald-700" /> Firma guardada
              </>
            ) : (
              'Sin firma'
            )}
          </p>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-neutral-200 px-2.5 text-xs font-semibold text-neutral-700 active:bg-neutral-100"
          >
            <Eraser className="h-4 w-4" /> Borrar firma
          </button>
        </div>
      </div>
    </section>
  );
}
