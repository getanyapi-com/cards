// Every URL a card shows is built here, from a field the API actually returned.
// These are documented canonical forms (the spec calls a Reddit permalink "the
// canonical reddit.com thread path"), not guesses, and the model never writes a
// URL: it picks an index and we map back to one of these.

export function redditThreadUrl(permalink: string): string | undefined {
  if (!permalink) return undefined;
  if (permalink.startsWith('http')) return permalink;
  return `https://www.reddit.com${permalink.startsWith('/') ? '' : '/'}${permalink}`;
}

export function subredditUrl(name: string): string | undefined {
  if (!name) return undefined;
  return `https://www.reddit.com/r/${name.replace(/^r\//, '')}`;
}

export function hackerNewsItemUrl(id: string): string | undefined {
  if (!id) return undefined;
  return `https://news.ycombinator.com/item?id=${encodeURIComponent(id)}`;
}

export function tiktokProfileUrl(handle: string): string | undefined {
  if (!handle) return undefined;
  return `https://www.tiktok.com/@${handle.replace(/^@/, '')}`;
}

export function instagramProfileUrl(handle: string): string | undefined {
  if (!handle) return undefined;
  return `https://www.instagram.com/${handle.replace(/^@/, '')}/`;
}

// Turns an href found in scraped HTML into something a browser can open.
export function absoluteUrl(href: string, base: string): string | undefined {
  if (!href) return undefined;
  try {
    return new URL(href, base).toString();
  } catch {
    return undefined;
  }
}

// Pulls a LinkedIn company page URL out of a search result link, so we only ever
// hand linkedin.company_posts a URL Google gave us.
export function linkedInCompanyUrl(link: string): string | undefined {
  const match = /linkedin\.com\/company\/([A-Za-z0-9_.-]+)/i.exec(link);
  if (!match?.[1]) return undefined;
  return `https://www.linkedin.com/company/${match[1]}/`;
}

// G2 product slugs arrive as a search-result link such as
// https://www.g2.com/products/<slug>/reviews.
export function g2ProductSlug(link: string): string | undefined {
  const match = /g2\.com\/products\/([A-Za-z0-9_.-]+)/i.exec(link);
  return match?.[1];
}

// Capterra review pages hang off a product URL like
// https://www.capterra.com/p/135003/Slack/.
export function capterraProductUrl(link: string): string | undefined {
  const match = /(https?:\/\/[^/]*capterra\.com\/p\/\d+\/[^/?#]+)/i.exec(link);
  return match?.[1] ? `${match[1]}/` : undefined;
}

// Meta publishes every ad in the Ad Library under its archive id, which is the
// id facebook.company_ads returns.
export function facebookAdUrl(id: string): string | undefined {
  if (!id) return undefined;
  return `https://www.facebook.com/ads/library/?id=${encodeURIComponent(id)}`;
}
