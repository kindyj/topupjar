// Until the live site leaves SQLite a new table goes in both lists of migrations. `GOTCHAS.md` says
// how the SQLite entry is written.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { MIGRATIONS } from './migrations.ts';
import { openSqliteDatabase } from './ports/sqlite-database.ts';
import { migrate as migrateSqlite, MIGRATIONS as SQLITE_MIGRATIONS } from './sqlite-migrations.ts';
import { openTestDatabase } from './testing/test-database.ts';

/** What a column of each PostgreSQL type is on SQLite. The first use of another type adds it here. */
const SQLITE_TYPES = new Map([
  ['integer', 'INTEGER'],
  ['bigint', 'INTEGER'],
  ['boolean', 'INTEGER'],
  ['text', 'TEXT'],
  ['date', 'TEXT'],
  ['jsonb', 'TEXT'],
]);

const columnSchema = z.object({
  table_name: z.string(),
  column_name: z.string(),
  type: z.string(),
  is_nullable: z.enum(['YES', 'NO']),
});

type Column = z.infer<typeof columnSchema>;

/** A column as it is compared, such as `holds.app_id TEXT NOT NULL`. */
function describeColumn({ table_name, column_name, is_nullable }: Column, sqlite_type: string) {
  const rule = is_nullable === 'NO' ? ' NOT NULL' : '';
  return `${table_name}.${column_name} ${sqlite_type}${rule}`;
}

async function readPostgresColumns(migrations: readonly string[]): Promise<string[]> {
  const database = await openTestDatabase({ migrations });
  try {
    const rows = await database.all(
      `SELECT table_name, column_name, data_type AS type, is_nullable
       FROM information_schema.columns
       JOIN information_schema.tables USING (table_schema, table_name)
       WHERE table_type = 'BASE TABLE' AND table_name <> 'schema_migrations'
         AND table_schema NOT IN ('information_schema', 'pg_catalog')`,
    );
    return rows.map((row) => {
      const column = columnSchema.parse(row);
      const sqlite_type = SQLITE_TYPES.get(column.type);
      if (sqlite_type !== undefined) return describeColumn(column, sqlite_type);
      const name = `${column.table_name}.${column.column_name}`;
      throw new Error(`${name} is ${column.type}, which SQLITE_TYPES has no row for.`);
    });
  } finally {
    await database.close();
  }
}

function readSqliteColumns(migrations: readonly string[]): string[] {
  const database = openSqliteDatabase(':memory:');
  try {
    migrateSqlite(database, migrations);
    const rows = database.all(
      `SELECT tables.name AS table_name, columns.name AS column_name, columns.type,
         iif(columns."notnull", 'NO', 'YES') AS is_nullable
       FROM sqlite_schema AS tables, pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table'`,
    );
    return rows.map((row) => {
      const column = columnSchema.parse(row);
      return describeColumn(column, column.type);
    });
  } finally {
    database.close();
  }
}

/** The columns that only one of the two schemas has, or has with that type and that rule on null. */
async function findDifferences(
  migrations: readonly string[],
  sqlite_migrations: readonly string[],
) {
  const on_postgres = await readPostgresColumns(migrations);
  const on_sqlite = readSqliteColumns(sqlite_migrations);
  return {
    only_on_postgres: on_postgres.filter((column) => !on_sqlite.includes(column)).sort(),
    only_on_sqlite: on_sqlite.filter((column) => !on_postgres.includes(column)).sort(),
  };
}

test("the server's two lists of migrations make the same tables", async () => {
  assert.deepEqual(await findDifferences(MIGRATIONS, SQLITE_MIGRATIONS), {
    only_on_postgres: [],
    only_on_sqlite: [],
  });
});

// The server's own lists may be empty, so made-up ones prove what the comparison sees.

const APPS = `
  CREATE TABLE apps (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    wording JSONB,
    opened_on DATE,
    added_at_ms BIGINT NOT NULL
  );`;
const HOLDS = `
  CREATE TABLE holds (
    id TEXT PRIMARY KEY,
    app_id BIGINT NOT NULL REFERENCES apps (id),
    amount_credits INTEGER NOT NULL CHECK (amount_credits > 0),
    note TEXT
  );`;
const MADE_UP = [
  APPS + HOLDS,
  'CREATE INDEX holds_by_app ON holds (app_id)',
  'ALTER TABLE holds ADD COLUMN has_ended BOOLEAN NOT NULL DEFAULT false',
];

const SQLITE_APPS = `
  CREATE TABLE apps (
    id INTEGER NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    wording TEXT,
    opened_on TEXT,
    added_at_ms INTEGER NOT NULL
  ) STRICT;`;
const SQLITE_HOLDS = `
  CREATE TABLE holds (
    id TEXT NOT NULL PRIMARY KEY,
    app_id INTEGER NOT NULL,
    amount_credits INTEGER NOT NULL,
    note TEXT
  ) STRICT;`;
const SQLITE_HAS_ENDED = 'ALTER TABLE holds ADD COLUMN has_ended INTEGER NOT NULL DEFAULT 0';
const SQLITE_MADE_UP = [SQLITE_APPS + SQLITE_HOLDS, SQLITE_HAS_ENDED];

const MADE_UP_COLUMNS = [
  'apps.added_at_ms INTEGER NOT NULL',
  'apps.id INTEGER NOT NULL',
  'apps.name TEXT NOT NULL',
  'apps.opened_on TEXT',
  'apps.wording TEXT',
  'holds.amount_credits INTEGER NOT NULL',
  'holds.app_id INTEGER NOT NULL',
  'holds.has_ended INTEGER NOT NULL',
  'holds.id TEXT NOT NULL',
  'holds.note TEXT',
];

test('two entries written for the two databases match, column by column', async () => {
  assert.deepEqual((await readPostgresColumns(MADE_UP)).sort(), MADE_UP_COLUMNS);
  assert.deepEqual(readSqliteColumns(SQLITE_MADE_UP).sort(), MADE_UP_COLUMNS);
  assert.deepEqual(await findDifferences(MADE_UP, SQLITE_MADE_UP), {
    only_on_postgres: [],
    only_on_sqlite: [],
  });
});

const DIFFERENCES = [
  {
    name: 'a table that only PostgreSQL has',
    sqlite: [SQLITE_HOLDS, SQLITE_HAS_ENDED],
    only_on_postgres: MADE_UP_COLUMNS.filter((column) => column.startsWith('apps.')),
    only_on_sqlite: [],
  },
  {
    name: 'a table that only SQLite has',
    sqlite: [...SQLITE_MADE_UP, 'CREATE TABLE packs (id TEXT NOT NULL PRIMARY KEY) STRICT'],
    only_on_postgres: [],
    only_on_sqlite: ['packs.id TEXT NOT NULL'],
  },
  {
    name: 'a column that only PostgreSQL has',
    sqlite: [SQLITE_APPS + SQLITE_HOLDS],
    only_on_postgres: ['holds.has_ended INTEGER NOT NULL'],
    only_on_sqlite: [],
  },
  {
    name: 'a column that only SQLite has',
    sqlite: [...SQLITE_MADE_UP, 'ALTER TABLE apps ADD COLUMN colour TEXT'],
    only_on_postgres: [],
    only_on_sqlite: ['apps.colour TEXT'],
  },
  {
    name: 'a column of another type',
    sqlite: [
      SQLITE_APPS.replace('opened_on TEXT', 'opened_on INTEGER') + SQLITE_HOLDS,
      SQLITE_HAS_ENDED,
    ],
    only_on_postgres: ['apps.opened_on TEXT'],
    only_on_sqlite: ['apps.opened_on INTEGER'],
  },
  {
    name: 'a column that may be null only on PostgreSQL',
    sqlite: [
      SQLITE_APPS + SQLITE_HOLDS.replace('note TEXT', 'note TEXT NOT NULL'),
      SQLITE_HAS_ENDED,
    ],
    only_on_postgres: ['holds.note TEXT'],
    only_on_sqlite: ['holds.note TEXT NOT NULL'],
  },
  {
    name: 'a primary key that may be null only on SQLite',
    sqlite: [
      SQLITE_APPS.replace('id INTEGER NOT NULL', 'id INTEGER') + SQLITE_HOLDS,
      SQLITE_HAS_ENDED,
    ],
    only_on_postgres: ['apps.id INTEGER NOT NULL'],
    only_on_sqlite: ['apps.id INTEGER'],
  },
];

for (const { name, sqlite, ...expected } of DIFFERENCES) {
  test(`${name} is a difference`, async () => {
    assert.deepEqual(await findDifferences(MADE_UP, sqlite), expected);
  });
}

test('a type that has no row in the list is refused, whatever SQLite has', async () => {
  const sqlite = ['CREATE TABLE packs (id TEXT NOT NULL PRIMARY KEY, price TEXT) STRICT'];
  await assert.rejects(
    findDifferences(['CREATE TABLE packs (id TEXT PRIMARY KEY, price NUMERIC)'], sqlite),
    /packs\.price is numeric, which SQLITE_TYPES has no row for/,
  );
});
