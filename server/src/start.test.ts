import assert from 'node:assert/strict';
import { spawn, type ChildProcess, type ChildProcessByStdio } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { test, type TestContext } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

import { healthReplySchema } from '@topupjar/shared';

const CONTAINER_URL = 'https://account1.blob.core.windows.net/backups';
const REPOSITORY_ROOT = join(import.meta.dirname, '..', '..');

/** A folder for one test. When the test ends its servers are stopped, and then it is deleted. */
async function setUp(t: TestContext) {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-start-'));
  const servers: ChildProcess[] = [];
  t.after(async () => {
    for (const server of servers) {
      const has_ended = server.exitCode === null && once(server, 'exit');
      server.kill();
      await has_ended;
    }
    await rm(folder, { recursive: true, maxRetries: 5 });
  });
  const data_folder = join(folder, 'data');
  await mkdir(data_folder);

  const start = (settings: Record<string, string> = {}, root = REPOSITORY_ROOT) => {
    const index = join(root, 'server', 'src', 'index.ts');
    const server = spawn(process.execPath, ['--import', 'tsx', index], {
      // With no identity a backup fails before it reaches for the network.
      env: {
        ...process.env,
        ...{ DATA_DIR: data_folder, DATABASE_PATH: '', HOST: '', PORT: '0', PUBLIC_URL: '' },
        ...{ BACKUP_CONTAINER_URL: '', IDENTITY_ENDPOINT: '', IDENTITY_HEADER: '' },
        ...settings,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    servers.push(server);
    return watch(server);
  };
  return { folder, data_folder, start };
}

/** Follows what a server writes. */
function watch(server: ChildProcessByStdio<null, Readable, Readable>) {
  let written = '';
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding('utf8').on('data', (text: string) => (written += text));
  }

  /** What the server has written, once that matches. */
  const waitFor = async (pattern: RegExp) => {
    for (let tries = 0; tries < 600; tries += 1) {
      const found = pattern.exec(written);
      if (found) return found;
      if (server.exitCode !== null) break;
      await wait(100);
    }
    return assert.fail(`${pattern} was not written:\n${written}`);
  };
  const readHealth = async () => {
    const [, port] = await waitFor(/port: (\d+)/);
    const response = await fetch(`http://127.0.0.1:${port}/api/health`);
    return healthReplySchema.parse(await response.json());
  };
  return { waitFor, readHealth };
}

test('the server says as it starts that the database is not backed up', async (t) => {
  const { waitFor } = (await setUp(t)).start();
  await waitFor(/Top Up Jar is listening on/);
  await waitFor(/not backed up: BACKUP_CONTAINER_URL is not set\./);
});

test('the server tries a backup as it starts, and stays up when it fails', async (t) => {
  const { waitFor, readHealth } = (await setUp(t)).start({ BACKUP_CONTAINER_URL: CONTAINER_URL });
  await waitFor(/backed up once a day to https:\/\/account1\.blob\.core\.windows\.net\/backups\./);
  await waitFor(/No access token: the server has no managed identity\./);
  // Long enough for a server that ends itself over the failure to be gone.
  await wait(500);
  assert.equal((await readHealth()).status, 'ok');
});

test('the server removes the snapshot a stopped one left, though backups are off', async (t) => {
  const { data_folder, start } = await setUp(t);
  await writeFile(join(data_folder, 'backup-snapshot-left.db'), 'half a file');
  await start().waitFor(/is not backed up/);
  for (let tries = 0; tries < 50 && (await readdir(data_folder)).length > 1; tries += 1) {
    await wait(100);
  }
  assert.deepEqual(await readdir(data_folder), ['topupjar.db']);
});

test('the server names the build in the file beside it, and none without one', async (t) => {
  // A copy, so that no file is put in the repository.
  const { folder: root, start } = await setUp(t);
  await cp(import.meta.dirname, join(root, 'server', 'src'), { recursive: true });
  await writeFile(join(root, 'package.json'), '{ "type": "module" }');
  await symlink(join(REPOSITORY_ROOT, 'node_modules'), join(root, 'node_modules'), 'junction');

  assert.equal((await start({}, root).readHealth()).build_id, undefined);
  await writeFile(join(root, 'build-id'), 'a-build\n');
  assert.equal((await start({}, root).readHealth()).build_id, 'a-build');
});
