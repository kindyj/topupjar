import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { types } from 'node:util';

import type { Row } from './postgres/index.ts';

const IN_MEMORY = ':memory:';
/** How long a statement waits for another process to finish writing, before it fails. */
const BUSY_TIMEOUT_MS = 5000;
const MUST_BE_SYNCHRONOUS = 'A transaction must be synchronous.';

type SqliteValue = string | number | null;

/**
 * One connection, on which every call is done when it returns. Only the migrations and the backup of
 * the file use it: a feature is given the `Database` that `sqlite-reads.ts` makes of it.
 */
export interface SqliteDatabase {
  get(sql: string, ...values: SqliteValue[]): Row | undefined;
  all(sql: string, ...values: SqliteValue[]): Row[];
  run(sql: string, ...values: SqliteValue[]): { changed_rows: number };
  /** Runs several statements, which take no values. For the schema. */
  exec(sql: string): void;
  /** Keeps every write in `work`, or none if it throws. `work` is synchronous: it may not wait. */
  transaction<T>(work: () => T): T;
  close(): void;
}

/** Opens the database file, creating it and its folder. `:memory:` gives a test its own empty one. */
export function openSqliteDatabase(path: string): SqliteDatabase {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const connection = new DatabaseSync(path);
  connection.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  connection.exec('PRAGMA foreign_keys = ON');

  return {
    get: (sql, ...values) => connection.prepare(sql).get(...values),
    all: (sql, ...values) => connection.prepare(sql).all(...values),
    run: (sql, ...values) => ({
      changed_rows: Number(connection.prepare(sql).run(...values).changes),
    }),
    exec: (sql) => connection.exec(sql),
    transaction(work) {
      // Refused before it starts: what it did after an `await` would outlast the ROLLBACK below.
      if (types.isAsyncFunction(work)) throw new Error(MUST_BE_SYNCHRONOUS);
      connection.exec('BEGIN IMMEDIATE');
      try {
        const returned = work();
        if (returned instanceof Promise) throw new Error(MUST_BE_SYNCHRONOUS);
        connection.exec('COMMIT');
        return returned;
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => connection.close(),
  };
}
