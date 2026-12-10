import { addDatabaseChangeListener, useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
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
 * for small, quick queries, since it holds up that render. `query` then waits for a change, since
 * running it straight away would only read the same thing again and re-render everything using it.
 */
export function useDbQuery<T>(
  query: (db: SQLiteDatabase) => Promise<T>,
  tables: string[],
  querySync?: (db: SQLiteDatabase) => T
) {
  const db = useSQLiteContext();
  const [first] = useState(() => readFirst(db, querySync));
  const [data, setData] = useState(first.data);
  // Whether the first run of `query` below can be skipped, being already read by `querySync`.
  const readSync = useRef(first.read);
  const tablesKey = tables.join(',');

  useEffect(() => {
    let cancelled = false;
    const watched = new Set(tablesKey.split(','));

    const run = () => {
      query(db).then((result) => {
        if (!cancelled) setData(result);
      }, console.error);
    };

    if (readSync.current) readSync.current = false;
    else run();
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

function readFirst<T>(db: SQLiteDatabase, querySync?: (db: SQLiteDatabase) => T) {
  if (!querySync) return { data: undefined, read: false };
  try {
    return { data: querySync(db), read: true };
  } catch (error) {
    // `query` runs as usual instead, so it's only late, as it would be without `querySync`.
    console.error(error);
    return { data: undefined, read: false };
  }
}
