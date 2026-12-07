import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { PostgreSqlContainer } from '@testcontainers/postgresql'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'
import { GenericContainer, Wait } from 'testcontainers'

const POSTGRES_IMAGE = 'postgres:18-alpine'
const REDIS_IMAGE = 'redis:7.4-alpine'
const REDIS_PORT = 6379

const APPS_DIR = fileURLToPath(new URL('apps/', import.meta.url))

const databaseUrlOf = (server: string, database: string): string => {
  const url = new URL(server)

  url.pathname = `/${ database }`

  return url.toString()
}

/**
 * Creates each app's database, named after the app, and applies the migrations `db:generate` wrote for it.
 */
const prepareApps = async (server: string): Promise<void> => {
  const admin = new Client({ connectionString: server })

  await admin.connect()

  for (const app of readdirSync(APPS_DIR)) {
    await admin.query(`create database "${ app }"`)

    const migrations = `${ APPS_DIR }${ app }/migrations`

    if (!existsSync(`${ migrations }/meta/_journal.json`)) continue

    const client = new Client({ connectionString: databaseUrlOf(server, app) })

    await client.connect()
    await migrate(drizzle({ client }), { migrationsFolder: migrations })
    await client.end()
  }

  await admin.end()
}

/**
 * Starts one Redis and one PostgreSQL for the whole run and hands them to every spec as `REDIS_CONFIG_JSON` and
 * `DATABASE_CONFIG_JSON`, which the workers inherit: each app the specs boot reaches Redis under its own namespace, and
 * the server's default database unless a spec points at its app's or a throwaway one.
 */
const setup = async (): Promise<() => Promise<void>> => {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new GenericContainer(REDIS_IMAGE)
      .withExposedPorts(REDIS_PORT)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start(),
  ])
  const server = postgres.getConnectionUri()

  await prepareApps(server)

  process.env.DATABASE_CONFIG_JSON = JSON.stringify({ url: server })
  process.env.REDIS_CONFIG_JSON = JSON.stringify({ url: `redis://${ redis.getHost() }:${ redis.getMappedPort(REDIS_PORT) }` })

  return async () => {
    await Promise.all([postgres.stop(), redis.stop()])
  }
}

export default setup
