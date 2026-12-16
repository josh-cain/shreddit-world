# Shreddit World

A bike race finder and registration app. Riders search races by discipline,
state, date and keyword, then register in about a minute. Organizers get a
password-protected dashboard to add races, see riders and export a CSV.

**Stack:** TypeScript, [Hono](https://hono.dev) (server-rendered JSX, no client
build step), [Cloudflare Workers](https://developers.cloudflare.com/workers/)
and [D1](https://developers.cloudflare.com/d1/) (SQLite). Fits in Cloudflare's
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

Requires Node 22+.

```sh
npm install
cp .dev.vars.example .dev.vars     # ADMIN_PASSWORD + Auth0 settings (see docs/auth0.md)
npm run db:migrate:local           # create tables in the local D1 database
npm run db:seed:local              # load 10 demo races
npm run dev                        # http://localhost:8787
```

Organizer dashboard: <http://localhost:8787/admin> (user `admin`, password from `.dev.vars`).

```sh
npm run typecheck
npm test        # Vitest running inside the Workers runtime against a real local D1
```

## First deploy to Cloudflare

1. Create a free Cloudflare account, then log in from the CLI: `npx wrangler login`
2. Create the database: `npx wrangler d1 create shreddit-world`
   and paste the printed `database_id` into `wrangler.jsonc`.
3. Create tables and (optionally) demo data:
   `npm run db:migrate:remote` and `npm run db:seed:remote`
4. Set the organizer password: `npx wrangler secret put ADMIN_PASSWORD`
   and the Auth0 secrets ([docs/auth0.md](docs/auth0.md)).
5. Deploy: `npm run deploy`. The app is live at
   `https://shreddit-world.<your-subdomain>.workers.dev`.

## Custom domain (shreddit.world on Squarespace)

See [docs/custom-domain.md](docs/custom-domain.md). Short version: add the
domain to Cloudflare (Free plan), switch the nameservers at Squarespace to the
two Cloudflare gives you, then uncomment `routes` in `wrangler.jsonc` and deploy.

## Project layout

```
src/index.tsx        routes (pages, login, JSON API, admin)
src/auth.ts          Auth0 login (OIDC code flow + PKCE) and the signed session cookie
src/db.ts            D1 queries and types
src/validation.ts    form/query parsing and validation
src/views/           JSX pages and layout (CSS lives in layout.tsx)
migrations/          D1 schema migrations (wrangler d1 migrations ...)
seeds/races.sql      demo races (fictional)
test/                Vitest tests (run in workerd via @cloudflare/vitest-plugin)
```

Adding a schema change: create the next `migrations/NNNN_<name>.sql`, then run
`npm run db:migrate:local` (and `:remote` before deploying).

## Notes

- `.npmrc` sets `legacy-peer-deps=true`: npm 10 crashes resolving Vitest 4's
  optional peer dependencies without it.
