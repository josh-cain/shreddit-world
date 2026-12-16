# Pointing shreddit.world (Squarespace) at Cloudflare

The app runs on Cloudflare Workers. To serve it from `shreddit.world`, Cloudflare
must be the DNS provider for the domain. You keep the domain **registered** at
Squarespace; only the **nameservers** move to Cloudflare. This is free.

> Why not just add a CNAME at Squarespace? Workers custom domains need the zone
> to live in Cloudflare. Cloudflare's "partial" (CNAME) setup is only on paid
> Business/Enterprise plans, so the nameserver change is the free path.

## Before you start

- **Email or other services on the domain?** Once nameservers move, Squarespace's
  DNS records stop applying. Write down every record on Squarespace's DNS page
  (MX, TXT/SPF/DKIM, verification records, etc.) so you can confirm they come
  across to Cloudflare.
- **A Squarespace website on shreddit.world?** The Worker will take over the
  apex (`shreddit.world`) and `www`. If you want to keep a Squarespace site, use a
  subdomain for the app instead (e.g. `races.shreddit.world`, see the end of this
  doc). The nameserver move is still required either way.
- **DNSSEC:** if it's on at Squarespace, turn it off first, or the domain can
  stop resolving during the switch.

## 1. Add the domain to Cloudflare

1. Sign up / log in at <https://dash.cloudflare.com>.
2. **Add a domain** → enter `shreddit.world` → choose the **Free** plan.
3. Cloudflare imports the current DNS records. Review them:
   - Keep email (MX), TXT (SPF, DKIM, verification) and anything else you use.
   - Delete Squarespace website records for `@` and `www` (A records to
     `198.185.159.x` / `198.49.23.x`, CNAME `www → ext-cust.squarespace.com`)
     if the Worker will serve those hostnames. The Worker creates its own records
     in step 4.
4. Cloudflare shows **two nameservers** assigned to you, like
   `ada.ns.cloudflare.com` and `bob.ns.cloudflare.com`. Keep this tab open.

## 2. Change nameservers at Squarespace

1. Log in to Squarespace → **Domains** → click `shreddit.world`.
2. Open **DNS** (in some layouts, **DNS Settings**) → **Domain Nameservers**.
3. Choose **Use custom nameservers**, delete the Squarespace ones, enter the two
   Cloudflare nameservers from step 1.4, and **Save**.

Squarespace's menu labels shift from time to time. If they don't match, search
Squarespace's help for "use custom nameservers".

## 3. Wait for Cloudflare to activate

Back in Cloudflare, click **Check nameservers**. Activation usually takes
minutes, but can take up to 24 hours. Cloudflare emails you when the zone is
**Active**. You can check from a terminal with:

```sh
dig +short NS shreddit.world
```

## 4. Attach the Worker to the domain

Once the zone is Active, pick one:

**From the repo (recommended).** In `wrangler.jsonc`, uncomment:

```jsonc
"routes": [
  { "pattern": "shreddit.world", "custom_domain": true },
  { "pattern": "www.shreddit.world", "custom_domain": true }
],
```

then run `npm run deploy`. Cloudflare creates the DNS records and TLS
certificates automatically.

**From the dashboard.** Workers & Pages → `shreddit-world` → Settings →
Domains & Routes → Add → Custom domain → `shreddit.world` (repeat for `www`).

Give the certificate a few minutes, then open <https://shreddit.world>.

## 5. Optional hardening

- SSL/TLS → Edge Certificates → turn on **Always Use HTTPS**.
- Re-enable **DNSSEC** in Cloudflare (DNS → Settings) and add the DS record it
  gives you at Squarespace (Domains → `shreddit.world` → DNSSEC).

## Keeping a Squarespace site and using a subdomain

Do steps 1 to 3 anyway, but in step 1.3 keep the Squarespace website records for
`@` and `www` (set them to **DNS only**, grey cloud). Then in step 4 use
`races.shreddit.world` as the custom domain instead of the apex.
