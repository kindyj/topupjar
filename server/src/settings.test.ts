import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSettings, SettingsError } from './settings.ts';

test('with nothing set, the server runs on this computer', () => {
  assert.deepEqual(parseSettings({}), {
    host: '127.0.0.1',
    port: 3000,
    data_dir: 'data',
    database_path: 'data/topupjar.db',
    public_url: 'http://127.0.0.1:3000',
    visitor_header: undefined,
    backup_container_url: undefined,
    identity_endpoint: undefined,
    identity_header: undefined,
  });
});

test('reads each setting, and the database follows the data folder', () => {
  const settings = parseSettings({
    HOST: '0.0.0.0',
    PORT: '8080',
    DATA_DIR: '/home/data',
    PUBLIC_URL: 'https://jar.example.test/',
    VISITOR_HEADER: 'CF-Connecting-IP',
    BACKUP_CONTAINER_URL: 'https://account1.blob.core.windows.net/daily-backups',
    IDENTITY_ENDPOINT: 'http://127.0.0.1:4141/msi/token',
    IDENTITY_HEADER: 'not-an-identity-header',
  });

  assert.deepEqual(settings, {
    host: '0.0.0.0',
    port: 8080,
    data_dir: '/home/data',
    database_path: '/home/data/topupjar.db',
    public_url: 'https://jar.example.test',
    visitor_header: 'CF-Connecting-IP',
    backup_container_url: 'https://account1.blob.core.windows.net/daily-backups',
    identity_endpoint: 'http://127.0.0.1:4141/msi/token',
    identity_header: 'not-an-identity-header',
  });
});

test('a database path of its own wins over the data folder', () => {
  const { database_path } = parseSettings({ DATA_DIR: 'data', DATABASE_PATH: 'elsewhere/jar.db' });
  assert.equal(database_path, 'elsewhere/jar.db');
});

test('a setting left empty counts as not set', () => {
  assert.equal(parseSettings({ PORT: '', VISITOR_HEADER: '' }).port, 3000);
});

test('names every setting that is wrong, and never its value', () => {
  const wrong = { PORT: '70000', PUBLIC_URL: 'jar.example.test', VISITOR_HEADER: 'two words' };

  assert.throws(
    () => parseSettings(wrong),
    (error) => {
      assert.ok(error instanceof SettingsError);
      assert.match(error.message, /PORT must be/);
      assert.match(error.message, /PUBLIC_URL must be/);
      assert.match(error.message, /VISITOR_HEADER must be/);
      assert.doesNotMatch(error.message, /70000|two words/);
      return true;
    },
  );
});

for (const address of [
  'http://account1.blob.core.windows.net/backups',
  'https://account1.blob.core.windows.net',
  'https://account1.blob.core.windows.net/backups/',
  'https://account1.blob.core.windows.net/backups?sig=a',
  'https://account1.blob.core.windows.net.example.com/backups',
  'https://example.com/backups',
]) {
  test(`refuses "${address}" as the container for backups, without repeating it`, () => {
    assert.throws(
      () => parseSettings({ BACKUP_CONTAINER_URL: address }),
      ({ message }: Error) =>
        message.startsWith('BACKUP_CONTAINER_URL must be') && !message.includes(address),
    );
  });
}
