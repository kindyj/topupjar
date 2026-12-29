import { z } from 'zod';

/** What every route below `/api` answers with an error status: words the person may read. */
export const errorReplySchema = z.object({ error: z.string() });
