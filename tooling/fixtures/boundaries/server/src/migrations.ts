// Allowed: a file that wires the server together.
import { systemClock } from './ports/system-clock.ts';

export const clock = systemClock;
