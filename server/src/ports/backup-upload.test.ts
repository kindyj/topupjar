import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import express from 'express';

import { azureBackupStore } from './azure-backup-store.ts';
import { fileSnapshots } from './file-snapshots.ts';
import { fixedClock } from './fixed-clock.ts';
import { openSqliteDatabase } from './sqlite-database.ts';

interface Upload {
  content_length: string | undefined;
  transfer_encoding: string | undefined;
  bytes: Buffer;
}

/** A store on this machine, reached with the real `fetch`, which keeps the uploads that finished. */
async function startStore(t: TestContext) {
  const uploads: Upload[] = [];
  const app = express();
  // Express answers HEAD with it too.
  app.get('/backups/:name', (_request, response) => {
    response.status(404).set('x-ms-error-code', 'BlobNotFound').end();
  });
  app.put('/backups/:name', async (request, response) => {
    const chunks: Buffer[] = [];
    try {
      for await (const chunk of request) chunks.push(chunk);
    } catch {
      return; // The sender broke off.
    }
    uploads.push({
      content_length: request.get('content-length'),
      transfer_encoding: request.get('transfer-encoding'),
      bytes: Buffer.concat(chunks),
    });
    response.status(201).end();
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const store = azureBackupStore({
    container_url: `http://127.0.0.1:${port}/backups`,
    identity: { accessToken: async () => 'not.a.token' },
    clock: fixedClock('2026-01-02T03:04:05.000Z'),
  });
  return { store, uploads };
}

test('a whole snapshot arrives though the disk changes its modified time meanwhile', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-upload-'));
  const database = openSqliteDatabase(join(folder, 'live.db'));
  t.after(async () => {
    database.close();
    await rm(folder, { recursive: true });
  });
  database.exec('CREATE TABLE notes (words TEXT) STRICT');
  // More than one read of the file.
  database.run('INSERT INTO notes VALUES (?)', 'words '.repeat(100_000));
  const snapshots = fileSnapshots({ database, folder });
  const { store, uploads } = await startStore(t);

  const backup = await store.open('a.db');
  const snapshot = await snapshots.take();
  const [name = assert.fail()] = (await readdir(folder)).filter((file) => file !== 'live.db');
  const path = join(folder, name);
  // As a network disk does when it settles the time of a file just written.
  const { mtimeMs } = await stat(path);
  await utimes(path, new Date(mtimeMs + 5000), new Date(mtimeMs + 5000));
  await backup.save(snapshot);

  const [{ content_length, transfer_encoding, bytes } = assert.fail()] = uploads;
  const { size } = await stat(path);
  assert.ok(size > 600_000);
  assert.deepEqual([content_length, transfer_encoding], [String(size), undefined]);
  const uploaded_path = join(folder, 'uploaded.db');
  await writeFile(uploaded_path, bytes);
  const uploaded = openSqliteDatabase(uploaded_path);
  assert.equal(uploaded.get('PRAGMA integrity_check')?.integrity_check, 'ok');
  assert.equal(uploaded.get('SELECT length(words) AS n FROM notes')?.n, 600_000);
  uploaded.close();
});

for (const { name, size_bytes } of [
  { name: 'shorter', size_bytes: 11 },
  { name: 'longer', size_bytes: 9 },
]) {
  test(`a snapshot ${name} than it said is a failed backup, not a damaged one`, async (t) => {
    const { store, uploads } = await startStore(t);
    const backup = await store.open('a.db');
    await assert.rejects(
      backup.save({ size_bytes, read: () => new Blob(['a database']).stream() }),
      /could not be reached \(UND_ERR_REQ_CONTENT_LENGTH_MISMATCH\)/,
    );
    assert.deepEqual(uploads, []);
  });
}

test('a snapshot that cannot be read fails the backup by the name of the cause', async (t) => {
  const { store, uploads } = await startStore(t);
  const backup = await store.open('a.db');
  const read = () =>
    new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new DOMException('/a/path', 'NotReadableError'));
      },
    });
  await assert.rejects(backup.save({ size_bytes: 10, read }), /\(NotReadableError\)/);
  assert.deepEqual(uploads, []);
});
