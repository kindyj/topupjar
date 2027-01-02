// Pins what `eslint.app.json` lets each file use. The list is written out again here, so a change to
// it takes a change here too. `lint-allowances.test.js` reads its expectation from the list itself.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import { readAppList } from '../eslint.config.js';
import { GLOBAL, IMPORT, PROPERTY, SYNTAX, linter } from './lint-snippets.js';

const reportedRules = linter();

const MAY_USE = {
  'server/src/ports/azure-backup-store.ts': ['fetch'],
  'server/src/ports/managed-identity.ts': ['fetch', 'error-without-cause'],
  'server/src/ports/sqlite-database.ts': ['node:sqlite'],
  'server/src/ports/system-clock.ts': ['clock'],
  'server/src/start.test.ts': ['fetch'],
  'server/src/testing/test-server.ts': ['fetch'],
};

const NEIGHBOURS = [
  'server/src/testing/seed.ts',
  'server/src/ports/backup-upload.test.ts',
  'server/src/ports/clock.ts',
  'server/src/ports/sqlite-reads.ts',
  'server/src/ports/backup-store.ts',
  'server/src/backups/daily-backup.ts',
  'server/src/ledger/holds.ts',
  'shared/src/health.ts',
];

/** Code, the name that lets a file hold it, and the rule that reports it in any other file. */
const KEPT_BEHIND_INTERFACES = [
  ["export const reply = fetch('/');", 'fetch', GLOBAL],
  ["export const reply = globalThis.fetch('/');", 'fetch', PROPERTY],
  ["export const http = import('node:http');", 'node:http', SYNTAX],
  ["export { createServer } from 'node:http';", 'node:http', IMPORT],
  ['export const now = Date.now();', 'clock', PROPERTY],
  ['export const now = new Date();', 'clock', SYNTAX],
  ['export const now = performance.now();', 'clock', GLOBAL],
  ["export { DatabaseSync } from 'node:sqlite';", 'node:sqlite', IMPORT],
  ["export const sqlite = import('node:sqlite');", 'node:sqlite', SYNTAX],
  ["export { Pool } from 'pg';", 'pg', IMPORT],
  [
    'try {\n  go();\n} catch (error) {\n  throw new Error(String(error));\n}',
    'error-without-cause',
    'preserve-caught-error',
  ],
];

test('eslint.app.json lets these files use these names, and holds nothing else', () => {
  assert.deepEqual(readAppList(join(import.meta.dirname, '..')), { allow: MAY_USE, ban: {} });
});

const FILES = [...Object.entries(MAY_USE), ...NEIGHBOURS.map((path) => [path, []])];
for (const [path, names] of FILES) {
  test(`${path} may use ${names.length ? `${names.join(' and ')}, and nothing else` : 'none of it'}`, async () => {
    for (const [code, name, rule] of KEPT_BEHIND_INTERFACES) {
      const expected = names.includes(name) ? [] : [rule];
      assert.deepEqual(await reportedRules(code, path), expected, code);
    }
  });
}
