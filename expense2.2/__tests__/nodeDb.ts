import type { Db } from '../src/db/types';
const { DatabaseSync } = require('node:sqlite');

export function nodeDb(path = ':memory:'): Db & { close(): void } {
  const raw = new DatabaseSync(path);
  return {
    exec: async (sql) => raw.exec(sql),
    run: async (sql, p = []) => { raw.prepare(sql).run(...p); },
    all: async <T,>(sql: string, p: (string | number | null)[] = []) => raw.prepare(sql).all(...p).map((r: object) => ({ ...r })) as T[],
    async transaction(fn) {
      raw.exec('BEGIN');
      try { await fn(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
    close: () => raw.close(),
  };
}
