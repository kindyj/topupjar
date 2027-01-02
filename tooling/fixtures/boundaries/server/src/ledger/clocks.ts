// Forbidden: a port's implementation, one in a folder under ports/, that folder's own index, a type
// alone, and an import() call.
import { systemClock } from '../ports/system-clock.ts';
import { migrate } from '../ports/postgres/migrate.ts';
import { migrate as again } from '../ports/postgres/index.ts';
import type { Clock } from '../ports/clock.ts';

export const clocks: Clock[] = [systemClock];
export const migrations = [migrate, again, () => import('../ports/file-clock.ts')];
