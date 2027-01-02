import type { BackupStore } from './backup-store.ts';
import type { Clock } from './clock.ts';
import type { LastBackup } from './last-backup.ts';
import type { Database, Reader, Row, SqlValue, Transaction } from './postgres/index.ts';
import type { Snapshots } from './snapshots.ts';

/** Everything a request can make the server reach outside itself for. `index.ts` picks the real ones, a test its own. */
export interface Ports {
  database: Database;
  clock: Clock;
}

export { PostgresError } from './postgres/index.ts';
export type {
  BackupStore,
  Clock,
  Database,
  LastBackup,
  Reader,
  Row,
  Snapshots,
  SqlValue,
  Transaction,
};
