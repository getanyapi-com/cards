// A visitor types anything into one box. This turns the useful shapes into a
// bare registrable hostname and rejects the rest, so a bad input never becomes
// a paid lookup.

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ALPHA_TLD = /^[a-z]{2,63}$/;

// "Stripe.com", "https://www.stripe.com/pricing" and "stripe.com/" all give
// "stripe.com". Returns null when the input is not a hostname we can buy data
// about: an IP, a single label, a port, spaces, or junk characters.
export function normalizeDomain(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  if (!s || /\s/.test(s)) return null;

  s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/)[0] ?? '';
  // Credentials and ports mean this is a URL to a service, not a company site.
  if (!s || s.includes('@') || s.includes(':')) return null;
  s = s.replace(/\.+$/, '');
  if (!s) return null;

  // URL does the lowercasing and the IDNA/punycode conversion for us.
  let host: string;
  try {
    host = new URL(`https://${s}`).hostname;
  } catch {
    return null;
  }
  if (!host || host.includes(':') || host.startsWith('[')) return null;

  let labels = host.split('.');
  if (labels.length > 2 && labels[0] === 'www') labels = labels.slice(1);
  if (labels.length < 2) return null;

  const domain = labels.join('.');
  if (domain.length > 253) return null;
  for (const label of labels) {
    if (!LABEL.test(label)) return null;
  }
  // An all-numeric last label means an IP address, never a registrable name.
  const tld = labels[labels.length - 1] ?? '';
  if (!ALPHA_TLD.test(tld) && !tld.startsWith('xn--')) return null;

  return domain;
}
