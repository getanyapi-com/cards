import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import type { PackSummary } from '@shared/contract';
import { paintPackArt } from '../cardart/packArt';

// A pack in the home grid: its printed front, the company name, and one pip
// per card colored by tier so a rare pull is visible from across the page.
export function PackTile({ pack }: { pack: PackSummary }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;
    void paintPackArt(
      { name: pack.name, domain: pack.domain, date: pack.date, seed: pack.seed, palette: pack.palette },
      canvas,
    ).then(() => {
      if (cancelled) canvas.width = 0;
    });
    return () => {
      cancelled = true;
    };
  }, [pack]);
  return (
    <Link to={`/${pack.domain}/${pack.date}`} className="pack-tile">
      <div className="art" style={{ background: pack.palette.secondary }}>
        <canvas ref={ref} aria-label={`${pack.name} pack`} />
      </div>
      <div className="meta">
        <div className="name">{pack.name}</div>
        <div className="sub">{pack.date}</div>
        <div className="pips" aria-label="cards in this pack">
          {pack.cards.map((c) => (
            <span
              key={c.slot}
              className={`pip ${c.tier}${c.finish !== 'matte' && c.finish !== 'foil' ? ' shiny' : ''}`}
              title={`${c.title} (${c.tier}, ${c.finish})`}
            />
          ))}
        </div>
      </div>
    </Link>
  );
}
