import { useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import { isNativePlatform } from '../services/platform';

/**
 * Conecta el botón físico/gesto "Atrás" de Android:
 * - Si hay un <dialog> abierto, deja que se cierre primero.
 * - En caso contrario ejecuta onBack() si devuelve true; si devuelve false, minimiza/sale.
 */
export function useBackButton(onBack: () => boolean) {
  useEffect(() => {
    if (!isNativePlatform()) return;
    let active = true;
    const listenerPromise = CapApp.addListener('backButton', () => {
      if (!active) return;
      const openDialog = document.querySelector('dialog[open]') as HTMLDialogElement | null;
      if (openDialog) {
        openDialog.close();
        return;
      }
      const handled = onBack();
      if (!handled) {
        void CapApp.minimizeApp();
      }
    });

    return () => {
      active = false;
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [onBack]);
}
