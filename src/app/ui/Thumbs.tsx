import type { Card } from '@shared/contract';
import { TIER_STYLE } from '../cardart/tierStyle';

export function Thumbs({
  cards,
  activeIndex,
  revealed,
  onPick,
}: {
  cards: Card[];
  activeIndex: number;
  revealed: Set<string>;
  onPick: (index: number) => void;
}) {
  return (
    <div className="thumbs" role="tablist" aria-label="Cards in this pack">
      {cards.map((card, i) => {
        const seen = revealed.has(card.id);
        return (
          <button
            key={card.id}
            role="tab"
            aria-selected={i === activeIndex}
            className={`thumb${i === activeIndex ? ' active' : ''}${seen ? '' : ' pending'}`}
            onClick={() => seen && onPick(i)}
            title={seen ? card.title : 'Not revealed yet'}
          >
            <span className="dot" style={{ background: seen ? TIER_STYLE[card.tier].color : '#3a3a44' }} />
          </button>
        );
      })}
    </div>
  );
}
