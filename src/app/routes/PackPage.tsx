import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { Card } from '@shared/contract';
import { playDeal, playFlip, playReveal, playTear, setMuted, isMuted, unlockAudio } from '../audio/sfx';
import type { Phase } from '../scene/PackScene';

const PackScene = lazy(() => import('../scene/PackScene').then((m) => ({ default: m.PackScene })));
import { requestMotionAccess, useTilt } from '../scene/useTilt';
import { renderShareImage, shareOrDownload } from '../share/exportCard';
import { CardSheet } from '../ui/CardSheet';
import { Thumbs } from '../ui/Thumbs';
import { Wordmark } from '../ui/Wordmark';
import { useTurnstile } from '../ui/useTurnstile';
import { usePack } from './usePack';

export function PackPage() {
  const { domain = '', date } = useParams();
  const { container, getToken } = useTurnstile();
  const state = usePack(domain, date, getToken);
  const stageRef = useRef<HTMLDivElement>(null);
  const tilt = useTilt(stageRef);
  const [phase, setPhase] = useState<Phase>('sealed');
  const [activeIndex, setActiveIndex] = useState(0);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [veil, setVeil] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [sharing, setSharing] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const pack = state.pack;
  const cards = pack?.cards ?? [];
  const active = cards[activeIndex];
  const canTear = phase === 'sealed' && !!state.packArt && cards.length > 0;
  const allSeen = cards.length > 0 && cards.every((c) => revealed.has(c.id));

  const tear = useCallback(() => {
    if (!canTear) return;
    unlockAudio();
    void requestMotionAccess();
    playTear();
    setPhase('tearing');
  }, [canTear]);

  const onPhaseDone = useCallback((done: Phase) => {
    if (done === 'tearing') {
      playDeal();
      setPhase('opening');
    } else if (done === 'opening') {
      setPhase('reveal');
    }
  }, []);

  const flip = useCallback(() => {
    if (!active || phase !== 'reveal') return;
    if (revealed.has(active.id)) {
      setSheetOpen((v) => !v);
      return;
    }
    if (active.status !== 'done' && active.status !== 'failed') return;
    unlockAudio();
    playFlip();
    setRevealed((r) => new Set(r).add(active.id));
  }, [active, phase, revealed]);

  const onFlipLanded = useCallback((card: Card) => {
    playReveal(card.tier);
    if (card.tier === 'ultra' || card.tier === 'rare') {
      setVeil(true);
      setTimeout(() => setVeil(false), card.tier === 'ultra' ? 1800 : 900);
    }
  }, []);

  const next = useCallback(() => {
    if (activeIndex < cards.length - 1) {
      playDeal();
      setSheetOpen(false);
      setActiveIndex(activeIndex + 1);
    }
  }, [activeIndex, cards.length]);

  const share = useCallback(async () => {
    if (!pack || !active || !state.backArt) return;
    const face = state.cardArt.get(active.id);
    if (!face) return;
    setSharing(true);
    try {
      const blob = await renderShareImage({ card: active, palette: pack.palette, domain: pack.domain, face, back: state.backArt });
      await shareOrDownload(blob, `${pack.domain}-${active.type}.png`, `I pulled a ${active.tier} for ${pack.domain}. Open yours at getanyapi.com/cards`);
    } finally {
      setSharing(false);
    }
  }, [pack, active, state.backArt, state.cardArt]);

  // Gestures: a tap tears or flips; a horizontal swipe tears the pack or moves
  // to the next card.
  const onPointerDown = (e: React.PointerEvent) => {
    // Only the canvas is a gesture surface; buttons in the overlay handle
    // their own clicks and must not double as a tap on the card.
    drag.current = (e.target as HTMLElement).tagName === 'CANVAS' ? { x: e.clientX, y: e.clientY } : null;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const swipe = Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5;
    if (phase === 'sealed') {
      if (swipe || Math.hypot(dx, dy) < 8) tear();
    } else if (phase === 'reveal') {
      if (swipe && dx < 0 && active && revealed.has(active.id)) next();
      else if (Math.hypot(dx, dy) < 8) flip();
    }
  };

  useEffect(() => {
    setPhase('sealed');
    setActiveIndex(0);
    setRevealed(new Set());
    setSheetOpen(false);
  }, [pack?.id]);

  const printing = pack?.status === 'printing';
  const prompt = (() => {
    if (state.error) return null;
    if (!pack || !state.packArt) return 'Printing your pack…';
    if (phase === 'sealed') return cards.length === 0 ? 'Reading the site…' : 'Tap or swipe to tear it open';
    if (phase !== 'reveal' || !active) return '';
    if (!revealed.has(active.id)) return active.status === 'pending' || active.status === 'generating' ? 'This card is still printing…' : 'Tap to flip';
    return allSeen ? 'That is the whole pack.' : 'Tap for details, swipe for the next card';
  })();

  return (
    <div className="stage" ref={stageRef} onPointerDown={onPointerDown} onPointerUp={onPointerUp} style={{ background: pack ? `radial-gradient(ellipse at 50% 30%, ${pack.palette.secondary}33, var(--bg) 70%)` : undefined }}>
      {pack && (
        <Suspense fallback={null}>
        <PackScene
          phase={phase}
          cards={cards}
          cardArt={state.cardArt}
          backArt={state.backArt}
          packArt={state.packArt}
          activeIndex={activeIndex}
          revealed={revealed}
          tilt={tilt}
          onPhaseDone={onPhaseDone}
          onFlipLanded={onFlipLanded}
        />
        </Suspense>
      )}
      <div className={`veil${veil ? ' on' : ''}`} aria-hidden="true" />
      <div className="stage-ui">
        <header className="topbar">
          <Wordmark />
          <div className="right">
            <button className="btn" onClick={() => { const m = !muted; setMuted(m); setMutedState(m); }} aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? 'Sound off' : 'Sound on'}
            </button>
          </div>
        </header>
        <div ref={container} />
        {state.error && (
          <div className="center-msg">
            <h2>No pack today</h2>
            <p>{state.error}</p>
            <Link className="btn" to="/">Try another domain</Link>
          </div>
        )}
        <div className="stage-bottom">
          {prompt && <div className="prompt">{prompt}{printing && phase === 'reveal' ? ' · still printing' : ''}</div>}
          {phase === 'reveal' && cards.length > 0 && (
            <Thumbs cards={cards} activeIndex={activeIndex} revealed={revealed} onPick={(i) => { setSheetOpen(false); setActiveIndex(i); }} />
          )}
          <div className="actions">
            {canTear && <button className="btn primary" onClick={tear}>Tear open</button>}
            {phase === 'reveal' && active && revealed.has(active.id) && (
              <>
                <button className="btn primary" onClick={() => void share()} disabled={sharing || !state.cardArt.has(active.id)}>
                  {sharing ? 'Rendering…' : 'Share card'}
                </button>
                <button className="btn" onClick={() => setSheetOpen((v) => !v)}>Details</button>
                {activeIndex < cards.length - 1 && <button className="btn" onClick={next}>Next card</button>}
              </>
            )}
            {allSeen && <Link className="btn" to="/">Open another</Link>}
          </div>
          {state.history.length > 0 && (
            <div className="history" aria-label="Earlier packs for this domain">
              {state.history.map((h) => (
                <Link key={h.id} className="btn" to={`/${h.domain}/${h.date}`}>{h.date}</Link>
              ))}
            </div>
          )}
        </div>
      </div>
      {sheetOpen && active && <CardSheet card={active} onClose={() => setSheetOpen(false)} />}
    </div>
  );
}
