import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { readBuildId } from './file-build-id.ts';

test('reads the build that was packaged, and none where nothing was', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'topupjar-build-id-'));
  t.after(() => rm(folder, { recursive: true }));
  const path = join(folder, 'build-id');

  assert.equal(readBuildId(path), undefined);
  await writeFile(path, 'a-build\n');
  assert.equal(readBuildId(path), 'a-build');
  assert.throws(() => readBuildId(folder));
});
