import { Hono, type Context } from 'hono';
import { csrf } from 'hono/csrf';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import type { Child } from 'hono/jsx';
import {
  createRace,
  createRegistration,
  getRaceBySlug,
  getRegistration,
  getUser,
  listRegions,
  listRegistrations,
  listUserRegistrations,
  searchRaces,
  upsertUser,
  type RaceWithCount,
} from './db';
import {
  authConfig,
  beginLogin,
  endSession,
  finishLogin,
  isAdmin,
  LoginError,
  logoutUrl,
  readSession,
  safeReturnTo,
  startSession,
  type AuthEnv,
  type SessionUser,
} from './auth';
import { parseRace, parseRiderDetails, parseSearch, waiverAccepted, WAIVER_REQUIRED } from './validation';
import { getPhoto } from './photos';
import { Layout } from './views/layout';
import {
  ConfirmationPage,
  HomePage,
  LoginErrorPage,
  LookupPage,
  NotOrganizerPage,
  MyRegistrationsPage,
  NotFoundPage,
  PhotoCreditsPage,
  RaceDetailPage,
  RaceListPage,
  registrationStatus,
  WaiverPage,
} from './views/pages';
import { AdminHome, AdminNewRace, AdminRace } from './views/admin';

export interface Env extends AuthEnv {
  DB: D1Database;
  SITE_NAME: string;
}

type AppEnv = { Bindings: Env; Variables: { user: SessionUser | null } };
type Ctx = Context<AppEnv>;

const app = new Hono<AppEnv>();

app.use(secureHeaders());
app.use(csrf());
app.use(async (c, next) => {
  c.set('user', await readSession(c, c.env));
  await next();
});

/** Today's date (UTC) as YYYY-MM-DD. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function page(c: Ctx, title: string | undefined, body: Child, status: 200 | 400 | 403 | 404 | 409 | 503 = 200) {
  return c.html(
    <Layout title={title} siteName={c.env.SITE_NAME} user={c.get('user')} path={new URL(c.req.url).pathname}>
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
  const sessionUser = c.get('user');
  const user = sessionUser ? await getUser(c.env.DB, sessionUser.id) : null;
  const values: Record<string, string> = {};
  if (user) {
    values.first_name = user.first_name ?? '';
    values.last_name = user.last_name ?? '';
    values.team = user.team ?? '';
  }
  return page(
    c,
    race.name,
    <RaceDetailPage race={race} today={today()} rider={riderView(c)} loginEnabled={!!authConfig(c.env)} form={{ values }} />,
  );
});

/** The logged-in rider as the registration form needs them. */
function riderView(c: Ctx) {
  const u = c.get('user');
  return u ? { email: u.email, name: u.name } : null;
}

/**
 * Registration is two steps, both posts so nothing is saved until the end:
 *   1. POST /races/:slug/waiver   the rider's details from the race page; shows the waiver page.
 *   2. POST /races/:slug/register the same details (as hidden fields) plus the accepted waiver.
 * Each step re-checks login, whether the race is open, and the details.
 */
async function registrationStep(c: Ctx) {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug')!);
  if (!race) return { done: page(c, 'Not found', <NotFoundPage />, 404) } as const;

  const user = c.get('user');
  // Registration requires an Auth0 login. Send the rider to log in, then back to this race.
  const toLogin = () => c.redirect(`/login?returnTo=${encodeURIComponent(`/races/${race.slug}#register`)}`, 303);
  if (!user) return { done: toLogin() } as const;
  // A valid cookie can outlive its account row (a reset or different local database, a deleted
  // user). Registrations reference the account, so make the rider log in again to recreate it.
  if (!(await getUser(c.env.DB, user.id))) {
    endSession(c);
    return { done: toLogin() } as const;
  }

  const rerender = (form: Parameters<typeof RaceDetailPage>[0]['form'], status: 400 | 409) =>
    page(c, race.name, <RaceDetailPage race={race} today={today()} rider={riderView(c)} loginEnabled form={form} />, status);

  const status = registrationStatus(race, today());
  if (!status.open) return { done: rerender({ notice: `${status.label}.` }, 409) } as const;

  const body = await c.req.parseBody();
  // The account's email wins over anything posted, so registrations match the Auth0 profile.
  if (user.email) body.email = user.email;
  const parsed = parseRiderDetails(body, race);
  if (!parsed.ok) return { done: rerender({ errors: parsed.errors, values: parsed.values }, 400) } as const;

  return { race, user, body, details: parsed.value, rerender } as const;
}

// Without posted details there's nothing to sign, so send the rider back to the form.
app.get('/races/:slug/waiver', (c) => c.redirect(`/races/${c.req.param('slug')}#register`, 303));

app.post('/races/:slug/waiver', async (c) => {
  const step = await registrationStep(c);
  if ('done' in step) return step.done;
  return page(c, `Waiver · ${step.race.name}`, <WaiverPage race={step.race} details={step.details} />);
});

// "Edit details" on the waiver page: back to the race page with the form filled in.
app.post('/races/:slug/details', async (c) => {
  const race = await getRaceBySlug(c.env.DB, c.req.param('slug'));
  if (!race) return page(c, 'Not found', <NotFoundPage />, 404);
  const body = await c.req.parseBody();
  const values = Object.fromEntries(
    ['first_name', 'last_name', 'email', 'category', 'team'].map((k) => [k, typeof body[k] === 'string' ? body[k] : '']),
  );
  return page(c, race.name, <RaceDetailPage race={race} today={today()} rider={riderView(c)} loginEnabled={!!authConfig(c.env)} form={{ values }} />);
});

app.post('/races/:slug/register', async (c) => {
  const step = await registrationStep(c);
  if ('done' in step) return step.done;
  const { race, user, details, rerender } = step;

  if (!waiverAccepted(step.body)) {
    return page(c, `Waiver · ${race.name}`, <WaiverPage race={race} details={details} error={WAIVER_REQUIRED} />, 400);
  }

  // TODO: AI agents may not sign waivers on behalf of riders. Not implemented yet.
  // This is where a check would go: the waiver checkbox is ticked, but nothing is saved yet.
  // Call the detection service with what it needs from this request (e.g. c.req.raw headers
  // and user.id). If the request came from an AI agent, refuse before createRegistration runs:
  // return the WaiverPage with an error explaining that the rider must accept the waiver
  // themselves, with status 403.

  const result = await createRegistration(c.env.DB, race, details, user.id);
  if (!result.ok) {
    const notice =
      result.reason === 'duplicate'
        ? 'You (or that email) are already registered for this race. See "My registrations" for your confirmation.'
        : 'Sorry, this race just sold out.';
    return rerender({ notice, values: { ...details, team: details.team ?? '' } }, 409);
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

app.get('/me/registrations', async (c) => {
  const user = c.get('user');
  if (!user) return c.redirect(`/login?returnTo=${encodeURIComponent('/me/registrations')}`, 303);
  const regs = await listUserRegistrations(c.env.DB, user.id);
  return page(c, 'My registrations', <MyRegistrationsPage regs={regs} today={today()} />);
});

app.get('/registrations/:code', async (c) => {
  const reg = await getRegistration(c.env.DB, c.req.param('code').toUpperCase());
  // Registrations tied to an account are only shown to that rider.
  if (!reg || (reg.user_id != null && reg.user_id !== c.get('user')?.id)) {
    return page(c, 'Not found', <NotFoundPage />, 404);
  }
  return page(c, 'Registration confirmed', <ConfirmationPage reg={reg} justRegistered={c.req.query('new') === '1'} />);
});

// ---------- Rider login (Auth0) ----------

const loginDisabled = (c: Ctx) =>
  page(
    c,
    'Login unavailable',
    <LoginErrorPage message="Rider login isn't configured yet. Set the AUTH0_* and SESSION_SECRET secrets (see docs/auth0.md)." />,
    503,
  );

app.get('/login', async (c) => {
  const cfg = authConfig(c.env);
  if (!cfg) return loginDisabled(c);
  const returnTo = safeReturnTo(c.req.query('returnTo'));
  if (c.get('user')) return c.redirect(returnTo, 303);
  return c.redirect(await beginLogin(c, cfg, returnTo), 302);
});

app.get('/callback', async (c) => {
  const cfg = authConfig(c.env);
  if (!cfg) return loginDisabled(c);
  try {
    const { profile, returnTo } = await finishLogin(c, cfg);
    const user = await upsertUser(c.env.DB, profile);
    await startSession(c, cfg, {
      id: user.id,
      sub: user.auth0_sub,
      email: user.email,
      name: user.name,
      roles: profile.roles,
    });
    return c.redirect(returnTo, 303);
  } catch (err) {
    if (err instanceof LoginError) return page(c, 'Login failed', <LoginErrorPage message={err.message} />, 400);
    throw err;
  }
});

// POST (with the CSRF check) so another site can't log riders out.
app.post('/logout', (c) => {
  endSession(c);
  const cfg = authConfig(c.env);
  return c.redirect(cfg ? logoutUrl(c, cfg) : '/', 303);
});

// ---------- JSON API ----------

function publicRace(r: RaceWithCount) {
  const { id: _id, created_at: _created, registered, ...rest } = r;
  const status = registrationStatus(r, today());
  const photo = getPhoto(r.hero_image);
  return {
    ...rest,
    spots_left: Math.max(r.capacity - registered, 0),
    registration_open: status.open,
    photo: photo && { url: photo.src, alt: photo.alt, author: photo.author, license: photo.license, source_url: photo.source_url },
  };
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

app.get('/photos', (c) => page(c, 'Photo credits', <PhotoCreditsPage />));

app.get('/healthz', (c) => c.text('ok'));

// ---------- Organizer admin (Auth0 login + the "admin" role) ----------

const requireAdmin = async (c: Ctx, next: () => Promise<void>) => {
  if (!authConfig(c.env)) return loginDisabled(c);
  const user = c.get('user');
  if (!user) {
    // Send organizers to log in, then back to the dashboard page they asked for.
    const returnTo = c.req.method === 'GET' ? new URL(c.req.url).pathname : '/admin';
    return c.redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`, 303);
  }
  if (!isAdmin(user)) return page(c, 'Organizers only', <NotOrganizerPage email={user.email} />, 403);
  await next();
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
  const header = ['confirmation_code', 'first_name', 'last_name', 'email', 'category', 'team', 'created_at'] as const;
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
