import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { brandDefine } from './scripts/brand.mjs';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  const embedded = readdirSync('./migrations').filter((f) => f.endsWith('.sql')).map((name) => ({ name, sql: readFileSync(`./migrations/${name}`, 'utf8') }));
  return {
    define: { __MIGRATIONS__: JSON.stringify(embedded), ...brandDefine },
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.test.jsonc' },
        miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
      }),
    ],
    test: { include: ['worker/test/**/*.test.ts'], setupFiles: ['./worker/test/setup.ts'] },
  };
});
