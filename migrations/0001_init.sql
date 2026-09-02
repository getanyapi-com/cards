CREATE TABLE packs (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  date TEXT NOT NULL,
  seed INTEGER NOT NULL,
  status TEXT NOT NULL,
  palette_json TEXT NOT NULL,
  profile_json TEXT,
  failure_reason TEXT,
  total_cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE (domain, date)
);
CREATE INDEX packs_created_at ON packs (created_at DESC);
CREATE INDEX packs_domain ON packs (domain, date DESC);

CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES packs (id),
  slot INTEGER NOT NULL,
  type TEXT NOT NULL,
  tier TEXT NOT NULL,
  finish TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  note TEXT,
  sources_json TEXT NOT NULL DEFAULT '[]',
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  UNIQUE (pack_id, slot)
);

-- One row per UTC day; the kill switch reads it before any paid call.
CREATE TABLE spend_days (
  date TEXT PRIMARY KEY,
  spent_usd REAL NOT NULL DEFAULT 0,
  packs INTEGER NOT NULL DEFAULT 0
);

-- Domains that could not be read, cached so a bad domain costs once per day.
CREATE TABLE domain_failures (
  domain TEXT NOT NULL,
  date TEXT NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY (domain, date)
);
