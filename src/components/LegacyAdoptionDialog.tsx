import { useState } from 'react';
import { Cloud, Loader2, Sparkles } from 'lucide-react';
import type { LegacyAdoptionPrompt } from '../hooks/useCloudAccount';

interface LegacyAdoptionDialogProps {
  prompt: LegacyAdoptionPrompt;
  error: string | null;
  onAdopt: () => Promise<void>;
  onStartClean: () => Promise<void>;
}

/**
 * Decisión explícita de la primera cuenta que inicia sesión en un dispositivo
 * con datos de la versión anterior. No bloquea ni modifica la base legada.
 */
export function LegacyAdoptionDialog({
  prompt,
  error,
  onAdopt,
  onStartClean,
}: LegacyAdoptionDialogProps) {
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 sm:items-center" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="legacy-adoption-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DADADA] bg-[#F4F4F4] shadow-xl"
      >
        <header className="border-b border-[#DADADA] bg-[#F4F4F4] px-4 py-3 text-[#262626]">
          <h2 id="legacy-adoption-title" className="font-display text-lg font-semibold">
            Datos locales de la versión anterior
          </h2>
          <p className="mt-1 text-xs text-neutral-600">
            Esta cuenta es la primera en iniciar sesión en este dispositivo. Decide qué hacer con los
            datos guardados antes de activar la sincronización.
          </p>
        </header>

        <div className="space-y-2.5 p-4">
          <p className="rounded-xl border border-[#DADADA] bg-[#EEEEEE] px-3 py-2 text-xs tabular-nums text-neutral-700">
            {prompt.counts.clients} clientes · {prompt.counts.services} servicios ·{' '}
            {prompt.counts.photos} fotografías · {prompt.counts.settings} ajustes
          </p>

          <button
            type="button"
            disabled={busy}
            onClick={() => void run(onAdopt)}
            className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] px-3 text-left active:border-[#FF8C00] active:bg-[#FFF8EE] disabled:opacity-50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1DF] text-[#B25E00]">
              <Cloud className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-lg font-semibold text-[#262626]">
                Adoptar datos en esta cuenta
              </span>
              <span className="block text-xs text-neutral-600">
                Copia los registros, fotos, perfil y contadores al espacio privado de esta cuenta.
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void run(onStartClean)}
            className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-[#DADADA] bg-[#F4F4F4] px-3 text-left active:border-[#FF8C00] active:bg-[#FFF8EE] disabled:opacity-50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAEAEA] text-[#262626]">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-lg font-semibold text-[#262626]">
                Comenzar con un espacio limpio
              </span>
              <span className="block text-xs text-neutral-600">
                Esta cuenta inicia vacía. La copia original permanece en el dispositivo.
              </span>
            </span>
          </button>

          {error && (
            <p role="alert" className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-800">
              {error}
            </p>
          )}
          {busy && (
            <p role="status" className="flex items-center justify-center gap-2 text-center text-xs text-neutral-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Preparando almacenamiento…
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
