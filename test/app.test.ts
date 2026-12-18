import { env, exports } from 'cloudflare:workers';
import { generateSignedCookie } from 'hono/cookie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE, sessionCookieValue } from '../src/auth';
import { upsertUser } from '../src/db';
import { PHOTOS } from '../src/photos';
import { RACES, buildSeedSql } from '../scripts/build-seed.mjs';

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
  first_name: 'Ada', last_name: 'Shred', email, category: 'Open', waiver: 'yes',
});

/** Creates a rider account and returns a Cookie header for a logged-in session. */
async function loginAs(email: string | null, sub = `auth0|${email ?? 'noemail'}`, roles: string[] = []) {
  const user = await upsertUser(env.DB, {
    sub, email, email_verified: true, name: 'Ada Shred', given_name: 'Ada', family_name: 'Shred',
  });
  const value = sessionCookieValue({ id: user.id, sub, email, name: user.name, roles });
  const setCookie = await generateSignedCookie(SESSION_COOKIE, value, env.SESSION_SECRET!);
  return { cookie: setCookie.split(';')[0]!, user };
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM registrations'),
    env.DB.prepare('DELETE FROM races'),
    env.DB.prepare('DELETE FROM users'),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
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
  it('requires login: the form is replaced by a login button and posts redirect to /login', async () => {
    await addRace('dirt-2099');
    const html = await (await fetchApp('/races/dirt-2099')).text();
    expect(html).toContain('Log in to register');
    expect(html).not.toContain('name="first_name"');

    const res = await fetchApp('/races/dirt-2099/register', form(rider('a@x.co')));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`/login?returnTo=${encodeURIComponent('/races/dirt-2099#register')}`);
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it('registers a logged-in rider against their account, using the account email', async () => {
    await addRace('dirt-2099');
    const { cookie, user } = await loginAs('ada@example.com');
    const res = await fetchApp('/races/dirt-2099/register', form({ ...rider('someone-else@x.co'), team: 'Dirt Crew' }, { cookie }));
    expect(res.status).toBe(303);
    const location = res.headers.get('location')!;
    expect(location).toMatch(/^\/registrations\/SW-[A-Z2-9]{8}\?new=1$/);

    const page = await (await fetchApp(location, { headers: { cookie } })).text();
    expect(page).toContain('registered for Race dirt-2099');

    const row = await env.DB.prepare('SELECT email, user_id FROM registrations').first<{ email: string; user_id: number }>();
    expect(row).toEqual({ email: 'ada@example.com', user_id: user.id });

    // Rider details are remembered on the account and prefill the next form.
    const saved = await env.DB.prepare('SELECT team FROM users WHERE id = ?').bind(user.id).first<{ team: string }>();
    expect(saved?.team).toBe('Dirt Crew');
    await addRace('mud-2099');
    const next = await (await fetchApp('/races/mud-2099', { headers: { cookie } })).text();
    expect(next).toContain('value="Dirt Crew"');
  });

  it("hides an account's confirmation page from other riders", async () => {
    await addRace('dirt-2099');
    const a = await loginAs('a@x.co');
    const b = await loginAs('b@x.co');
    const loc = (await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: a.cookie }))).headers.get('location')!;
    const path = loc.split('?')[0]!;
    expect((await fetchApp(path, { headers: { cookie: a.cookie } })).status).toBe(200);
    expect((await fetchApp(path, { headers: { cookie: b.cookie } })).status).toBe(404);
    expect((await fetchApp(path)).status).toBe(404);
  });

  it('lists my registrations', async () => {
    await addRace('dirt-2099');
    await addRace('road-2099', { discipline: 'road' });
    const a = await loginAs('a@x.co');
    const b = await loginAs('b@x.co');
    await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: a.cookie }));
    await fetchApp('/races/road-2099/register', form(rider(''), { cookie: b.cookie }));

    expect((await fetchApp('/me/registrations', { redirect: 'manual' })).status).toBe(303);
    const html = await (await fetchApp('/me/registrations', { headers: { cookie: a.cookie } })).text();
    expect(html).toContain('Race dirt-2099');
    expect(html).not.toContain('Race road-2099');
  });

  it('rejects invalid input with field errors', async () => {
    await addRace('dirt-2099');
    const { cookie } = await loginAs(null);
    for (const step of ['waiver', 'register']) {
      const res = await fetchApp(`/races/dirt-2099/${step}`, form({ ...rider('not-an-email'), category: 'Pro' }, { cookie }));
      expect(res.status).toBe(400);
      const html = await res.text();
      expect(html).toContain('Enter a valid email address.');
      expect(html).toContain('Pick a category.');
      expect(html).toContain('Step 1 of 2');
    }
  });

  it('asks for the details first, then shows the waiver on its own page', async () => {
    await addRace('dirt-2099');
    const { cookie } = await loginAs('ada@example.com');

    // Step 1 lives on the race page and has no waiver or emergency contact.
    const racePage = await (await fetchApp('/races/dirt-2099', { headers: { cookie } })).text();
    expect(racePage).toContain('action="/races/dirt-2099/waiver"');
    expect(racePage).not.toContain('name="waiver"');
    expect(racePage).not.toMatch(/emergency/i);

    // Step 2: the waiver page carries the details forward and saves nothing yet.
    const { waiver: _, ...details } = rider('');
    const res = await fetchApp('/races/dirt-2099/waiver', form({ ...details, team: 'Dirt Crew' }, { cookie }));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Event waiver');
    expect(html).toContain('action="/races/dirt-2099/register"');
    expect(html).toContain('name="waiver"');
    expect(html).toContain('<input type="hidden" name="category" value="Open"/>');
    expect(html).toContain('<input type="hidden" name="team" value="Dirt Crew"/>');
    expect(html).toContain('<input type="hidden" name="email" value="ada@example.com"/>');
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>())!;
    expect(n).toBe(0);

    // Not accepting the waiver keeps the rider on the waiver page.
    const unsigned = await fetchApp('/races/dirt-2099/register', form({ ...details, team: 'Dirt Crew' }, { cookie }));
    expect(unsigned.status).toBe(400);
    const unsignedHtml = await unsigned.text();
    expect(unsignedHtml).toContain('Event waiver');
    expect(unsignedHtml).toContain('You must accept the waiver');

    // "Edit details" goes back to the race page with the form filled in.
    const edit = await (await fetchApp('/races/dirt-2099/details', form({ ...details, team: 'Dirt Crew' }, { cookie }))).text();
    expect(edit).toContain('value="Dirt Crew"');
    expect(edit).toMatch(/<option value="Open" selected/);

    // Accepting it registers the rider.
    const signed = await fetchApp('/races/dirt-2099/register', form({ ...details, team: 'Dirt Crew', waiver: 'yes' }, { cookie }));
    expect(signed.status).toBe(303);
    expect(signed.headers.get('location')).toMatch(/^\/registrations\/SW-/);
  });

  it('requires login for the waiver step and redirects a bare GET back to the form', async () => {
    await addRace('dirt-2099');
    const res = await fetchApp('/races/dirt-2099/waiver', form(rider('a@x.co')));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toMatch(/^\/login/);
    const get = await fetchApp('/races/dirt-2099/waiver', { redirect: 'manual' });
    expect(get.status).toBe(303);
    expect(get.headers.get('location')).toBe('/races/dirt-2099#register');
  });

  it('sends a rider whose account no longer exists back to log in', async () => {
    await addRace('dirt-2099');
    const { cookie, user } = await loginAs('a@x.co');
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    for (const step of ['waiver', 'register']) {
      const res = await fetchApp(`/races/dirt-2099/${step}`, form(rider(''), { cookie }));
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toMatch(/^\/login/);
      expect(res.headers.get('set-cookie')).toMatch(/sw_session=;/);
    }
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it('no longer stores emergency contacts', async () => {
    for (const table of ['registrations', 'users']) {
      const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
      expect(results.map((c) => c.name)).not.toContain('emergency_contact');
    }
  });

  it('blocks a second entry per account or email, and enforces capacity', async () => {
    await addRace('dirt-2099', { capacity: 2 });
    const a = await loginAs('a@x.co');
    const a2 = await loginAs('a@x.co', 'google-oauth2|other-login-same-email');
    const b = await loginAs('b@x.co');
    const c = await loginAs('c@x.co');
    expect((await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: a.cookie }))).status).toBe(303);
    expect((await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: a.cookie }))).status).toBe(409);
    expect((await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: a2.cookie }))).status).toBe(409);
    expect((await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: b.cookie }))).status).toBe(303);
    const full = await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: c.cookie }));
    expect(full.status).toBe(409);
    expect(await full.text()).toContain('Sold out');
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>())!;
    expect(n).toBe(2);
  });

  it('refuses registration after it closes', async () => {
    await addRace('past-2000', { start_date: '2000-01-02', registration_closes: '2000-01-01' });
    const { cookie } = await loginAs('a@x.co');
    expect((await fetchApp('/races/past-2000/register', form(rider(''), { cookie }))).status).toBe(409);
  });

  it('rejects cross-site form posts', async () => {
    await addRace('dirt-2099');
    const { cookie } = await loginAs('a@x.co');
    const res = await fetchApp('/races/dirt-2099/register', form(rider(''), { origin: 'https://evil.example', cookie }));
    expect(res.status).toBe(403);
  });

  it('ignores a tampered session cookie', async () => {
    await addRace('dirt-2099');
    const { cookie } = await loginAs('a@x.co');
    const [name, rest] = cookie.split('=') as [string, string];
    const forged = `${name}=${encodeURIComponent(sessionCookieValue({ id: 999, sub: 'x', email: 'x@x.co', name: null, roles: ['admin'] }))}.${rest.split('.').pop()}`;
    const res = await fetchApp('/races/dirt-2099/register', form(rider(''), { cookie: forged }));
    expect(res.headers.get('location')).toMatch(/^\/login/);
  });

  it('still looks up older, pre-login registrations by code and email', async () => {
    await addRace('dirt-2099');
    await env.DB.prepare(
      `INSERT INTO registrations (race_id, confirmation_code, first_name, last_name, email, category)
       SELECT id, 'SW-OLDCODE2', 'Ada', 'Shred', 'a@x.co', 'Open' FROM races`,
    ).run();
    expect((await fetchApp('/registrations/lookup', form({ code: 'SW-OLDCODE2', email: 'wrong@x.co' }))).status).toBe(404);
    const ok = await fetchApp('/registrations/lookup', form({ code: 'sw-oldcode2', email: 'A@x.co' }));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('SW-OLDCODE2');
  });
});

describe('Auth0 login', () => {
  const fakeIdToken = (claims: Record<string, unknown>) => {
    const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc(claims)}.sig`;
  };

  async function startLogin(returnTo = '/races/dirt-2099#register') {
    const res = await fetchApp(`/login?returnTo=${encodeURIComponent(returnTo)}`, { redirect: 'manual' });
    expect(res.status).toBe(302);
    const authorize = new URL(res.headers.get('location')!);
    const txnCookie = res.headers.get('set-cookie')!.split(';')[0]!;
    return { authorize, txnCookie };
  }

  it('sends riders to Auth0 with PKCE, state and nonce', async () => {
    const { authorize } = await startLogin();
    expect(authorize.origin + authorize.pathname).toBe('https://shreddit-test.us.auth0.com/authorize');
    expect(authorize.searchParams.get('client_id')).toBe('test-client-id');
    expect(authorize.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/callback`);
    expect(authorize.searchParams.get('scope')).toBe('openid profile email');
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorize.searchParams.get('state')).toBeTruthy();
    expect(authorize.searchParams.get('nonce')).toBeTruthy();
  });

  it('completes the callback, creates the rider and returns them to the race', async () => {
    const { authorize, txnCookie } = await startLogin();
    const tokenFetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({
        id_token: fakeIdToken({
          iss: 'https://shreddit-test.us.auth0.com/', aud: 'test-client-id', exp: Math.floor(Date.now() / 1000) + 600,
          nonce: authorize.searchParams.get('nonce'), sub: 'auth0|rider1', email: 'Rider@Example.com', email_verified: true,
          name: 'Rider One', given_name: 'Rider', family_name: 'One',
          'https://shreddit.world/roles': ['admin', 42],
        }),
      }),
    );
    const res = await fetchApp(`/callback?code=abc&state=${authorize.searchParams.get('state')}`, {
      headers: { cookie: txnCookie }, redirect: 'manual',
    });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/races/dirt-2099#register');

    const [url, init] = tokenFetch.mock.calls[0]!;
    expect(String(url)).toBe('https://shreddit-test.us.auth0.com/oauth/token');
    const body = new URLSearchParams(String(init!.body));
    expect(body.get('code')).toBe('abc');
    expect(body.get('client_secret')).toBe('test-client-secret');
    expect(body.get('code_verifier')).toBeTruthy();

    const user = await env.DB.prepare('SELECT * FROM users WHERE auth0_sub = ?').bind('auth0|rider1').first<{ email: string; first_name: string }>();
    expect(user).toMatchObject({ email: 'rider@example.com', first_name: 'Rider' });

    const session = res.headers.getSetCookie().find((c) => c.startsWith('sw_session='))!;
    expect(session).toContain('HttpOnly');
    const me = await fetchApp('/me/registrations', { headers: { cookie: session.split(';')[0]! } });
    expect(me.status).toBe(200);
    expect(await me.text()).toContain('rider@example.com');
    // The roles claim from the post-login Action grants the organizer dashboard.
    expect((await fetchApp('/admin', { headers: { cookie: session.split(';')[0]! } })).status).toBe(200);
  });

  it('rejects a callback with the wrong state or nonce', async () => {
    const { txnCookie } = await startLogin();
    expect((await fetchApp('/callback?code=abc&state=wrong', { headers: { cookie: txnCookie } })).status).toBe(400);

    const again = await startLogin();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({
        id_token: fakeIdToken({
          iss: 'https://shreddit-test.us.auth0.com/', aud: 'test-client-id', exp: Math.floor(Date.now() / 1000) + 600,
          nonce: 'not-the-nonce', sub: 'auth0|rider1',
        }),
      }),
    );
    const res = await fetchApp(`/callback?code=abc&state=${again.authorize.searchParams.get('state')}`, {
      headers: { cookie: again.txnCookie },
    });
    expect(res.status).toBe(400);
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>())!;
    expect(n).toBe(0);
  });

  it('only allows same-site return paths', async () => {
    // A logged-in rider hitting /login is sent straight to returnTo, so this shows what it resolves to.
    const { cookie } = await loginAs('a@x.co');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/callback?code=x']) {
      const res = await fetchApp(`/login?returnTo=${encodeURIComponent(bad)}`, { headers: { cookie }, redirect: 'manual' });
      expect(res.headers.get('location')).toBe('/');
    }
    const ok = await fetchApp('/login?returnTo=%2Fraces%3Fq%3Dmud', { headers: { cookie }, redirect: 'manual' });
    expect(ok.headers.get('location')).toBe('/races?q=mud');
  });

  it('logs out locally and at Auth0', async () => {
    const { cookie } = await loginAs('a@x.co');
    const res = await fetchApp('/logout', form({}, { cookie }));
    expect(res.status).toBe(303);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://shreddit-test.us.auth0.com/v2/logout');
    expect(loc.searchParams.get('returnTo')).toBe(`${ORIGIN}/`);
    expect(res.headers.get('set-cookie')).toMatch(/^sw_session=;.*Max-Age=0/);
  });
});

/** Cookie header for a logged-in organizer (Auth0 "admin" role). */
async function adminAuth() {
  const { cookie } = await loginAs('organizer@x.co', 'auth0|organizer', ['admin']);
  return { cookie };
}

describe('organizer admin', () => {
  it('requires an Auth0 login with the admin role', async () => {
    const anon = await fetchApp('/admin/races/new', { redirect: 'manual' });
    expect(anon.status).toBe(303);
    expect(anon.headers.get('location')).toBe(`/login?returnTo=${encodeURIComponent('/admin/races/new')}`);

    const riderSession = await loginAs('rider@x.co');
    const forbidden = await fetchApp('/admin', { headers: { cookie: riderSession.cookie } });
    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toContain('Organizers only');
    const csv = await fetchApp('/admin/races/x/registrations.csv', { headers: { cookie: riderSession.cookie } });
    expect(csv.status).toBe(403);
    const post = await fetchApp('/admin/races', form({ name: 'Nope' }, { cookie: riderSession.cookie }));
    expect(post.status).toBe(403);

    // The old Basic auth password no longer works.
    const basic = await fetchApp('/admin', { headers: { authorization: `Basic ${btoa('admin:test-admin')}` }, redirect: 'manual' });
    expect(basic.status).toBe(303);

    const { cookie } = await adminAuth();
    const ok = await fetchApp('/admin', { headers: { cookie } });
    expect(ok.status).toBe(200);
  });

  it('hides the Organizers link from riders without the role', async () => {
    const { cookie } = await loginAs('rider@x.co');
    const html = await (await fetchApp('/races', { headers: { cookie } })).text();
    const navLink = /<a href="\/admin"[^>]*>\s*Organizers/;
    expect(html).not.toMatch(navLink);
    const admin = await adminAuth();
    expect(await (await fetchApp('/races', { headers: admin })).text()).toMatch(navLink);
  });

  it('creates a race and exports riders as CSV', async () => {
    const auth = await adminAuth();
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

    const { cookie } = await loginAs('a@x.co');
    await fetchApp('/races/test-crit-2099/register', form({ ...rider(''), category: 'Cat 3', team: '=HYPERLINK("x")' }, { cookie }));
    const csv = await (await fetchApp('/admin/races/test-crit-2099/registrations.csv', { headers: auth })).text();
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('confirmation_code,first_name,last_name,email,category,team,created_at');
    expect(lines[1]).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('demo seed and photos', () => {
  async function runSeed() {
    // Same statement boundaries scripts/d1.mjs uses: ";" at the end of a line.
    const statements = buildSeedSql(RACES, new Set(Object.keys(PHOTOS)))
      .split(/;\n/)
      .map((s) => s.replace(/^(--[^\n]*\n|\s)+/, '').trim())
      .filter(Boolean);
    for (const sql of statements) await env.DB.prepare(sql).run();
  }

  it('loads every demo race and rider, and can run again without duplicating', async () => {
    await runSeed();
    await runSeed();
    const races = await env.DB.prepare('SELECT COUNT(*) AS n FROM races').first<{ n: number }>();
    const regs = await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations').first<{ n: number }>();
    expect(races?.n).toBe(RACES.length);
    expect(regs?.n).toBe(RACES.reduce((n, r) => n + r.demo_riders, 0));
  });

  it('shows the photo, schedule, fees and sold-out status on a race page', async () => {
    await runSeed();
    const html = await (await fetchApp('/races/summit-smash-enduro-2027')).text();
    expect(html).toContain(`--img:url(&#39;/images/races/alpine-ridge.jpg&#39;)`);
    expect(html).toContain('Photo: TRAILSOURCE.COM');
    expect(html).toContain('Packet pickup and rider meeting');
    expect(html).toContain('Shuttle back from stage 5');
    expect(html).toContain('Sold out');

    const api = await (await fetchApp('/api/races/summit-smash-enduro-2027')).json<{ race: { photo: { url: string }; spots_left: number } }>();
    expect(api.race.photo.url).toBe('/images/races/alpine-ridge.jpg');
    expect(api.race.spots_left).toBe(0);
  });

  it('credits every photo on /photos', async () => {
    const html = await (await fetchApp('/photos')).text();
    for (const p of Object.values(PHOTOS)) {
      expect(html).toContain(p.src);
      expect(html).toContain(p.license);
    }
  });

  it('lets organizers pick a photo and add schedule lines', async () => {
    const auth = await adminAuth();
    const base = { name: 'Pic Test', discipline: 'xc', start_date: '2099-06-01', registration_closes: '2099-05-31', city: 'Ely', region: 'MN' };
    const bad = await fetchApp('/admin/races', form({ ...base, hero_image: 'nope' }, auth));
    expect(bad.status).toBe(400);

    const ok = await fetchApp(
      '/admin/races',
      form({ ...base, hero_image: 'dh-speed', start_time: '08:30', schedule: ' 8:00 AM | Pickup \r\n\r\n 8:30 AM | Start ' }, auth),
    );
    expect(ok.status).toBe(303);
    const row = await env.DB.prepare('SELECT hero_image, start_time, schedule FROM races WHERE slug = ?').bind('pic-test-2099').first();
    expect(row).toEqual({ hero_image: 'dh-speed', start_time: '08:30', schedule: '8:00 AM | Pickup\n8:30 AM | Start' });
  });
});
