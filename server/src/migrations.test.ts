import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrate, MIGRATIONS } from './migrations.ts';
import type { Database } from './ports/index.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';

const JARS = `
  CREATE TABLE jars (
    id TEXT PRIMARY KEY
  ) STRICT;`;
const HOLDS = `
  CREATE TABLE holds (
    id TEXT PRIMARY KEY,
    jar_id TEXT NOT NULL REFERENCES jars (id) ON DELETE CASCADE
  ) STRICT;`;
const REBUILD_JARS = `
  CREATE TABLE new_jars (
    id TEXT PRIMARY KEY
  ) STRICT;
  INSERT INTO new_jars SELECT id FROM jars;
  DROP TABLE jars;
  ALTER TABLE new_jars RENAME TO jars;`;

/** A row as a plain object: SQLite gives one with no prototype, which equals no object literal. */
function readRow(database: Database, sql: string) {
  return { ...database.get(sql) };
}

function databaseWithHold() {
  const database = openSqliteDatabase(':memory:');
  migrate(database, [JARS, HOLDS]);
  database.exec("INSERT INTO jars VALUES ('j'); INSERT INTO holds VALUES ('h', 'j');");
  return database;
}

test("the server's own migrations run on an empty database, twice", () => {
  const database = openSqliteDatabase(':memory:');
  migrate(database);
  migrate(database);
  assert.deepEqual(readRow(database, 'PRAGMA user_version'), { user_version: MIGRATIONS.length });
});

test('migrating twice changes nothing and keeps the rows', () => {
  const database = databaseWithHold();
  migrate(database, [JARS, HOLDS]);
  assert.equal(database.all('SELECT id FROM jars').length, 1);
});

test('a migration added later is the only one that runs', () => {
  const database = databaseWithHold();
  migrate(database, [JARS, HOLDS, 'ALTER TABLE jars ADD COLUMN opened_at_ms INTEGER']);
  assert.deepEqual(readRow(database, 'SELECT id, opened_at_ms FROM jars'), {
    id: 'j',
    opened_at_ms: null,
  });
});

test('a migration that rebuilds a table keeps the rows that refer to it', () => {
  const database = databaseWithHold();

  migrate(database, [JARS, HOLDS, REBUILD_JARS]);

  assert.equal(database.all('SELECT id FROM holds').length, 1);
  database.run('DELETE FROM jars');
  assert.equal(database.all('SELECT id FROM holds').length, 0);
});

test('a migration that leaves a row referring to nothing is undone, and the rules stay on', () => {
  const database = databaseWithHold();

  assert.throws(
    () => migrate(database, [JARS, HOLDS, 'DELETE FROM jars']),
    /Migration 3 leaves rows in holds that refer to nothing/,
  );

  assert.equal(database.all('SELECT id FROM jars').length, 1);
  assert.deepEqual(readRow(database, 'PRAGMA user_version'), { user_version: 2 });
  assert.deepEqual(readRow(database, 'PRAGMA foreign_keys'), { foreign_keys: 1 });
});

test('a migration that fails part way leaves nothing of itself behind', () => {
  const database = databaseWithHold();
  const half_wrong =
    'CREATE TABLE packs (id TEXT PRIMARY KEY) STRICT; CREATE TABLE jars (id TEXT);';

  assert.throws(() => migrate(database, [JARS, HOLDS, half_wrong]), /already exists/);

  assert.equal(database.get("SELECT name FROM sqlite_master WHERE name = 'packs'"), undefined);
  assert.deepEqual(readRow(database, 'PRAGMA user_version'), { user_version: 2 });
});

test('a migration another process has just made is not made again', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-database-'));
  const path = join(folder, 'test.db');
  const [first, second] = [openSqliteDatabase(path), openSqliteDatabase(path)];
  t.after(async () => {
    first.close();
    second.close();
    await rm(folder, { recursive: true });
  });
  const migratedMeanwhile: Database = {
    ...second,
    transaction(work) {
      migrate(first, [JARS, HOLDS]);
      return second.transaction(work);
    },
  };

  migrate(migratedMeanwhile, [JARS, HOLDS]);

  assert.equal(second.get('PRAGMA user_version')?.user_version, 2);
  assert.deepEqual(
    second
      .all("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
      .map((table) => table.name),
    ['holds', 'jars'],
  );
});
