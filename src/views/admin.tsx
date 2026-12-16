import { DISCIPLINES, type RaceWithCount, type Registration } from '../db';
import type { FieldErrors } from '../validation';
import { formatDate, formatMoney } from './pages';
import { PHOTOS } from '../photos';

export function AdminHome(props: { races: RaceWithCount[]; created?: string }) {
  return (
    <>
      <h1>Organizer dashboard</h1>
      {props.created ? <div class="notice ok">Race created.</div> : null}
      <p>
        <a class="btn" href="/admin/races/new">
          + Add a race
        </a>
      </p>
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
              <td>{formatDate(r.start_date)}</td>
              <td>
                <a href={`/races/${r.slug}`}>{r.name}</a>
              </td>
              <td>{DISCIPLINES[r.discipline]}</td>
              <td>
                {r.city}, {r.region}
              </td>
              <td>
                {r.registered} / {r.capacity}
              </td>
              <td>
                <a href={`/admin/races/${r.slug}`}>Riders</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function AdminRace(props: { race: RaceWithCount; registrations: Registration[] }) {
  const { race } = props;
  return (
    <>
      <p>
        <a href="/admin">← Dashboard</a>
      </p>
      <h1>{race.name}</h1>
      <p class="muted">
        {formatDate(race.start_date)} · {race.registered} / {race.capacity} registered · {formatMoney(race.entry_fee_cents)}
      </p>
      <p>
        <a class="btn secondary" href={`/admin/races/${race.slug}/registrations.csv`}>
          Download CSV
        </a>
      </p>
      <table>
        <thead>
          <tr>
            <th>#</th>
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
              <td>{i + 1}</td>
              <td>
                {g.first_name} {g.last_name}
              </td>
              <td>{g.email}</td>
              <td>{g.category}</td>
              <td>{g.team ?? ''}</td>
              <td>{g.emergency_contact}</td>
              <td>{g.confirmation_code}</td>
              <td>{g.created_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {props.registrations.length === 0 ? <p class="muted">No riders yet.</p> : null}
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
    <>
      <p>
        <a href="/admin">← Dashboard</a>
      </p>
      <h1>Add a race</h1>
      <form method="post" action="/admin/races" class="panel" style="max-width: 760px">
        {field('name', 'Race name', { required: true })}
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
        <div class="row">
          {field('start_date', 'Race date', { type: 'date', required: true })}
          {field('registration_closes', 'Registration closes', { type: 'date', required: true })}
        </div>
        <div class="row">
          {field('city', 'City', { required: true })}
          {field('region', 'State / region', { required: true, placeholder: 'CO' })}
        </div>
        <div class="row">
          {field('distance_km', 'Distance (km)', { inputmode: 'decimal' })}
          {field('elevation_m', 'Elevation gain (m)', { inputmode: 'numeric' })}
        </div>
        <div class="row">
          {field('entry_fee', 'Entry fee (USD)', { inputmode: 'decimal', placeholder: '60' })}
          {field('capacity', 'Rider cap', { inputmode: 'numeric', placeholder: '100' })}
        </div>
        {field('categories', 'Categories (comma separated)', { placeholder: 'Cat 1,Cat 2,Cat 3' })}
        {field('organizer', 'Organizer')}
        {field('website', 'Website', { type: 'url' })}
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
        {textarea('course', 'Course (one detail per line)')}
        {textarea('schedule', 'Schedule (one per line, "when | what", e.g. Sat 7:00 AM | Packet pickup)')}
        {textarea('fee_tiers', 'Fee tiers (one per line, "tier | price", e.g. Early bird | $85)')}
        {textarea('included', "What's included (one per line)")}
        <button type="submit">Create race</button>
      </form>
    </>
  );
}
