# Shreddit World

A bike race finder and registration app. Riders search races by discipline,
state, date and keyword, then register in about a minute. Organizers get a
password-protected dashboard to add races, see riders and export a CSV.

**Stack:** TypeScript, [Hono](https://hono.dev) (server-rendered JSX, no client
JavaScript), [Cloudflare Workers](https://developers.cloudflare.com/workers/)
and [D1](https://developers.cloudflare.com/d1/) (SQLite), managed with
Cloudflare's [`cf` CLI](https://developers.cloudflare.com/cf/) (config in
`cloudflare.config.ts`; `cf` builds and runs the Worker with Vite). Fits in Cloudflare's
free tier: Workers Free allows 100k requests/day, and D1 Free includes 5 GB of
storage with generous daily read/write allowances.

## Features

- `/` and `/races`: search and filter upcoming races (keyword, discipline, state, date range)
- `/races/:slug`: race details plus a registration form (category, team, emergency contact, waiver)
- Rider login with [Auth0](docs/auth0.md): browsing is public, registering requires login. Registrations
  are saved against the rider's Auth0 account (`sub`), and their details prefill the next registration
- `/me/registrations`: a logged-in rider's upcoming and past registrations
- Capacity limits, registration close dates and one entry per account (and per email) per race, enforced in the database
- `/registrations/:code` confirmation page (owner only); `/registrations/lookup` (code + email) still finds
  registrations made before login was required
- `/admin` (HTTP Basic auth, user `admin`): race list with counts, add a race, rider list, CSV export
- `/api/races` and `/api/races/:slug`: public JSON (same filters as the search page)
- CSRF protection on form posts and standard security headers

Entry fees are shown but not collected online yet (riders pay at packet pickup).
Payments (e.g. Stripe Checkout) and confirmation emails are natural next steps.

## Local development

Requires Node 22+. Commands below are for PowerShell 7; they work the same in
bash, except use `cp` for `Copy-Item`.

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars   # ADMIN_PASSWORD + Auth0 settings (see docs/auth0.md)
npm run db:migrate:local                # create tables in the local D1 database
npm run db:seed:local                   # load the demo races
npm run dev                             # cf dev, http://localhost:8787
```

Local data lives in `.cloudflare/state` (git-ignored); delete that folder to
start over. You don't need a Cloudflare account or the real database ID for
local work.

Organizer dashboard: <http://localhost:8787/admin> (user `admin`, password from `.dev.vars`).

```powershell
npm run typecheck
npm test        # Vitest running inside the Workers runtime against a real local D1
```

## First deploy to Cloudflare

1. Create a free Cloudflare account, then log in from the CLI: `npx cf auth login`
2. Create the database: `npx cf d1 create --name shreddit-world`
   and paste the printed `id` into `D1_DATABASE_ID` in `cloudflare.config.ts`.
3. Create tables and (optionally) demo data:
   `npm run db:migrate:remote` and `npm run db:seed:remote`
4. Put the production secrets in a git-ignored `.env.production` file
   (`ADMIN_PASSWORD` for the organizer dashboard, plus the Auth0 values from
   [docs/auth0.md](docs/auth0.md)).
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
| `cf-typegen` | `cf workers types` |
| `typecheck`, `test` | `tsc --noEmit`, Vitest |

`cf d1` commands need the database ID rather than its name, and `cf` has no
"run this SQL file" command, so the `db:*` scripts go through
`scripts/d1.mjs`, which reads `D1_DATABASE_ID` from `cloudflare.config.ts`.

## Custom domain (shreddit.world on Squarespace)

See [docs/custom-domain.md](docs/custom-domain.md). Short version: add the
domain to Cloudflare (Free plan), switch the nameservers at Squarespace to the
two Cloudflare gives you, then uncomment `domains` in `cloudflare.config.ts` and deploy.

## Project layout

```
cloudflare.config.ts Worker config for cf: bindings, secrets, D1 database ID, domains
vite.config.mts      dev server / build settings (cf runs Vite)
scripts/d1.mjs       D1 migrate/seed helper behind the db:* npm scripts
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
