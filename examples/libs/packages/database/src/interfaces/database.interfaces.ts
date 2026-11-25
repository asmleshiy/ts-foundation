import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

/**
 * @description The app's database, reached before the app listens and closed on shutdown, after every module's
 * `beforeApplicationShutdown`.
 */
export interface DatabaseService {

  /**
   * @description Drizzle over the app's pool, without a schema: queries use the query builder, not `db.query`.
   */
  readonly db: NodePgDatabase
}
