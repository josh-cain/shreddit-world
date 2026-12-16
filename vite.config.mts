import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// `cf dev` and `cf build` run through Vite. Worker settings live in
// cloudflare.config.ts; this file only holds build/dev-server options.
export default defineConfig({
  plugins: [cloudflare()],
  // Keep the old `wrangler dev` port so the Auth0 callback URLs in
  // docs/auth0.md (http://localhost:8787/...) keep working.
  server: { port: 8787, strictPort: true },
  preview: { port: 8787, strictPort: true },
});
