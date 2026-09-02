-- Exactly one request generates a pack. A viewer claims it by stamping this
-- column while it is NULL; every other viewer tails the rows instead. A claim
-- older than five minutes counts as abandoned and may be taken again.
ALTER TABLE packs ADD COLUMN generation_started_at TEXT;
