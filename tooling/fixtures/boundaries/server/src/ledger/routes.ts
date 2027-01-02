// Allowed: another feature through its index file, the ports' index file, and a declared package.
import { PEOPLE } from '../accounts/index.ts';
import type { Clock } from '../ports/index.ts';
import { z } from 'zod';
// Forbidden: another feature's internals, and an import that leads nowhere.
import { PEOPLE as INTERNAL } from '../accounts/queries.ts';
import { MISSING } from './missing.ts';

export const seen: [string, string, unknown, Clock | undefined, unknown] = [
  PEOPLE,
  INTERNAL,
  MISSING,
  undefined,
  z,
];
