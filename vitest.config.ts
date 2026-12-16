import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
          ADMIN_PASSWORD: 'test-admin',
          AUTH0_DOMAIN: 'shreddit-test.us.auth0.com',
          AUTH0_CLIENT_ID: 'test-client-id',
          AUTH0_CLIENT_SECRET: 'test-client-secret',
          SESSION_SECRET: 'test-session-secret-0123456789abcdef',
        },
      },
    })),
  ],
  test: {
    setupFiles: ['./test/setup.ts'],
  },
});
