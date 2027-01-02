// Forbidden: a file beside index.ts that wires nothing.
import { systemClock } from './ports/system-clock.ts';

export const clock = systemClock;
