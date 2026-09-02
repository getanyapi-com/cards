import type { PackEvent } from '@shared/contract';

// Frames carry no event name, so the browser's EventSource.onmessage sees every
// one of them; the discriminator lives in the JSON as PackEvent.type.
export function frameSse(event: PackEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

// A comment frame. Proxies drop a stream that goes quiet, and the tail loop can
// sit still for a minute while another request generates the cards.
export const SSE_KEEPALIVE = ': keepalive\n\n';

export const SSE_HEADERS: Record<string, string> = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  // The main site proxies /cards/* through Cloudflare; without this a buffering
  // hop would hold every card until the pack finished.
  'x-accel-buffering': 'no',
};

// A write to a stream nobody is reading does not fail, it waits forever on
// backpressure. Bound it: a write that has not landed within `ms` means the
// client is gone, and the caller stops writing so generation can finish.
export async function writeWithin(
  writer: { write(chunk: Uint8Array): Promise<void> },
  chunk: Uint8Array,
  ms: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([writer.write(chunk).then(() => true, () => false), timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
