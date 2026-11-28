import type { SQL } from 'drizzle-orm'
import {
  asc,
  desc,
  getTableColumns,
} from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { DatabaseOrder } from '../types/database.types'

/**
 * @description An `order_by` as Drizzle's sort, its fields in the order they are written; none without one.
 */
export const orderOf = <T extends PgTable> (table: T, order_by: DatabaseOrder<T> | undefined): SQL[] => {
  if (!order_by) return []

  const columns = getTableColumns(table) as Record<string, PgColumn>

  return Object
    .entries(order_by)
    .filter(([, direction]) => direction !== undefined)
    .map(([field, direction]) => direction === 'desc'
      ? desc(columns[field] as PgColumn)
      : asc(columns[field] as PgColumn))
}
