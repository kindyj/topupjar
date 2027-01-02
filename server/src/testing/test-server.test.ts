import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MIGRATIONS } from '../migrations.ts';
import { startTestServer } from './test-server.ts';

test('a test server given a port that fetch refuses moves to one it can reach', async (t) => {
  const server = await startTestServer({}, { port: 10080 });
  t.after(server.stop);
  assert.equal((await server.request('/api/health')).status, 200);
});

test('a test server has its own PostgreSQL with the migrations, and closes it as it stops', async () => {
  const server = await startTestServer();

  const applied = await server.database
    .all('SELECT version FROM schema_migrations')
    .finally(server.stop);

  assert.equal(applied.length, MIGRATIONS.length);
  await assert.rejects(server.database.get('SELECT 1'), /Cannot use a pool after calling end/);
});
