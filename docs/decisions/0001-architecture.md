# Architecture

The base of this repository was carried over from Fork This Recipe, an earlier project of the same owner: the workspace layout, the ports, the migration runner, the lint and import rules and the CI. What the jar does is in `0002-the-jar.md`.

## Shape

- One npm workspace repo, TypeScript strict everywhere: `server/` (Node 26, Express and built-in SQLite) and `shared/` (zod schemas and the types both the server and its callers import).
- A `client/` workspace for the website is not built yet. It follows the owner's other apps: Expo with Expo Router, whose web export the server serves. There is no iPhone app.
- Feature folders: each owns its routes, queries and tests.
- All I/O behind interfaces: the database, the clock, and later mail, Google and Stripe. Business logic never touches them directly.

## Money

- The balance of a jar is never stored on its own: it is what the entries add up to, less the holds still open. An entry is added and never changed or deleted.
- Every write that moves AI credits happens inside one `database.transaction`, which takes the app's lock first, so it cannot be interleaved with another.
- Amounts are whole AI credits in integer columns. Nothing is a fraction or a float.
- Every request that moves AI credits carries an id from its sender, and the same id twice is one movement.

## Checks

- A 400-line cap and banned placeholder names are lint errors. `GLOSSARY.md` holds one word per concept, from schema to screen.
- Tests are written before the implementation, one slice per change. A new dependency needs the owner's approval, with the exception and its conditions in `CLAUDE.md`, "Prohibited".
- CI: tests (those of the PostgreSQL port on a PostgreSQL 17), types, lint, the check of the standard-owned files, dependency-cruiser boundaries, gitleaks (also before each commit), CodeQL and dependency review. Every action is pinned by SHA, and the PostgreSQL image by digest.
- `.npmrc` makes npm wait seven days before it adds a new version to the lockfile, and `allowScripts` in `package.json` lets no dependency run an install script. The list needs the npm of Node 26.3 or later, and the npm that comes with Node 22 reads neither setting, so CI and the deploy also pass `--ignore-scripts` to `npm ci`.
- `CLAUDE.md` names the parts that need a second review.

## Risk register

- A private repository, `kindyj/topupjar-private`, checked out at `../topupjar-private`, holds `risk-register.md`.
- Every risk found while building becomes a row there, never a public issue. Ordinary bugs and features go on the board.

## Hosting

- The plan is one Azure web app behind Cloudflare, like the owner's other apps. `docs/hosting.md` says what is in place.
- The database is SQLite on the host's disk, with a daily backup switched on before the first real purchase.

## License

AGPL-3.0.
