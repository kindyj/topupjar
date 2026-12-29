// Proves no workflow can deploy: a deploy is run by hand, as docs/hosting.md says.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const WORKFLOWS = join(import.meta.dirname, '..', '.github', 'workflows');

test('no workflow runs the deploy script, signs in to Azure or calls az', () => {
  const names = readdirSync(WORKFLOWS);
  assert.ok(names.includes('ci.yml'));
  for (const name of names) {
    const workflow = readFileSync(join(WORKFLOWS, name), 'utf8');
    assert.doesNotMatch(workflow, /deploy\.sh|azure\/|\baz /i, name);
  }
});
