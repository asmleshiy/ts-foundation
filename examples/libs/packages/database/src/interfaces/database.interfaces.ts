import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

import type { DatabaseQueryArgs } from '../types/database.types'

/**
 * @description The app's database, reached before the app listens and closed on shutdown, after every module's
 * `beforeApplicationShutdown`.
 */
export interface DatabaseService {

  /**
   * @description Drizzle over the app's pool, without a schema: queries use the query builder, not `db.query`.
   */
  readonly db: NodePgDatabase

  /**
   * @description Runs `run` on `tx`, or on the app's database without it, and throws what it threw through the
   * `failure` given to `DatabaseModule.forRoot`.
   */
  query<T> (args: DatabaseQueryArgs<T>): Promise<T>
}
