-- Registering the agreement and telling the police are two services. A partner broker can offer one or both, and a deal can
-- have one broker for both or one for each. rentals.partner_id stays the broker who registers.

-- What a partner does and asks for, in rupees for one agreement, as an admin wrote it down. NULL: they have not told us.
-- `fee_both` is one price for the two together. A partner without a row does both and has named no fee.
CREATE TABLE partners (
  user_id          TEXT PRIMARY KEY REFERENCES users(id),
  registers        INTEGER NOT NULL,
  police           INTEGER NOT NULL,
  fee_registration INTEGER,
  fee_police       INTEGER,
  fee_both         INTEGER,
  charges          INTEGER NOT NULL DEFAULT 0, -- 1: the fee for the registration covers the stamp duty and the charges of the state
  includes         TEXT,                   -- what else the fee covers, in a line the owner reads
  updated_at       TEXT NOT NULL
);
-- The fee as it stood when the owner picked them. With one price for both it is all here, and police.fee is 0.
ALTER TABLE rentals ADD COLUMN partner_fee INTEGER;
ALTER TABLE rentals ADD COLUMN partner_charges INTEGER;

-- Who tells the police about the tenants. No row: nobody was named, as in an agreement that was made elsewhere.
CREATE TABLE police (
  rental_id  TEXT PRIMARY KEY REFERENCES rentals(id) ON DELETE CASCADE,
  who_id     TEXT NOT NULL REFERENCES users(id), -- a partner broker, or the owner
  fee        INTEGER,
  state      TEXT NOT NULL CHECK (state IN ('picked','open','returned','done')), -- picked: they see nothing yet
  note       TEXT,                         -- why the broker gave it back
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_police_who ON police (who_id, state);
-- The people this tenant lets have their details for the police: their ids, with a space between. It opens for somebody only
-- when they are in it for every tenant.
ALTER TABLE rental_people ADD COLUMN police_ok TEXT;
