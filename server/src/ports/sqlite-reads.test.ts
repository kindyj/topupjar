import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openSqliteDatabase } from './sqlite-database.ts';
import { sqliteReads } from './sqlite-reads.ts';

const COUNT = 'SELECT count(*) AS n FROM numbers';

function databaseWithNumbers() {
  const sqlite = openSqliteDatabase(':memory:');
  sqlite.exec('CREATE TABLE numbers (n INTEGER) STRICT; INSERT INTO numbers VALUES (1), (2);');
  const count = () => sqlite.get(COUNT)?.n;
  return { sqlite, database: sqliteReads(sqlite), count };
}

test('a read answers by promise with the rows', async () => {
  const { database } = databaseWithNumbers();
  const one = database.get('SELECT n FROM numbers ORDER BY n');
  const every = database.all('SELECT n FROM numbers ORDER BY n');
  const none = database.get('SELECT n FROM numbers WHERE n > 2');

  assert.ok(one instanceof Promise);
  assert.ok(every instanceof Promise);
  assert.deepEqual({ ...(await one) }, { n: 1 });
  assert.deepEqual(
    (await every).map(({ n }) => n),
    [1, 2],
  );
  assert.equal(await none, undefined);
});

test('a read that fails rejects, and does not throw at the call', async () => {
  const { database } = databaseWithNumbers();
  for (const read of [database.get, database.all]) {
    const reading = read('SELECT n FROM nowhere');
    await assert.rejects(reading, /no such table: nowhere/);
  }
  await database.close();
  for (const read of [database.get, database.all]) {
    const reading = read('SELECT 1');
    await assert.rejects(reading, /database is not open/);
  }
});

test('a read with a value is refused, however the statement names it', async () => {
  const { database } = databaseWithNumbers();
  for (const read of [database.get, database.all]) {
    for (const sql of ['SELECT n FROM numbers WHERE n = $1', 'SELECT n FROM numbers WHERE n = ?']) {
      const reading = read(sql, 1);
      await assert.rejects(reading, /takes no values on SQLite/);
    }
  }
});

for (const sql of [
  'INSERT INTO numbers VALUES (3) RETURNING n',
  'UPDATE numbers SET n = 3 RETURNING n',
  'DELETE FROM numbers RETURNING n',
  'CREATE TABLE others (n INTEGER) STRICT',
  'PRAGMA user_version = 3',
]) {
  test(`a read that would write is refused and changes nothing: ${sql}`, async () => {
    const { sqlite, database, count } = databaseWithNumbers();
    const contents = () => [
      sqlite.all('SELECT n FROM numbers ORDER BY n').map(({ n }) => n),
      sqlite.all('SELECT name FROM sqlite_schema').map(({ name }) => name),
      sqlite.get('PRAGMA user_version')?.user_version,
    ];
    for (const read of [database.get, database.all]) {
      const reading = read(sql);
      await assert.rejects(reading, /attempt to write a readonly database/);
      assert.deepEqual(contents(), [[1, 2], ['numbers'], 0]);
    }

    // The migrations and the backup use the same connection.
    sqlite.run('INSERT INTO numbers VALUES (?)', 3);
    assert.equal(count(), 3);
  });
}

test('the connection still writes after a read', async () => {
  const { sqlite, database, count } = databaseWithNumbers();
  await database.get(COUNT);
  sqlite.run('DELETE FROM numbers');
  assert.equal(count(), 0);
});

test('run, exec and transaction reject, say why and change nothing', async () => {
  const { database, count } = databaseWithNumbers();
  const reason = /The server writes only on PostgreSQL/;
  let has_run = false;

  const running = database.run('INSERT INTO numbers VALUES (3)');
  await assert.rejects(running, reason);
  const executing = database.exec('INSERT INTO numbers VALUES (3); DELETE FROM numbers;');
  await assert.rejects(executing, reason);
  const transacting = database.transaction(async () => {
    has_run = true;
  });
  await assert.rejects(transacting, reason);

  assert.equal(has_run, false);
  assert.equal(count(), 2);
});

test('closing it closes the connection', async () => {
  const { sqlite, database } = databaseWithNumbers();
  await database.close();
  assert.throws(() => sqlite.get('SELECT 1'), /database is not open/);
});
