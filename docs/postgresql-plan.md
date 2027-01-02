# Plan: the move to PostgreSQL

Step 1 of #43. It is a plan and not a decision of the owner's: those are in #43 and its comments, and where this file and #43 differ, #43 holds. Slice 6 deletes this file.

Read from the code at `7651c5b` on 2027-01-01. A slice runs this again before it starts, and takes in what has been added:

```sh
git grep -lE "[Ss]qlite|PRAGMA|VACUUM|Database\b|database\.(get|all|run|exec|transaction|close)|DATABASE_PATH|BACKUP_CONTAINER_URL"
```

## Where it starts and where it ends

- **The live site has no people, no tables and no rows.** `MIGRATIONS` is empty.
- **The layer it moves to arrives with #44,** as standard-owned files that no slice edits: `server/src/ports/postgres/` (`Database`, `Reader`, `Transaction`, `PostgresError`, `migrate`, `countPending`, `startDatabase`, `databasePassword`, `readyHandler`) and `server/src/testing/test-database.ts` (`openTestDatabase`, `createRealDatabase`).
- **What changes for a caller.** Every call gives a promise. A statement names its values `$1`, `$2` and not `?`. `transaction(work)` hands `work` a `Transaction`; `work` uses only that, and waits for nothing but the database.
- **Step 4 of #43 loses its script,** since there is nothing to copy or compare, and there never will be: no build with a table is deployed before the switch. What is left of step 4 is the switch itself, slice 5. Until then the setting that chooses PostgreSQL is absent and the live site stays on SQLite.
- **Step 5 stays whole.** SQLite, the backup of its file and their docs are still there after the switch. By the decision of 2026-12-30 the manager removes them once the site has been live on PostgreSQL for 7 days with health ok and no return to SQLite.
- **The health route does not report a dump's age.** The later comment of 2026-12-30 says that there is no nightly dump for now: the server's 35 days of point-in-time restore is the backup.

## Every place that reaches the database

| Where (`server/src/`)                  | What it does                                                                                                                                                                                                    | Slice      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `health/routes.ts`                     | `SELECT 1`. The only feature that sends a statement.                                                                                                                                                            | 1          |
| `ports/database.ts`, `ports/index.ts`  | The synchronous interface, and `Ports.database`, which `app.ts` hands to the features.                                                                                                                          | 1          |
| `ports/sqlite-database.ts`             | The only file that imports `node:sqlite`.                                                                                                                                                                       | 1, 6       |
| `migrations.ts`, `check-references.ts` | The empty list, its runner, and a check of references after each migration.                                                                                                                                     | 2, 6       |
| `index.ts`, `settings.ts`              | Opens the file at `DATABASE_PATH`, migrates, listens, then starts the backups.                                                                                                                                  | 1, 3, 4, 6 |
| `backups/`, and its files in `ports/`  | The daily backup. `file-snapshots` sends `VACUUM INTO`. `snapshots`, `backup-store`, `azure-backup-store`, `last-backup`, `file-last-backup`, `managed-identity`, `identity` and `send-request` carry the file. | 1, 6       |
| `testing/test-server.ts`               | Gives every test of a route its database.                                                                                                                                                                       | 1, 2       |

- **Tests that open a database themselves:** `app`, `health/health`, `migrations`, `backups/daily-backup`, `ports/sqlite-database`, `ports/file-snapshots` and `ports/backup-upload`, each a `.test.ts`. `start.test.ts` starts the whole server on a file.
- **`scripts/`:** `deploy.sh` checks `DATA_DIR`, `DATABASE_PATH` and `BACKUP_CONTAINER_URL`. `deploy-package.sh` starts the packaged server on a new SQLite file.
- **`tooling/`:** the tests of those two (`deploy-scratch-clone.js` stands in for the host's settings), `backup-retention.test.js`, and the lint tests that name `node:sqlite`.

## What is SQLite's own

The code has no `INSERT OR IGNORE`, `datetime('now')`, `AUTOINCREMENT`, `json_extract` or `RETURNING`.

| Today                                                        | On PostgreSQL                                                                                                                                                                                                                                      |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PRAGMA user_version`                                        | Goes. `migrate` keeps the table `schema_migrations`, with a fingerprint of each migration.                                                                                                                                                         |
| `PRAGMA foreign_keys`, `foreign_key_check`                   | Go. References are always checked, and `ALTER TABLE` changes a column with no rebuild by hand.                                                                                                                                                     |
| `PRAGMA busy_timeout`, `BEGIN IMMEDIATE`                     | Go. Each transaction takes the app's advisory lock, and the layer limits how long a statement may take.                                                                                                                                            |
| `VACUUM INTO`, `PRAGMA integrity_check`                      | Go with the backup of the file.                                                                                                                                                                                                                    |
| `sqlite_schema`, `sqlite_master`, `STRICT`, `?` (tests only) | `information_schema`; every column is strict; `$1`.                                                                                                                                                                                                |
| `run` with two statements does the first                     | Refused. `exec` runs several.                                                                                                                                                                                                                      |
| `INTEGER`                                                    | Stays for an amount, as `CLAUDE.md` says: its `SUM` is a `BIGINT`, which the layer gives as a number ([aggregates](https://www.postgresql.org/docs/17/functions-aggregate.html)). A time in milliseconds is too large for it and becomes `BIGINT`. |

## What relies on one writer, or on not waiting

| Place                                                                                     | What it becomes                                                                                                                               |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `transaction` in `sqlite-database.ts`: nothing else runs, because `work` cannot wait      | The layer's: one client, the lock first, and a call on the database itself from inside is refused.                                            |
| `migrate`: reads the version and runs one migration, in one transaction                   | All of them in one transaction. Of two servers that start together, the second finds nothing to do.                                           |
| `index.ts`: migrates before it listens                                                    | The same, with `await`.                                                                                                                       |
| `health/routes.ts`: what it throws reaches the error handler                              | An async handler, with no wrapper: Express 5 passes on a rejected promise ([error handling](https://expressjs.com/en/guide/error-handling/)). |
| `backups/`: the server answers nothing while the snapshot is written                      | Goes with the backup.                                                                                                                         |
| `CLAUDE.md`, on `database.transaction`: "which is synchronous and never waits"            | Slice 1: "which takes the app's lock first and waits for nothing but the database". Its work uses only the transaction it is given.           |
| `CLAUDE.md`: "Check a row again after an `await`"                                         | Stays. Slice 1 adds that every read outside the transaction is such an `await`.                                                               |
| `0001`, "Money": "which is synchronous and cannot be interleaved with another"            | Slice 1: "which takes the app's lock first, so it cannot be interleaved with another".                                                        |
| `CLAUDE.md`, on `MIGRATIONS`: "the server counts the ones a database has had"             | Slice 2: "the database keeps a fingerprint of each one it has had". Until slice 6 it adds that an entry goes in both lists.                   |
| `GOTCHAS.md`: `database.run` runs only the first statement                                | Slice 2: PostgreSQL refuses two. New beside it: a failed statement ends its transaction, so never catch one inside and go on.                 |
| `GOTCHAS.md`: spread a row first; SQLite's `transaction`; rebuild the table; stream files | Go in slice 6.                                                                                                                                |

## The slices

Every pull request says "Part of #43" and gets two independent reviews, by the decision of 2026-12-30. None skips or weakens a test. Each changes the lines of `CLAUDE.md` and the decision records that it makes untrue, and only to what #43 says.

| #   | Title                                                      | Needs first           | Size | Who                            |
| --- | ---------------------------------------------------------- | --------------------- | ---- | ------------------------------ |
| 1   | Make the database port async, still on SQLite              | #44                   | M    | An agent                       |
| 2   | Run the tests on PostgreSQL, with a migrations list for it | 1                     | M    | An agent                       |
| 3   | Let a setting choose PostgreSQL                            | 2                     | M    | An agent                       |
| 4   | Start the packaged server and `npm start` on PGlite        | 3                     | M    | An agent                       |
| 5   | Switch the live site to PostgreSQL                         | 3                     | S    | **A session the owner drives** |
| 6   | Remove SQLite and the backup of its file                   | 4, and 7 days after 5 | M    | An agent                       |
| 7   | Clear the host of what SQLite left                         | 6, deployed           | S    | **A session the owner drives** |

**A feature that adds a table, #1 first, can start and merge after slice 2.** It does not wait for 3 to 7. It is not deployed before slice 5.

### 1. Make the database port async, still on SQLite

- `ports/index.ts` exports the layer's types and `PostgresError`, and `Ports.database` is the layer's `Database`.
- The synchronous interface moves from `ports/database.ts` into `ports/sqlite-database.ts` as `SqliteDatabase`. `index.ts` opens it, and besides that only `migrations.ts`, `check-references.ts` and `ports/file-snapshots.ts` use it.
- New `ports/sqlite-reads.ts` gives a `SqliteDatabase` as a `Database`: `get` and `all` answer by promise; `run`, `exec` and `transaction` reject, saying that the server writes only on PostgreSQL. `get` and `all` reject a statement that would write, `RETURNING` included, and any statement that is given a value: SQLite does not take `$1` by its place. So a feature's read that needs a value fails on SQLite.
- `index.ts` and `testing/test-server.ts` use it, and `health/routes.ts` waits for its statement.
- Docs: the lines marked slice 1 above, and a new decision record with the next free number. It holds the owner's decisions in #43 and says that it replaces "A move from SQLite to Postgres" in `0002`, "Later". `0002` itself is not edited.

**Done when** tests prove that a failed read rejects and does not throw at the call, and that each refused call rejects and changes nothing; the health route still answers 500 and logs once when the database is closed; and every earlier test passes with no assertion lost.

### 2. Run the tests on PostgreSQL, with a migrations list for it

- `migrations.ts` becomes PostgreSQL's list, `MIGRATIONS`, which is empty. The SQLite list, its runner and their test move unchanged to `sqlite-migrations.ts` and `sqlite-migrations.test.ts`.
- `startTestServer` takes its database from `openTestDatabase` with `MIGRATIONS`, and waits for it to close. So do the closed databases in `app.test.ts` and `health.test.ts`, where the error's text changes. SQLite keeps its own tests and `start.test.ts`.
- **From here until slice 6 a new table goes in both lists,** at the end of each, in the pull request of the feature that needs it. The feature itself is for PostgreSQL only: its queries, its tests and its races.
- A new test, `schemas-match.test.ts`, builds both schemas and compares the tables by name, and in each the columns by name, type and whether they may be null. `schema_migrations` is left out. Nothing else is compared: no key, reference, default, check, unique rule, index, trigger or order of columns. So the SQLite entry is a bare `CREATE TABLE … STRICT`, or the same `ALTER TABLE`, with `NOT NULL` on every column that has it on PostgreSQL, those of the primary key included. It may keep a `DEFAULT`, which a `NOT NULL` column added to a table with rows needs. An entry with only an index or a trigger has no SQLite twin. Nothing writes on SQLite, so a rule there would guard nothing.

  | On PostgreSQL                  | In the SQLite entry |
  | ------------------------------ | ------------------- |
  | `INTEGER`, `BIGINT`, `BOOLEAN` | `INTEGER`           |
  | `TEXT`, `DATE`, `JSONB`        | `TEXT`              |

  Any other type fails the test until the pull request that first uses it adds its row to the test's own list.

- CI has a PostgreSQL 17 service with its image pinned by digest, `TEST_DATABASE_URL`, and a step for `npm run test:race`, which runs every `src/**/*.race.ts`. The layer's own tests need these, so they should come with #44: add only what is missing.
- Docs: `CLAUDE.md` ("Conventions" on `MIGRATIONS`, with both lists, and "Commands"), and in `GOTCHAS.md` the line marked slice 2 and how an entry is written for SQLite.

**Done when** `npm test` passes on a PC with no database server (on PGlite) and in CI on PostgreSQL 17, fails in CI without `TEST_DATABASE_URL`, and the schema test is shown to fail for a table, a column, a type and a null that only one list has, and to pass for two entries written as above.

### 3. Let a setting choose PostgreSQL

- `settings.ts` reads `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_OWNER_LOGIN` and `DATABASE_APP_LOGIN`. **Without `DATABASE_HOST` the server uses SQLite exactly as before,** whatever else is set. With it, a missing one of the others stops the start by name. The server never falls back.
- New `open-database.ts`, which `index.ts` waits for, opens the one or the other. For PostgreSQL it calls `startDatabase` with `MIGRATIONS` and the two logins, each signed in by `databasePassword` from `IDENTITY_ENDPOINT` and `IDENTITY_HEADER`. If a login has an identity of its own, that identity's client id is one more setting: the slice's issue says so before it starts.
- On PostgreSQL no backup starts and no snapshot is made or cleared, even when `BACKUP_CONTAINER_URL` is set, and `GET /api/ready` is the layer's `readyHandler`. On SQLite that route stays a 404. The log says which database is in use, without its address.
- `deploy.sh`: with a `DATABASE_HOST` that is not blank it requires the other three and not `DATABASE_PATH` or `BACKUP_CONTAINER_URL`, and after the upload it waits for `/api/ready` to answer 200. It counts settings and prints no value. Without `DATABASE_HOST` it refuses, before the upload, a build whose `MIGRATIONS` is not empty: on SQLite that build would refuse every write.
- Docs: `docs/hosting.md` (the settings by name, and the steps of slice 5), `CLAUDE.md` ("Stack", and the line on I/O), `0001` ("Shape", "Hosting") and `.env.example`. An agent cannot open that last one (`GOTCHAS.md`), so the issue says who adds the names.

**Done when** tests cover the settings in each combination; which login migrates and which one serves; a start with `DATABASE_HOST` that cannot sign in, which ends with an error and leaves no SQLite file; `/api/ready` on both; and `deploy.sh` on both, through its stand-in `az`, with a build that has migrations and one that has none.

### 4. Start the packaged server and `npm start` on PGlite

- New `start-server.ts` takes an open `Database` and the settings, makes the app and listens. `index.ts` reads the settings, opens the database and calls it, and is still what the host runs.
- Until this slice `npm start` runs on SQLite, where a feature that has merged cannot write. From here it runs a new `testing/local-server.ts`, which calls it with `openTestDatabase` and an empty `environment`. Each start is an empty database.
- `deploy-package.sh` starts the unpacked server a second time, on PGlite. A small program beside the unpacked zip takes `startServer`, `migrate`, `MIGRATIONS` and `openPool` from the zip, and PGlite from the repository's own packages; `eslint.app.json` allows that one file PGlite. PGlite never goes into the zip. The start on SQLite stays until slice 6.
- Docs: `README.md` ("Running it"), `CLAUDE.md` ("Commands"), `docs/hosting.md` ("Deploying").

**Done when** the server from the zip answers `/api/health` with its own build and `/api/ready` with 200, in CI and on Windows; packaging fails when either does not; and `npm start` works on a PC with no database server.

### 5. Switch the live site to PostgreSQL

**For a session the owner drives.** Each change needs the owner's word in that conversation. The address and the logins are never written in this repository.

**The settings come first and the deploy second, in one sitting.** That order is safe whether or not a feature has merged by then. A build from before slice 3 ignores settings it does not know and stays on SQLite; the build that is then deployed knows them and is on PostgreSQL from its first start. So no build with a feature that writes ever runs on SQLite. The other order would run it there in between, with every write refused, and `deploy.sh` sends only the tip of `main`, so slices 1 to 3 cannot be sent without the features merged since.

1. **Before:** slices 1 to 3 are merged. `/api/health` answers `ok`, and the commit it names has an empty `MIGRATIONS`. `/api/ready` answers 404. The app's database has no tables: the server makes them at its first start there. List the names of the web app's settings: none of the four below is there.
2. **Set,** in one command with `--output none`: `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_OWNER_LOGIN` and `DATABASE_APP_LOGIN`. Leave every other setting as it is. If the live build already has slice 3, this is the switch.
3. **Deploy** with `bash scripts/deploy.sh`, at least 5 minutes later (`docs/hosting.md`, "Deploying"). If the live build is already the tip of `main`, there is nothing to deploy.
4. **After:** `/api/ready` answers 200 and `ready`. `/api/health` answers `ok` and names the tip of `main`. The log names PostgreSQL and has no error. `schema_migrations` has one row for each entry of `MIGRATIONS`, and none when that is empty.
5. **To go back,** during the sitting: remove `DATABASE_HOST` and nothing else. The site answers from SQLite again, and no person's row is lost, since nobody has used a feature yet. A build with a feature then refuses its writes, as no live build offered it before. **Once people use a feature that writes, this is no way back:** their rows would stay in PostgreSQL, out of the site's sight. From then on a fault is mended on PostgreSQL.

**Done when** what step 4 showed is on #43 with the date and time. The 7 days count from there: the manager reads both routes every day and records any failure on #43. Features may be deployed during them.

### 6. Remove SQLite and the backup of its file

- Delete `sqlite-migrations.ts`, `check-references.ts`, `backups/`, `schemas-match.test.ts`, and in `ports/` `sqlite-reads.ts` and every file of the first table that serves SQLite or the backup, all with their tests. `managed-identity.ts`, `identity.ts` and `send-request.ts` stay only if something else uses them by then.
- Delete `azure/backup-retention.json` and its test, and what `eslint.app.json` allows the deleted files.
- The settings `DATABASE_PATH` and `BACKUP_CONTAINER_URL` go, and the four of slice 3 are required. `DATA_DIR` stays: #1 writes mail there when no key is set.
- `deploy.sh` loses its SQLite checks and `--before-backups`. In `deploy-package.sh` the start on SQLite becomes a start of `index.js` with no settings, which must load every package and end by naming `DATABASE_HOST`. `start.test.ts` runs on `openTestDatabase` and keeps what it proves about the build.
- Docs: `CLAUDE.md` ("What is built today", "Stack", and one list again in "Conventions"), `GOTCHAS.md`, `GLOSSARY.md` ("backup"), `README.md`, `.env.example`, `0001` ("Shape", "Hosting") and `docs/hosting.md`. There, backing up and restoring become the server's own restore, which [makes a new server](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-backup-restore) to copy the app's database back from. The rule that a restore is tried before the first real purchase stays.

**Done when** `git grep -il sqlite` finds only standard-owned files, the decision records and the history in `docs/hosting.md`, and every check passes.

### 7. Clear the host of what SQLite left

**For a session the owner drives,** once slice 6 is deployed and both routes answer as in slice 5. List what is there first. Then remove the settings `DATABASE_PATH` and `BACKUP_CONTAINER_URL`, the database file and `last-backup.txt` in `DATA_DIR`, and the storage for the backups with the web app's role on it.

**Done when** the list of settings no longer has those two, both routes still answer, and `docs/hosting.md` ("In place") says what was removed and when. Then #43 is closed.

## What this means for other issues

- **No feature that adds a table is built on SQLite first.** This is about #1, #3 and #4, and what builds on them: #2 and #5 to #15. **They can start and merge after slice 2,** written and tested for PostgreSQL only. Until slice 6 each new table is also written in the SQLite list, as slice 2 says. On SQLite such a feature cannot write, so none is deployed before slice 5.
- **Two requests at once are tested on a real PostgreSQL.** #3 and #6 ask for such tests, and #7 and #9 need them. PGlite has one connection, so there they pass whether or not the code is right. Each is a `*.race.ts` with `createRealDatabase`, in `server/src/testing/`: the build would compile one in a feature's folder into the deploy package.
- **#3: a trigger refuses a change to an entry** ([triggers](https://www.postgresql.org/docs/17/sql-createtrigger.html)). A `REVOKE` in a migration would not last, since `migrate` grants the app's login its rights on rows again at each start.
- **#30 closes with slice 1.** No feature is handed the synchronous `transaction` any more, and that one now refuses an `async` function before any of it runs. The layer's is made for async work: it refuses a call on the database from inside, and a transaction used after its end.
- **#31 is still needed,** since the layer exports `startDatabase` and `migrate` as well. Build it after slice 1 and before #1, as one rule with no list to keep: a feature folder imports from `ports/` only `ports/index.ts`, its tests aside.
- **#34, point 1, and #42 have no purpose after slice 6.** #23 is this same work and closes with #43.

## The engineering choices

The manager's to make, by the decision of 2026-12-30. Every source here and above was read on 2027-01-01.

| Choice                                                                                  | Why                                                                                                                                                                                                                                                                                                                                   | Source                                                                                                                            |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **On SQLite the async port only reads.**                                                | No build with a feature that writes is deployed on SQLite. Operations on one SQLite connection are not isolated from each other, so a transaction that waits would let other requests into it. Making that safe is work for code nobody would use.                                                                                    | [SQLite: isolation](https://www.sqlite.org/isolation.html)                                                                        |
| **`DATABASE_HOST` is the switch, and the address is separate settings, never one URL.** | There is one setting to remove to go back. With `pg`, TLS options in a URL replace the ones in the code, and with them the check of the server's certificate.                                                                                                                                                                         | [node-postgres: SSL](https://node-postgres.com/features/ssl)                                                                      |
| **Both logins sign in with a managed identity, and there is no password setting.**      | There is no secret to keep. Signing in that way was proved once, in a session the owner drove.                                                                                                                                                                                                                                        | [Microsoft: managed identity](https://learn.microsoft.com/en-us/azure/postgresql/security/security-connect-with-managed-identity) |
| **PostgreSQL's list takes the name `migrations.ts` at once, and starts empty.**         | The whole current schema is no tables, so there is no first entry to write. Features are built on the file's final name.                                                                                                                                                                                                              | #43, first comment of 2026-12-30                                                                                                  |
| **A feature that adds a table merges after slice 2, with the table in both lists.**     | Waiting until SQLite is gone would hold every feature for the switch and 7 days more. Not waiting costs one more `CREATE TABLE` for each table, and the two schemas still match at every commit, as the owner decided. In a trial the comparison of slice 2 matched two tables with every type it lists (Node 22.23.5, PGlite 0.6.4). | #43, first comment of 2026-12-30, and the manager's comment there                                                                 |
| **At the switch the settings are set before the deploy.**                               | A build with a feature never runs on SQLite, and one order serves whether or not a feature has merged.                                                                                                                                                                                                                                | `settings.ts`, which drops a setting it does not name; `deploy.sh`                                                                |
| **The tests of the routes move to PostgreSQL before the live site does.**               | It is what the features will run on. The one statement sent on SQLite is still covered by `start.test.ts` and the package check.                                                                                                                                                                                                      | [PGlite: one connection](https://pglite.dev/docs)                                                                                 |
| **A deploy waits for `/api/ready`.**                                                    | `/api/health` can answer `ok` while the schema is behind the code.                                                                                                                                                                                                                                                                    | The layer's `ready.ts`                                                                                                            |
| **The package check and `npm start` run on PGlite.**                                    | The layer trusts only a server whose certificate it can check, and the PC that deploys has none. In a trial, `openPool` and `pg` from one folder opened PGlite from another and `readyHandler` answered 200 (Node 22.23.5, `pg` 8.23.1, PGlite 0.6.4).                                                                                | The trial                                                                                                                         |
