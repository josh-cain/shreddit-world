export const DISCIPLINES = {
  road: 'Road',
  gravel: 'Gravel',
  xc: 'XC Mountain Bike',
  enduro: 'Enduro',
  downhill: 'Downhill',
  cyclocross: 'Cyclocross',
  fatbike: 'Fat Bike',
} as const;

export type Discipline = keyof typeof DISCIPLINES;

export function isDiscipline(value: unknown): value is Discipline {
  return typeof value === 'string' && Object.hasOwn(DISCIPLINES, value);
}

export interface Race {
  id: number;
  slug: string;
  name: string;
  discipline: Discipline;
  start_date: string;
  city: string;
  region: string;
  country: string;
  distance_km: number | null;
  elevation_m: number | null;
  description: string;
  categories: string;
  entry_fee_cents: number;
  capacity: number;
  registration_closes: string;
  organizer: string;
  website: string | null;
  /** One-line pitch shown on cards and the race page. */
  tagline: string;
  /** Photo key from src/photo-credits.json, or null for a plain gradient. */
  hero_image: string | null;
  venue: string;
  /** Start time on race day, HH:MM local. */
  start_time: string | null;
  /** Multi-line fields: one item per line. */
  course: string;
  /** Lines of "when | what", e.g. "Sat 7:00 AM | Packet pickup". */
  schedule: string;
  /** Lines of "tier | price", e.g. "Early bird (through Mar 1) | $85". */
  fee_tiers: string;
  included: string;
  created_at: string;
}

export interface RaceWithCount extends Race {
  registered: number;
}

export interface Registration {
  id: number;
  race_id: number;
  confirmation_code: string;
  first_name: string;
  last_name: string;
  email: string;
  category: string;
  team: string | null;
  emergency_contact: string;
  user_id: number | null;
  created_at: string;
}

export interface User {
  id: number;
  auth0_sub: string;
  email: string | null;
  email_verified: number;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  team: string | null;
  emergency_contact: string | null;
  created_at: string;
  last_login_at: string;
}

export interface RaceSearch {
  q?: string;
  discipline?: Discipline;
  region?: string;
  from?: string;
  to?: string;
  includePast?: boolean;
  limit?: number;
}

const RACE_WITH_COUNT = `
  SELECT r.*, (SELECT COUNT(*) FROM registrations g WHERE g.race_id = r.id) AS registered
  FROM races r`;

export async function searchRaces(db: D1Database, search: RaceSearch, today: string): Promise<RaceWithCount[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (search.q) {
    where.push(`(r.name LIKE ? ESCAPE '\\' OR r.city LIKE ? ESCAPE '\\' OR r.organizer LIKE ? ESCAPE '\\' OR r.description LIKE ? ESCAPE '\\' OR r.tagline LIKE ? ESCAPE '\\')`);
    const like = `%${search.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    params.push(like, like, like, like, like);
  }
  if (search.discipline) {
    where.push('r.discipline = ?');
    params.push(search.discipline);
  }
  if (search.region) {
    where.push('UPPER(r.region) = UPPER(?)');
    params.push(search.region);
  }
  const from = search.from ?? (search.includePast ? undefined : today);
  if (from) {
    where.push('r.start_date >= ?');
    params.push(from);
  }
  if (search.to) {
    where.push('r.start_date <= ?');
    params.push(search.to);
  }

  const sql = `${RACE_WITH_COUNT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY r.start_date ASC, r.name ASC
    LIMIT ?`;
  params.push(Math.min(Math.max(search.limit ?? 50, 1), 200));

  const { results } = await db.prepare(sql).bind(...params).all<RaceWithCount>();
  return results;
}

export async function getRaceBySlug(db: D1Database, slug: string): Promise<RaceWithCount | null> {
  return db.prepare(`${RACE_WITH_COUNT} WHERE r.slug = ?`).bind(slug).first<RaceWithCount>();
}

export async function listRegions(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare('SELECT DISTINCT region FROM races ORDER BY region')
    .all<{ region: string }>();
  return results.map((r) => r.region);
}

export interface NewRegistration {
  first_name: string;
  last_name: string;
  email: string;
  category: string;
  team: string | null;
  emergency_contact: string;
}

export type RegisterResult =
  | { ok: true; confirmation_code: string }
  | { ok: false; reason: 'full' | 'duplicate' };

/**
 * Inserts a registration only if the race still has room. The capacity check
 * and the insert are one SQL statement, so two riders can't grab the last spot.
 */
export async function createRegistration(
  db: D1Database,
  race: Pick<Race, 'id'>,
  reg: NewRegistration,
  userId: number,
): Promise<RegisterResult> {
  const code = confirmationCode();
  try {
    const [result] = await db.batch([
      db
        .prepare(
          `INSERT INTO registrations
             (race_id, confirmation_code, first_name, last_name, email, category, team, emergency_contact, user_id)
           SELECT r.id, ?, ?, ?, ?, ?, ?, ?, ?
           FROM races r
           WHERE r.id = ?
             AND (SELECT COUNT(*) FROM registrations g WHERE g.race_id = r.id) < r.capacity`,
        )
        .bind(code, reg.first_name, reg.last_name, reg.email, reg.category, reg.team, reg.emergency_contact, userId, race.id),
      // Remember the rider's details on their account to prefill their next registration.
      db
        .prepare(
          `UPDATE users SET first_name = ?, last_name = ?, team = ?, emergency_contact = ?
           WHERE id = ? AND changes() > 0`,
        )
        .bind(reg.first_name, reg.last_name, reg.team, reg.emergency_contact, userId),
    ]);
    if (!result || result.meta.changes === 0) return { ok: false, reason: 'full' };
    return { ok: true, confirmation_code: code };
  } catch (err) {
    if (
      err instanceof Error &&
      /UNIQUE constraint failed: registrations\.race_id, registrations\.(email|user_id)/.test(err.message)
    ) {
      return { ok: false, reason: 'duplicate' };
    }
    throw err;
  }
}

/** Creates or refreshes the rider's account from their Auth0 profile. */
export async function upsertUser(
  db: D1Database,
  p: { sub: string; email: string | null; email_verified: boolean; name: string | null; given_name: string | null; family_name: string | null },
): Promise<User> {
  const user = await db
    .prepare(
      `INSERT INTO users (auth0_sub, email, email_verified, name, first_name, last_name)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (auth0_sub) DO UPDATE SET
         email = excluded.email,
         email_verified = excluded.email_verified,
         name = excluded.name,
         first_name = COALESCE(users.first_name, excluded.first_name),
         last_name = COALESCE(users.last_name, excluded.last_name),
         last_login_at = datetime('now')
       RETURNING *`,
    )
    .bind(p.sub, p.email, p.email_verified ? 1 : 0, p.name, p.given_name, p.family_name)
    .first<User>();
  if (!user) throw new Error('upsertUser returned no row');
  return user;
}

export async function getUser(db: D1Database, id: number): Promise<User | null> {
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>();
}

export type UserRegistration = Registration & {
  race_slug: string;
  race_name: string;
  start_date: string;
  city: string;
  region: string;
};

export async function listUserRegistrations(db: D1Database, userId: number): Promise<UserRegistration[]> {
  const { results } = await db
    .prepare(
      `SELECT g.*, r.slug AS race_slug, r.name AS race_name, r.start_date, r.city, r.region
       FROM registrations g JOIN races r ON r.id = g.race_id
       WHERE g.user_id = ?
       ORDER BY r.start_date DESC, g.id DESC`,
    )
    .bind(userId)
    .all<UserRegistration>();
  return results;
}

export async function getRegistration(
  db: D1Database,
  code: string,
): Promise<UserRegistration | null> {
  return db
    .prepare(
      `SELECT g.*, r.slug AS race_slug, r.name AS race_name, r.start_date, r.city, r.region
       FROM registrations g JOIN races r ON r.id = g.race_id
       WHERE g.confirmation_code = ?`,
    )
    .bind(code)
    .first();
}

export async function listRegistrations(db: D1Database, raceId: number): Promise<Registration[]> {
  const { results } = await db
    .prepare('SELECT * FROM registrations WHERE race_id = ? ORDER BY created_at, id')
    .bind(raceId)
    .all<Registration>();
  return results;
}

export type NewRace = Omit<Race, 'id' | 'created_at'>;

export async function createRace(db: D1Database, race: NewRace): Promise<{ ok: true } | { ok: false; reason: 'slug_taken' }> {
  try {
    await db
      .prepare(
        `INSERT INTO races
          (slug, name, discipline, start_date, city, region, country, distance_km, elevation_m, description,
           categories, entry_fee_cents, capacity, registration_closes, organizer, website,
           tagline, hero_image, venue, start_time, course, schedule, fee_tiers, included)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        race.slug, race.name, race.discipline, race.start_date, race.city, race.region, race.country,
        race.distance_km, race.elevation_m, race.description, race.categories, race.entry_fee_cents,
        race.capacity, race.registration_closes, race.organizer, race.website,
        race.tagline, race.hero_image, race.venue, race.start_time, race.course, race.schedule, race.fee_tiers,
        race.included,
      )
      .run();
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && /UNIQUE constraint failed: races\.slug/.test(err.message)) {
      return { ok: false, reason: 'slug_taken' };
    }
    throw err;
  }
}

// Unambiguous characters only (no 0/O, 1/I/L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function confirmationCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = 'SW-';
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}
