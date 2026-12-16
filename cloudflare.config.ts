import { bindings, defineConfig } from "cf/config";

/**
 * The D1 database's ID. Replace the placeholder with the ID printed by
 * `npx cf d1 create shreddit-world` (see README). Local dev works with the
 * placeholder, but it must look like a UUID: cf rejects all-zero IDs.
 * scripts/d1.mjs reads this line, so keep it a plain string literal.
 */
export const D1_DATABASE_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig({
  worker: {
    name: "shreddit-world",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.tsx",
    observability: { enabled: true },

    // Free *.workers.dev URL stays on so you can test before the domain moves.
    workersDev: true,

    // Uncomment once shreddit.world is an active zone in your Cloudflare
    // account (see docs/custom-domain.md). Cloudflare creates the DNS record
    // and TLS certificate on the next deploy.
    // domains: ["shreddit.world", "www.shreddit.world"],

    env: {
      SITE_NAME: bindings.text("Shreddit World"),
      DB: bindings.d1({ name: "shreddit-world", id: D1_DATABASE_ID }),

      // Secrets: values are never stored here.
      //   local:  put them in .dev.vars (copy .dev.vars.example)
      //   remote: npm run secrets:put  (see docs/auth0.md)
      ADMIN_PASSWORD: bindings.secret(),
      AUTH0_DOMAIN: bindings.secret(),
      AUTH0_CLIENT_ID: bindings.secret(),
      AUTH0_CLIENT_SECRET: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
    },
  },
});
