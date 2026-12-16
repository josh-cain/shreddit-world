# Rider login with Auth0

Browsing races is public. Registering for a race requires logging in with Auth0.
Each registration is saved with the rider's account (`users` table, keyed by the
Auth0 `sub` claim), and `/me/registrations` lists them. Organizer `/admin` still
uses the separate `ADMIN_PASSWORD` Basic auth.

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

Optional: if you want only verified emails to register, require email
verification in your Auth0 database connection or with a Post-Login Action.
The app stores `email_verified` on the rider but doesn't block on it.

## 2. Local development (`npm run dev`, http://localhost:8787)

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
ADMIN_PASSWORD=change-me
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=abc123...
AUTH0_CLIENT_SECRET=xyz789...
SESSION_SECRET=<the base64 string you generated>
```

`AUTH0_DOMAIN` is the bare host (no `https://`). If you use an Auth0 custom
domain, put that host here instead.

## 3. Production (Cloudflare)

Secrets go in a git-ignored `.env.production` file next to
`cloudflare.config.ts`, and `npm run deploy:secrets` uploads them with the
deploy (`cf deploy --secrets-file .env.production`). In PowerShell 7:

```powershell
# Use a different SESSION_SECRET than your local one.
$session = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
@"
ADMIN_PASSWORD=<a strong organizer password>
AUTH0_DOMAIN=your-tenant.us.auth0.com
AUTH0_CLIENT_ID=abc123...
AUTH0_CLIENT_SECRET=xyz789...
SESSION_SECRET=$session
"@ | Set-Content -Encoding utf8NoBOM .env.production
notepad .env.production                 # fill in the real values
```

Every key in the file is uploaded as a secret, so keep only these five in it.
Secrets that aren't in the file stay as they were on the Worker, and a plain
`npm run deploy` leaves all of them alone. Changing `SESSION_SECRET` later logs
everyone out.

Then log in (once), apply the migration and deploy with the secrets:

```powershell
npx cf auth login
npm run db:migrate:remote
npm run deploy:secrets
```

## Notes

- The callback URL is built from the URL the request came in on, so the same
  Auth0 application works for localhost, workers.dev and shreddit.world, as long
  as each is in the Allowed Callback/Logout URLs above.
- Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` on https.
- Registrations made before this change have no account attached. They still
  show up in the organizer CSV, and riders can find them with
  `/registrations/lookup` (confirmation code + email).
- If any of the four settings is missing, races still browse fine, `/login`
  returns a 503 explaining what's missing, and the race page says registration
  is unavailable.
