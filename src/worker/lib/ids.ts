// Identity and clock helpers. Everything time-shaped in this app is UTC,
// because a pack is "one per domain per UTC day" and the kill switch resets
// at midnight UTC.

export function newId(): string {
  return crypto.randomUUID();
}

export function utcDate(at: Date = new Date()): string {
  return at.toISOString().slice(0, 10);
}

export function nowIso(at: Date = new Date()): string {
  return at.toISOString();
}

// A pack's art and its card roll are reproducible from this number alone.
export function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] ?? 0;
}
