CREATE TABLE IF NOT EXISTS ton_grants (
  request_key TEXT PRIMARY KEY NOT NULL CHECK(length(request_key) BETWEEN 8 AND 96),
  guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  amount_nano INTEGER NOT NULL CHECK(typeof(amount_nano)='integer' AND amount_nano BETWEEN 1 AND 10000000000000),
  created_at INTEGER NOT NULL
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ton_grants_guest ON ton_grants(guest_id);
