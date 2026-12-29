import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeAuthError,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuthState,
  type CloudUser,
} from '../services/firebase';
import {
  CloudOfflineError,
  syncAccountWithGoogleUser,
} from '../services/cloudSync';
import { DATA_CHANGED_EVENT } from '../services/syncEvents';

export type CloudSyncStatus =
  | 'signed-out'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface CloudAccountController {
  user: CloudUser | null;
  status: CloudSyncStatus;
  error: string | null;
  lastSyncedAt: string | null;
  authBusy: boolean;
  syncNow: () => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

function isOfflineSyncError(error: unknown): boolean {
  if (error instanceof CloudOfflineError) return true;
  const code = (error as { code?: string } | null)?.code ?? '';
  const message = error instanceof Error ? error.message : '';
  return code === 'unavailable' || /offline|network|failed to get document/i.test(message);
}

function isTestEnvironment(): boolean {
  return import.meta.env.MODE === 'test';
}

export function useCloudAccount(): CloudAccountController {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<CloudSyncStatus>('signed-out');
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const userRef = useRef<CloudUser | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const syncQueuedRef = useRef(false);

  const runSync = useCallback(async (targetUser: CloudUser) => {
    if (syncInFlightRef.current) {
      syncQueuedRef.current = true;
      return syncInFlightRef.current;
    }
    const task = (async () => {
      setStatus('syncing');
      setError(null);
      try {
        await syncAccountWithGoogleUser(targetUser);
        if (userRef.current?.uid === targetUser.uid) {
          setStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        }
      } catch (syncError) {
        if (!userRef.current) return;
        if (isOfflineSyncError(syncError)) {
          setStatus('offline');
          setError(null);
        } else {
          setStatus('error');
          setError(
            syncError instanceof Error
              ? `No se pudo sincronizar: ${syncError.message}`
              : 'No se pudo sincronizar con la nube.'
          );
        }
      } finally {
        syncInFlightRef.current = null;
      }
      if (syncQueuedRef.current && userRef.current) {
        syncQueuedRef.current = false;
        void runSync(userRef.current);
      }
    })();
    syncInFlightRef.current = task;
    return task;
  }, []);

  const scheduleSync = useCallback(
    (delayMs = 800) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const currentUser = userRef.current;
        if (!currentUser) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setStatus('offline');
          return;
        }
        void runSync(currentUser);
      }, delayMs);
    },
    [runSync]
  );

  useEffect(() => {
    if (isTestEnvironment()) return;

    const unsubscribe = subscribeToAuthState((nextUser) => {
      userRef.current = nextUser;
      setUser(nextUser);
      setError(null);
      if (!nextUser) {
        setStatus('signed-out');
        setLastSyncedAt(null);
        return;
      }
      setStatus('connecting');
      void runSync(nextUser);
    });

    const handleOnline = () => scheduleSync(0);
    const handleOffline = () => {
      if (userRef.current) {
        setStatus('offline');
        setError(null);
      }
    };
    const handleDataChanged = () => scheduleSync(900);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') scheduleSync(500);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(DATA_CHANGED_EVENT, handleDataChanged);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(DATA_CHANGED_EVENT, handleDataChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [runSync, scheduleSync]);

  const signIn = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setError(null);
    try {
      await signInWithGoogleAccount();
    } catch (signInError) {
      setError(describeAuthError(signInError));
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy]);

  const signOut = useCallback(async () => {
    setError(null);
    try {
      await signOutAccount();
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? `No se pudo cerrar sesión: ${signOutError.message}`
          : 'No se pudo cerrar sesión.'
      );
    }
  }, []);

  const syncNow = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser) return;
    await runSync(currentUser);
  }, [runSync]);

  return {
    user,
    status,
    error,
    lastSyncedAt,
    authBusy,
    syncNow,
    signIn,
    signOut,
  };
}
