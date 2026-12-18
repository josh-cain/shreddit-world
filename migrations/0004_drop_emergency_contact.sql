-- Riders no longer give an emergency contact when they register. Drop the
-- column, and any contacts already collected, from registrations and accounts.
ALTER TABLE registrations DROP COLUMN emergency_contact;
ALTER TABLE users DROP COLUMN emergency_contact;
