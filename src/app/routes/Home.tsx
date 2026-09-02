import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { PackSummary, StatusResponse } from '@shared/contract';
import { TIERS } from '@shared/contract';
import { api } from '../api';
import { PackTile } from '../ui/PackTile';
import { Wordmark } from '../ui/Wordmark';

const HeroPack = lazy(() => import('../scene/HeroPack').then((m) => ({ default: m.HeroPack })));

function cleanDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0] ?? '';
}

export function Home() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState<PackSummary[]>([]);
  const [status, setStatus] = useState<StatusResponse | null>(null);

  useEffect(() => {
    void api.recent(36).then((r) => setRecent(r.packs ?? [])).catch(() => undefined);
    void api.status().then((st) => setStatus(typeof st.open === 'boolean' ? st : null)).catch(() => undefined);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const domain = cleanDomain(value);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) {
      setError('Enter a domain like stripe.com');
      return;
    }
    setError(null);
    void navigate(`/${domain}`);
  };

  return (
    <div className="page">
      <header className="topbar">
        <Wordmark />
        <div className="right">
          <a href="https://github.com/getanyapi-com/cards" target="_blank" rel="noopener noreferrer">
            Open source
          </a>
        </div>
      </header>
      <section className="hero">
        <div className="hero-pack" aria-hidden="true">
          <Suspense fallback={null}>
            <HeroPack />
          </Suspense>
        </div>
        <div className="hero-copy">
        <h1>
          Open a pack for your company.
          <br />
          <span className="dim">Every card is real data.</span>
        </h1>
        <p>
          Type a domain. We read the site, then buy five insights about it: the subreddits to post in, the X
          threads to answer, the ads your rival runs. Sometimes a rare.
        </p>
        <form className="domain-form" onSubmit={submit}>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="yourcompany.com"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Company domain"
          />
          <button type="submit" disabled={status ? !status.open : false}>
            {status && !status.open ? 'Sold out today' : 'Open pack'}
          </button>
        </form>
        {error && <div className="form-error">{error}</div>}
        <div className="form-hint">
          One pack per company per day. {status ? `${status.packsToday} opened today.` : ''}
        </div>
        </div>
      </section>
      <section className="section">
        <h2>Just opened</h2>
        {recent.length === 0 ? (
          <p style={{ color: 'var(--text-3)' }}>No packs yet. Yours would be the first.</p>
        ) : (
          <div className="grid">
            {recent.map((p) => (
              <PackTile key={p.id} pack={p} />
            ))}
          </div>
        )}
      </section>
      <section className="section">
        <h2>How rare is your pull?</h2>
        <div className="rarity">
          {TIERS.map((t) => (
            <div className="tier" key={t.tier}>
              <b>{t.label}</b>
              <span>{t.odds}</span>
            </div>
          ))}
        </div>
      </section>
      <footer className="footer">
        Built on <a href="https://getanyapi.com">AnyAPI</a>: any data API, one wallet, priced per request. The
        cost of every card is printed on it.
      </footer>
    </div>
  );
}
