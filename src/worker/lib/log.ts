// One line of JSON per event so Workers observability can query it. Only ids,
// names, costs and durations go in; never a key, a token or a raw upstream body.

export type Log = (msg: string, data?: Record<string, unknown>) => void;

export function createLog(base: Record<string, unknown> = {}): Log {
  return (msg, data) => {
    console.log(JSON.stringify({ at: nowStamp(), msg, ...base, ...data }));
  };
}

function nowStamp(): string {
  return new Date().toISOString();
}
