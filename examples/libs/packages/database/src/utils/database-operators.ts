import type { SQL } from 'drizzle-orm'
import {
  and,
  gt,
  gte,
  inArray,
  isNotNull,
  like,
  lt,
  lte,
  ne,
  not,
  sql,
} from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

/**
 * @description A condition on one field of a `where`, made by a `Where` operator; a class, so a field holding an
 * object, a JSON column's, is never read as one.
 */
export class DatabaseOperator<T> {

  declare readonly value_type?: T

  constructor (
    private readonly condition: (column: PgColumn) => SQL,
  ) {}

  sqlOf (column: PgColumn): SQL {
    return this.condition(column)
  }

}

/**
 * @description The operators of a `where` field: `Where.in([...])`, `Where.not(null)`, `Where.gte(from)`, …; a plain
 * value is equality and `null` is `is null` without them.
 */
export abstract class Where {

  /**
   * @description The field is one of `values`; an empty list matches nothing.
   */
  static in<T> (values: readonly T[]): DatabaseOperator<T> {
    return new DatabaseOperator(column => values.length ? inArray(column, [...values]) : sql`false`)
  }

  /**
   * @description The field is not `value`: `Where.not(null)` is `is not null`, `Where.not(Where.in([...]))` negates an
   * operator.
   */
  static not (value: null): DatabaseOperator<never>
  static not<T> (value: DatabaseOperator<T> | T): DatabaseOperator<T>
  static not<T> (value: DatabaseOperator<T> | T | null): DatabaseOperator<T> {
    return new DatabaseOperator(column => {
      if (value === null) return isNotNull(column)

      if (value instanceof DatabaseOperator) return not(value.sqlOf(column))

      return ne(column, value)
    })
  }

  static gt<T> (value: T): DatabaseOperator<T> {
    return new DatabaseOperator(column => gt(column, value))
  }

  static gte<T> (value: T): DatabaseOperator<T> {
    return new DatabaseOperator(column => gte(column, value))
  }

  static lt<T> (value: T): DatabaseOperator<T> {
    return new DatabaseOperator(column => lt(column, value))
  }

  static lte<T> (value: T): DatabaseOperator<T> {
    return new DatabaseOperator(column => lte(column, value))
  }

  /**
   * @description `from` included, `to` excluded, as a range of times is usually meant.
   */
  static between<T> (from: T, to: T): DatabaseOperator<T> {
    return new DatabaseOperator(column => and(gte(column, from), lt(column, to)) as SQL)
  }

  /**
   * @description The field matches a `like` pattern: `%` any characters, `_` one.
   */
  static like (pattern: string): DatabaseOperator<string> {
    return new DatabaseOperator(column => like(column, pattern))
  }

}
