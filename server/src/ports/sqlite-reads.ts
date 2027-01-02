import type { Database, SqlValue } from './postgres/index.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

/**
 * A SQLite database as the port every feature is given. It only reads: a transaction that waits would
 * let other requests into it, since they all share the one connection.
 * https://www.sqlite.org/isolation.html
 */
export function sqliteReads(sqlite: SqliteDatabase): Database {
  /**
   * While `query_only` is on, SQLite itself refuses a statement that would change a row or the schema.
   * It is off again before anything else runs, for the migrations and the backup on this connection.
   * https://www.sqlite.org/pragma.html#pragma_query_only
   */
  function readOnly<T>(values: SqlValue[], read: () => T): T {
    // SQLite does not take `$1` by its place, and PostgreSQL does not take the `?` that SQLite does.
    if (values.length > 0) throw new Error('A statement takes no values on SQLite.');
    sqlite.exec('PRAGMA query_only = ON');
    try {
      return read();
    } finally {
      sqlite.exec('PRAGMA query_only = OFF');
    }
  }

  return {
    get: async (sql, ...values) => readOnly(values, () => sqlite.get(sql)),
    all: async (sql, ...values) => readOnly(values, () => sqlite.all(sql)),
    run: refuseToWrite,
    exec: refuseToWrite,
    transaction: refuseToWrite,
    close: async () => sqlite.close(),
  };
}

async function refuseToWrite(): Promise<never> {
  throw new Error('The server writes only on PostgreSQL.');
}
