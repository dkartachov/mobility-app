/// <reference types="node" />

import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import { migrateDbIfNeeded } from '@/db/schema';

/**
 * A fresh in-memory database, migrated to the latest schema. Backed by Node's built-in SQLite,
 * wrapped in the parts of the expo-sqlite API the app uses, so queries run against real SQL.
 */
export async function createTestDb(): Promise<SQLiteDatabase> {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, ...params: SQLInputValue[]) => {
      const { lastInsertRowid, changes } = sqlite.prepare(sql).run(...params);
      return { lastInsertRowId: Number(lastInsertRowid), changes: Number(changes) };
    },
    getFirstAsync: async (sql: string, ...params: SQLInputValue[]) => sqlite.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql: string, ...params: SQLInputValue[]) => sqlite.prepare(sql).all(...params),
    getAllSync: (sql: string, ...params: SQLInputValue[]) => sqlite.prepare(sql).all(...params),
    withTransactionAsync: async (task: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const typed = db as unknown as SQLiteDatabase;
  await migrateDbIfNeeded(typed);
  return typed;
}

type ChangeListener = (event: { tableName: string }) => void;

/**
 * A test database for screens, with what `expo-sqlite` gives components: mock the module with
 * `useSQLiteContext: () => db` and `addDatabaseChangeListener: listen`. Every write tells the
 * listeners which table it changed, so `useDbQuery` screens refresh like they do in the app.
 */
export async function createScreenTestDb() {
  const db = await createTestDb();
  const listeners = new Set<ChangeListener>();
  const runAsync = db.runAsync.bind(db);
  db.runAsync = (async (sql: string, ...params: never[]) => {
    const result = await runAsync(sql, ...params);
    const tableName = /(?:INTO|UPDATE|FROM)\s+(\w+)/i.exec(sql)?.[1];
    if (tableName) listeners.forEach((listener) => listener({ tableName }));
    return result;
  }) as typeof db.runAsync;
  const listen = (listener: ChangeListener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  };
  return { db, listen };
}
