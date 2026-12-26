-- From "I want this home" to the registered agreement. One row per deal between an owner and the people who want the home.
-- `wish` is what the tenants asked for. `terms` (what the agreement says) and `frozen` (what went to whoever files it) are
-- encrypted by the Worker (services/seal.ts), like every ID detail and every paper. `frozen` is wiped once the deal ends.
CREATE TABLE rentals (
  id            TEXT PRIMARY KEY,
  listing_id    TEXT NOT NULL REFERENCES listings(id),
  status        TEXT NOT NULL CHECK (status IN ('open','sent','chosen','reading','filing','registered','closed')),
  visit_on      TEXT,                      -- the day the tenant would like to come
  visit_slot    TEXT CHECK (visit_slot IN ('morning','afternoon','evening')),
  visit_ok      INTEGER,                   -- the owner's answer: 1 yes, 0 no, NULL not yet
  wish          TEXT NOT NULL DEFAULT '{}',
  terms         TEXT,
  partner_id    TEXT REFERENCES users(id), -- the partner broker who files it. NULL: the owner does
  frozen        TEXT,
  note          TEXT,                      -- the last word on it: why it was closed, or what the partner needs fixed
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  sent_at       TEXT,
  registered_at TEXT
);
CREATE INDEX idx_rentals_listing ON rentals (listing_id, status);
CREATE INDEX idx_rentals_partner ON rentals (partner_id, status);
-- An owner moves ahead with one group at a time for each home.
CREATE UNIQUE INDEX idx_rentals_one ON rentals (listing_id) WHERE status IN ('chosen','reading','filing');

-- The tenants of a deal, by the email address they sign in with. Nobody is told whether an address has an account.
CREATE TABLE rental_people (
  rental_id  TEXT NOT NULL REFERENCES rentals(id) ON DELETE CASCADE,
  email      TEXT NOT NULL,
  lead       INTEGER NOT NULL DEFAULT 0,   -- 1 = the person who asked for the home
  state      TEXT NOT NULL CHECK (state IN ('invited','joined')),
  agreed     TEXT,                         -- the version of the draft this person agreed to
  note       TEXT,                         -- what this person wants changed in the draft
  created_at TEXT NOT NULL,
  PRIMARY KEY (rental_id, email)
);
CREATE INDEX idx_rental_people_email ON rental_people (email);

-- What an agreement needs to know about a person, typed by that person and nobody else. Encrypted. Never an Aadhaar number.
CREATE TABLE details (
  user_id    TEXT PRIMARY KEY REFERENCES users(id),
  sealed     TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- The registered agreement and what comes with it. Encrypted bytes live in Workers KV under papers/<rental_id>/<id>.
CREATE TABLE papers (
  id         TEXT PRIMARY KEY,
  rental_id  TEXT NOT NULL REFERENCES rentals(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('agreement','index2','police','other')),
  name       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  added_by   TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_papers_rental ON papers (rental_id);
