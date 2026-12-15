import { Hono, type Context } from 'hono';
import { basicAuth } from 'hono/basic-auth';
import { csrf } from 'hono/csrf';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import type { Child } from 'hono/jsx';
import {
  createRace,
  createRegistration,
  getRaceBySlug,
  getRegistration,
  listRegions,
  listRegistrations,
  searchRaces,
  type RaceWithCount,
} from './db';
import { parseRace, parseRegistration, parseSearch } from './validation';
import { Layout } from './views/layout';
import {
  ConfirmationPage,
  HomePage,
  LookupPage,
  NotFoundPage,
  RaceDetailPage,
  RaceListPage,
  registrationStatus,
} from './views/pages';
import { AdminHome, AdminNewRace, AdminRace } from './views/admin';

export interface Env {
  DB: D1Database;
  SITE_NAME: string;
  ADMIN_PASSWORD?: string;
}

type AppEnv = { Bindings: Env };
type Ctx = Context<AppEnv>;

const app = new Hono<AppEnv>();

app.use(secureHeaders());
app.use(csrf());

/** Today's date (UTC) as YYYY-MM-DD. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function page(c: Ctx, title: string | undefined, body: Child, status: 200 | 400 | 404 | 409 = 200) {
  return c.html(
    <Layout title={title} siteName={c.env.SITE_NAME}>
      {body}
    </Layout>,
    status,
  );
}

// ---------- Public pages ----------

app.get('/', async (c) => {
  const [races, regions] = await Promise.all([searchRaces(c.env.DB, { limit: 6 }, today()), listRegions(c.env.DB)]);
  return page(c, undefined, <HomePage races={races} regions={regions} today={today()} />);
});

app.get('/races', async (c) => {
  const search = parseSearch(c.req.query());
  const [races, regions] = await Promise.all([searchRaces(c.env.DB, search, today()), listRegions(c.env.DB)]);
  return page(c, 'Find a race', <RaceListPage races={races} search={search} regions={regions} today={today()} />);
});

app.get('/races/:slug', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return page(c, 'Not found', <NotFoundPage />, 404);
  return page(c, race.name, <RaceDetailPage race={race} today={today()} />);
});

app.post('/races/:slug/register', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return page(c, 'Not found', <NotFoundPage />, 404);

  const rerender = (form: Parameters<typeof RaceDetailPage>[0]['form'], status: 400 | 409) =>
    page(c, race.name, <RaceDetailPage race={race} today={today()} form={form} />, status);

  const status = registrationStatus(race, today());
  if (!status.open) return rerender({ notice: `${status.label}.` }, 409);

  const parsed = parseRegistration(await c.req.parseBody(), race);
  if (!parsed.ok) return rerender({ errors: parsed.errors, values: parsed.values }, 400);

  const result = await createRegistration(c.env.DB, race, parsed.value);
  if (!result.ok) {
    const notice =
      result.reason === 'duplicate'
        ? 'That email is already registered for this race. Use "My registration" to find your confirmation.'
        : 'Sorry, this race just sold out.';
    return rerender({ notice, values: { ...parsed.value, team: parsed.value.team ?? '' } }, 409);
  }
  return c.redirect(`/registrations/${result.confirmation_code}?new=1`, 303);
});

app.get('/registrations/lookup', (c) => page(c, 'My registration', <LookupPage />));

app.post('/registrations/lookup', async (c) => {
  const body = await c.req.parseBody();
  const code = String(body.code ?? '').trim().toUpperCase();
  const email = String(body.email ?? '').trim().toLowerCase();
  const reg = code ? await getRegistration(c.env.DB, code) : null;
  if (!reg || reg.email !== email) {
    return page(
      c,
      'My registration',
      <LookupPage error="We couldn't find a registration with that code and email." code={code} email={email} />,
      404,
    );
  }
  return page(c, 'My registration', <ConfirmationPage reg={reg} justRegistered={false} />);
});

app.get('/registrations/:code', async (c) => {
  const reg = await getRegistration(c.env.DB, c.req.param('code').toUpperCase());
  if (!reg) return page(c, 'Not found', <NotFoundPage />, 404);
  return page(c, 'Registration confirmed', <ConfirmationPage reg={reg} justRegistered={c.req.query('new') === '1'} />);
});

// ---------- JSON API ----------

function publicRace(r: RaceWithCount) {
  const { id: _id, created_at: _created, registered, ...rest } = r;
  const status = registrationStatus(r, today());
  return { ...rest, spots_left: Math.max(r.capacity - registered, 0), registration_open: status.open };
}

app.get('/api/races', async (c) => {
  const races = await searchRaces(c.env.DB, parseSearch(c.req.query()), today());
  return c.json({ races: races.map(publicRace) });
});

app.get('/api/races/:slug', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return c.json({ error: 'not_found' }, 404);
  return c.json({ race: publicRace(race) });
});

app.get('/healthz', (c) => c.text('ok'));

// ---------- Organizer admin (HTTP Basic auth, user "admin") ----------

const requireAdmin = async (c: Ctx, next: () => Promise<void>) => {
  const password = c.env.ADMIN_PASSWORD;
  if (!password) return c.text('Admin is disabled: set the ADMIN_PASSWORD secret.', 503);
  return basicAuth({ username: 'admin', password, realm: 'Shreddit World organizers' })(c, next);
};
app.use('/admin', requireAdmin);
app.use('/admin/*', requireAdmin);

app.get('/admin', async (c) => {
  const races = await searchRaces(c.env.DB, { includePast: true, limit: 200 }, today());
  return page(c, 'Organizers', <AdminHome races={races} created={c.req.query('created')} />);
});

app.get('/admin/races/new', (c) => page(c, 'Add a race', <AdminNewRace />));

app.post('/admin/races', async (c) => {
  const parsed = parseRace(await c.req.parseBody());
  if (!parsed.ok) return page(c, 'Add a race', <AdminNewRace errors={parsed.errors} values={parsed.values} />, 400);
  const result = await createRace(c.env.DB, parsed.value);
  if (!result.ok) {
    const values = Object.fromEntries(Object.entries(parsed.value).map(([k, v]) => [k, v == null ? '' : String(v)]));
    return page(
      c,
      'Add a race',
      <AdminNewRace errors={{ slug: 'A race with this slug already exists.' }} values={values} />,
      409,
    );
  }
  return c.redirect(`/admin?created=${encodeURIComponent(parsed.value.slug)}`, 303);
});

app.get('/admin/races/:slug', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return page(c, 'Not found', <NotFoundPage />, 404);
  const registrations = await listRegistrations(c.env.DB, race.id);
  return page(c, `${race.name} riders`, <AdminRace race={race} registrations={registrations} />);
});

app.get('/admin/races/:slug/registrations.csv', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return c.text('Not found', 404);
  const rows = await listRegistrations(c.env.DB, race.id);
  const header = ['confirmation_code', 'first_name', 'last_name', 'email', 'category', 'team', 'emergency_contact', 'created_at'] as const;
  const csv = [header.join(','), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(','))].join('\r\n');
  return c.body(csv, 200, {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="${race.slug}-registrations.csv"`,
  });
});

function csvCell(v: string | number | null): string {
  let s = v == null ? '' : String(v);
  // Stop spreadsheet apps from treating rider-entered text as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

app.notFound((c) => page(c, 'Not found', <NotFoundPage />, 404));

app.onError((err, c) => {
  // Auth / CSRF failures from middleware carry their own response (401, 403).
  if (err instanceof HTTPException) return err.getResponse();
  console.error(err);
  return c.text('Something went wrong. Please try again.', 500);
});

export default app;
