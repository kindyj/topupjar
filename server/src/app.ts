import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';

import { healthRoutes } from './health/routes.ts';
import type { Ports } from './ports/index.ts';
import { ReplyError } from './reply-error.ts';

interface AppOptions {
  ports: Ports;
  /** Where people open the site, with no slash at the end. Links in mail start with it. */
  public_url: string;
  /** What `/api/health` names as the build that is running. */
  build_id?: string | undefined;
  log_error: (error: unknown) => void;
}

export function createApp({ ports, public_url, build_id, log_error }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  // These two first, so that a refusal or an error from anything below carries them too.
  app.use(securityHeaders(public_url));
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json());
  app.use('/api', healthRoutes({ ...ports, build_id }));
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found.' });
  });

  app.use(replyToError(log_error));
  return app;
}

/** What tells a browser to be strict with every answer. A route may be stricter still. */
function securityHeaders(public_url: string): RequestHandler {
  const has_https = public_url.startsWith('https://');
  return (_request, response, next) => {
    response.set('X-Content-Type-Options', 'nosniff');
    response.set('X-Frame-Options', 'DENY');
    response.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    // A browser that was told this refuses to open the site without HTTPS.
    if (has_https) response.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}

/** Express finds an error handler by its four parameters, and its own one shows the stack. */
function replyToError(log_error: AppOptions['log_error']): ErrorRequestHandler {
  return (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof ReplyError) {
      const { status, message, retry_after_secs } = error;
      if (retry_after_secs !== undefined) response.set('Retry-After', String(retry_after_secs));
      response.status(status).json({ error: message });
      return;
    }
    const status = clientErrorStatus(error);
    if (status === undefined) log_error(error);
    response
      .status(status ?? 500)
      .json({ error: CLIENT_ERRORS.get(status) ?? 'Something went wrong. Try again.' });
  };
}

const CLIENT_ERRORS = new Map<number | undefined, string>([
  [400, 'That request could not be read.'],
  [404, 'Not found.'],
  [413, 'That is too long to save.'],
]);

/** The 4xx express puts on an error the request caused, such as a malformed path. */
function clientErrorStatus(error: unknown): number | undefined {
  if (!(error instanceof Error) || !('status' in error)) return undefined;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}
