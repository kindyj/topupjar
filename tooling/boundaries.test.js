// Proves the import rules fire, by running the real configuration on the small tree in
// fixtures/boundaries. The tree has its own package.json in each workspace, to say what that
// workspace declares. The packages themselves are the ones installed for the repository.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const DEPCRUISE = join('node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');

test('reports each forbidden import, and only those', () => {
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [
      join(repository_root, DEPCRUISE),
      ...['server', 'shared'],
      ...['--config', join(repository_root, '.dependency-cruiser.js')],
      ...['--output-type', 'json'],
    ],
    { cwd: join(import.meta.dirname, 'fixtures', 'boundaries'), encoding: 'utf8' },
  );
  assert.equal(stderr, '');

  const violations = JSON.parse(stdout).summary.violations.map(
    // A package's file is named by the import as written, not by where npm happened to put it.
    ({ rule, from, to, unresolvedTo }) =>
      `${rule.name}: ${from} -> ${to.includes('node_modules/') ? unresolvedTo : to}`,
  );
  assert.deepEqual(violations.sort(), [
    'no-feature-internals: server/src/ledger/routes.ts -> server/src/accounts/queries.ts',
    'no-port-implementation: server/src/app.ts -> server/src/ports/system-clock.ts',
    'no-port-implementation: server/src/ledger/clocks.ts -> server/src/ports/clock.ts',
    'no-port-implementation: server/src/ledger/clocks.ts -> server/src/ports/file-clock.ts',
    'no-port-implementation: server/src/ledger/clocks.ts -> server/src/ports/postgres/index.ts',
    'no-port-implementation: server/src/ledger/clocks.ts -> server/src/ports/postgres/migrate.ts',
    'no-port-implementation: server/src/ledger/clocks.ts -> server/src/ports/system-clock.ts',
    'no-undeclared-package: server/src/ledger/packages.ts -> typescript',
    'no-undeclared-package: shared/src/packages.ts -> express',
    'no-unresolvable: server/src/ledger/routes.ts -> ./missing.ts',
    'shared-stands-alone: shared/src/health.ts -> server/src/ports/clock.ts',
  ]);
});
