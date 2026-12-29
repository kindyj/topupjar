import type { Clock } from './clock.ts';
import type { Database, Row, SqlValue } from './database.ts';

/** Everything a request can make the server reach outside itself for. `index.ts` picks the real ones, a test its own. */
export interface Ports {
  database: Database;
  clock: Clock;
}

export type { Clock, Database, Row, SqlValue };
