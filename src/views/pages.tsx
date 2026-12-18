import { DISCIPLINES, type NewRegistration, type RaceSearch, type RaceWithCount, type Registration, type UserRegistration } from '../db';
import { HOME_HERO_PHOTO, PHOTOS, getPhoto, photoStyle, type Photo } from '../photos';
import { lines, pairs, raceCategories, type FieldErrors } from '../validation';

export function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function formatMoney(cents: number): string {
  return cents === 0 ? 'Free' : `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** "07:30" -> "7:30 AM" */
export function formatTime(hhmm: string | null): string | null {
  const m = hhmm?.match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

function PhotoCredit({ photo }: { photo: Photo }) {
  return (
    <a class="photo-credit" href="/photos">
      Photo: {photo.author} · {photo.license}
    </a>
  );
}

export function registrationStatus(race: RaceWithCount, today: string): { open: boolean; label: string } {
  if (today > race.registration_closes) return { open: false, label: 'Registration closed' };
  if (race.registered >= race.capacity) return { open: false, label: 'Sold out' };
  const left = race.capacity - race.registered;
  return { open: true, label: left <= 20 ? `Open · ${left} spots left` : 'Registration open' };
}

/** Small inline icons (stroke = currentColor), so pages need no icon font or extra requests. */
const ICONS = {
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16',
  calendar: 'M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  mountain: 'M3 19 9.5 8l4 6.5L16 11l5 8H3Z',
  flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

function DisciplinePill({ d, solid }: { d: keyof typeof DISCIPLINES; solid?: boolean }) {
  return <span class={`pill d-${d}${solid ? ' solid' : ''}`}>{DISCIPLINES[d]}</span>;
}

function DateBadge({ iso }: { iso: string }) {
  const d = new Date(`${iso}T12:00:00Z`);
  return (
    <span class="date-badge" aria-hidden="true">
      <small>{d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</small>
      <b>{d.getUTCDate()}</b>
    </span>
  );
}

function StatusBadge({ race, today }: { race: RaceWithCount; today: string }) {
  const status = registrationStatus(race, today);
  const low = status.open && race.capacity - race.registered <= 20;
  return <span class={`status ${!status.open ? 'status-closed' : low ? 'status-low' : 'status-open'}`}>{status.label}</span>;
}

export function SearchForm({ search, regions }: { search: RaceSearch; regions: string[] }) {
  return (
    <form class="search" method="get" action="/races" role="search">
      <div class="q">
        <label for="q">Search</label>
        <input id="q" name="q" type="search" placeholder="Race, city or organizer" value={search.q ?? ''} />
      </div>
      <div>
        <label for="discipline">Discipline</label>
        <select id="discipline" name="discipline">
          <option value="">Any</option>
          {Object.entries(DISCIPLINES).map(([k, v]) => (
            <option value={k} selected={search.discipline === k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label for="region">State</label>
        <select id="region" name="region">
          <option value="">Any</option>
          {regions.map((r) => (
            <option value={r} selected={search.region?.toUpperCase() === r.toUpperCase()}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label for="from">From</label>
        <input id="from" name="from" type="date" value={search.from ?? ''} />
      </div>
      <div>
        <label for="to">To</label>
        <input id="to" name="to" type="date" value={search.to ?? ''} />
      </div>
      <div class="go">
        <button type="submit">Find races</button>
      </div>
    </form>
  );
}

export function RaceCard({ race, today }: { race: RaceWithCount; today: string }) {
  return (
    <article class="card">
      {/* Photo slot: --img shows the race photo; without one, a discipline-tinted gradient. */}
      <div class={`card-media d-${race.discipline}`} style={photoStyle(getPhoto(race.hero_image))}>
        <DateBadge iso={race.start_date} />
        <DisciplinePill d={race.discipline} solid />
      </div>
      <div class="card-body">
        <h3>
          <a href={`/races/${race.slug}`}>{race.name}</a>
        </h3>
        {race.tagline ? <p class="tagline">{race.tagline}</p> : null}
        <div class="meta">
          <span>
            <Icon name="pin" />
            {race.city}, {race.region}
          </span>
          {race.distance_km != null ? (
            <span>
              <Icon name="route" />
              {race.distance_km} km
            </span>
          ) : null}
          <span>
            <Icon name="calendar" />
            {formatDate(race.start_date)}
          </span>
        </div>
        <div class="card-foot">
          <StatusBadge race={race} today={today} />
          <span class="price">{formatMoney(race.entry_fee_cents)}</span>
        </div>
      </div>
    </article>
  );
}

export function HomePage(props: { races: RaceWithCount[]; regions: string[]; today: string }) {
  const heroPhoto = getPhoto(HOME_HERO_PHOTO);
  return (
    <>
      <section class="hero bleed" style={photoStyle(heroPhoto)}>
        {heroPhoto ? null : <div class="hero-stripe" aria-hidden="true"></div>}
        <div class="hero-inner">
          <span class="eyebrow">Race season is on</span>
          <h1>
            Find your next race. <em>Go shred it.</em>
          </h1>
          <p class="lede">Road, gravel, mountain, cross and fat bike races, with registration in about a minute.</p>
          <div class="cta">
            <a class="btn big" href="/races">
              Browse races
            </a>
            <a class="btn big secondary" href="/admin/races/new">
              List your race
            </a>
          </div>
        </div>
        {heroPhoto ? <PhotoCredit photo={heroPhoto} /> : null}
      </section>
      <SearchForm search={{}} regions={props.regions} />
      <nav class="disciplines" aria-label="Browse by discipline">
        {Object.entries(DISCIPLINES).map(([k, v]) => (
          <a class={`pill d-${k}`} href={`/races?discipline=${k}`}>
            {v}
          </a>
        ))}
      </nav>
      <div class="section-head">
        <h2>Coming up</h2>
        <a class="more" href="/races">
          All races →
        </a>
      </div>
      {props.races.length ? (
        <div class="grid">
          {props.races.map((r) => (
            <RaceCard race={r} today={props.today} />
          ))}
        </div>
      ) : (
        <p class="empty">No upcoming races yet. Check back soon.</p>
      )}
    </>
  );
}

export function RaceListPage(props: { races: RaceWithCount[]; search: RaceSearch; regions: string[]; today: string }) {
  const n = props.races.length;
  return (
    <>
      <div class="page-head">
        <div>
          <span class="eyebrow">Race calendar</span>
          <h1>Find a race</h1>
        </div>
      </div>
      <SearchForm search={props.search} regions={props.regions} />
      <p class="result-count">
        <b>
          {n} race{n === 1 ? '' : 's'}
        </b>{' '}
        found{props.search.includePast ? '' : ' (upcoming only)'}.
      </p>
      {n ? (
        <div class="grid">
          {props.races.map((r) => (
            <RaceCard race={r} today={props.today} />
          ))}
        </div>
      ) : (
        <p class="empty">
          No races match those filters. <a href="/races">Clear filters</a>
        </p>
      )}
    </>
  );
}

export type RegistrationFormState = { errors?: FieldErrors; values?: Record<string, string>; notice?: string };

export function RaceDetailPage(props: {
  race: RaceWithCount;
  today: string;
  form?: RegistrationFormState;
  /** The logged-in rider, or null if they need to log in before registering. */
  rider: { email: string | null; name: string | null } | null;
  loginEnabled: boolean;
}) {
  const { race } = props;
  const status = registrationStatus(race, props.today);
  const errors = props.form?.errors ?? {};
  const values = props.form?.values ?? {};
  const err = (k: string) => (errors[k] ? <div class="err">{errors[k]}</div> : null);
  const photo = getPhoto(race.hero_image);
  const startTime = formatTime(race.start_time);
  const schedule = pairs(race.schedule);
  const fees = pairs(race.fee_tiers);
  const course = lines(race.course);
  const included = lines(race.included);
  const pct = Math.min(100, Math.round((race.registered / Math.max(1, race.capacity)) * 100));

  return (
    <>
      <section class={`race-hero bleed d-${race.discipline}`} style={photoStyle(photo)}>
        <a class="back" href="/races">
          ← All races
        </a>
        <div>
          <DisciplinePill d={race.discipline} solid />
        </div>
        <h1>{race.name}</h1>
        {race.tagline ? <p class="tagline">{race.tagline}</p> : null}
        <div class="meta">
          <span>
            <Icon name="calendar" />
            {formatDate(race.start_date)}
            {startTime ? ` · ${startTime}` : ''}
          </span>
          <span>
            <Icon name="pin" />
            {race.venue ? `${race.venue}, ` : ''}
            {race.city}, {race.region}, {race.country}
          </span>
          {race.organizer ? (
            <span>
              <Icon name="flag" />
              Hosted by {race.organizer}
            </span>
          ) : null}
        </div>
        {photo ? <PhotoCredit photo={photo} /> : null}
      </section>

      <div class="stats">
        <div>
          <span>Distance</span>
          <b>{race.distance_km != null ? <>{race.distance_km}<small>km</small></> : 'TBA'}</b>
        </div>
        <div>
          <span>Elevation</span>
          <b>{race.elevation_m != null ? <>{race.elevation_m}<small>m</small></> : 'TBA'}</b>
        </div>
        <div>
          <span>Entry fee</span>
          <b>{formatMoney(race.entry_fee_cents)}</b>
        </div>
        <div>
          <span>Spots</span>
          <b>
            {race.registered}
            <small>/ {race.capacity}</small>
          </b>
          <div class="meter" style={`--pct:${pct}%`}>
            <i></i>
          </div>
        </div>
        <div>
          <span>Registration closes</span>
          <b>{formatDate(race.registration_closes)}</b>
        </div>
      </div>

      <div class="two-col">
        <section>
          <h2>About the race</h2>
          <p class="prose" style="white-space: pre-line">
            {race.description || 'Details coming soon.'}
          </p>
          <h2>Categories</h2>
          <div class="pills">
            {raceCategories(race).map((c) => (
              <span class="pill cat">{c}</span>
            ))}
          </div>
          {course.length ? (
            <>
              <h2>Course</h2>
              <ul class="list">
                {course.map((c) => (
                  <li>{c}</li>
                ))}
              </ul>
            </>
          ) : null}
          {schedule.length ? (
            <>
              <h2>Schedule</h2>
              <div class="table-wrap">
                <table class="schedule">
                  <tbody>
                    {schedule.map(([when, what]) => (
                      <tr>
                        <th scope="row">{when}</th>
                        <td>{what}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
          {fees.length ? (
            <>
              <h2>Entry fees</h2>
              <div class="table-wrap">
                <table class="schedule">
                  <tbody>
                    {fees.map(([tier, price]) => (
                      <tr>
                        <th scope="row">{tier}</th>
                        <td class="price">{price}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
          {included.length ? (
            <>
              <h2>What's included</h2>
              <ul class="list check-list">
                {included.map((c) => (
                  <li>{c}</li>
                ))}
              </ul>
            </>
          ) : null}
          {race.website ? (
            <p style="margin-top:2rem">
              <a class="btn secondary" href={race.website} rel="noopener nofollow" target="_blank">
                Official race website ↗
              </a>
            </p>
          ) : null}
        </section>

        <section class="panel sticky" id="register">
          <div class="register-head">
            <h2>Register</h2>
            <span class="price">{formatMoney(race.entry_fee_cents)}</span>
          </div>
          <div class="register-sub">
            <StatusBadge race={race} today={props.today} />
          </div>
          {props.form?.notice ? <div class="notice bad">{props.form.notice}</div> : null}
          {!status.open ? (
            <p class="muted">{status.label}. Check the race calendar for another start line.</p>
          ) : !props.rider ? (
            <>
              <p class="muted" style="margin-bottom:1.25rem">
                Log in or create a free account to register. Your registrations are saved to your account.
              </p>
              {props.loginEnabled ? (
                <a class="btn big block" href={`/login?returnTo=${encodeURIComponent(`/races/${race.slug}#register`)}`}>
                  Log in to register
                </a>
              ) : (
                <p class="notice">Rider login isn't set up yet, so registration is unavailable.</p>
              )}
            </>
          ) : (
            <form method="post" action={`/races/${race.slug}/waiver`}>
              <p class="step">Step 1 of 2 · Your details</p>
              <div class="row">
                <div class="field">
                  <label for="first_name">First name</label>
                  <input id="first_name" name="first_name" required value={values.first_name ?? ''} autocomplete="given-name" />
                  {err('first_name')}
                </div>
                <div class="field">
                  <label for="last_name">Last name</label>
                  <input id="last_name" name="last_name" required value={values.last_name ?? ''} autocomplete="family-name" />
                  {err('last_name')}
                </div>
              </div>
              <div class="field">
                <label for="email">Email</label>
                {props.rider.email ? (
                  <>
                    <input id="email" type="email" value={props.rider.email} readonly disabled />
                    <div class="hint">From your account.</div>
                  </>
                ) : (
                  <input id="email" name="email" type="email" required value={values.email ?? ''} autocomplete="email" />
                )}
                {err('email')}
              </div>
              <div class="field">
                <label for="category">Category</label>
                <select id="category" name="category" required>
                  <option value="">Choose…</option>
                  {raceCategories(race).map((c) => (
                    <option value={c} selected={values.category === c}>
                      {c}
                    </option>
                  ))}
                </select>
                {err('category')}
              </div>
              <div class="field">
                <label for="team">Team / club (optional)</label>
                <input id="team" name="team" value={values.team ?? ''} />
              </div>
              <button type="submit" class="big block">
                Continue to waiver →
              </button>
              {race.entry_fee_cents > 0 ? <p class="fine">Entry fee is paid at packet pickup.</p> : null}
            </form>
          )}
        </section>
      </div>
    </>
  );
}

/** The fields carried from step 1 to step 2 of registration. */
const DETAIL_FIELDS = ['first_name', 'last_name', 'email', 'category', 'team'] as const;

/** Step 2 of registration: the event waiver, on its own page. */
export function WaiverPage(props: { race: RaceWithCount; details: NewRegistration; error?: string }) {
  const { race, details } = props;
  const organizer = race.organizer || 'the race organizer';
  const hidden = DETAIL_FIELDS.map((k) => <input type="hidden" name={k} value={details[k] ?? ''} />);
  return (
    <section class="panel waiver">
      <a class="back" href={`/races/${race.slug}`}>
        ← {race.name}
      </a>
      <p class="step">Step 2 of 2 · Waiver</p>
      <h1>Event waiver</h1>
      <dl class="entry-summary">
        <div>
          <dt>Rider</dt>
          <dd>
            {details.first_name} {details.last_name}
          </dd>
        </div>
        <div>
          <dt>Race</dt>
          <dd>
            {race.name} · {formatDate(race.start_date)}
          </dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd>{details.category}</dd>
        </div>
        {details.team ? (
          <div>
            <dt>Team</dt>
            <dd>{details.team}</dd>
          </div>
        ) : null}
      </dl>

      <div class="waiver-text" tabindex={0} aria-label="Waiver text">
        <h2>Release of liability and assumption of risk</h2>
        <p>
          In exchange for being allowed to take part in {race.name} in {race.city}, {race.region}, I agree to the
          following.
        </p>
        <ol>
          <li>
            <b>Risks.</b> Bike racing is dangerous. Crashes, collisions, falls, mechanical failures, weather, terrain,
            wildlife and other riders can cause serious injury, permanent disability or death. I take on all of these
            risks, known and unknown, of my own free will.
          </li>
          <li>
            <b>Fitness and equipment.</b> I am physically fit and trained enough to take part. I am responsible for my
            bike and gear being safe, and I will wear a properly fitted helmet whenever I am on course.
          </li>
          <li>
            <b>Rules.</b> I will follow the race rules, course markings and the instructions of officials, marshals
            and medical staff. They may pull me from the race if they think I am unsafe.
          </li>
          <li>
            <b>Medical care.</b> I allow event staff to arrange first aid and emergency medical treatment for me if I
            need it, and I will pay for any treatment I receive.
          </li>
          <li>
            <b>Release.</b> I release {organizer}, Shreddit World, sponsors, volunteers, landowners and their staff
            from any claim for injury, loss or damage arising from my taking part, except where caused by their gross
            negligence or willful misconduct.
          </li>
          <li>
            <b>Photos.</b> Photos and video of me taken at the event may be used to promote the race.
          </li>
        </ol>
        <p>I have read this waiver, I understand it, and I am at least 18 or have a parent or guardian's consent.</p>
      </div>

      <form method="post" action={`/races/${race.slug}/register`}>
        {hidden}
        <div class="field">
          <label class="check">
            <input type="checkbox" name="waiver" value="yes" required />
            <span>
              I, {details.first_name} {details.last_name}, have read and accept the event waiver.
            </span>
          </label>
          {props.error ? <div class="err">{props.error}</div> : null}
        </div>
        <div class="waiver-actions">
          <button type="submit" formaction={`/races/${race.slug}/details#register`} formnovalidate class="btn secondary">
            ← Edit details
          </button>
          <button type="submit" class="big">
            Accept and register · {formatMoney(race.entry_fee_cents)}
          </button>
        </div>
        {race.entry_fee_cents > 0 ? <p class="fine">Entry fee is paid at packet pickup.</p> : null}
      </form>
    </section>
  );
}

export function ConfirmationPage(props: {
  reg: Pick<Registration, 'confirmation_code' | 'first_name' | 'category'> & {
    race_slug: string;
    race_name: string;
    start_date: string;
    city: string;
    region: string;
  };
  justRegistered: boolean;
}) {
  const { reg } = props;
  return (
    <section class="panel ticket">
      <div class="ticket-top">
        {props.justRegistered ? <div class="notice ok">You're in! See you on the start line.</div> : null}
        <span class="eyebrow">Race entry</span>
        <h1>
          {reg.first_name}, you're registered for {reg.race_name}
        </h1>
        <div class="meta">
          <span>
            <Icon name="calendar" />
            {formatDate(reg.start_date)}
          </span>
          <span>
            <Icon name="pin" />
            {reg.city}, {reg.region}
          </span>
          <span>
            <Icon name="flag" />
            {reg.category}
          </span>
        </div>
      </div>
      <div class="ticket-code">
        <span>Confirmation code</span>
        <p class="code">{reg.confirmation_code}</p>
      </div>
      <div class="ticket-bottom">
        <p class="muted">Bring this code to packet pickup. You can always find it under "My races".</p>
        <div class="actions">
          <a class="btn secondary" href={`/races/${reg.race_slug}`}>
            Back to race
          </a>
          <a class="btn secondary" href="/me/registrations">
            My registrations
          </a>
        </div>
      </div>
    </section>
  );
}

export function LookupPage(props: { error?: string; code?: string; email?: string }) {
  return (
    <section class="narrow">
      <span class="eyebrow">Riders</span>
      <h1>Find my registration</h1>
      <p class="muted" style="margin-bottom:1.5rem">
        Registered before rider accounts? Look up your entry with its code and email.
      </p>
      <div class="panel">
        {props.error ? <div class="notice bad">{props.error}</div> : null}
        <form method="post" action="/registrations/lookup">
          <div class="field">
            <label for="code">Confirmation code</label>
            <input id="code" name="code" class="mono" required placeholder="SW-XXXXXXXX" value={props.code ?? ''} />
          </div>
          <div class="field">
            <label for="email">Email used to register</label>
            <input id="email" name="email" type="email" required value={props.email ?? ''} />
          </div>
          <button type="submit" class="block">
            Look up
          </button>
        </form>
      </div>
    </section>
  );
}

export function MyRegistrationsPage(props: { regs: UserRegistration[]; today: string }) {
  const upcoming = props.regs.filter((r) => r.start_date >= props.today).reverse();
  const past = props.regs.filter((r) => r.start_date < props.today);
  const table = (rows: UserRegistration[]) => (
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Race</th>
            <th>Date</th>
            <th>Where</th>
            <th>Category</th>
            <th>Confirmation</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr>
              <td>
                <a href={`/races/${r.race_slug}`}>{r.race_name}</a>
              </td>
              <td>{formatDate(r.start_date)}</td>
              <td>
                {r.city}, {r.region}
              </td>
              <td>{r.category}</td>
              <td>
                <a class="code-chip" href={`/registrations/${r.confirmation_code}`}>
                  {r.confirmation_code}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <span class="eyebrow">Your season</span>
      <h1>My races</h1>
      {props.regs.length === 0 ? (
        <p class="empty">
          You haven't registered for any races yet. <a href="/races">Find a race →</a>
        </p>
      ) : (
        <>
          <h2>Upcoming</h2>
          {upcoming.length ? (
            table(upcoming)
          ) : (
            <p class="empty">
              Nothing on the calendar. <a href="/races">Find a race →</a>
            </p>
          )}
          {past.length ? (
            <>
              <h2>Past</h2>
              {table(past)}
            </>
          ) : null}
        </>
      )}
    </>
  );
}

export function LoginErrorPage(props: { message: string }) {
  return (
    <section class="narrow">
      <h1>Couldn't log you in</h1>
      <div class="notice bad">{props.message}</div>
      <div class="actions">
        <a class="btn" href="/login">
          Try again
        </a>
        <a class="btn secondary" href="/races">
          Back to races
        </a>
      </div>
    </section>
  );
}

export function NotOrganizerPage(props: { email: string | null }) {
  return (
    <section class="panel" style="max-width: 560px">
      <h1>Organizers only</h1>
      <p>
        {props.email ? `You're logged in as ${props.email}, but that account` : 'Your account'} doesn't have organizer
        access yet.
      </p>
      <p class="muted">
        Ask a Shreddit World admin to give your account the organizer role. Once they have, log out and log back in.
      </p>
      <p>
        <a class="btn secondary" href="/races">
          Back to races
        </a>
      </p>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section class="not-found">
      <span class="eyebrow">404</span>
      <h1>Off course!</h1>
      <p class="muted">We couldn't find that page. Maybe it washed out in the last storm.</p>
      <p style="margin-top:1.5rem">
        <a class="btn" href="/races">
          Find a race
        </a>
      </p>
    </section>
  );
}

export function PhotoCreditsPage() {
  return (
    <section>
      <span class="eyebrow">Credits</span>
      <h1>Photo credits</h1>
      <p class="muted" style="max-width:65ch;margin-bottom:2rem">
        Race photos come from Wikimedia Commons under free licenses. They show real riders and places but are used
        only as illustrations: the races on this site are fictional demo events.
      </p>
      <div class="grid">
        {Object.entries(PHOTOS).map(([key, p]) => (
          <figure class="card credit" id={key}>
            <img src={p.src} alt={p.alt} loading="lazy" width={p.width} height={p.height} />
            <figcaption>
              <b>{p.title}</b>
              <br />
              by {p.author} ·{' '}
              {p.license_url ? (
                <a href={p.license_url} rel="noopener license" target="_blank">
                  {p.license}
                </a>
              ) : (
                p.license
              )}{' '}
              ·{' '}
              <a href={p.source_url} rel="noopener" target="_blank">
                Source
              </a>
              <br />
              <span class="muted">Resized for the web.</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
