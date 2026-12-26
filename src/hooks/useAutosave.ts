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
  const inFlightRef = useRef<Promise<void> | null>(null);
  const revisionRef = useRef(0);

  useEffect(() => {
    latestRef.current = service;
  }, [service]);

  const flush = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current;
    if (!enabled || !dirtyRef.current || !latestRef.current) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const saveLatest = async () => {
      try {
        while (dirtyRef.current && latestRef.current) {
          const snapshot = latestRef.current;
          const snapshotRevision = revisionRef.current;
          dirtyRef.current = false;
          setSaveStatus('saving');
          try {
            const saved = await saveService(snapshot);
            setLastSavedAt(saved.updatedAt);
          } catch (error) {
            dirtyRef.current = true;
            setSaveStatus(revisionRef.current === snapshotRevision ? 'error' : 'saving');
            throw error;
          }
        }
        setSaveStatus('saved');
      } finally {
        inFlightRef.current = null;
      }
    };
    inFlightRef.current = saveLatest();
    return inFlightRef.current;
  }, [enabled]);

  const scheduleSave = useCallback(
    (nextService: ServiceRecord) => {
      if (!enabled) return;
      latestRef.current = nextService;
      revisionRef.current += 1;
      dirtyRef.current = true;
      setSaveStatus('saving');

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        void flush().catch(() => undefined);
      }, 500);
    },
    [enabled, flush]
  );

  // Flush inmediato cuando la app pasa a segundo plano o se cierra
  useEffect(() => {
    if (!enabled) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flush().catch(() => undefined);
      }
    };
    const handlePageHide = () => {
      void flush().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      void flush().catch(() => undefined);
    };
  }, [enabled, flush]);

  return { saveStatus, lastSavedAt, scheduleSave, flush };
}
