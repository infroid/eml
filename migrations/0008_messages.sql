-- Telling people by email and on WhatsApp that it is their turn. Both ways are off until their secrets are set (docs/messages.md),
-- and while a way is off nothing is written here for it.
-- What each person chose: emails unless they switch them off, WhatsApp only from the moment they say yes.
ALTER TABLE users ADD COLUMN email_off INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN whatsapp_since TEXT;

-- What went out: enough to keep the daily limits and never send the same thing twice. No address, no number, no words.
CREATE TABLE messages (
  key      TEXT PRIMARY KEY,   -- the way, the kind, what it is about and whom it is for
  day      TEXT NOT NULL,      -- UTC
  way      TEXT NOT NULL CHECK (way IN ('email','whatsapp')),
  who      TEXT NOT NULL,      -- a hash of the email address of the account
  typed_by TEXT,               -- for an address without an account: who typed it
  state    TEXT NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','sent','failed')),
  error    TEXT
);
CREATE INDEX idx_messages_day ON messages (day, way, who);
