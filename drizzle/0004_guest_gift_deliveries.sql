CREATE TABLE IF NOT EXISTS guest_gift_deliveries (
  recipient_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  inbox_id INTEGER NOT NULL CHECK(inbox_id BETWEEN 1 AND 5000),
  sender_id INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  request_key TEXT NOT NULL CHECK(length(request_key) BETWEEN 8 AND 96),
  target_username TEXT NOT NULL CHECK(length(target_username) BETWEEN 3 AND 30),
  from_username TEXT NOT NULL CHECK(length(from_username) BETWEEN 3 AND 30),
  gift_id TEXT NOT NULL CHECK(length(gift_id) BETWEEN 1 AND 20 AND gift_id NOT GLOB '*[^0-9]*'),
  quantity INTEGER NOT NULL CHECK(typeof(quantity)='integer' AND quantity BETWEEN 1 AND 100),
  unit_cost INTEGER NOT NULL CHECK(typeof(unit_cost)='integer' AND unit_cost BETWEEN 1 AND 100000),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(recipient_id,inbox_id),
  UNIQUE(sender_id,request_key),
  CHECK(sender_id IS NULL OR sender_id<>recipient_id)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS gift_debit_after_delivery
AFTER INSERT ON guest_gift_deliveries
BEGIN
  UPDATE guests SET balance=balance-(NEW.unit_cost*NEW.quantity) WHERE id=NEW.sender_id;
END;
