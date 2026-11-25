import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

export type DatabaseConfig = {
  pool_max?: number
  url: string
}

export type DatabaseTransaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0]

/**
 * @description The args of a repository method that can take part in a transaction: `tx` when given, the app's
 * database otherwise.
 */
export type DatabaseTxArgs = {
  tx?: DatabaseTransaction | NodePgDatabase
}
