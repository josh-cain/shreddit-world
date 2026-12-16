-- Richer race pages: a photo, a one-line pitch, venue, course notes,
-- a day-of schedule, fee tiers and what the entry includes.
--
-- Multi-line fields hold one item per line. schedule and fee_tiers lines are
-- "left | right" pairs, e.g. "07:00 | Packet pickup opens" or
-- "Early bird (through Mar 1) | $85".
-- (0003 was taken by the Auth0 users migration, which is independent of this one.)

ALTER TABLE races ADD COLUMN tagline    TEXT NOT NULL DEFAULT '';
ALTER TABLE races ADD COLUMN hero_image TEXT;                      -- photo key, see src/photos.ts
ALTER TABLE races ADD COLUMN venue      TEXT NOT NULL DEFAULT '';
ALTER TABLE races ADD COLUMN start_time TEXT;                      -- HH:MM, local time
ALTER TABLE races ADD COLUMN course     TEXT NOT NULL DEFAULT '';
ALTER TABLE races ADD COLUMN schedule   TEXT NOT NULL DEFAULT '';
ALTER TABLE races ADD COLUMN fee_tiers  TEXT NOT NULL DEFAULT '';
ALTER TABLE races ADD COLUMN included   TEXT NOT NULL DEFAULT '';
