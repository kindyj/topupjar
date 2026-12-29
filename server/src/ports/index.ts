import type { BackupStore } from './backup-store.ts';
import type { Clock } from './clock.ts';
import type { Database, Row, SqlValue } from './database.ts';
import type { LastBackup } from './last-backup.ts';
import type { Snapshots } from './snapshots.ts';

/** Everything a request can make the server reach outside itself for. `index.ts` picks the real ones, a test its own. */
export interface Ports {
  database: Database;
  clock: Clock;
}

export type { BackupStore, Clock, Database, LastBackup, Row, Snapshots, SqlValue };
