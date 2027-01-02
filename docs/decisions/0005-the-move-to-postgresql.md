# The move to PostgreSQL

The database moves from SQLite to PostgreSQL, before anything else on the board. The owner decided this on 2026-12-29, and the points below it on 2026-12-30 ([issue 43](https://github.com/kindyj/topupjar/issues/43) and its comments). The words in quotes are the ones recorded there.

## Which line of `0002-the-jar.md` this replaces

- **In "Later", the line "A move from SQLite to Postgres".** It is no longer for later.

## What was decided on 2026-12-29

- Every app of the owner's moves: "one database and one login for each app on a small server the apps share, and this is the top priority on every board". The server runs PostgreSQL 17 in Azure.
- Top Up Jar goes first. It has the fewest places that reach the database, and no live data to copy.
- The reason is where the database file is. It sits on the host's network disk, which [Microsoft](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/faqs-app-service-linux-new) says cannot give SQLite the locks it needs, and [SQLite's authors](https://www.sqlite.org/useovernet.html) warn against a database file on such a disk.
- The move is never one pull request. The interface becomes async first, still on SQLite, and then PostgreSQL is switched in behind it.
- Statements are plain SQL with parameters, with no ORM. Every row read back is parsed with zod, and every query has a test against a real database.
- Every transaction runs on one client and takes the app's advisory lock first.
- The app signs in to the database with its own login, never an administrator's.
- No test is skipped or weakened to get there, and a missing test database fails the run.

## What was decided on 2026-12-30

- **Migrations.** PostgreSQL gets its own list, which starts at 1 with the whole current schema. SQLite's entries stay untouched and are deleted with SQLite. Until then one test proves that the two schemas match.
- **A deploy that changes the schema** waits for no backup on PostgreSQL, because the server can be restored to any minute.
- **The setting that chooses PostgreSQL** is added only at the switch. Until then the merged code keeps using SQLite.
- **The owner's files.** Each pull request of the move changes the lines of `CLAUDE.md` and of these records that it makes untrue, saying only what the app standard and the owner's recorded decisions say. Each gets two independent reviews.
- **Tests** run on PGlite on a developer's machine and on the PC that deploys. In CI the whole suite meets a real PostgreSQL.
- **The engineering questions of the move** are this project's manager's to decide, from research recorded on the issue with the reason. The owner is asked only about "money, accounts, legal texts and what people see".
- **When SQLite goes.** The switch has held after 7 days live on PostgreSQL with health ok and no return to SQLite. The manager then removes SQLite.
- **Backups on PostgreSQL.** There is no nightly dump for now: "the server's 35 days of point-in-time restore is the backup". So the health route reports no dump's age, which an earlier decision of the same day had asked for.

## Where the rest is

`docs/postgresql-plan.md` says how the move is done, slice by slice, and gives the engineering choices with their reasons. It is deleted together with SQLite.
