import { useCallback, useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      execute: (id: string) => void;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

// An invisible Turnstile widget: the visitor never sees a challenge unless
// Cloudflare needs one. `getToken()` resolves with a fresh token, or undefined
// when no site key is configured (local development).
export function useTurnstile(): { container: React.RefObject<HTMLDivElement | null>; getToken: () => Promise<string | undefined> } {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const waiter = useRef<((t: string) => void) | null>(null);

  useEffect(() => {
    if (!SITE_KEY || !container.current) return;
    const el = container.current;
    const mount = () => {
      if (!window.turnstile || widget.current) return;
      widget.current = window.turnstile.render(el, {
        sitekey: SITE_KEY,
        size: 'invisible',
        execution: 'execute',
        callback: (token: string) => waiter.current?.(token),
        'error-callback': () => waiter.current?.(''),
      });
    };
    if (window.turnstile) {
      mount();
    } else {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = mount;
      document.head.appendChild(s);
    }
    return () => {
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, []);

  const getToken = useCallback(async () => {
    if (!SITE_KEY) return undefined;
    // Wait briefly for the script when the visitor is fast.
    for (let i = 0; i < 40 && !widget.current; i++) await new Promise((r) => setTimeout(r, 100));
    if (!widget.current || !window.turnstile) return undefined;
    const id = widget.current;
    return new Promise<string | undefined>((resolve) => {
      waiter.current = (t) => resolve(t || undefined);
      window.turnstile!.reset(id);
      window.turnstile!.execute(id);
    });
  }, []);

  return { container, getToken };
}
