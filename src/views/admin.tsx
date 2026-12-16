import { DISCIPLINES, type RaceWithCount, type Registration } from '../db';
import type { FieldErrors } from '../validation';
import { formatDate, formatMoney } from './pages';
import { PHOTOS } from '../photos';

function Meter({ registered, capacity }: { registered: number; capacity: number }) {
  const pct = Math.min(100, Math.round((registered / Math.max(1, capacity)) * 100));
  return (
    <div class="meter" style={`--pct:${pct}%`}>
      <span>
        {registered} / {capacity}
      </span>
      <i></i>
    </div>
  );
}

export function AdminHome(props: { races: RaceWithCount[]; created?: string }) {
  const riders = props.races.reduce((n, r) => n + r.registered, 0);
  const spots = props.races.reduce((n, r) => n + r.capacity, 0);
  const fill = spots ? Math.round((riders / spots) * 100) : 0;
  return (
    <>
      <div class="page-head">
        <div>
          <span class="admin-bar">Organizer tools</span>
          <h1>Dashboard</h1>
        </div>
        <a class="btn" href="/admin/races/new">
          + Add a race
        </a>
      </div>
      {props.created ? <div class="notice ok">Race created.</div> : null}
      <div class="stats">
        <div>
          <span>Races</span>
          <b>{props.races.length}</b>
        </div>
        <div>
          <span>Riders registered</span>
          <b>{riders}</b>
        </div>
        <div>
          <span>Total spots</span>
          <b>{spots}</b>
        </div>
        <div>
          <span>Filled</span>
          <b>
            {fill}
            <small>%</small>
          </b>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Race</th>
              <th>Discipline</th>
              <th>Location</th>
              <th>Registered</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {props.races.map((r) => (
              <tr>
                <td style="white-space:nowrap">{formatDate(r.start_date)}</td>
                <td>
                  <a href={`/races/${r.slug}`}>{r.name}</a>
                </td>
                <td>
                  <span class={`pill d-${r.discipline}`}>{DISCIPLINES[r.discipline]}</span>
                </td>
                <td>
                  {r.city}, {r.region}
                </td>
                <td>
                  <Meter registered={r.registered} capacity={r.capacity} />
                </td>
                <td class="num">
                  <a class="btn secondary small" href={`/admin/races/${r.slug}`}>
                    Riders
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {props.races.length === 0 ? <p class="empty">No races yet. Add your first one.</p> : null}
    </>
  );
}

export function AdminRace(props: { race: RaceWithCount; registrations: Registration[] }) {
  const { race } = props;
  return (
    <>
      <a class="back" href="/admin">
        ← Dashboard
      </a>
      <div class="page-head">
        <div>
          <span class="admin-bar">Rider list</span>
          <h1>{race.name}</h1>
        </div>
        <a class="btn secondary" href={`/admin/races/${race.slug}/registrations.csv`}>
          Download CSV
        </a>
      </div>
      <div class="stats">
        <div>
          <span>Race date</span>
          <b>{formatDate(race.start_date)}</b>
        </div>
        <div>
          <span>Registered</span>
          <b>
            {race.registered}
            <small>/ {race.capacity}</small>
          </b>
          <Meter registered={race.registered} capacity={race.capacity} />
        </div>
        <div>
          <span>Entry fee</span>
          <b>{formatMoney(race.entry_fee_cents)}</b>
        </div>
        <div>
          <span>Registration closes</span>
          <b>{formatDate(race.registration_closes)}</b>
        </div>
      </div>
      <h2>Riders</h2>
      {props.registrations.length === 0 ? (
        <p class="empty">No riders yet.</p>
      ) : (
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num">#</th>
                <th>Name</th>
                <th>Email</th>
                <th>Category</th>
                <th>Team</th>
                <th>Emergency contact</th>
                <th>Code</th>
                <th>Registered (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {props.registrations.map((g, i) => (
                <tr>
                  <td class="num muted">{i + 1}</td>
                  <td>
                    {g.first_name} {g.last_name}
                  </td>
                  <td>{g.email}</td>
                  <td>{g.category}</td>
                  <td>{g.team ?? ''}</td>
                  <td>{g.emergency_contact}</td>
                  <td>
                    <span class="code-chip">{g.confirmation_code}</span>
                  </td>
                  <td class="muted">{g.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function AdminNewRace(props: { errors?: FieldErrors; values?: Record<string, string> }) {
  const v = props.values ?? {};
  const e = props.errors ?? {};
  const field = (name: string, label: string, attrs: Record<string, string | boolean> = {}) => (
    <div class="field">
      <label for={name}>{label}</label>
      <input id={name} name={name} value={v[name] ?? ''} {...attrs} />
      {e[name] ? <div class="err">{e[name]}</div> : null}
    </div>
  );
  const textarea = (name: string, label: string) => (
    <div class="field">
      <label for={name}>{label}</label>
      <textarea id={name} name={name}>
        {v[name] ?? ''}
      </textarea>
      {e[name] ? <div class="err">{e[name]}</div> : null}
    </div>
  );
  return (
    <div style="max-width: 820px">
      <a class="back" href="/admin">
        ← Dashboard
      </a>
      <div class="page-head">
        <div>
          <span class="admin-bar">Organizer tools</span>
          <h1>Add a race</h1>
        </div>
      </div>
      <form method="post" action="/admin/races" class="panel">
        <fieldset>
          <legend>The basics</legend>
          {field('name', 'Race name', { required: true })}
          <div class="row">
            {field('slug', 'URL slug (optional, generated from the name)')}
            <div class="field">
              <label for="discipline">Discipline</label>
              <select id="discipline" name="discipline" required>
                <option value="">Choose…</option>
                {Object.entries(DISCIPLINES).map(([k, label]) => (
                  <option value={k} selected={v.discipline === k}>
                    {label}
                  </option>
                ))}
              </select>
              {e.discipline ? <div class="err">{e.discipline}</div> : null}
            </div>
          </div>
        </fieldset>
        <fieldset>
          <legend>When and where</legend>
          <div class="row">
            {field('start_date', 'Race date', { type: 'date', required: true })}
            {field('registration_closes', 'Registration closes', { type: 'date', required: true })}
          </div>
          <div class="row">
            {field('city', 'City', { required: true })}
            {field('region', 'State / region', { required: true, placeholder: 'CO' })}
          </div>
        </fieldset>
        <fieldset>
          <legend>Course and entry</legend>
          <div class="row">
            {field('distance_km', 'Distance (km)', { inputmode: 'decimal' })}
            {field('elevation_m', 'Elevation gain (m)', { inputmode: 'numeric' })}
          </div>
          <div class="row">
            {field('entry_fee', 'Entry fee (USD)', { inputmode: 'decimal', placeholder: '60' })}
            {field('capacity', 'Rider cap', { inputmode: 'numeric', placeholder: '100' })}
          </div>
          {field('categories', 'Categories (comma separated)', { placeholder: 'Cat 1,Cat 2,Cat 3' })}
        </fieldset>
        <fieldset>
          <legend>Details</legend>
          <div class="row">
            {field('organizer', 'Organizer')}
            {field('website', 'Website', { type: 'url', placeholder: 'https://' })}
          </div>
          {field('tagline', 'Tagline (one line for race cards)')}
          <div class="row">
            {field('venue', 'Venue')}
            {field('start_time', 'Start time', { type: 'time' })}
          </div>
          <div class="field">
            <label for="hero_image">Photo</label>
            <select id="hero_image" name="hero_image">
              <option value="">None (color gradient)</option>
              {Object.entries(PHOTOS).map(([key, p]) => (
                <option value={key} selected={v.hero_image === key}>
                  {key} · {p.alt}
                </option>
              ))}
            </select>
            {e.hero_image ? <div class="err">{e.hero_image}</div> : null}
          </div>
          {textarea('description', 'Description')}
        </fieldset>
        <fieldset>
          <legend>Race-day info</legend>
          {textarea('course', 'Course (one detail per line)')}
          {textarea('schedule', 'Schedule (one per line, "when | what", e.g. Sat 7:00 AM | Packet pickup)')}
          {textarea('fee_tiers', 'Fee tiers (one per line, "tier | price", e.g. Early bird | $85)')}
          {textarea('included', "What's included (one per line)")}
        </fieldset>
        <div class="form-actions">
          <button type="submit">Create race</button>
          <a class="btn secondary" href="/admin">
            Cancel
          </a>
        </div>
      </form>
    </div>
  );
}
