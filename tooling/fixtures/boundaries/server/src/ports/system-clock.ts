// Allowed: a port uses the files beside it.
import type { Clock } from './clock.ts';

export const systemClock: Clock = { now: () => new Date(0) };
