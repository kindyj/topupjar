# Gotchas

Traps already hit in this repository. Read before acting; add one as a rule, then the reason.

- **To compare a row from the database with an object in a test, spread it first: `{ ...database.get(sql) }`, or parse it with a zod schema.** `node:sqlite` gives a row with no prototype, and `assert.deepEqual` holds that no object literal equals it. (Node 22.23.5, 2026-12-29)
- **Run `npm run lint` after the last edit to any file, Markdown included, and before the commit.** The formatter check covers the docs, so a file written after the last local run fails in CI.
- **Import a file in `server/` or `shared/` with its `.ts` extension, never `.js`.** The client's bundler will read `shared/` from source and does not map `./health.js` to `health.ts`.
- **A column or property may not be named `data`, `info`, `temp`, `result`, `utils`, `manager`, `process` or `handle` either.** `id-denylist` reports object keys as well as variables. Reading `reply.data` from a library is allowed; rename it when destructuring.
- **An agent cannot open `.env.example` with its file tools.** The deny rule for `.env.*` in `.claude/settings.json` covers it. The settings are defined in `server/src/settings.ts`.
- **Git hooks are set for the whole clone.** `npm install` in one worktree writes `core.hooksPath` for all of them, and a commit then needs `gitleaks` on the PATH.
- **Lint reads names, not values, so some ways around the I/O rules pass it.** Watch for these in review: a renamed global (`const D = Date; D.now()`), a name built at run time (`globalThis[name]`), `process.hrtime()`, starting another program, and a dependency that does the I/O itself. When adding a package that makes network calls, add its name to `NETWORK.modules` in `eslint.config.js`.
- **Call `request.get(name)` on the request; never destructure `get` from it.** Express reads the headers through `this`, so a detached `get` throws.
- **`database.run` runs only the first statement in its text.** Use `database.exec` for several, as a migration does.
- **To change a column's rules, a migration rebuilds the table: create `new_<table>`, copy the rows, drop the old table, rename the new one, and create its indexes again.** `migrate` turns foreign keys off around every migration, because with them on the drop deletes every row that cascades from the table. So a `DELETE` in a migration does not cascade: delete the dependent rows too, or `migrate` undoes the migration and names the tables left with broken references.
- **An error thrown by a port must not have a `status` property.** `app.ts` takes a 4xx there for the visitor's own mistake: it answers with that status and logs nothing. Put a provider's status in the message.
- **`no-undeclared-package` does not check the workspaces' own packages.** `@topupjar/shared` resolves through its link to `shared/src`, outside `node_modules`. Declare it by hand in a new workspace that imports it. (dependency-cruiser 18.9.1)
- **Send a file as a stream with a `content-length`, as `server/src/ports/file-snapshots.ts` and `azure-backup-store.ts` do, not as a Blob from `openAsBlob`.** Node refuses to read such a Blob once the file's modified time differs from when it was opened, and on the planned host `/home` is a network disk, where that time can change after the write. (Carried over from Fork This Recipe; Node 22.13)
