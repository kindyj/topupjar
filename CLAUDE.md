# Top Up Jar

A jar of AI credits that a person buys once and spends in any of the owner's apps, for the website topupjar.com. It holds AI credits that people paid for. The repository is public: nothing secret or personal goes in a file, a commit message, a branch name or an issue.

The decisions are in `docs/decisions/`. Read the folder before designing anything: first `0001-architecture.md`, on how the repository is built, and `0002-the-jar.md`, on what the jar does, then the later ones, which replace lines of those two or add to them. A new decision gets its own numbered file beside them. Read `GOTCHAS.md` before acting: it lists traps already hit here.

**What is built today:** the server's skeleton (settings, the migration runner, the health route, the lint and import rules, CI), the daily backup and the deploy scripts. That skeleton is deployed to topupjar.com. No accounts, no entries, no purchases, no website. The board holds the rest.

## Stack

- One npm workspace repo, TypeScript `strict` everywhere, Node 26. The host still runs Node 22, so the code has to run on both until `docs/hosting.md` says the host has moved.
- `server/`: Express on Node's built-in SQLite (`node:sqlite`). It serves the API, and later the website.
- `shared/`: zod schemas and the types inferred from them. The server and every caller import from here; neither declares an API shape of its own.
- `client/` is not built yet. It will be Expo with Expo Router, whose web export is the website, as in the owner's other apps. Dark by default, with light as a choice in settings. The folder holds only the standard's `tsconfig.json`.
- The repository follows the app standard, at the version in `standard.json`. The files listed there are standard-owned and never edited here: `node tooling/check-standard.js`, a part of `npm run lint`, fails when one differs. To change one, file an issue on app-standards.
- `eslint.app.json` is this app's part of the lint rules: which file may use which kind of I/O, and which packages are banned elsewhere. `eslint.config.js`, which reads it, is standard-owned.
- `server/src/ports/postgres/` is the standard's PostgreSQL port. Features are given its `Database`, which the running server still answers from SQLite, for reads only (`server/src/ports/sqlite-reads.ts`).

## Conventions

- **Organised by feature.** A feature folder owns its routes, queries and tests. No `controllers/`, `services/`, `models/` or `utils/` folders. One feature uses another only through its `index.ts`.
- **Files stay short:** aim for 200 lines, never past 400.
- **All I/O sits behind an interface** in `server/src/ports/`: the database, the clock, and each outside service. Business logic takes these as arguments and never calls `fetch`, `Date.now()` or SQLite directly.
- **One word per concept,** the same in the schema, the API and the screens. The words are in `GLOSSARY.md`: a jar, an entry, a hold, to charge, to give back.
- **A number carries its unit in its name:** `amount_credits`, `expires_at_ms`, `price_cents`.
- **A boolean is an unnegated predicate:** `is_transferable`, `has_ended`.
- **A balance is never stored.** It is what a jar's entries add up to, less its open holds. An entry is added and never updated or deleted.
- **AI credits move only inside `database.transaction`,** which takes the app's lock first and waits for nothing but the database. Its work uses only the transaction it is given. Read the balance, check it and write the entry in the same one.
- **Check a row again after an `await`.** What was read before it may have changed, so the write that follows re-reads it inside the transaction. Every read outside the transaction is such an `await`.
- **Every request that moves AI credits carries an id from its sender,** and the same id twice does it once. An id belongs to its sender (one connection, or one signed-in person). The same id with different contents is refused, not done again.
- **Amounts are whole AI credits in `INTEGER` columns.** No fractions, no floats, no arithmetic on dollars.
- **Every query on entries or holds names the jar it is for, and that jar comes from the signed-in person or from the connection that asked, never from what the request says.** One person never reads or changes another's jar. An app reads its jar's balance, which counts every app's entries and holds, but it sees and settles only the holds it made. Three things reach a jar another way: the owner's admin routes, a transfer (which adds to the receiver's jar), and a call from the payment provider (which finds the jar by the checkout the server started).
- **A secret is stored only as its hash:** session tokens, connection tokens, an app's secret.
- **The schema changes only by adding to the end of `MIGRATIONS`** in `server/src/migrations.ts`. A migration that has reached the live site is never edited: the database keeps a fingerprint of each one it has had. Until SQLite is removed a new table also goes at the end of the list in `server/src/sqlite-migrations.ts`, in the same pull request: `GOTCHAS.md` says how, and `schemas-match.test.ts` fails when the two differ.
- **Tests come before the implementation,** and a change is one feature slice.

## Prohibited

- `any`, `@ts-ignore`, `eslint-disable`, or a skipped or weakened test.
- Placeholder names outside a short local scope: `data`, `info`, `temp`, `result`, `utils`, `manager`, `process`, `handle`.
- A function named like a read (`get*`, `find*`, `calc*`) that writes or sends.
- Analytics, trackers or any third-party SDK that sees a person's jar.
- Real names, email addresses, card numbers or payment ids in tests, seeds, screenshots or prompts. Synthetic data only.
- A live Stripe key anywhere but the host's settings. Tests use a stand-in for Stripe, never the network.
- A new dependency without the owner's approval, except that a worker may add a package the issue cannot be done without. The pull request then needs two independent reviews, and its body gives the package name, maintainer, last publish date and known vulnerabilities. Before proposing or adding one, check those on the npm registry.
- A `TODO`, `FIXME` or "for now" comment. File an issue instead.
- A GitHub Action or Docker image referenced by a tag. Pin the full commit SHA or digest.
- A promise in the terms or the privacy policy that no law or platform rule requires.

## Commands

Run from the repository root.

- `npm test` runs the tests in `tooling/` that prove the lint and import rules fire, then every workspace's tests. The server's tests, but for those of SQLite itself, use the PostgreSQL that `TEST_DATABASE_URL` names, or PGlite inside the test's own process when it is not set. In CI it must be set.
- `npm run test:race` runs the `*.race.ts` tests, which need `TEST_DATABASE_URL` to name a real PostgreSQL. CI runs them.
- `npm run typecheck` runs `tsc --noEmit` in every workspace.
- `npm run lint` runs the check of the standard-owned files, eslint, the formatter check and the import-boundary check.
- `npm run format` rewrites files the way the formatter check wants them.
- `npm start` runs the server on port 3000 and reads `.env` if present. `.env.example` lists every setting.

All three checks must be clean before a change is done.

## Where the owner must write or approve

Money, sign-in, anything that reads or deletes personal data, and hosting or DNS are no-go zones for unreviewed AI work. A pull request that touches entries, holds, purchases, transfers, refunds, grants, what is owed, sign-in, apps, connections, the admin gate, account deletion, `azure/` or `scripts/deploy*` gets a second independent review and says so in its body.

Taking real payments is the owner's decision alone. Nothing switches Stripe from test mode to live, and no agent sets a live key.

## Risks stay in a private register, out of this repository

Everything attached to this repository is public: issues, pull request titles and bodies, review comments, commit messages, branch names, docs, code comments and test names.

- **The test for what is sensitive:** could a stranger use the description to abuse the site, cost the owner money or reach someone else's jar? If yes, it is a risk and stays private. If no, it is an ordinary bug or feature and goes on the board. When unsure, treat it as a risk.
- **Risks and edge-case risks live in `risk-register.md`** in the private repository `kindyj/topupjar-private`, checked out beside this one at `../topupjar-private`. Read it before reviewing a pull request or filing anything about security, fraud or abuse. A risk listed there is not a finding unless the change makes it worse.
- **A newly found risk becomes a register row, not an issue,** as it arises. It becomes a board issue only when the owner says it is to be worked on, and that issue, branch and pull request have neutral names and say what to build, not how the gap is used.
- **Never describe a weakness publicly until its fix is deployed.**
- **A reviewer returns security findings to the session that launched it,** which records them in the register. The public comment carries the verdict and only what is safe to publish.
- **If the register is not on the machine, stop and say so.**

## Hosting and deploys

The server's skeleton is deployed to the web app. `docs/hosting.md` says what is planned, what is in place, and the commands for creating it, deploying and restoring a backup. `scripts/deploy.sh` is run only by the owner or an agent the owner asked in that conversation. Creating or changing anything in Azure, DNS, Stripe, Google Cloud or Resend needs the owner's say-so in that conversation, and so does every deploy.
