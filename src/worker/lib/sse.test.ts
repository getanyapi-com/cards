import { describe, expect, it } from 'vitest';
import type { PackEvent } from '@shared/contract';
import { SSE_KEEPALIVE, frameSse, writeWithin } from './sse';

describe('frameSse', () => {
  const event: PackEvent = { type: 'failed', reason: 'We could not read that site.' };

  it('sends one unnamed data frame terminated by a blank line', () => {
    const frame = frameSse(event);
    expect(frame.startsWith('data: ')).toBe(true);
    expect(frame.endsWith('\n\n')).toBe(true);
    expect(frame.split('\n\n')).toHaveLength(2);
  });

  it('round-trips through the JSON the browser will parse', () => {
    const payload = frameSse(event).slice('data: '.length).trimEnd();
    expect(JSON.parse(payload)).toEqual(event);
  });

  it('keeps a multi-line value on a single frame line', () => {
    const messy: PackEvent = { type: 'failed', reason: 'line one\nline two\r\nline three' };
    const frame = frameSse(messy);
    expect(frame.split('\n')).toHaveLength(3); // data line, then the blank-line terminator
    expect(JSON.parse(frame.slice('data: '.length).trimEnd())).toEqual(messy);
  });

  it('sends a keepalive as a comment the browser ignores', () => {
    expect(SSE_KEEPALIVE.startsWith(':')).toBe(true);
    expect(SSE_KEEPALIVE.endsWith('\n\n')).toBe(true);
  });
});

describe('writeWithin', () => {
  it('reports a write that lands', async () => {
    const writer = { write: async () => undefined };
    expect(await writeWithin(writer, new Uint8Array([1]), 50)).toBe(true);
  });

  it('gives up on a write nobody is reading', async () => {
    const writer = { write: () => new Promise<void>(() => undefined) };
    expect(await writeWithin(writer, new Uint8Array([1]), 20)).toBe(false);
  });

  it('treats a rejected write as a gone client', async () => {
    const writer = { write: async () => { throw new Error('closed'); } };
    expect(await writeWithin(writer, new Uint8Array([1]), 50)).toBe(false);
  });
});
