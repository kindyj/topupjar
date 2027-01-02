// Proves that the files beside those in `eslint.app.json` are let off nothing, so letting one of
// them off takes a change here too. `lint-allowances.test.js` proves what each listed file may use.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GLOBAL, IMPORT, PROPERTY, SYNTAX, linter } from './lint-snippets.js';

const reportedRules = linter();

const KEPT_BEHIND_INTERFACES = [
  ["export const reply = fetch('/');", GLOBAL],
  ["export const reply = globalThis.fetch('/');", PROPERTY],
  ["export const http = import('node:http');", SYNTAX],
  ['export const now = Date.now();', PROPERTY],
  ['export const now = new Date();', SYNTAX],
  ['export const now = performance.now();', GLOBAL],
  ["export { DatabaseSync } from 'node:sqlite';", IMPORT],
  ["export const sqlite = import('node:sqlite');", SYNTAX],
];

const NEIGHBOURS = [
  'server/src/testing/seed.ts',
  'server/src/ports/clock.ts',
  'server/src/ports/database.ts',
  'server/src/ports/backup-store.ts',
  'server/src/backups/daily-backup.ts',
  'server/src/ledger/holds.ts',
  'shared/src/health.ts',
];

for (const path of NEIGHBOURS) {
  test(`${path} is let off nothing`, async () => {
    for (const [code, rule] of KEPT_BEHIND_INTERFACES) {
      assert.deepEqual(await reportedRules(code, path), [rule], code);
    }
  });
}
