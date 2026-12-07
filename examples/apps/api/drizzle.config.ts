import { existsSync } from 'node:fs'

import { defineConfig } from 'drizzle-kit'

if (existsSync('.env')) process.loadEnvFile('.env')

const { url = '' } = JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url?: string }

/**
 * `db:generate` writes a migration from the tables' changes and needs no server; `db:migrate` applies the migrations
 * to the app's database, the one `.env` names.
 */
const config = defineConfig({
  dbCredentials: { url },
  dialect: 'postgresql',
  out: './migrations',
  schema: './src/**/*.table.ts',
})

export default config
