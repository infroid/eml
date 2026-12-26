-- What has to happen once the agreement is registered: the society's app, an email to its office, the keys.
-- The owner keeps one list for each home. It holds no names: words like {tenants} stand where the agreement fills them in.
CREATE TABLE move_plans (
  listing_id TEXT PRIMARY KEY REFERENCES listings(id),
  steps      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
-- Every agreement gets a copy of its own when it is registered, encrypted like its terms. A later change to the home's list
-- does not move the ground under people who are moving in.
ALTER TABLE rentals ADD COLUMN move_in TEXT;
-- Who has done which step of an agreement. A row each, so that two people can tick in the same second.
CREATE TABLE move_ticks (
  rental_id TEXT NOT NULL REFERENCES rentals(id) ON DELETE CASCADE,
  step_id   TEXT NOT NULL,
  user_id   TEXT NOT NULL REFERENCES users(id),
  at        TEXT NOT NULL,
  PRIMARY KEY (rental_id, step_id, user_id)
);
