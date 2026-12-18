# Shreddit World

A bike race finder and registration app. Riders search races by discipline,
state, date and keyword, then register in about a minute. Organizers (Auth0
accounts with the `admin` role) get a dashboard to add races, see riders and
export a CSV.

**Stack:** TypeScript, [Hono](https://hono.dev) (server-rendered JSX, no client
JavaScript), [Cloudflare Workers](https://developers.cloudflare.com/workers/)
and [D1](https://developers.cloudflare.com/d1/) (SQLite), managed with
Cloudflare's [`cf` CLI](https://developers.cloudflare.com/cf/) (config in
`cloudflare.config.ts`; `cf` builds and runs the Worker with Vite). Fits in Cloudflare's
free tier: Workers Free allows 100k requests/day, and D1 Free includes 5 GB of
storage with generous daily read/write allowances.

## Features

- `/` and `/races`: search and filter upcoming races (keyword, discipline, state, date range)
- `/races/:slug`: race details plus step 1 of registration (name, category, team)
- `/races/:slug/waiver`: step 2 of registration, the event waiver on its own page
- Rider login with [Auth0](docs/auth0.md): browsing is public, registering requires login. Registrations
  are saved against the rider's Auth0 account (`sub`), and their details prefill the next registration
- `/me/registrations`: a logged-in rider's upcoming and past registrations
- Capacity limits, registration close dates and one entry per account (and per email) per race, enforced in the database
- `/registrations/:code` confirmation page (owner only); `/registrations/lookup` (code + email) still finds
  registrations made before login was required
- `/admin` (Auth0 login with the `admin` role, see [docs/auth0.md](docs/auth0.md#2-organizer-access-the-admin-role)):
  race list with counts, add a race, rider list, CSV export
- `/api/races` and `/api/races/:slug`: public JSON (same filters as the search page), including each race's photo and credit
- Race pages with a hero photo, tagline, venue and start time, course notes, day-of schedule, fee tiers and what's included
- `/photos`: credits for every race photo (author, license, source)
- CSRF protection on form posts and standard security headers

Entry fees are shown but not collected online yet (riders pay at packet pickup).
Payments (e.g. Stripe Checkout) and confirmation emails are natural next steps.

## Local development

Requires Node 22+. Commands below are for PowerShell 7; they work the same in
bash, except use `cp` for `Copy-Item`.

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars   # Auth0 settings (see docs/auth0.md)
npm run db:setup:local                  # create tables, then load 17 demo races and ~2,600 demo riders
npm run dev                             # cf dev, http://localhost:8787
```

`db:setup:local` is just `db:migrate:local` followed by `db:seed:local`; you
can run either on its own. Both are safe to run again: migrations only apply
once, and the seed updates the demo races in place and skips riders it has
already added. Local data lives in `.cloudflare/state` (git-ignored); to start
over, run `Remove-Item -Recurse -Force .cloudflare\state` and then
`npm run db:setup:local` again. You don't need a Cloudflare account or the real database ID for
local work.

Organizer dashboard: <http://localhost:8787/admin>. Log in with an Auth0
account that has the `admin` role ([setup](docs/auth0.md#2-organizer-access-the-admin-role)).

```powershell
npm run typecheck
npm test        # Vitest running inside the Workers runtime against a real local D1
```

## Demo data and photos

All races, organizers and riders are made up (rider emails use
`example.com`), though they're set in real towns. The seed fills most races
partway so the site shows realistic "spots left" counts, sells out Summit Smash
Enduro, and leaves Timberline Enduro with 6 spots.

- **Change the demo races** in `scripts/build-seed.mjs`, then run
  `npm run db:build-seed` to regenerate `seeds/races.sql` and
  `npm run db:seed:local` (or `:remote`) to load it. Don't edit the `.sql`
  file by hand. Seed text can't contain `;` or `"`, because `scripts/d1.mjs`
  splits statements on `;`.
- **Photos** are freely licensed images from
  [Wikimedia Commons](https://commons.wikimedia.org), served as static files from
  `public/images/races/` (1280 px wide). Their author, license and source are in
  `src/photo-credits.json` and shown on each race page and at `/photos`.
  CC BY and CC BY-SA licenses require that credit, so keep it visible.
- **Add a photo:** add its Commons `File:` title, a short key and alt text to
  `scripts/photos.json`, run `npm run photos:fetch` (downloads only new photos
  and refuses licenses that aren't free to reuse), and commit the image plus
  `src/photo-credits.json`. Then use the key as a race's `hero_image`, or pick
  it from the Photo menu when adding a race in `/admin`.

## First deploy to Cloudflare

1. Create a free Cloudflare account, then log in from the CLI: `npx cf auth login`
2. Create the database: `npx cf d1 create --name shreddit-world`. Then copy
   `.env.example` to `.env` (`Copy-Item .env.example .env`) and set
   `D1_DATABASE_ID` to the printed `id`. `.env` is git-ignored: environment
   config stays out of the code. Deploys and the `db:*:remote` scripts stop
   with an error if it's missing; local dev and tests don't need it.
3. Create tables and (optionally) demo data:
   `npm run db:migrate:remote` and `npm run db:seed:remote`
4. Put the production secrets (the four Auth0/session values from
   [docs/auth0.md](docs/auth0.md)) in a git-ignored `.env.production` file, and
   set up the `admin` role and post-login Action in Auth0 so you can reach `/admin`.
5. Deploy with the secrets: `npm run deploy:secrets`. The app is live at
   `https://shreddit-world.<your-subdomain>.workers.dev`.

After that, `npm run deploy` ships code changes and keeps the secrets already
on the Worker. Run `npm run deploy:secrets` again whenever you change one.
`npx cf deploy --dry-run` builds and shows the bindings without uploading.

### npm scripts

| Script | Runs |
| --- | --- |
| `dev` | `cf dev` (Vite + workerd, local D1) on port 8787 |
| `build` | `cf build` into `.cloudflare/output` |
| `deploy` / `deploy:secrets` | `cf deploy` (the second also uploads `.env.production`) |
| `db:migrate:local` / `:remote` | `cf d1 migrations apply <id> --dir migrations` |
| `db:seed:local` / `:remote` | every `seeds/*.sql` file, through `cf d1 raw` |
| `db:setup:local` | `db:migrate:local`, then `db:seed:local` |
| `db:build-seed` | regenerate `seeds/races.sql` from `scripts/build-seed.mjs` |
| `photos:fetch` | download photos listed in `scripts/photos.json` from Wikimedia Commons |
| `cf-typegen` | `cf workers types` |
| `typecheck`, `test` | `tsc --noEmit`, Vitest |

`cf d1` commands need the database ID rather than its name, and `cf` has no
"run this SQL file" command, so the `db:*` scripts go through
`scripts/d1.mjs`, which reads `D1_DATABASE_ID` from `.env`.

### Environment files (all git-ignored except the examples)

| File | Holds | Used by |
| --- | --- | --- |
| `.env` (from `.env.example`) | `D1_DATABASE_ID` and other non-secret deploy settings | `cloudflare.config.ts`, `scripts/d1.mjs` |
| `.dev.vars` (from `.dev.vars.example`) | Auth0 and session secrets for local dev | `npm run dev` |
| `.env.production` | Auth0 and session secrets for production, and nothing else (every key is uploaded as a secret) | `npm run deploy:secrets` |

## Custom domain (shreddit.world on Squarespace)

See [docs/custom-domain.md](docs/custom-domain.md). Short version: add the
domain to Cloudflare (Free plan), switch the nameservers at Squarespace to the
two Cloudflare gives you, then uncomment `domains` in `cloudflare.config.ts` and deploy.

## Project layout

```
cloudflare.config.ts Worker config for cf: bindings, secrets, D1 database ID, domains
vite.config.mts      dev server / build settings (cf runs Vite)
scripts/d1.mjs       D1 migrate/seed helper behind the db:* npm scripts
scripts/build-seed.mjs  demo race data; writes seeds/races.sql
scripts/fetch-photos.mjs + photos.json  downloads race photos and their credits
public/images/races/ race photos (static assets)
src/photos.ts        photo lookup; credits in src/photo-credits.json
src/index.tsx        routes (pages, login, JSON API, admin)
src/auth.ts          Auth0 login (OIDC code flow + PKCE) and the signed session cookie
src/db.ts            D1 queries and types
src/validation.ts    form/query parsing and validation
src/views/           JSX pages and layout (CSS lives in layout.tsx)
migrations/          D1 schema migrations (npm run db:migrate:local / :remote)
seeds/*.sql          demo data (fictional), re-runnable; applied in file-name order
test/                Vitest tests (run in workerd via @cloudflare/vitest-plugin)
```

Adding a schema change: create the next `migrations/NNNN_<name>.sql`, then run
`npm run db:migrate:local` (and `:remote` before deploying).

## Notes

- Wrangler is no longer a dependency: `cf` replaces it for dev, build, deploy,
  D1 and secrets, and the Vitest plugin reads `cloudflare.config.ts` directly.
- `.npmrc` sets `legacy-peer-deps=true`: npm 10 crashes resolving Vitest 4's
  optional peer dependencies without it.

## Styling

Plain, hand-written CSS in `public/styles.css` (no build step or framework),
served as a static asset alongside self-hosted fonts in `public/fonts`
(Inter and Barlow Condensed, SIL Open Font License). Bump `CSS_VERSION` in
`src/views/layout.tsx` after changing the stylesheet so browsers fetch the new
file. Race photos plug into `.hero`, `.race-hero` and `.card-media` through a
`--img` custom property, e.g. `style="--img:url(/images/races/x.jpg)"`;
without one they show a discipline-tinted gradient.
