import type { Card } from '@shared/contract';
import { FINISH_LABEL, TIER_STYLE } from '../cardart/tierStyle';

// The readable side of a card: every item with its real link, the note, and
// the receipt. The 3D face is the showpiece; this is where the visitor acts.
export function CardSheet({ card, onClose }: { card: Card; onClose: () => void }) {
  const tier = TIER_STYLE[card.tier];
  const finish = FINISH_LABEL[card.finish];
  return (
    <div className="sheet" role="dialog" aria-label={card.title}>
      <button className="grab" aria-label="Close" onClick={onClose} style={{ border: 0, display: 'block' }} />
      <h3>{card.title}</h3>
      <div className="tierline" style={{ color: tier.color }}>
        {finish ? `${finish} · ` : ''}
        {tier.label}
      </div>
      {card.status === 'failed' ? (
        <p className="headline">This card did not print. The data behind it was not available today.</p>
      ) : (
        <p className="headline">{card.headline}</p>
      )}
      <ol>
        {card.items.map((item, i) => (
          <li key={i}>
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                <div className="t">{item.title}</div>
                {item.subtitle && <div className="s">{item.subtitle}</div>}
                {item.meta && <div className="m">{item.meta}</div>}
              </a>
            ) : (
              <div>
                <div className="t">{item.title}</div>
                {item.subtitle && <div className="s">{item.subtitle}</div>}
                {item.meta && <div className="m">{item.meta}</div>}
              </div>
            )}
          </li>
        ))}
      </ol>
      {card.note && <p className="note">{card.note}</p>}
      <div className="receipt">
        {card.sources.length} API call{card.sources.length === 1 ? '' : 's'} · ${card.costUsd.toFixed(3)} ·{' '}
        {Array.from(new Set(card.sources.map((s) => s.sku))).join(', ')}
      </div>
    </div>
  );
}
