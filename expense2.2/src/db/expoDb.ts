import * as SQLite from 'expo-sqlite';
import type { Db } from './types';

export async function openDb(): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync('expenseflow.db');
  await raw.execAsync('PRAGMA journal_mode = WAL');
  let queue: Promise<unknown> = Promise.resolve();
  return {
    exec: (sql) => raw.execAsync(sql),
    run: async (sql, p = []) => { await raw.runAsync(sql, p); },
    all: <T,>(sql: string, p: (string | number | null)[] = []) => raw.getAllAsync<T>(sql, p),
    // Serialised so two transactions can never interleave on the single connection.
    transaction(fn) {
      const next = queue.then(() => raw.withTransactionAsync(fn));
      queue = next.catch(() => {});
      return next;
    },
  };
}
