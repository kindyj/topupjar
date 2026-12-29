import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import { migrate } from '../migrations.ts';
import { fileSnapshots } from './file-snapshots.ts';
import { openSqliteDatabase } from './sqlite-database.ts';

const MIGRATIONS = ['CREATE TABLE jars (id TEXT PRIMARY KEY) STRICT;'];

async function setUp(t: TestContext) {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-snapshots-'));
  const database = openSqliteDatabase(join(folder, 'live.db'));
  t.after(async () => {
    database.close();
    await rm(folder, { recursive: true });
  });
  migrate(database, MIGRATIONS);
  const addJar = (id: string) => database.run('INSERT INTO jars VALUES (?)', id);
  const snapshots = fileSnapshots({ database, path: join(folder, 'snapshot.db') });
  return { folder, database, addJar, snapshots };
}

test('a database restored from a snapshot holds everything that was there, and nothing later', async (t) => {
  const { folder, database, addJar, snapshots } = await setUp(t);
  addJar('before');

  const snapshot = await snapshots.take();
  addJar('after');
  const restored_path = join(folder, 'restored.db');
  await writeFile(restored_path, snapshot.read());
  await snapshots.remove();

  const restored = openSqliteDatabase(restored_path);
  // What a server does with the file it is started on.
  migrate(restored, MIGRATIONS);
  assert.deepEqual(
    restored.all('SELECT id FROM jars').map(({ id }) => id),
    ['before'],
  );
  assert.equal(restored.get('PRAGMA integrity_check')?.integrity_check, 'ok');
  const tables = 'SELECT name, sql FROM sqlite_schema ORDER BY name';
  assert.deepEqual(restored.all(tables), database.all(tables));
  assert.deepEqual(restored.get('PRAGMA user_version'), database.get('PRAGMA user_version'));
  restored.close();
});

test('a removed snapshot leaves no file, and removing it again does no harm', async (t) => {
  const { folder, snapshots } = await setUp(t);
  await snapshots.take();
  await snapshots.remove();
  await snapshots.remove();
  assert.deepEqual(await readdir(folder), ['live.db']);
});

test('a snapshot replaces the file a stopped server left behind', async (t) => {
  const { folder, snapshots } = await setUp(t);
  await writeFile(join(folder, 'snapshot.db'), 'half a file');
  const snapshot = await snapshots.take();
  const text = await new Response(snapshot.read()).text();
  assert.ok(text.startsWith('SQLite format 3'));
  assert.equal(snapshot.size_bytes, (await stat(join(folder, 'snapshot.db'))).size);
});

test('removing a snapshot closes the file, even one that was only partly read', async (t) => {
  const { snapshots } = await setUp(t);
  const reader = (await snapshots.take()).read().getReader();
  assert.equal((await reader.read()).done, false);
  await snapshots.remove();
  await assert.rejects(async () => {
    while (!(await reader.read()).done);
  });
});

test('a database with no tables yet can be backed up and opened again', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-snapshots-'));
  const database = openSqliteDatabase(join(folder, 'live.db'));
  t.after(async () => {
    database.close();
    await rm(folder, { recursive: true });
  });
  const restored_path = join(folder, 'restored.db');

  const snapshot = await fileSnapshots({ database, path: join(folder, 'snapshot.db') }).take();
  await writeFile(restored_path, snapshot.read());

  const restored = openSqliteDatabase(restored_path);
  assert.equal(restored.get('PRAGMA integrity_check')?.integrity_check, 'ok');
  restored.close();
});
