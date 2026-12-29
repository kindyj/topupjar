// Proves the rule file deletes backups after 90 days and nothing else. It cannot tell
// whether Azure holds the rule. docs/hosting.md, "Backing up the database", gives the days.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const rule_file = join(import.meta.dirname, '..', 'azure', 'backup-retention.json');

test('one rule is on, and it deletes a backup 90 days after it was made', () => {
  const { rules } = JSON.parse(readFileSync(rule_file, 'utf8'));
  assert.equal(rules.length, 1);
  const [{ enabled, type, definition }] = rules;
  assert.deepEqual([enabled, type], [true, 'Lifecycle']);
  assert.deepEqual(definition, {
    filters: { blobTypes: ['blockBlob'] },
    actions: { baseBlob: { delete: { daysAfterCreationGreaterThan: 90 } } },
  });
});
