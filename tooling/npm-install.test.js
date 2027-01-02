// What an install may do: `.npmrc`, the `allowScripts` list in package.json, the installs
// of CI and of `scripts/`, and the commit hook. The list needs
// the npm of Node 26.3 or later, and the npm that comes with Node 22 reads neither `.npmrc`
// setting here, so CI's install also says `--ignore-scripts`, which every npm reads.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const repository_root = join(import.meta.dirname, '..');
const read = (...path) => readFileSync(join(repository_root, ...path), 'utf8');
const { allowScripts, scripts } = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
// The deploy's checks run on files with no .git beside them, as a downloaded copy has none.
const is_clone = existsSync(join(repository_root, '.git'));

// The `npm ci`, `npm install` and `npm i` commands in every file of a folder, comments aside.
const installsIn = (...folder) =>
  readdirSync(join(repository_root, ...folder)).flatMap(
    (name) =>
      read(...folder, name)
        .replace(/^\s*(#|\/\/).*$/gm, '')
        .match(/\bnpm (ci|i|install)\b[^\n\r)&|;]*/g) ?? [],
  );

test('npm waits seven days for a new version and stops at an install script nobody ruled on', () => {
  const settings = read('.npmrc')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'));

  assert.deepEqual(settings, ['min-release-age=7', 'strict-allow-scripts=true']);
});

test('no package may run an install script, and each one that has one is named', () => {
  const with_scripts = Object.entries(lock.packages)
    .filter(([, entry]) => entry.hasInstallScript)
    .map(([path]) => path.split('node_modules/').at(-1));

  assert.deepEqual(Object.keys(allowScripts).sort(), [...new Set(with_scripts)].sort());
  assert.ok(Object.values(allowScripts).every((is_allowed) => is_allowed === false));
});

test('every install in CI is `npm ci` without install scripts', () => {
  assert.deepEqual(installsIn('.github', 'workflows'), ['npm ci --ignore-scripts']);
});

test('every install in `scripts/` is `npm ci` without install scripts', () => {
  const installs = installsIn('scripts');

  assert.ok(installs.length > 0);
  for (const install of installs) {
    assert.match(install, /^npm ci .*--ignore-scripts\b/);
  }
});

// `--ignore-scripts` and `allowScripts` leave this one out of account differently: the first
// skips it, the second does not cover the repository's own scripts.
test('installing the repository installs the commit hook', () => {
  assert.equal(scripts.prepare, 'node tooling/install-hooks.js');
});

// Git on Linux and macOS skips a hook that is not executable. Windows keeps no such bit on
// disk, so it is read from what git records.
test('git records the commit hook as executable', { skip: !is_clone }, () => {
  const recorded = execFileSync('git', ['ls-files', '--stage', '.githooks/pre-commit'], {
    cwd: repository_root,
    encoding: 'utf8',
  });

  assert.match(recorded, /^100755 /);
});
