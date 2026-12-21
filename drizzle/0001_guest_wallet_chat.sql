CREATE TABLE IF NOT EXISTS guests (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK(length(code)=12),
  token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
  balance INTEGER NOT NULL DEFAULT 0 CHECK(typeof(balance)='integer' AND balance BETWEEN 0 AND 10000000),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at > created_at)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS wallet_events (
  guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('spend','grant')),
  request_key TEXT NOT NULL CHECK(length(request_key) BETWEEN 8 AND 96),
  amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 1000000),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (guest_id,kind,request_key)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS one_admin_grant_key
ON wallet_events(request_key) WHERE kind='grant';
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS wallet_update_after_event
AFTER INSERT ON wallet_events
BEGIN
  UPDATE guests SET balance=balance+CASE NEW.kind WHEN 'grant' THEN NEW.amount ELSE -NEW.amount END
  WHERE id=NEW.guest_id;
END;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS guest_chat (
  guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL CHECK(seq BETWEEN 1 AND 500),
  sender TEXT NOT NULL CHECK(sender IN ('guest','owner')),
  text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 400),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(guest_id,seq)
) WITHOUT ROWID;
