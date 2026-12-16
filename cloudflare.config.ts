import { bindings, defineConfig } from "cf/config";

// Environment config lives outside the code. The D1 database ID comes from
// D1_DATABASE_ID, read from the git-ignored .env file next to this one (copy
// .env.example) or from the shell environment, which wins over the file.
// Node's built-in loader is used because cf itself only reads CLOUDFLARE_*
// variables from .env.
declare const process: {
  env: Record<string, string | undefined>;
  loadEnvFile?: (path?: string) => void;
};
try {
  process.loadEnvFile?.(".env");
} catch {
  // No .env file: fine for local dev and tests.
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const configuredId = process.env.D1_DATABASE_ID?.trim();
if (configuredId && !UUID.test(configuredId)) {
  throw new Error(`D1_DATABASE_ID in .env is not a database ID: "${configuredId}"`);
}
// cf evaluates this file inside its Vite build, so check the npm script name.
const isRealDeploy = /^deploy(:|$)/.test(process.env.npm_lifecycle_event ?? "");
if (!configuredId && isRealDeploy) {
  throw new Error("Set D1_DATABASE_ID in .env before deploying (copy .env.example; see README).");
}

/**
 * The D1 database ID. Local dev (`cf dev`, which uses a local SQLite file),
 * tests and `cf deploy --dry-run` don't need the real one, so they fall back
 * to a stand-in. cf only requires it to look like a UUID (all zeros is
 * rejected).
 */
export const D1_DATABASE_ID = configuredId ?? "00000000-0000-4000-8000-000000000000";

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
      AUTH0_DOMAIN: bindings.secret(),
      AUTH0_CLIENT_ID: bindings.secret(),
      AUTH0_CLIENT_SECRET: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
    },
  },
});
