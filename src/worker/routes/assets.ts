import type { Env } from '../env';

const PREFIX = '/cards';

// The app is mounted at getanyapi.com/cards but the built files sit at the root
// of the assets bundle, so the prefix comes off before the lookup.
function stripCardsPrefix(pathname: string): string {
  if (pathname === PREFIX) return '/';
  if (pathname.startsWith(`${PREFIX}/`)) return pathname.slice(PREFIX.length);
  return pathname;
}

export async function serveAsset(env: Env, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const stripped = stripCardsPrefix(url.pathname);
  if (stripped !== url.pathname) {
    const target = new URL(url);
    target.pathname = stripped;
    const res = await env.ASSETS.fetch(new Request(target, request));
    // Vite's dev server serves the app under the /cards base and answers the
    // stripped path with a redirect back to it, which would loop. Fall through
    // to the original path when the stripped one is not the real file.
    if (res.status !== 404 && (res.status < 300 || res.status >= 400)) return res;
  }
  return env.ASSETS.fetch(request);
}
