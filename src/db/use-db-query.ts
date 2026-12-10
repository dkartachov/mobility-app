import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Runs `query` and re-runs it whenever one of `tables` changes, so every screen reading
 * a table stays in sync with writes made elsewhere (e.g. logging a session updates the
 * Dashboard and goal progress). Requires `enableChangeListener` on the provider.
 *
 * Also re-runs when the app comes back to the foreground, since a query can depend on today's
 * date and the app may have been in the background overnight.
 *
 * Pass a module-level function as `query` so it keeps the same identity across renders.
 *
 * `querySync`, the same query run synchronously, fills in the first render instead of leaving it
 * `undefined` until `query` comes back, which waits for the screen's first render to finish. Only
 * for small, quick queries, since it holds up that render.
 */
export function useDbQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  tables: string[],
  querySync?: (db: SQLiteDatabase) => T
) {
  const db = useSQLiteContext();
  const [data, setData] = useState<T | undefined>(() => {
    try {
      return querySync?.(db);
    } catch (error) {
      // `query` still runs below, so it's only late, as it would be without `querySync`.
      console.error(error);
      return undefined;
    }
  });
  const tablesKey = tables.join(',');

  useEffect(() => {
    let cancelled = false;
    const watched = new Set(tablesKey.split(','));

    const run = () => {
      query(db).then((result) => {
        if (!cancelled) setData(result);
      }, console.error);
    };

    run();
    const subscription = addDatabaseChangeListener((event) => {
      if (watched.has(event.tableName)) run();
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });

    return () => {
      cancelled = true;
      subscription.remove();
      appState.remove();
    };
  }, [db, query, tablesKey]);

  return data;
}
