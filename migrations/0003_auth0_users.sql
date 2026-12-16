-- Riders who log in with Auth0. Registrations are saved against the rider's account.
-- (Numbered 0003 to leave room for the race-data migration being added in parallel.)

CREATE TABLE users (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  auth0_sub         TEXT    NOT NULL UNIQUE,      -- Auth0 "sub" claim, e.g. auth0|abc or google-oauth2|123
  email             TEXT,                         -- from Auth0, lowercased
  email_verified    INTEGER NOT NULL DEFAULT 0,
  name              TEXT,
  -- Rider details remembered from the last registration, used to prefill the next one.
  first_name        TEXT,
  last_name         TEXT,
  team              TEXT,
  emergency_contact TEXT,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  last_login_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Older registrations (made before login was required) have no user.
ALTER TABLE registrations ADD COLUMN user_id INTEGER REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX idx_registrations_user ON registrations (user_id);
-- One entry per rider account per race.
CREATE UNIQUE INDEX idx_registrations_race_user ON registrations (race_id, user_id) WHERE user_id IS NOT NULL;
