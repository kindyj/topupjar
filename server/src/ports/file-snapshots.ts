import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, type ReadStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';

import type { Snapshots } from './snapshots.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

const NAME_START = 'backup-snapshot-';

interface FileSnapshotOptions {
  database: SqliteDatabase;
  /** Where the file is written. Each server gives its own a name nobody else uses. */
  folder: string;
}

/**
 * Snapshots written by SQLite's `VACUUM INTO`, which is consistent and works with any journal mode.
 * https://www.sqlite.org/lang_vacuum.html#vacuuminto
 *
 * The server answers nothing while SQLite writes the file. `backup` in node:sqlite would let it, but
 * came in Node 22.16, and package.json allows older ones.
 */
export function fileSnapshots({ database, folder }: FileSnapshotOptions): Snapshots {
  // Not the process's number: two containers that share the disk can both have the same one.
  const own_name = `${NAME_START}${randomUUID()}.db`;
  const path = join(folder, own_name);
  const open_files = new Set<ReadStream>();

  async function remove() {
    // `fetch` leaves the file open when it cannot connect.
    for (const file of open_files) file.destroy();
    await rm(path, { force: true });
  }

  function read() {
    const file = createReadStream(path);
    open_files.add(file);
    file.once('close', () => open_files.delete(file));
    return Readable.toWeb(file);
  }

  return {
    async take() {
      // SQLite refuses to write over a file, such as one that could not be removed.
      await remove();
      await mkdir(folder, { recursive: true });
      database.run('VACUUM INTO ?', path);
      const { size } = await stat(path);
      return {
        size_bytes: size,
        // Not a Blob from `openAsBlob`: that cannot be read once the file's modified time changes, and
        // a network disk can change it after the file is written.
        read,
      };
    },
    remove,
    async removeLeftovers() {
      if (!existsSync(folder)) return;
      const names = await readdir(folder);
      const leftovers = names.filter((name) => name.startsWith(NAME_START) && name !== own_name);
      await Promise.all(leftovers.map((name) => rm(join(folder, name), { force: true })));
    },
  };
}
