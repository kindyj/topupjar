// Proves scripts/deploy.sh uploads nothing when a check before the upload fails.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { scratchClone } from './deploy-scratch-clone.js';
import { appSettings } from './deploy-scratch-settings.js';

/** Runs a deploy that must stop with this message, upload nothing and leave nothing behind. */
async function assertNothingUploaded(clone, settings, message) {
  const { status, output } = await clone.deploy(settings);
  assert.equal(status, 1, output);
  assert.match(output, message);
  assert.equal(clone.uploaded(), undefined);
  assert.deepEqual(clone.leftovers(), []);
  return output;
}

describe('uploads nothing when', { concurrency: true }, () => {
  test('this copy of the script is not the one on main', async (t) => {
    const clone = await scratchClone(t);
    await clone.shell('echo "# changed" >>scripts/deploy.sh');
    await assertNothingUploaded(clone, {}, /REFUSED: this copy of scripts\/deploy.sh is not/);
  });

  // Each row: the test's name, what the stand-ins answer, and the message.
  for (const [reason, settings, message] of [
    ['GitHub cannot be read', { GITHUB: 'missing.git' }, /could not read main from https:\/\/git/],
    ['az is signed out', { SIGNED_OUT: 'yes' }, /DEPLOY FAILED/],
    ['az names no subscription', { SUBSCRIPTION: '' }, /az is not signed in/],
    [
      'the web app of that name is another one',
      { WEB_APP: 'topupjar-1.azurewebsites.net true' },
      /REFUSED: the web app topupjar in this subscription is not the one/,
    ],
    [
      'the web app does not serve the domain',
      { WEB_APP: 'topupjar.azurewebsites.net false' },
      /REFUSED: the web app topupjar in this subscription is not the one/,
    ],
    ['the plan is at its memory limit', { MEMORY: '85.0' }, /limit for a deploy is 85%/],
    ['the memory figure is missing', { MEMORY: '' }, /could not read the memory use/],
    ['HOST is wrong', { HOST_SETTING: '' }, /REFUSED: HOST must be/],
    ['DATA_DIR is wrong', { DATA_DIR_SETTING: 'data' }, /REFUSED: DATA_DIR must be/],
    ['DATABASE_PATH is wrong', { DATABASE_PATH_SETTING: '' }, /REFUSED: DATABASE_PATH must be/],
    ['Azure would build the zip', { BUILD_SETTING: 'true' }, /REFUSED: SCM_DO_BUILD_DURING_DEP/],
    [
      'PUBLIC_URL is another address',
      { PUBLIC_URL_SETTING: 'https://www.topupjar.com' },
      /REFUSED: PUBLIC_URL must be https:\/\/topupjar.com\./,
    ],
    ['PUBLIC_URL is missing', { PUBLIC_URL_SETTING: '' }, /REFUSED: PUBLIC_URL must be/],
    ['the startup command cannot be read', { CONFIG_SHOW_FAILS: 'yes' }, /could not read the web/],
    ['a startup command is set', { STARTUP_COMMAND: 'npm start' }, /has a startup command/],
    ['the direct address answers', { DIRECT_BEFORE: '200' }, /REFUSED: .* did not answer 403/],
    [
      'the checks change a committed file',
      { DURING_TESTS: 'echo changed >"$EXPORTED/content.txt"' },
      /changed a committed file/,
    ],
    ['a check fails', { DURING_TESTS: 'exit 1' }, /DEPLOY FAILED/],
    [
      'the package is of another commit',
      { PACKAGED_COMMIT: '1111111111111111111111111111111111111111' },
      /the package is build 1{40}-new, not commit/,
    ],
    [
      'main moves on GitHub during the tests',
      { DURING_TESTS: 'git push -q origin unreviewed:main' },
      /REFUSED: main on GitHub is no longer at \w+/,
    ],
    [
      'GitHub cannot be read again after the tests',
      { DURING_TESTS: 'mv ../origin.git ../moved.git' },
      /REFUSED: main on GitHub is no longer at \w+, or could not be read/,
    ],
    [
      'the run is stopped after packaging',
      { AFTER_PACKAGING: 'kill -TERM $PPID' },
      /DEPLOY FAILED/,
    ],
    ["Azure's record cannot be read", { RECORD_UNREADABLE: 'yes' }, /DEPLOY FAILED/],
  ]) {
    test(reason, async (t) => {
      await assertNothingUploaded(await scratchClone(t), settings, message);
    });
  }

  // Each row: what the setting is, and its value. `undefined` is a setting that is not there.
  for (const [what, value] of [
    ['missing', undefined],
    ['empty', ''],
    ['only spaces', '   '],
    ['null', null],
  ]) {
    for (const [name, message] of [
      ['VISITOR_HEADER', /REFUSED: VISITOR_HEADER must be set/],
      ['BACKUP_CONTAINER_URL', /REFUSED: BACKUP_CONTAINER_URL is not set.*--before-backups/],
    ]) {
      test(`${name} is ${what}`, async (t) => {
        const settings = appSettings({ [name]: value });
        const output = await assertNothingUploaded(await scratchClone(t), settings, message);
        // The query itself must not fail on the value, which would refuse for the wrong reason.
        assert.doesNotMatch(output, /Error:/);
      });
    }
  }

  for (const [what, value] of [
    ['only a tab and a line end', '\t\n'],
    ['not an https address', 'none'],
  ]) {
    test(`BACKUP_CONTAINER_URL is ${what}`, async (t) => {
      const settings = appSettings({ BACKUP_CONTAINER_URL: value });
      const message = /REFUSED: BACKUP_CONTAINER_URL is not set/;
      await assertNothingUploaded(await scratchClone(t), settings, message);
    });
  }

  for (const args of [
    ['unreviewed'],
    ['--dryrun'],
    ['--dry-run', 'unreviewed', 'more'],
    ['--before-backups', 'unreviewed'],
  ]) {
    test(`the options are ${args.join(' ')}`, async (t) => {
      const { deploy, uploaded } = await scratchClone(t);
      const { status, output } = await deploy({}, args);
      assert.equal(status, 2, output);
      assert.equal(uploaded(), undefined);
    });
  }
});

describe('the settings that are only counted', { concurrency: true }, () => {
  test('are never asked for, and their values are never printed', async (t) => {
    const { deploy, noted } = await scratchClone(t);
    const settings = appSettings({
      VISITOR_HEADER: 'Marker-Header',
      BACKUP_CONTAINER_URL: 'marker-address',
    });
    const { output } = await deploy(settings, ['--dry-run']);
    assert.match(output, /WOULD REFUSE: BACKUP_CONTAINER_URL/);
    assert.doesNotMatch(output, /marker/i);
    const calls = noted('az-calls').filter((call) =>
      /VISITOR_HEADER|BACKUP_CONTAINER_URL/.test(call),
    );
    assert.equal(calls.length, 2, calls.join('\n'));
    for (const call of calls) assert.match(call, /--query length\(\[\?/);
  });
});

describe('a dry run', { concurrency: true }, () => {
  test('uploads nothing, and leaves only the zip', async (t) => {
    const { deploy, uploaded, leftovers } = await scratchClone(t);
    const { status, output } = await deploy({}, ['--dry-run']);
    assert.equal(status, 0, output);
    assert.equal(uploaded(), undefined);
    assert.deepEqual(leftovers(), ['app.zip']);
  });

  test('lists every refusal, reaches the end and exits non-zero', async (t) => {
    const { deploy, uploaded } = await scratchClone(t);
    const settings = { HOST_SETTING: '', DIRECT_BEFORE: '200' };
    const { status, output } = await deploy(settings, ['--dry-run']);
    assert.equal(status, 1, output);
    assert.match(output, /WOULD REFUSE: HOST must be/);
    assert.match(output, /WOULD REFUSE: .* did not answer 403/);
    assert.match(output, /Dry run finished/);
    assert.match(output, /would have been refused for 2 reason/);
    assert.equal(uploaded(), undefined);
  });

  test('takes the flag for a time before the backups, before or after its own', async (t) => {
    const settings = appSettings({ BACKUP_CONTAINER_URL: undefined });
    for (const args of [
      ['--before-backups', '--dry-run'],
      ['--dry-run', '--before-backups'],
    ]) {
      const { deploy, uploaded } = await scratchClone(t);
      const { status, output } = await deploy(settings, args);
      assert.equal(status, 0, output);
      assert.equal(uploaded(), undefined);
    }
  });

  test('of another branch on GitHub packages that branch and says it is not main', async (t) => {
    const { shell, deploy, uploaded, leftovers } = await scratchClone(t);
    const unreviewed = await shell('git rev-parse unreviewed');
    const { status, output } = await deploy({}, ['--dry-run', 'unreviewed']);
    assert.equal(status, 1, output);
    assert.match(output, new RegExp(`Commit ${unreviewed}`));
    assert.match(output, /WOULD REFUSE: unreviewed is not main/);
    assert.match(output, /would have been refused for 1 reason/);
    assert.equal(uploaded(), undefined);
    assert.deepEqual(leftovers(), ['app.zip']);
  });
});
