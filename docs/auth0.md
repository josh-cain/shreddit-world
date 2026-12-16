# Login with Auth0 (riders and organizers)

Browsing races is public. Registering for a race requires logging in with Auth0.
Each registration is saved with the rider's account (`users` table, keyed by the
Auth0 `sub` claim), and `/me/registrations` lists them.

The organizer dashboard at `/admin` uses the same login. It's open only to
accounts that have the Auth0 **`admin` role** (Auth0 RBAC). A post-login Action
copies the user's roles into the ID token as the custom claim
`https://shreddit.world/roles`, and the app checks that claim. There is no
shared admin password any more.

## Setup at a glance

Do these once, in order. Each step links to its details below.

1. [Create the Auth0 application](#1-create-the-auth0-application) (Regular Web
   Application) and set its callback and logout URLs.
2. [Create the `admin` role](#2-organizer-access-the-admin-role), add the
   **Add roles to tokens** post-login Action, attach it to the Login flow, and
   assign the role to yourself.
3. [Fill in `.dev.vars`](#3-local-development-npm-run-dev-httplocalhost8787)
   (`AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `SESSION_SECRET`),
   run the migrations and `npm run dev`.
4. Check it works locally: log in at <http://localhost:8787/login>, register for
   a race, see it under **My races**, then open <http://localhost:8787/admin>.
   If `/admin` says "Organizers only", see [Troubleshooting](#troubleshooting).
5. [Production](#4-production-cloudflare): put the same four keys (with a new
   `SESSION_SECRET`) in `.env.production`, then `npm run db:migrate:remote` and
   `npm run deploy:secrets`.

## How it works

The app does the standard OpenID Connect authorization code flow with PKCE on the
server (no Auth0 SDK, no client-side JS):

| Route | What it does |
| --- | --- |
| `GET /login?returnTo=/races/...` | Redirects to Auth0 Universal Login |
| `GET /callback` | Exchanges the code, creates/updates the rider, sets a signed `sw_session` cookie (7 days) |
| `POST /logout` | Clears the cookie and logs out of Auth0, then returns to `/` |

## 1. Create the Auth0 application

In the [Auth0 dashboard](https://manage.auth0.com/):

1. **Applications → Applications → Create Application**. Name it `Shreddit World`,
   type **Regular Web Applications**.
2. On the **Settings** tab, note the **Domain**, **Client ID** and **Client Secret**.
3. Fill in **Application URIs** (comma-separated, no spaces needed):

   **Allowed Callback URLs**
   ```
   http://localhost:8787/callback, https://shreddit.world/callback, https://www.shreddit.world/callback, https://shreddit-world.<your-subdomain>.workers.dev/callback
   ```

   **Allowed Logout URLs**
   ```
   http://localhost:8787/, https://shreddit.world/, https://www.shreddit.world/, https://shreddit-world.<your-subdomain>.workers.dev/
   ```

   Replace `<your-subdomain>` with your workers.dev subdomain, or leave that entry
   out if you only use the custom domain. **Allowed Web Origins** and **Allowed
   Origins (CORS)** can stay empty.
4. **Credentials** tab: **Authentication Method** = **Client Secret (Post)**
   (the default for new Regular Web Applications). The app sends the secret in
   the token request body.
5. **Advanced Settings → Grant Types**: make sure **Authorization Code** is
   checked (it is by default). **OIDC Conformant** should be on (default).
6. **Save**.
7. **Authentication → Database / Social**: enable whichever login methods you
   want for this application (e.g. Username-Password-Authentication, Google).

## 2. Organizer access: the `admin` role

Three one-time steps in the Auth0 dashboard.

**a. Create the role.** **User Management → Roles → Create Role**.
Name: `admin` (exactly, lowercase). Description: `Shreddit World organizers`.
Click **Create**. No permissions are needed.

**b. Add the roles claim with a post-login Action.**

1. **Actions → Library → Create Action → Build from scratch**
   (in some tenants: **Actions → Triggers → post-login → + → Build from scratch**).
   Name: `Add roles to tokens`, Trigger: **Login / Post Login**, Runtime: the
   default (Node 22). **Create**.
2. Replace the code with:

   ```js
   /**
    * Adds the user's Auth0 roles to the ID token so Shreddit World can see
    * who is an organizer. The claim name must match ROLES_CLAIM in src/auth.ts.
    */
   exports.onExecutePostLogin = async (event, api) => {
     const namespace = 'https://shreddit.world';
     const roles = event.authorization?.roles ?? [];
     api.idToken.setCustomClaim(`${namespace}/roles`, roles);
   };
   ```
3. **Deploy**.
4. **Actions → Triggers → post-login**: drag **Add roles to tokens** from the
   Custom tab into the flow between Start and Complete, then **Apply**.
   (Skipping this step is the most common reason the role "doesn't work".)

**c. Give yourself (and other organizers) the role.**

1. Log in to the site once so your Auth0 user exists.
2. **User Management → Users →** pick the user **→ Roles tab → Assign Roles →**
   `admin` **→ Assign**. (Or from **Roles → admin → Users → Add Users**.)
3. On the site, **log out and log back in**. The app reads roles when you log
   in, so role changes show up at the next login.

Logged-in riders without the role get a 403 "Organizers only" page at `/admin`,
and the "Organizers" link in the header only shows for organizers.

To take access away, remove the role in Auth0. It stops working at that
person's next login, or at most 7 days later when their session expires. To cut
everyone off right away, change `SESSION_SECRET` and redeploy (this logs
everyone out).

To check the claim, use **Actions → Library → Add roles to tokens → Test** with
an event whose `authorization.roles` is `["admin"]`; the result should show
`https://shreddit.world/roles` under the ID token's custom claims.

## Optional: verified emails

If you want only verified emails to register, require email
verification in your Auth0 database connection or with a Post-Login Action.
The app stores `email_verified` on the rider but doesn't block on it.

## 3. Local development (`npm run dev`, http://localhost:8787)

In PowerShell 7, from the repo root:

```powershell
Copy-Item .dev.vars.example .dev.vars   # skip if you already have one; then add the new lines by hand
# Generate a session secret and paste it into .dev.vars as SESSION_SECRET=...
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
notepad .dev.vars                       # fill AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET, SESSION_SECRET
npm run db:migrate:local                # adds the users table + registrations.user_id
npm run dev
```

`.dev.vars` should end up like this (it's git-ignored):

```
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=abc123...
AUTH0_CLIENT_SECRET=xyz789...
SESSION_SECRET=<the base64 string you generated>
```

`AUTH0_DOMAIN` is the bare host (no `https://`). If you use an Auth0 custom
domain, put that host here instead.

## 4. Production (Cloudflare)

Secrets go in a git-ignored `.env.production` file next to
`cloudflare.config.ts`, and `npm run deploy:secrets` uploads them with the
deploy (`cf deploy --secrets-file .env.production`). In PowerShell 7:

```powershell
# Use a different SESSION_SECRET than your local one.
$session = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
@"
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=abc123...
AUTH0_CLIENT_SECRET=xyz789...
SESSION_SECRET=$session
"@ | Set-Content -Encoding utf8NoBOM .env.production
notepad .env.production                 # fill in the real values
```

Every key in the file is uploaded as a secret, so keep only these four in it.
The database ID is not a secret and goes in `.env` instead (see the README's
first-deploy steps).
Secrets that aren't in the file stay as they were on the Worker, and a plain
`npm run deploy` leaves all of them alone. Changing `SESSION_SECRET` later logs
everyone out.

Then log in (once), apply the migration and deploy with the secrets:

```powershell
npx cf auth login
npm run db:migrate:remote
npm run deploy:secrets
```

**Upgrading from the old admin password:** `ADMIN_PASSWORD` is no longer used.
Delete the line from `.dev.vars` and `.env.production`, and if you deployed it
before, remove it from the Worker:

```powershell
npx cf workers secrets delete ADMIN_PASSWORD --worker shreddit-world
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Auth0 shows "Callback URL mismatch" | The URL in the error isn't in **Allowed Callback URLs**. Add it exactly (scheme, host, port, `/callback`). |
| `/login` or `/admin` says login isn't configured | One of the four keys is missing from `.dev.vars` (local) or the Worker's secrets (production). Restart `npm run dev` after editing `.dev.vars`. |
| "Login failed" right after the Auth0 page | Check **Client Secret** and that **Authentication Method** is **Client Secret (Post)**. The Worker's logs show Auth0's error. |
| `/admin` says "Organizers only" | Your user doesn't have the `admin` role, the Action isn't in the post-login flow, or you haven't logged out and back in since. Check all three. |
| Logout lands on an Auth0 error page | Add the site's root URL (with trailing `/`) to **Allowed Logout URLs**. |

## Notes

- The callback URL is built from the URL the request came in on, so the same
  Auth0 application works for localhost, workers.dev and shreddit.world, as long
  as each is in the Allowed Callback/Logout URLs above.
- Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` on https.
- Registrations made before this change have no account attached. They still
  show up in the organizer CSV, and riders can find them with
  `/registrations/lookup` (confirmation code + email).
- If any of the four settings is missing, races still browse fine, `/login`
  and `/admin` return a 503 explaining what's missing, and the race page says
  registration is unavailable.
