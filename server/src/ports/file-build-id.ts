import { readFileSync } from 'node:fs';

/** The build that `scripts/deploy-package.sh` named in the zip. A server run from its source has none. */
export function readBuildId(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}
