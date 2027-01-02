import type { HealthReply } from '@topupjar/shared';
import { Router } from 'express';

import type { Ports } from '../ports/index.ts';

interface HealthOptions extends Pick<Ports, 'database' | 'clock'> {
  build_id: string | undefined;
}

export function healthRoutes({ database, clock, build_id }: HealthOptions): Router {
  const router = Router();

  router.get('/health', async (_request, response) => {
    await database.get('SELECT 1');
    const reply: HealthReply = { status: 'ok', checked_at: clock.now().toISOString(), build_id };
    response.json(reply);
  });

  return router;
}
