import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test, type TestContext } from 'node:test';

const CONTAINER_URL = 'https://account1.blob.core.windows.net/backups';

/** Starts the real server in a folder of its own, and stops it once `isEnough` says so of what it wrote. */
async function outputOfAStart(
  t: TestContext,
  settings: Record<string, string>,
  isEnough: (written: string) => boolean,
) {
  const DATA_DIR = await mkdtemp(join(tmpdir(), 'topupjar-start-'));
  const server = spawn(
    process.execPath,
    ['--import', 'tsx', join(import.meta.dirname, 'index.ts')],
    {
      // With no identity a backup fails before it reaches for the network.
      env: {
        ...process.env,
        ...{ DATA_DIR, DATABASE_PATH: '', HOST: '', PORT: '0', PUBLIC_URL: '' },
        ...{ BACKUP_CONTAINER_URL: '', IDENTITY_ENDPOINT: '', IDENTITY_HEADER: '' },
        ...settings,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60_000,
    },
  );
  const has_ended = new Promise((resolve) => server.once('close', resolve));
  t.after(() => rm(DATA_DIR, { recursive: true }));

  let written = '';
  const stopWhenEnough = (line: string) => {
    written += `${line}\n`;
    if (isEnough(written)) server.kill();
  };
  for (const stream of [server.stdout, server.stderr]) {
    createInterface({ input: stream }).on('line', stopWhenEnough);
  }
  await has_ended;
  return written;
}

test('the server says as it starts that the database is not backed up', async (t) => {
  const written = await outputOfAStart(t, {}, (text) => text.includes('is not backed up'));
  assert.match(written, /Top Up Jar is listening on/);
  assert.match(written, /not backed up: BACKUP_CONTAINER_URL is not set\./);
});

test('the server tries a backup as it starts, and stays up when it fails', async (t) => {
  const written = await outputOfAStart(t, { BACKUP_CONTAINER_URL: CONTAINER_URL }, (text) =>
    text.includes('No access token'),
  );
  assert.ok(written.includes(`The database is backed up once a day to ${CONTAINER_URL}.`), written);
  assert.match(written, /No access token: the server has no managed identity\./);
});
