import { Hono } from 'hono';
import type { Env } from './env';
import { createLog } from './lib/log';
import { apiRoutes } from './routes/api';
import { serveAsset } from './routes/assets';

const app = new Hono<{ Bindings: Env }>();

app.route('/cards/api', apiRoutes);
app.route('/api', apiRoutes);

// Everything else is the single-page app and its files.
app.all('*', (c) => serveAsset(c.env, c.req.raw));

// An unexpected throw must never hand the visitor an upstream message or a
// stack; those go to the log.
app.onError((err, c) => {
  createLog({ route: 'unhandled' })('request failed', {
    path: new URL(c.req.url).pathname,
    error: err instanceof Error ? err.message : String(err),
  });
  return c.json({ error: 'Something went wrong. Try again.' }, 500);
});

export default app;
