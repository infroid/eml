-- The record of money between an owner and the tenants of one home: the deposit first, then rent and anything else.
-- Both sides write and both see every line. A line is never changed or deleted: a mistake is struck out, and stays readable.
-- `sealed` holds what was paid, how much, when and how (encrypted by services/seal.ts), so a new kind of line needs no migration.
-- `state` and `say` are checked in services/deposit.ts. Deleting a deal that has lines fails on purpose: there is no CASCADE.
CREATE TABLE money_lines (
  id         TEXT PRIMARY KEY,
  rental_id  TEXT NOT NULL REFERENCES rentals(id),
  side       TEXT NOT NULL CHECK (side IN ('owner','tenant')), -- who wrote it
  state      TEXT NOT NULL DEFAULT 'open',
  sealed     TEXT NOT NULL,
  added_by   TEXT NOT NULL REFERENCES users(id),
  added_at   TEXT                          -- NULL: written before there was a record, and copied into it
);
CREATE INDEX idx_money_lines_rental ON money_lines (rental_id);

-- What was said to a line since: yes, no, keep or strike, by whom, when, and why.
CREATE TABLE money_marks (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  line_id TEXT NOT NULL REFERENCES money_lines(id),
  say     TEXT NOT NULL,
  side    TEXT NOT NULL CHECK (side IN ('owner','tenant')),
  by_id   TEXT NOT NULL REFERENCES users(id),
  note    TEXT,                            -- the reason, encrypted
  at      TEXT NOT NULL
);
CREATE INDEX idx_money_marks_line ON money_marks (line_id);

-- A paper that is taken out of a registered agreement leaves its row behind: who did it, when, and why (encrypted).
ALTER TABLE papers ADD COLUMN removed_at TEXT;
ALTER TABLE papers ADD COLUMN removed_by TEXT REFERENCES users(id);
ALTER TABLE papers ADD COLUMN why TEXT;
