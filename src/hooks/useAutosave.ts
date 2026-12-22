import { useCallback, useEffect, useRef, useState } from 'react';
import { saveService } from '../db/servicesRepo';
import type { ServiceRecord } from '../types/domain';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function useAutosave(service: ServiceRecord | null, enabled: boolean) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const latestRef = useRef<ServiceRecord | null>(service);
  const dirtyRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    latestRef.current = service;
  }, [service]);

  const flush = useCallback(async () => {
    if (!enabled || !dirtyRef.current || !latestRef.current) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const snapshot = latestRef.current;
    dirtyRef.current = false;
    setSaveStatus('saving');
    try {
      const saved = await saveService(snapshot);
      setLastSavedAt(saved.updatedAt);
      setSaveStatus('saved');
    } catch {
      dirtyRef.current = true;
      setSaveStatus('error');
    }
  }, [enabled]);

  const scheduleSave = useCallback(
    (nextService: ServiceRecord) => {
      if (!enabled) return;
      latestRef.current = nextService;
      dirtyRef.current = true;
      setSaveStatus('saving');

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        void flush();
      }, 500);
    },
    [enabled, flush]
  );

  // Flush inmediato cuando la app pasa a segundo plano o se cierra
  useEffect(() => {
    if (!enabled) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flush();
      }
    };
    const handlePageHide = () => {
      void flush();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      void flush();
    };
  }, [enabled, flush]);

  return { saveStatus, lastSavedAt, scheduleSave, flush };
}
