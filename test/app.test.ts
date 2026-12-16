import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

const ORIGIN = 'http://example.com';
const fetchApp = (path: string, init?: RequestInit) => exports.default.fetch(new Request(`${ORIGIN}${path}`, init));

function form(data: Record<string, string>, headers: Record<string, string> = {}): RequestInit {
  return {
    method: 'POST',
    body: new URLSearchParams(data),
    headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded', ...headers },
    redirect: 'manual',
  };
}

async function addRace(slug: string, over: Record<string, unknown> = {}) {
  const r = {
    slug, name: `Race ${slug}`, discipline: 'gravel', start_date: '2099-06-01', city: 'Emporia', region: 'KS',
    categories: 'Open,Singlespeed', capacity: 2, registration_closes: '2099-05-30', ...over,
  };
  await env.DB.prepare(
    `INSERT INTO races (slug, name, discipline, start_date, city, region, categories, capacity, registration_closes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(r.slug, r.name, r.discipline, r.start_date, r.city, r.region, r.categories, r.capacity, r.registration_closes).run();
}

const rider = (email: string) => ({
  first_name: 'Ada', last_name: 'Shred', email, category: 'Open', emergency_contact: 'Bob 555-0100', waiver: 'yes',
});

beforeEach(async () => {
  await env.DB.batch([env.DB.prepare('DELETE FROM registrations'), env.DB.prepare('DELETE FROM races')]);
});

describe('race finder', () => {
  it('lists upcoming races and filters by discipline, region and text', async () => {
    await addRace('dirt-2099');
    await addRace('road-2099', { discipline: 'road', region: 'CO', city: 'Boulder' });
    await addRace('old-2000', { start_date: '2000-01-01', registration_closes: '2000-01-01' });

    const all = await (await fetchApp('/api/races')).json<{ races: { slug: string }[] }>();
    expect(all.races.map((r) => r.slug).sort()).toEqual(['dirt-2099', 'road-2099']);

    const road = await (await fetchApp('/api/races?discipline=road')).json<{ races: { slug: string }[] }>();
    expect(road.races.map((r) => r.slug)).toEqual(['road-2099']);

    const ks = await (await fetchApp('/api/races?region=ks&past=1')).json<{ races: { slug: string }[] }>();
    expect(ks.races.map((r) => r.slug)).toEqual(['old-2000', 'dirt-2099']);

    const html = await (await fetchApp('/races?q=boulder')).text();
    expect(html).toContain('Race road-2099');
    expect(html).not.toContain('Race dirt-2099');
  });

  it('treats % and _ in search text literally', async () => {
    await addRace('dirt-2099');
    const res = await (await fetchApp('/api/races?q=%25')).json<{ races: unknown[] }>();
    expect(res.races).toHaveLength(0);
  });

  it('returns 404 for unknown races', async () => {
    expect((await fetchApp('/races/nope')).status).toBe(404);
    expect((await fetchApp('/api/races/nope')).status).toBe(404);
  });
});

describe('registration', () => {
  it('registers a rider and shows a confirmation', async () => {
    await addRace('dirt-2099');
    const res = await fetchApp('/races/dirt-2099/register', form(rider('Ada@Example.com')));
    expect(res.status).toBe(303);
    const location = res.headers.get('location')!;
    expect(location).toMatch(/^\/registrations\/SW-[A-Z2-9]{8}\?new=1$/);

    const page = await (await fetchApp(location)).text();
    expect(page).toContain('registered for Race dirt-2099');

    const row = await env.DB.prepare('SELECT email FROM registrations').first<{ email: string }>();
    expect(row?.email).toBe('ada@example.com');
  });

  it('rejects invalid input with field errors', async () => {
    await addRace('dirt-2099');
    const res = await fetchApp('/races/dirt-2099/register', form({ ...rider('not-an-email'), category: 'Pro', waiver: '' }));
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain('Enter a valid email address.');
    expect(html).toContain('Pick a category.');
    expect(html).toContain('You must accept the waiver');
  });

  it('blocks duplicate emails and enforces capacity', async () => {
    await addRace('dirt-2099', { capacity: 2 });
    expect((await fetchApp('/races/dirt-2099/register', form(rider('a@x.co')))).status).toBe(303);
    expect((await fetchApp('/races/dirt-2099/register', form(rider('A@X.co')))).status).toBe(409);
    expect((await fetchApp('/races/dirt-2099/register', form(rider('b@x.co')))).status).toBe(303);
    const full = await fetchApp('/races/dirt-2099/register', form(rider('c@x.co')));
    expect(full.status).toBe(409);
    expect(await full.text()).toContain('Sold out');
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>())!;
    expect(n).toBe(2);
  });

  it('refuses registration after it closes', async () => {
    await addRace('past-2000', { start_date: '2000-01-02', registration_closes: '2000-01-01' });
    expect((await fetchApp('/races/past-2000/register', form(rider('a@x.co')))).status).toBe(409);
  });

  it('rejects cross-site form posts', async () => {
    await addRace('dirt-2099');
    const res = await fetchApp('/races/dirt-2099/register', form(rider('a@x.co'), { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
  });

  it('looks up a registration only with the matching email', async () => {
    await addRace('dirt-2099');
    const loc = (await fetchApp('/races/dirt-2099/register', form(rider('a@x.co')))).headers.get('location')!;
    const code = loc.split('/')[2]!.split('?')[0]!;
    expect((await fetchApp('/registrations/lookup', form({ code, email: 'wrong@x.co' }))).status).toBe(404);
    const ok = await fetchApp('/registrations/lookup', form({ code: code.toLowerCase(), email: 'A@x.co' }));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain(code);
  });
});

describe('organizer admin', () => {
  const auth = { authorization: `Basic ${btoa('admin:test-admin')}` };

  it('requires a password', async () => {
    expect((await fetchApp('/admin')).status).toBe(401);
    expect((await fetchApp('/admin', { headers: { authorization: `Basic ${btoa('admin:nope')}` } })).status).toBe(401);
    expect((await fetchApp('/admin', { headers: auth })).status).toBe(200);
  });

  it('creates a race and exports riders as CSV', async () => {
    const res = await fetchApp(
      '/admin/races',
      form(
        {
          name: 'Test Crit', discipline: 'road', start_date: '2099-06-01', registration_closes: '2099-05-31',
          city: 'Denver', region: 'co', entry_fee: '25', capacity: '50', categories: 'Cat 3, Cat 4',
        },
        auth,
      ),
    );
    expect(res.status).toBe(303);
    const race = await (await fetchApp('/api/races/test-crit-2099')).json<{ race: { region: string; entry_fee_cents: number; categories: string } }>();
    expect(race.race).toMatchObject({ region: 'CO', entry_fee_cents: 2500, categories: 'Cat 3,Cat 4' });

    await fetchApp('/races/test-crit-2099/register', form({ ...rider('a@x.co'), category: 'Cat 3', team: '=HYPERLINK("x")' }));
    const csv = await (await fetchApp('/admin/races/test-crit-2099/registrations.csv', { headers: auth })).text();
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('confirmation_code,first_name,last_name,email,category,team,emergency_contact,created_at');
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
