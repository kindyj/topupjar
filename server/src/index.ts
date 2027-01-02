import { join, resolve } from 'node:path';

import { createApp } from './app.ts';
import { startBackups } from './backups/daily-backup.ts';
import { azureBackupStore } from './ports/azure-backup-store.ts';
import { readBuildId } from './ports/file-build-id.ts';
import { fileLastBackup } from './ports/file-last-backup.ts';
import { fileSnapshots } from './ports/file-snapshots.ts';
import { managedIdentity } from './ports/managed-identity.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { sqliteReads } from './ports/sqlite-reads.ts';
import { systemClock } from './ports/system-clock.ts';
import { parseSettings } from './settings.ts';
import { migrate } from './sqlite-migrations.ts';

const repository_root = join(import.meta.dirname, '..', '..');
const settings = parseSettings(process.env);
const { host, port, data_dir, database_path, public_url, backup_container_url } = settings;

const sqlite = openSqliteDatabase(resolve(repository_root, database_path));
migrate(sqlite);

const app = createApp({
  ports: { database: sqliteReads(sqlite), clock: systemClock },
  public_url,
  build_id: readBuildId(join(repository_root, 'build-id')),
  log_error: console.error,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Top Up Jar is listening on', server.address());
  const data_folder = resolve(repository_root, data_dir);
  const snapshots = fileSnapshots({ database: sqlite, folder: data_folder });
  snapshots.removeLeftovers().catch(console.error);
  if (backup_container_url === undefined) {
    console.log('The database is not backed up: BACKUP_CONTAINER_URL is not set.');
    return;
  }
  console.log(`The database is backed up once a day to ${backup_container_url}.`);
  startBackups({
    clock: systemClock,
    snapshots,
    backup_store: azureBackupStore({
      container_url: backup_container_url,
      clock: systemClock,
      identity: managedIdentity(settings),
    }),
    last_backup: fileLastBackup(join(data_folder, 'last-backup.txt')),
    log_line: console.log,
    log_error: console.error,
  });
});
