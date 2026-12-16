-- Races and registrations for Shreddit World.

CREATE TABLE races (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  slug                TEXT    NOT NULL UNIQUE,
  name                TEXT    NOT NULL,
  discipline          TEXT    NOT NULL CHECK (discipline IN ('road','gravel','xc','enduro','downhill','cyclocross','fatbike')),
  start_date          TEXT    NOT NULL,           -- YYYY-MM-DD
  city                TEXT    NOT NULL,
  region              TEXT    NOT NULL,           -- state / province
  country             TEXT    NOT NULL DEFAULT 'US',
  distance_km         REAL,
  elevation_m         INTEGER,
  description         TEXT    NOT NULL DEFAULT '',
  categories          TEXT    NOT NULL DEFAULT 'Open', -- comma separated
  entry_fee_cents     INTEGER NOT NULL DEFAULT 0,
  capacity            INTEGER NOT NULL DEFAULT 100,
  registration_closes TEXT    NOT NULL,           -- YYYY-MM-DD, inclusive
  organizer           TEXT    NOT NULL DEFAULT '',
  website             TEXT,
  created_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_races_start_date ON races (start_date);
CREATE INDEX idx_races_discipline ON races (discipline, start_date);
CREATE INDEX idx_races_region ON races (region, start_date);

CREATE TABLE registrations (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  race_id           INTEGER NOT NULL REFERENCES races (id) ON DELETE CASCADE,
  confirmation_code TEXT    NOT NULL UNIQUE,
  first_name        TEXT    NOT NULL,
  last_name         TEXT    NOT NULL,
  email             TEXT    NOT NULL,             -- stored lowercased
  category          TEXT    NOT NULL,
  team              TEXT,
  emergency_contact TEXT    NOT NULL,
  created_at        TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (race_id, email)
);

CREATE INDEX idx_registrations_race ON registrations (race_id);
