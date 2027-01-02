import assert from 'node:assert/strict';
import { test } from 'node:test';

import { errorReplySchema } from '@topupjar/shared';

import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { sqliteReads } from './ports/sqlite-reads.ts';
import { startTestServer } from './testing/test-server.ts';

test('every answer tells the browser to be strict', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-powered-by'), null);
});

test('a site opened without https is not told to insist on it', async (t) => {
  const server = await startTestServer({}, { public_url: 'http://127.0.0.1:3000' });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.headers.get('strict-transport-security'), null);
});

test('an unknown path below /api answers 404 as JSON', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.api('GET', '/nothing-here');

  assert.equal(response.status, 404);
  assert.deepEqual(errorReplySchema.parse(await response.json()), { error: 'Not found.' });
});

test('says no-store when a route throws', async (t) => {
  const closed_database = sqliteReads(openSqliteDatabase(':memory:'));
  await closed_database.close();
  const server = await startTestServer({ database: closed_database });
  t.after(server.stop);

  const response = await server.request('/api/health');

  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('a body that is not JSON answers 400 and logs nothing', async (t) => {
  const server = await startTestServer();
  t.after(server.stop);

  const response = await server.request('/api/health', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"half',
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'That request could not be read.' });
  assert.deepEqual(server.logged_errors, []);
});
