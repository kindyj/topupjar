import assert from 'node:assert/strict';
import { test } from 'node:test';

import { healthReplySchema } from '@topupjar/shared';

import { MIGRATIONS } from '../migrations.ts';
import { openTestDatabase } from '../testing/test-database.ts';
import { startTestServer, TEST_NOW } from '../testing/test-server.ts';

test('answers ok with the time from the clock', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 200);
  assert.deepEqual(healthReplySchema.parse(await response.json()), {
    status: 'ok',
    checked_at: TEST_NOW,
  });
});

test('names the build that is running', async (t) => {
  const server = await startTestServer({}, { build_id: 'a-build' });
  t.after(server.stop);

  const reply = healthReplySchema.parse(await (await server.request('/api/health')).json());

  assert.equal(reply.build_id, 'a-build');
});

test('fails when the database does not answer', async (t) => {
  const closed_database = await openTestDatabase({ migrations: MIGRATIONS });
  await closed_database.close();
  const server = await startTestServer({ database: closed_database });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Something went wrong. Try again.' });
  assert.equal(server.logged_errors.length, 1);
  assert.match(String(server.logged_errors[0]), /Cannot use a pool after calling end/);
});
