import { Hono } from 'hono';
import type { Env } from '../env';
import { browseRoutes } from './browse';
import { logoRoutes } from './logo';
import { eventsRoutes } from './events';
import { packsRoutes } from './packs';

// Mounted at both /cards/api and /api: the main site proxies the first, and
// `wrangler dev` at the root serves the second.
export const apiRoutes = new Hono<{ Bindings: Env }>();

apiRoutes.route('/', packsRoutes);
apiRoutes.route('/', eventsRoutes);
apiRoutes.route('/', browseRoutes);
apiRoutes.route('/', logoRoutes);
apiRoutes.all('*', (c) => c.json({ error: 'No such endpoint.' }, 404));
