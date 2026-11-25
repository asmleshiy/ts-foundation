import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common'
import { Bootstrap } from '@packages/bootstrap'
import type { ConfService } from '@packages/conf'
import { CONF_SERVICE } from '@packages/conf'
import type { DebugService } from '@packages/debug'
import { DEBUG_SERVICE } from '@packages/debug'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import {
  DATABASE_CONFIG,
  DATABASE_CONNECT_TIMEOUT_MS,
  DATABASE_HOOK_PRIORITY,
} from '../const/database.const'
import { DatabaseService } from '../interfaces/database.interfaces'
import { DatabaseConfig } from '../types/database.types'

/**
 * @description Owns the app's pool: its `Bootstrap.OnCreate` hook opens it and runs one query, so an unreachable server
 * stops the startup. A query waits at most `DATABASE_CONNECT_TIMEOUT_MS` for a connection, and TCP keep-alive finds a
 * connection the network dropped silently. An idle connection the server drops is logged, not thrown, and the pool
 * opens another; the pool ends on shutdown.
 */
@Injectable()
export class DatabaseProvider implements DatabaseService, OnApplicationShutdown {

  private database?: NodePgDatabase

  private pool?: Pool

  constructor (
    @Inject(CONF_SERVICE)
    private readonly confService: ConfService,
    @Inject(DEBUG_SERVICE)
    private readonly debugService: DebugService,
  ) {}

  private get config (): DatabaseConfig {
    return this.confService.get<DatabaseConfig>(DATABASE_CONFIG)
  }

  get db (): NodePgDatabase {
    if (!this.database) throw new TypeFailure({ message: 'The database is reachable once the app is created' })

    return this.database
  }

  @Bootstrap.OnCreate({ priority: DATABASE_HOOK_PRIORITY })
  async onCreated (): Promise<void> {
    const { pool_max, url } = this.config

    const pool = new Pool({
      connectionString: url,
      connectionTimeoutMillis: DATABASE_CONNECT_TIMEOUT_MS,
      keepAlive: true,
      max: pool_max,
    })

    pool.on('error', error => {
      this.debugService.warn({
        cause: error,
        message: `An idle database connection failed: ${ error.message }`,
        method: 'onCreated',
        sender: DatabaseProvider.name,
      })
    })

    this.pool = pool
    this.database = drizzle({ client: pool })

    await pool.query('select 1')
  }

  async onApplicationShutdown (): Promise<void> {
    await this.pool?.end()
  }

}
