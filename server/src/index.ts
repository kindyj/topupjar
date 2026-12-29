import { join, resolve } from 'node:path';

import { createApp } from './app.ts';
import { migrate } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { systemClock } from './ports/system-clock.ts';
import { parseSettings } from './settings.ts';

const repository_root = join(import.meta.dirname, '..', '..');
const { host, port, database_path, public_url } = parseSettings(process.env);

const database = openSqliteDatabase(resolve(repository_root, database_path));
migrate(database);

const app = createApp({
  ports: { database, clock: systemClock },
  public_url,
  log_error: console.error,
});

const server = app.listen(port, host, (error) => {
  if (error) throw error;
  console.log('Top Up Jar is listening on', server.address());
});
