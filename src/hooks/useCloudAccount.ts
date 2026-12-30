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
import {
  activateScope,
  deactivateScope,
  declineLegacyDataForAccount,
  getActiveScope,
  getLegacyAdoptionInfo,
  isSameScope,
  LOCAL_SCOPE,
  migrateLegacyIntoAccount,
  readPersistedScope,
  scopeKey,
  type LegacyDataCounts,
} from '../db/scope';
import { DATA_CHANGED_EVENT } from '../services/syncEvents';

export type CloudSyncStatus =
  | 'signed-out'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export type ScopeStatus = 'resolving' | 'awaiting-adoption' | 'ready' | 'error';

export interface LegacyAdoptionPrompt {
  uid: string;
  counts: LegacyDataCounts;
}

export interface CloudAccountController {
  user: CloudUser | null;
  status: CloudSyncStatus;
  error: string | null;
  lastSyncedAt: string | null;
  authBusy: boolean;
  scopeStatus: ScopeStatus;
  scopeError: string | null;
  activeScopeKey: string | null;
  adoptionPrompt: LegacyAdoptionPrompt | null;
  adoptLegacyData: () => Promise<void>;
  startCleanScope: () => Promise<void>;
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

/** Tiempo de espera antes de abrir el último ámbito conocido sin conexión. */
const OFFLINE_SCOPE_FALLBACK_MS = 2000;

export function useCloudAccount(): CloudAccountController {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [status, setStatus] = useState<CloudSyncStatus>('signed-out');
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [scopeStatus, setScopeStatusState] = useState<ScopeStatus>(
    isTestEnvironment() ? 'ready' : 'resolving'
  );
  const [scopeError, setScopeError] = useState<string | null>(null);
  const [activeScopeKey, setActiveScopeKey] = useState<string | null>(
    isTestEnvironment() ? 'test-legacy' : null
  );
  const [adoptionPrompt, setAdoptionPrompt] = useState<LegacyAdoptionPrompt | null>(null);

  const userRef = useRef<CloudUser | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef<Promise<void> | null>(null);
  const syncQueuedRef = useRef(false);
  const generationRef = useRef(0);
  const scopeStatusRef = useRef<ScopeStatus>(isTestEnvironment() ? 'ready' : 'resolving');
  const scopeReadyRef = useRef(isTestEnvironment());
  const adoptionPromptRef = useRef<LegacyAdoptionPrompt | null>(null);

  const setScopeStatus = useCallback((next: ScopeStatus) => {
    scopeStatusRef.current = next;
    setScopeStatusState(next);
  }, []);

  const setPrompt = useCallback((next: LegacyAdoptionPrompt | null) => {
    adoptionPromptRef.current = next;
    setAdoptionPrompt(next);
  }, []);

  const publishScope = useCallback((ready: boolean) => {
    scopeReadyRef.current = ready;
    const active = getActiveScope();
    setActiveScopeKey(active ? scopeKey(active) : null);
  }, []);

  const canSyncFor = useCallback((targetUser: CloudUser | null): boolean => {
    return Boolean(
      targetUser &&
        scopeReadyRef.current &&
        isSameScope(getActiveScope(), { kind: 'account', uid: targetUser.uid })
    );
  }, []);

  const runSync = useCallback(async (targetUser: CloudUser) => {
    const generation = generationRef.current;
    if (!canSyncFor(targetUser)) return;
    if (syncInFlightRef.current) {
      syncQueuedRef.current = true;
      return syncInFlightRef.current;
    }
    const task = (async () => {
      setStatus('syncing');
      setError(null);
      try {
        await syncAccountWithGoogleUser(targetUser);
        if (generation === generationRef.current && canSyncFor(targetUser)) {
          setStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        }
      } catch (syncError) {
        if (generation !== generationRef.current || !userRef.current) return;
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
      if (
        syncQueuedRef.current &&
        generation === generationRef.current &&
        canSyncFor(userRef.current)
      ) {
        syncQueuedRef.current = false;
        void runSync(userRef.current!);
      }
    })();
    syncInFlightRef.current = task;
    return task;
  }, [canSyncFor]);

  const scheduleSync = useCallback(
    (delayMs = 800) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const currentUser = userRef.current;
        if (!canSyncFor(currentUser)) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setStatus('offline');
          return;
        }
        void runSync(currentUser!);
      }, delayMs);
    },
    [canSyncFor, runSync]
  );

  const prepareScopeForUser = useCallback(
    async (nextUser: CloudUser | null, generation: number) => {
      const isCurrent = () => generation === generationRef.current;
      try {
        if (!nextUser) {
          // Cierra cualquier conexión de cuenta antes de activar el espacio local.
          deactivateScope();
          if (!isCurrent()) return;
          activateScope(LOCAL_SCOPE);
          publishScope(true);
          setPrompt(null);
          setScopeError(null);
          setScopeStatus('ready');
          return;
        }

        const info = await getLegacyAdoptionInfo(nextUser.uid);
        if (!isCurrent()) return;

        if (info.requiresAdoption) {
          deactivateScope();
          if (!isCurrent()) return;
          publishScope(false);
          setPrompt({ uid: nextUser.uid, counts: info.counts });
          setScopeStatus('awaiting-adoption');
          return;
        }

        if (info.migrationPending) {
          // Migración interrumpida previamente: reintento idempotente antes de activar.
          await migrateLegacyIntoAccount(nextUser.uid);
          if (!isCurrent()) return;
        }

        const nextScope = { kind: 'account' as const, uid: nextUser.uid };
        if (!isSameScope(getActiveScope(), nextScope)) deactivateScope();
        activateScope(nextScope);
        if (!isCurrent()) return;
        publishScope(true);
        setPrompt(null);
        setScopeError(null);
        setScopeStatus('ready');
      } catch (scopeFailure) {
        if (!isCurrent()) return;
        publishScope(false);
        setScopeError(
          scopeFailure instanceof Error
            ? `No se pudo preparar el almacenamiento: ${scopeFailure.message}`
            : 'No se pudo preparar el almacenamiento local.'
        );
        setScopeStatus('error');
      }
    },
    [publishScope, setPrompt, setScopeStatus]
  );

  useEffect(() => {
    if (isTestEnvironment()) return;

    let active = true;
    const unsubscribe = subscribeToAuthState((nextUser) => {
      generationRef.current += 1;
      const generation = generationRef.current;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      syncQueuedRef.current = false;
      syncInFlightRef.current = null;
      userRef.current = nextUser;
      setUser(nextUser);
      setError(null);
      setLastSyncedAt(null);
      setStatus(nextUser ? 'connecting' : 'signed-out');
      scopeReadyRef.current = false;
      setScopeStatus('resolving');
      // 1-3. Se libera la conexión anterior antes de resolver el nuevo UID.
      deactivateScope();
      publishScope(false);
      void prepareScopeForUser(nextUser, generation).then(() => {
        if (!active || generation !== generationRef.current || !scopeReadyRef.current) return;
        if (nextUser) void runSync(nextUser);
      });
    });

    // Apertura sin conexión: si Firebase no resuelve a tiempo, se abre el último
    // ámbito conocido (propio de la sesión previa) o el espacio local.
    const fallbackTimer = window.setTimeout(() => {
      if (!active || generationRef.current !== 0 || scopeStatusRef.current !== 'resolving') return;
      const persisted = readPersistedScope();
      activateScope(persisted ?? LOCAL_SCOPE);
      publishScope(true);
      setScopeStatus('ready');
      if (userRef.current) void runSync(userRef.current);
    }, OFFLINE_SCOPE_FALLBACK_MS);

    const handleOnline = () => scheduleSync(0);
    const handleOffline = () => {
      if (userRef.current && canSyncFor(userRef.current)) {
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
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(DATA_CHANGED_EVENT, handleDataChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [canSyncFor, prepareScopeForUser, publishScope, runSync, scheduleSync, setScopeStatus]);

  const resolveAdoption = useCallback(
    async (adopt: boolean) => {
      const prompt = adoptionPromptRef.current;
      const currentUser = userRef.current;
      if (!prompt || !currentUser || prompt.uid !== currentUser.uid) return;
      generationRef.current += 1;
      const generation = generationRef.current;
      setScopeError(null);
      setScopeStatus('resolving');
      try {
        if (adopt) {
          await migrateLegacyIntoAccount(prompt.uid);
        } else {
          declineLegacyDataForAccount(prompt.uid);
        }
        if (generation !== generationRef.current) return;
        activateScope({ kind: 'account', uid: prompt.uid });
        publishScope(true);
        setPrompt(null);
        setScopeStatus('ready');
        void runSync(currentUser);
      } catch (scopeFailure) {
        if (generation !== generationRef.current) return;
        publishScope(false);
        setScopeError(
          scopeFailure instanceof Error
            ? `No se pudo completar la configuración del espacio: ${scopeFailure.message}`
            : 'No se pudo completar la configuración del espacio.'
        );
        setScopeStatus('error');
      }
    },
    [publishScope, runSync, setPrompt, setScopeStatus]
  );

  const adoptLegacyData = useCallback(() => resolveAdoption(true), [resolveAdoption]);
  const startCleanScope = useCallback(() => resolveAdoption(false), [resolveAdoption]);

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
    if (!canSyncFor(currentUser)) return;
    await runSync(currentUser!);
  }, [canSyncFor, runSync]);

  return {
    user,
    status,
    error,
    lastSyncedAt,
    authBusy,
    scopeStatus,
    scopeError,
    activeScopeKey,
    adoptionPrompt,
    adoptLegacyData,
    startCleanScope,
    syncNow,
    signIn,
    signOut,
  };
}
