import type {
  DomainResponse,
  OpenPackRequest,
  OpenPackResponse,
  Pack,
  PackEvent,
  RecentResponse,
  StatusResponse,
} from '@shared/contract';

const BASE = '/cards/api';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'Something went wrong.');
  return body;
}

export const api = {
  openPack: (body: OpenPackRequest) =>
    request<OpenPackResponse>('/packs', { method: 'POST', body: JSON.stringify(body) }),
  pack: (id: string) => request<Pack>(`/packs/${id}`),
  domain: async (domain: string) =>
    DEMO ? (await import('./demo')).DEMO_DOMAIN : request<DomainResponse>(`/domains/${encodeURIComponent(domain)}`),
  recent: (limit = 24) => request<RecentResponse>(`/recent?limit=${limit}`),
  status: () => request<StatusResponse>('/status'),
};

// Subscribe to a pack's generation stream. The server replays the current
// state first, so a reconnect never misses a card.
export function subscribePack(id: string, onEvent: (event: PackEvent) => void): () => void {
  const source = new EventSource(`${BASE}/packs/${id}/events`);
  source.onmessage = (message) => {
    try {
      onEvent(JSON.parse(message.data) as PackEvent);
    } catch {
      // A malformed frame is dropped; the final pack event carries full state.
    }
  };
  source.onerror = () => {
    // EventSource reconnects on its own; when the pack is done the server
    // closes and the browser would retry forever, so the caller closes it
    // when it sees a terminal pack event.
  };
  return () => source.close();
}
