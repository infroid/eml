-- How a stay ends: a last day, the home handed back, the deposit settled, and then it is over. The status stays 'registered'
-- all the way, because the agreement and its papers stay as they are. Words people wrote are encrypted (services/seal.ts).

-- Every last day somebody named. Nothing is changed or deleted: the newest one that was not taken back counts.
CREATE TABLE notices (
  id          TEXT PRIMARY KEY,
  rental_id   TEXT NOT NULL REFERENCES rentals(id),
  side        TEXT NOT NULL CHECK (side IN ('owner','tenant')), -- who gave it
  by_id       TEXT NOT NULL REFERENCES users(id),
  last_day    TEXT NOT NULL,
  why         TEXT,
  at          TEXT NOT NULL,
  state       TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','yes','no','back')), -- what the other side said, or taken back
  answer_by   TEXT REFERENCES users(id),
  answer_note TEXT,
  answered_at TEXT
);
CREATE INDEX idx_notices_rental ON notices (rental_id, at);

-- How the home was handed over: `in` on the first day, `out` on the last. Both sides write in the same record. Whoever saved
-- it last stands behind it, and with the other side's yes it stays as it is.
CREATE TABLE handovers (
  rental_id TEXT NOT NULL REFERENCES rentals(id),
  kind      TEXT NOT NULL CHECK (kind IN ('in','out')),
  sealed    TEXT NOT NULL,                 -- day, keys, meters, and what each side says about the condition
  side      TEXT NOT NULL CHECK (side IN ('owner','tenant')),
  by_id     TEXT NOT NULL REFERENCES users(id),
  saved_at  TEXT NOT NULL,
  agreed_by TEXT REFERENCES users(id),
  agreed_at TEXT,
  PRIMARY KEY (rental_id, kind)
);

-- Photos of a handover, and the bill behind a line in the record of payments. Encrypted bytes live in Workers KV under
-- proofs/<rental_id>/<id>. Not in `papers`: a partner broker has no part in them.
CREATE TABLE proofs (
  id         TEXT PRIMARY KEY,
  rental_id  TEXT NOT NULL REFERENCES rentals(id),
  about      TEXT NOT NULL,                -- 'in', 'out', or the id of a line in money_lines
  side       TEXT NOT NULL CHECK (side IN ('owner','tenant')),
  type       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  added_by   TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  removed_at TEXT,                         -- the file is gone, the line stays
  removed_by TEXT REFERENCES users(id)
);
CREATE INDEX idx_proofs_rental ON proofs (rental_id, about);

-- When each side said that nothing is open any more, and when it was over.
ALTER TABLE rentals ADD COLUMN owner_done TEXT;
ALTER TABLE rentals ADD COLUMN tenants_done TEXT;
ALTER TABLE rentals ADD COLUMN ended_at TEXT;
