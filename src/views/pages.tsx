import { DISCIPLINES, type RaceSearch, type RaceWithCount, type Registration, type UserRegistration } from '../db';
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

function DisciplinePill({ d }: { d: keyof typeof DISCIPLINES }) {
  return <span class={`pill d-${d}`}>{DISCIPLINES[d]}</span>;
}

export function SearchForm({ search, regions }: { search: RaceSearch; regions: string[] }) {
  return (
    <form class="search" method="get" action="/races">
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
      <div>
        <button type="submit">Find races</button>
      </div>
    </form>
  );
}

export function RaceCard({ race, today }: { race: RaceWithCount; today: string }) {
  const status = registrationStatus(race, today);
  return (
    <article class="card">
      <a
        class={`card-media d-${race.discipline}`}
        href={`/races/${race.slug}`}
        style={photoStyle(getPhoto(race.hero_image))}
        aria-label={race.name}
        tabindex={-1}
      ></a>
      <div>
        <DisciplinePill d={race.discipline} />
        <span class="muted">{formatDate(race.start_date)}</span>
      </div>
      <h3>
        <a href={`/races/${race.slug}`}>{race.name}</a>
      </h3>
      <div class="muted">
        {race.city}, {race.region}
        {race.distance_km != null ? ` · ${race.distance_km} km` : ''}
      </div>
      {race.tagline ? <p class="tagline">{race.tagline}</p> : null}
      <div>
        <span class={status.open ? 'status-open' : 'status-closed'}>{status.label}</span>
        <span class="muted"> · {formatMoney(race.entry_fee_cents)}</span>
      </div>
    </article>
  );
}

export function HomePage(props: { races: RaceWithCount[]; regions: string[]; today: string }) {
  return (
    <>
      <section class="hero" style={photoStyle(getPhoto(HOME_HERO_PHOTO))}>
        <h1>
          Find your next race. <em>Go shred it.</em>
        </h1>
        <p class="muted">Road, gravel, mountain, cross and fat bike races, with registration in about a minute.</p>
        {getPhoto(HOME_HERO_PHOTO) ? <PhotoCredit photo={getPhoto(HOME_HERO_PHOTO)!} /> : null}
      </section>
      <SearchForm search={{}} regions={props.regions} />
      <h2>Coming up</h2>
      {props.races.length ? (
        <div class="grid">
          {props.races.map((r) => (
            <RaceCard race={r} today={props.today} />
          ))}
        </div>
      ) : (
        <p class="muted">No upcoming races yet. Check back soon.</p>
      )}
      <p>
        <a href="/races">Browse all races →</a>
      </p>
    </>
  );
}

export function RaceListPage(props: { races: RaceWithCount[]; search: RaceSearch; regions: string[]; today: string }) {
  return (
    <>
      <h1>Find a race</h1>
      <SearchForm search={props.search} regions={props.regions} />
      <p class="muted">
        {props.races.length} race{props.races.length === 1 ? '' : 's'} found
        {props.search.includePast ? '' : ' (upcoming only)'}.
      </p>
      <div class="grid">
        {props.races.map((r) => (
          <RaceCard race={r} today={props.today} />
        ))}
      </div>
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

  return (
    <>
      <p>
        <a href="/races">← All races</a>
      </p>
      <section class={`race-hero d-${race.discipline}`} style={photoStyle(photo)}>
        <DisciplinePill d={race.discipline} />
        <h1>{race.name}</h1>
        {race.tagline ? <p class="tagline">{race.tagline}</p> : null}
        <p class="muted">
          {formatDate(race.start_date)}
          {startTime ? ` · ${startTime}` : ''} · {race.venue ? `${race.venue}, ` : ''}
          {race.city}, {race.region}, {race.country}
          {race.organizer ? ` · Hosted by ${race.organizer}` : ''}
        </p>
        {photo ? <PhotoCredit photo={photo} /> : null}
      </section>

      <div class="facts">
        <div>
          <span class="muted">Distance</span>
          <b>{race.distance_km != null ? `${race.distance_km} km` : 'TBA'}</b>
        </div>
        <div>
          <span class="muted">Elevation</span>
          <b>{race.elevation_m != null ? `${race.elevation_m} m` : 'TBA'}</b>
        </div>
        <div>
          <span class="muted">Entry fee</span>
          <b>{formatMoney(race.entry_fee_cents)}</b>
        </div>
        <div>
          <span class="muted">Spots</span>
          <b>
            {race.registered} / {race.capacity}
          </b>
        </div>
        <div>
          <span class="muted">Registration closes</span>
          <b>{formatDate(race.registration_closes)}</b>
        </div>
      </div>

      <div class="two-col">
        <section>
          <h2>About</h2>
          <p style="white-space: pre-line">{race.description || 'Details coming soon.'}</p>
          <h2>Categories</h2>
          <p>
            {raceCategories(race).map((c) => (
              <span class="pill">{c}</span>
            ))}
          </p>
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
            </>
          ) : null}
          {fees.length ? (
            <>
              <h2>Entry fees</h2>
              <table class="schedule">
                <tbody>
                  {fees.map(([tier, price]) => (
                    <tr>
                      <th scope="row">{tier}</th>
                      <td>{price}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
          {included.length ? (
            <>
              <h2>What's included</h2>
              <ul class="list">
                {included.map((c) => (
                  <li>{c}</li>
                ))}
              </ul>
            </>
          ) : null}
          {race.website ? (
            <p>
              <a href={race.website} rel="noopener nofollow" target="_blank">
                Official race website ↗
              </a>
            </p>
          ) : null}
        </section>

        <section class="panel" id="register">
          <h2 style="margin-top:0">Register</h2>
          {props.form?.notice ? <div class="notice bad">{props.form.notice}</div> : null}
          {!status.open ? (
            <p class="status-closed">{status.label}.</p>
          ) : !props.rider ? (
            <>
              <p>Log in or create a free account to register. Your registrations are saved to your account.</p>
              {props.loginEnabled ? (
                <a class="btn big" href={`/login?returnTo=${encodeURIComponent(`/races/${race.slug}#register`)}`}>
                  Log in to register
                </a>
              ) : (
                <p class="muted">Rider login isn't set up yet, so registration is unavailable.</p>
              )}
            </>
          ) : (
            <form method="post" action={`/races/${race.slug}/register`}>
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
                    <div class="muted" style="font-size:.8rem">From your account.</div>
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
              <div class="field">
                <label for="emergency_contact">Emergency contact (name and phone)</label>
                <input id="emergency_contact" name="emergency_contact" required value={values.emergency_contact ?? ''} />
                {err('emergency_contact')}
              </div>
              <div class="field">
                <label>
                  <input type="checkbox" name="waiver" value="yes" required /> I accept the event waiver and understand
                  that racing bikes is gloriously dangerous.
                </label>
                {err('waiver')}
              </div>
              <button type="submit">Register · {formatMoney(race.entry_fee_cents)}</button>
              {race.entry_fee_cents > 0 ? <p class="muted">Entry fee is paid at packet pickup.</p> : null}
            </form>
          )}
        </section>
      </div>
    </>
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
    <section class="panel" style="max-width: 640px">
      {props.justRegistered ? <div class="notice ok">You're in! See you on the start line.</div> : null}
      <h1>
        {reg.first_name}, you're registered for {reg.race_name}
      </h1>
      <p class="muted">
        {formatDate(reg.start_date)} · {reg.city}, {reg.region} · {reg.category}
      </p>
      <p>Your confirmation code:</p>
      <p class="code">{reg.confirmation_code}</p>
      <p class="muted">Bring this code to packet pickup. You can always find it under "My registrations".</p>
      <p>
        <a class="btn secondary" href={`/races/${reg.race_slug}`}>
          Back to race
        </a>{' '}
        <a class="btn secondary" href="/me/registrations">
          My registrations
        </a>
      </p>
    </section>
  );
}

export function LookupPage(props: { error?: string; code?: string; email?: string }) {
  return (
    <section class="panel" style="max-width: 520px">
      <h1>Find my registration</h1>
      {props.error ? <div class="notice bad">{props.error}</div> : null}
      <form method="post" action="/registrations/lookup">
        <div class="field">
          <label for="code">Confirmation code</label>
          <input id="code" name="code" required placeholder="SW-XXXXXXXX" value={props.code ?? ''} />
        </div>
        <div class="field">
          <label for="email">Email used to register</label>
          <input id="email" name="email" type="email" required value={props.email ?? ''} />
        </div>
        <button type="submit">Look up</button>
      </form>
    </section>
  );
}

export function MyRegistrationsPage(props: { regs: UserRegistration[]; today: string }) {
  const upcoming = props.regs.filter((r) => r.start_date >= props.today).reverse();
  const past = props.regs.filter((r) => r.start_date < props.today);
  const table = (rows: UserRegistration[]) => (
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
              <a href={`/registrations/${r.confirmation_code}`}>{r.confirmation_code}</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      <h1>My registrations</h1>
      {props.regs.length === 0 ? (
        <p class="muted">
          You haven't registered for any races yet. <a href="/races">Find a race →</a>
        </p>
      ) : (
        <>
          <h2>Upcoming</h2>
          {upcoming.length ? table(upcoming) : <p class="muted">Nothing on the calendar. <a href="/races">Find a race →</a></p>}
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
    <section class="panel" style="max-width: 560px">
      <h1>Couldn't log you in</h1>
      <div class="notice bad">{props.message}</div>
      <p>
        <a class="btn" href="/login">
          Try again
        </a>{' '}
        <a class="btn secondary" href="/races">
          Back to races
        </a>
      </p>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section>
      <h1>Off course!</h1>
      <p class="muted">We couldn't find that page.</p>
      <p>
        <a href="/races">Find a race →</a>
      </p>
    </section>
  );
}

export function PhotoCreditsPage() {
  return (
    <section>
      <h1>Photo credits</h1>
      <p class="muted">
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
