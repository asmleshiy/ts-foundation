import { Inject, Injectable } from '@nestjs/common'
import type { PgTable } from 'drizzle-orm/pg-core'

import { DATABASE_SERVICE } from '../const/database.const'
import type { DatabaseService } from '../interfaces/database.interfaces'
import type {
  DatabaseFindManyArgs,
  DatabaseFindOneArgs,
  DatabaseInsertArgs,
  DatabaseQueryArgs,
  DatabaseUpdateArgs,
} from '../types/database.types'
import { orderOf } from '../utils/database-order'
import { whereOf } from '../utils/database-where'

/**
 * @description The common queries of one table. A repository extends it with `protected readonly table = <table>` and
 * no constructor, and runs its own queries through `query`, so every query maps what failed the same way. Rows are the
 * table's `$inferSelect`; each method takes `tx` to run in a transaction, and `where` as conditions on the fields,
 * `{ role: Where.in([...]), revoked_at: Where.not(null) }`, an array of them for `or`, or Drizzle's `SQL`; `order_by`
 * as a direction per field, `{ created_at: 'desc' }`.
 */
@Injectable()
export abstract class DatabaseRepository<T extends PgTable> {

  protected abstract readonly table: T

  constructor (
    @Inject(DATABASE_SERVICE)
    private readonly database: DatabaseService,
  ) {}

  async findOne ({ tx, where }: DatabaseFindOneArgs<T>): Promise<T['$inferSelect'] | undefined | never> {
    const table: PgTable = this.table
    const [row] = await this.query({
      run: db => db
        .select()
        .from(table)
        .where(whereOf(this.table, where))
        .limit(1),
      tx,
    })

    return row
  }

  async findMany (args?: DatabaseFindManyArgs<T>): Promise<T['$inferSelect'][] | never> {
    const {
      limit,
      order_by,
      tx,
      where,
    } = args || {}
    const table: PgTable = this.table

    const rows = await this.query({
      run: db => {
        const select = db
          .select()
          .from(table)
          .where(whereOf(this.table, where))
          .orderBy(...orderOf(this.table, order_by))

        return limit === undefined ? select : select.limit(limit)
      },
      tx,
    })

    return rows
  }

  async insert ({ tx, values }: DatabaseInsertArgs<T>): Promise<T['$inferSelect'] | never> {
    const [row] = await this.query({
      run: db => db
        .insert(this.table)
        .values(values)
        .returning(),
      tx,
    })

    return row as T['$inferSelect']
  }

  async update ({ tx, values, where }: DatabaseUpdateArgs<T>): Promise<T['$inferSelect'][] | never> {
    const rows = await this.query({
      run: db => db
        .update(this.table)
        .set(values)
        .where(whereOf(this.table, where))
        .returning(),
      tx,
    })

    return rows as T['$inferSelect'][]
  }

  protected query<R> (args: DatabaseQueryArgs<R>): Promise<R | never> {
    return this.database.query(args)
  }

}
