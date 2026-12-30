import { useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { RiegoProDatabase } from '../db/database';
import { getActiveDbOrNull, subscribeToScopeChanges } from '../db/scope';

/** Base activa del ámbito actual; se vuelve a suscribir cuando cambia de cuenta. */
export function useActiveDb(): RiegoProDatabase | null {
  return useSyncExternalStore(
    subscribeToScopeChanges,
    getActiveDbOrNull,
    getActiveDbOrNull
  );
}

/**
 * Envuelve useLiveQuery para que toda consulta reactiva quede ligada a la
 * instancia de base de datos del ámbito activo y se reconecte al cambiar scope.
 */
export function useScopedLiveQuery<T>(
  querier: (db: RiegoProDatabase) => T | Promise<T>,
  deps: readonly unknown[] = []
): T | undefined {
  const db = useActiveDb();
  // La instancia de db entra en las dependencias para forzar la resuscripción.
  return useLiveQuery(
    () => (db ? querier(db) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, ...deps]
  );
}
