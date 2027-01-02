/**
 * The schema on PostgreSQL. Add to the end. A migration that has reached the live site is never
 * edited or moved. A new table also goes at the end of the list in `sqlite-migrations.ts`, which
 * `schemas-match.test.ts` checks.
 */
export const MIGRATIONS: readonly string[] = [];
