-- EaseMyLease D1 schema. Apply by hand: wrangler d1 migrations apply eml --remote (see docs/deploy.md).

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT,
  role          TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin')),
  can_list      INTEGER NOT NULL DEFAULT 0,   -- 1 = may create listings (invite-only at first)
  disabled      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  last_login_at TEXT
);

-- One row per listing. Searchable fields are columns; the rest of the property.json shape is in `data`.
-- `private` holds owner phone, flat number and notes: never read by public queries or public MCP tools.
CREATE TABLE listings (
  id                TEXT PRIMARY KEY,
  owner_id          TEXT NOT NULL REFERENCES users(id),
  slug              TEXT NOT NULL UNIQUE,
  status            TEXT NOT NULL CHECK (status IN ('draft','submitted','published','rejected','paused','rented','archived')),
  category          TEXT NOT NULL DEFAULT 'residential',
  city              TEXT,
  locality          TEXT,
  society           TEXT,
  bedrooms          INTEGER,
  rent              INTEGER,
  furnishing        TEXT,
  title             TEXT NOT NULL,
  summary           TEXT,
  data              TEXT NOT NULL DEFAULT '{}',
  private           TEXT NOT NULL DEFAULT '{}',
  review_note       TEXT,
  source            TEXT,                      -- e.g. import:kohinoor-sportsville-pune
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  submitted_at      TEXT,
  published_at      TEXT,
  last_confirmed_at TEXT                       -- owner said "still available" (30-day reminder)
);
CREATE INDEX idx_listings_search ON listings (status, city, category, rent);
CREATE INDEX idx_listings_owner ON listings (owner_id, updated_at);

-- Photo bytes live in Workers KV under key media/<listing_id>/<photo_id> (move to R2 later).
CREATE TABLE photos (
  id           TEXT PRIMARY KEY,
  listing_id   TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL DEFAULT 0,
  room         TEXT,
  alt          TEXT,
  content_type TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  created_at   TEXT NOT NULL
);
CREATE INDEX idx_photos_listing ON photos (listing_id, position);

-- Who did what, and through which door (web or mcp). Admin approvals are web-only.
CREATE TABLE audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL,
  actor_id   TEXT,
  via        TEXT NOT NULL,
  action     TEXT NOT NULL,
  listing_id TEXT,
  detail     TEXT
);
CREATE INDEX idx_audit_listing ON audit (listing_id, at);
