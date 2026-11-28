import {
  and,
  eq,
  getTableColumns,
  is,
  isNull,
  or,
  SQL,
} from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { DatabaseCondition, DatabaseWhere } from '../types/database.types'

import { DatabaseOperator } from './database-operators'

/**
 * @description The condition of one field: `null` is `is null`, an operator its own, any other value equality.
 */
const conditionOf = (column: PgColumn, value: unknown): SQL => {
  if (value === null) return isNull(column)

  if (value instanceof DatabaseOperator) return value.sqlOf(column)

  return eq(column, value)
}

const andOf = (columns: Record<string, PgColumn>, condition: DatabaseCondition<PgTable>): SQL | undefined => and(
  ...Object
    .entries(condition)
    .filter(([, value]) => value !== undefined)
    .map(([field, value]) => conditionOf(columns[field] as PgColumn, value)),
)

/**
 * @description A `where` as Drizzle's condition: an object's fields joined by `and`, an array's objects by `or`, an
 * `SQL` as is; none for no `where`, an empty object or an empty array.
 */
export const whereOf = <T extends PgTable> (table: T, where: DatabaseWhere<T> | undefined): SQL | undefined => {
  if (where === undefined || is(where, SQL)) return where

  const columns = getTableColumns(table) as Record<string, PgColumn>

  if (Array.isArray(where)) {
    return or(...where.map(condition => andOf(columns, condition as DatabaseCondition<PgTable>)))
  }

  return andOf(columns, where)
}
