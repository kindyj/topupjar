// Proves that no workflow holds one of the ways to deploy listed here: a deploy is run by
// hand, as docs/hosting.md says.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const WORKFLOWS = join(import.meta.dirname, '..', '.github', 'workflows');
const DEPLOYS = /deploy\.sh|azure\/|\baz |azurewebsites|management\.azure\.com/i;

test('no workflow runs the deploy script, uses an Azure action, calls az or reaches the host', () => {
  const names = readdirSync(WORKFLOWS);
  assert.ok(names.includes('ci.yml'));
  for (const name of names) {
    assert.doesNotMatch(readFileSync(join(WORKFLOWS, name), 'utf8'), DEPLOYS, name);
  }
});

for (const line of [
  'run: bash scripts/deploy.sh',
  'uses: azure/login@0000000000000000000000000000000000000000',
  'run: az webapp show',
  'run: curl https://topupjar.scm.azurewebsites.net/',
  'run: curl https://management.azure.com/',
]) {
  test(`a workflow with "${line}" would be refused`, () => assert.match(line, DEPLOYS));
}
