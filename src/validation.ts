import { getPhoto } from './photos';
import { isDiscipline, type NewRace, type NewRegistration, type Race, type RaceSearch } from './db';

export type FieldErrors = Record<string, string>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors; values: Record<string, string> };

type FormLike = Record<string, string | File | (string | File)[]>;

function str(form: FormLike, key: string, max = 200): string {
  const raw = form[key];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function raceCategories(race: Pick<Race, 'categories'>): string[] {
  return race.categories
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

export function parseSearch(query: Record<string, string | undefined>): RaceSearch {
  const search: RaceSearch = {};
  const q = query.q?.trim().slice(0, 100);
  if (q) search.q = q;
  if (isDiscipline(query.discipline)) search.discipline = query.discipline;
  const region = query.region?.trim().slice(0, 50);
  if (region) search.region = region;
  if (query.from && isIsoDate(query.from)) search.from = query.from;
  if (query.to && isIsoDate(query.to)) search.to = query.to;
  if (query.past === '1') search.includePast = true;
  const limit = Number(query.limit);
  if (Number.isInteger(limit) && limit > 0) search.limit = limit;
  return search;
}

/** Step 1 of registration: the rider's details. */
export function parseRiderDetails(form: FormLike, race: Pick<Race, 'categories'>): Parsed<NewRegistration> {
  const values = {
    first_name: str(form, 'first_name', 80),
    last_name: str(form, 'last_name', 80),
    email: str(form, 'email', 254).toLowerCase(),
    category: str(form, 'category', 80),
    team: str(form, 'team', 120),
  };
  const errors: FieldErrors = {};
  if (!values.first_name) errors.first_name = 'First name is required.';
  if (!values.last_name) errors.last_name = 'Last name is required.';
  if (!EMAIL_RE.test(values.email)) errors.email = 'Enter a valid email address.';
  if (!raceCategories(race).includes(values.category)) errors.category = 'Pick a category.';

  if (Object.keys(errors).length) return { ok: false, errors, values };
  return { ok: true, value: { ...values, team: values.team || null } };
}

/** Step 2 of registration: the rider must accept the waiver. */
export function waiverAccepted(form: FormLike): boolean {
  return str(form, 'waiver') === 'yes';
}

export const WAIVER_REQUIRED = 'You must accept the waiver to register.';

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function parseRace(form: FormLike): Parsed<NewRace> {
  const values = {
    name: str(form, 'name', 120),
    slug: str(form, 'slug', 80),
    discipline: str(form, 'discipline', 20),
    start_date: str(form, 'start_date', 10),
    registration_closes: str(form, 'registration_closes', 10),
    city: str(form, 'city', 80),
    region: str(form, 'region', 50).toUpperCase(),
    country: str(form, 'country', 2).toUpperCase() || 'US',
    distance_km: str(form, 'distance_km', 10),
    elevation_m: str(form, 'elevation_m', 10),
    categories: str(form, 'categories', 500),
    entry_fee: str(form, 'entry_fee', 10),
    capacity: str(form, 'capacity', 10),
    organizer: str(form, 'organizer', 120),
    website: str(form, 'website', 300),
    description: str(form, 'description', 4000),
    tagline: str(form, 'tagline', 200),
    hero_image: str(form, 'hero_image', 60),
    venue: str(form, 'venue', 120),
    start_time: str(form, 'start_time', 5),
    course: str(form, 'course', 2000),
    schedule: str(form, 'schedule', 2000),
    fee_tiers: str(form, 'fee_tiers', 1000),
    included: str(form, 'included', 1000),
  };
  const errors: FieldErrors = {};
  if (!values.name) errors.name = 'Name is required.';
  const slug = slugify(values.slug || `${values.name} ${values.start_date.slice(0, 4)}`);
  if (!slug) errors.slug = 'Slug is required.';
  if (!isDiscipline(values.discipline)) errors.discipline = 'Pick a discipline.';
  if (!isIsoDate(values.start_date)) errors.start_date = 'Use YYYY-MM-DD.';
  if (!isIsoDate(values.registration_closes)) errors.registration_closes = 'Use YYYY-MM-DD.';
  else if (isIsoDate(values.start_date) && values.registration_closes > values.start_date)
    errors.registration_closes = 'Registration must close on or before race day.';
  if (!values.city) errors.city = 'City is required.';
  if (!values.region) errors.region = 'State / region is required.';

  const optNum = (v: string, key: string, int: boolean): number | null => {
    if (!v) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || (int && !Number.isInteger(n))) {
      errors[key] = 'Must be a number.';
      return null;
    }
    return n;
  };
  const distance_km = optNum(values.distance_km, 'distance_km', false);
  const elevation_m = optNum(values.elevation_m, 'elevation_m', true);
  const fee = optNum(values.entry_fee, 'entry_fee', false) ?? 0;
  if (fee < 0) errors.entry_fee = 'Fee cannot be negative.';
  const capacity = optNum(values.capacity, 'capacity', true) ?? 100;
  if (capacity < 1) errors.capacity = 'Capacity must be at least 1.';

  const categories = values.categories
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .join(',');
  if (values.website && !/^https?:\/\//.test(values.website)) errors.website = 'Must start with http:// or https://';
  if (values.hero_image && !getPhoto(values.hero_image)) errors.hero_image = 'Pick a photo from the list.';
  if (values.start_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(values.start_time)) errors.start_time = 'Use HH:MM (24-hour).';

  if (Object.keys(errors).length || !isDiscipline(values.discipline)) return { ok: false, errors, values };
  return {
    ok: true,
    value: {
      slug,
      name: values.name,
      discipline: values.discipline,
      start_date: values.start_date,
      registration_closes: values.registration_closes,
      city: values.city,
      region: values.region,
      country: values.country,
      distance_km,
      elevation_m,
      categories: categories || 'Open',
      entry_fee_cents: Math.round(fee * 100),
      capacity,
      organizer: values.organizer,
      website: values.website || null,
      description: values.description,
      tagline: values.tagline,
      hero_image: values.hero_image || null,
      venue: values.venue,
      start_time: values.start_time || null,
      course: multiline(values.course),
      schedule: multiline(values.schedule),
      fee_tiers: multiline(values.fee_tiers),
      included: multiline(values.included),
    },
  };
}

/** Normalizes a one-item-per-line textarea: trims lines and drops blank ones. */
function multiline(v: string): string {
  return v
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/** Splits a multi-line field into items. */
export function lines(v: string | null | undefined): string[] {
  return (v ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Splits "left | right" lines (schedule, fee tiers) into pairs. */
export function pairs(v: string | null | undefined): [string, string][] {
  return lines(v).map((l) => {
    const i = l.indexOf('|');
    return i === -1 ? ['', l] : [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  });
}
