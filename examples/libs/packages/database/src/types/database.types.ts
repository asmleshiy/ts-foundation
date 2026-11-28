import type { Combine } from '@ts-foundation/core/types'
import type { SQL } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type {
  PgInsertValue,
  PgTable,
  PgUpdateSetSource,
} from 'drizzle-orm/pg-core'

import type { DatabaseOperator } from '../utils/database-operators'

export type DatabaseConfig = {
  pool_max?: number
  url: string
}

export type DatabaseTransaction = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0]

/**
 * @description What a query runs on: a transaction, or the app's database.
 */
export type DatabaseClient = DatabaseTransaction | NodePgDatabase

/**
 * @description The args of a repository method that can take part in a transaction: `tx` when given, the app's
 * database otherwise.
 */
export type DatabaseTxArgs = {
  tx?: DatabaseClient
}

/**
 * @description `failure` turns what a query threw into the error the app throws; what was thrown goes on as is
 * without it.
 */
export type DatabaseForRootArgs = {
  failure?: (error: unknown) => unknown
}

export type DatabaseQueryArgs<T> = Combine<
  & DatabaseTxArgs
  & {
    run: (db: DatabaseClient) => Promise<T>
  }
>

/**
 * @description The conditions on a table's fields, joined by `and`: a value is equality, `null` is `is null`, an
 * `Where` operator its own condition.
 */
export type DatabaseCondition<T extends PgTable> = {
  [K in keyof T['$inferSelect']]?: DatabaseOperator<NonNullable<T['$inferSelect'][K]>> | T['$inferSelect'][K]
}

/**
 * @description Which rows: one `DatabaseCondition`, an array of them joined by `or`, or Drizzle's `SQL` for what
 * they cannot say.
 */
export type DatabaseWhere<T extends PgTable> = DatabaseCondition<T> | DatabaseCondition<T>[] | SQL

/**
 * @description The sort of the rows: a direction per field, the first field written sorting first.
 */
export type DatabaseOrder<T extends PgTable> = {
  [K in keyof T['$inferSelect']]?: 'asc' | 'desc'
}

export type DatabaseFindOneArgs<T extends PgTable> = Combine<
  & DatabaseTxArgs
  & {
    where?: DatabaseWhere<T>
  }
>

export type DatabaseFindManyArgs<T extends PgTable> = Combine<
  & DatabaseTxArgs
  & {
    limit?: number
    order_by?: DatabaseOrder<T>
    where?: DatabaseWhere<T>
  }
>

export type DatabaseInsertArgs<T extends PgTable> = Combine<
  & DatabaseTxArgs
  & {
    values: PgInsertValue<T>
  }
>

export type DatabaseUpdateArgs<T extends PgTable> = Combine<
  & DatabaseTxArgs
  & {
    values: PgUpdateSetSource<T>
    where: DatabaseWhere<T>
  }
>
