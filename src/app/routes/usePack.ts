import { useEffect, useRef, useState } from 'react';
import type { Card, DomainResponse, Pack, PackEvent } from '@shared/contract';
import { ApiError, api, subscribePack } from '../api';
import { paintCardBack } from '../cardart/cardBack';
import { paintCardFace } from '../cardart/cardFace';
import { paintPackArt } from '../cardart/packArt';
import type { CardArt } from '../scene/PackScene';

export interface PackState {
  pack: Pack | null;
  history: DomainResponse['history'];
  error: string | null;
  packArt: HTMLCanvasElement | null;
  backArt: HTMLCanvasElement | null;
  cardArt: Map<string, CardArt>;
}

function loadLogo(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function mergeCard(pack: Pack, card: Card): Pack {
  const cards = pack.cards.some((c) => c.id === card.id)
    ? pack.cards.map((c) => (c.id === card.id ? card : c))
    : [...pack.cards, card].sort((a, b) => a.slot - b.slot);
  return { ...pack, cards };
}

// Owns the pack's data: opening or loading it, following its print stream,
// and painting the art the scene needs as each piece arrives.
export function usePack(domain: string, date: string | undefined, getToken: () => Promise<string | undefined>): PackState {
  const [pack, setPack] = useState<Pack | null>(null);
  const [history, setHistory] = useState<DomainResponse['history']>([]);
  const [error, setError] = useState<string | null>(null);
  const [packArt, setPackArt] = useState<HTMLCanvasElement | null>(null);
  const [backArt, setBackArt] = useState<HTMLCanvasElement | null>(null);
  const [cardArt, setCardArt] = useState<Map<string, CardArt>>(new Map());
  const painted = useRef<Set<string>>(new Set());
  const paletteKey = useRef<string>('');

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    setPack(null);
    setError(null);
    setPackArt(null);
    setBackArt(null);
    setCardArt(new Map());
    painted.current.clear();
    paletteKey.current = '';

    const apply = (event: PackEvent) => {
      if (cancelled) return;
      if (event.type === 'pack') {
        setPack(event.pack);
        if (event.pack.status !== 'printing') unsubscribe?.();
      } else if (event.type === 'profile') {
        setPack((p) => (p ? { ...p, profile: event.profile, palette: event.palette } : p));
      } else if (event.type === 'card') {
        setPack((p) => (p ? mergeCard(p, event.card) : p));
      } else if (event.type === 'failed') {
        setError(event.reason);
        unsubscribe?.();
      }
    };

    (async () => {
      try {
        const info = await api.domain(domain);
        if (cancelled) return;
        setHistory(info.history);
        let loaded: Pack | undefined;
        if (date) {
          if (info.today?.date === date) loaded = info.today;
          else {
            const summary = info.history.find((h) => h.date === date);
            if (!summary) throw new ApiError(404, `No pack was opened for ${domain} on ${date}.`);
            loaded = await api.pack(summary.id);
          }
        } else if (info.today) {
          loaded = info.today;
        } else {
          const token = await getToken();
          loaded = (await api.openPack({ domain, turnstileToken: token })).pack;
        }
        if (cancelled) return;
        setPack(loaded);
        if (loaded.status === 'failed') setError(loaded.failureReason ?? 'This pack could not be printed.');
        if (loaded.status === 'printing') unsubscribe = subscribePack(loaded.id, apply);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Something went wrong.');
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [domain, date, getToken]);

  // Pack front and card back, repainted only when the palette changes.
  useEffect(() => {
    if (!pack) return;
    const key = JSON.stringify(pack.palette) + (pack.profile?.name ?? '');
    if (key === paletteKey.current) return;
    paletteKey.current = key;
    let cancelled = false;
    void (async () => {
      // Same-origin copy of the logo; the original host sends no CORS headers.
      const logo = await loadLogo(pack.palette.logoUrl ? `/cards/api/logo/${encodeURIComponent(pack.domain)}` : undefined);
      const name = pack.profile?.name ?? pack.domain;
      const [front, back] = await Promise.all([
        paintPackArt({ name, domain: pack.domain, date: pack.date, seed: pack.seed, palette: pack.palette, logo }),
        paintCardBack(pack.palette, pack.domain, pack.seed),
      ]);
      if (cancelled) return;
      setPackArt(front);
      setBackArt(back);
    })();
    return () => {
      cancelled = true;
    };
  }, [pack]);

  // Card faces, painted once each as they finish.
  useEffect(() => {
    if (!pack) return;
    const ready = pack.cards.filter((c) => (c.status === 'done' || c.status === 'failed') && !painted.current.has(c.id));
    if (ready.length === 0) return;
    for (const c of ready) painted.current.add(c.id);
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        ready.map(async (card) => {
          const face = card.status === 'failed' ? { ...card, headline: 'This card did not print today.' } : card;
          const art = await paintCardFace({ card: face, palette: pack.palette, companyName: pack.profile?.name ?? pack.domain, seed: pack.seed });
          return [card.id, art] as const;
        }),
      );
      if (cancelled) return;
      setCardArt((prev) => {
        const next = new Map(prev);
        for (const [id, art] of entries) next.set(id, art);
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [pack]);

  return { pack, history, error, packArt, backArt, cardArt };
}
