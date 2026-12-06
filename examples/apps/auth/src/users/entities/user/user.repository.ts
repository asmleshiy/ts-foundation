import { Injectable } from '@nestjs/common'
import { DatabaseRepository } from '@packages/database'
import { sql } from 'drizzle-orm'

import { users } from './user.table'
import type { UserRow } from './user.types'

/**
 * @description The queries of `users` beyond the common ones.
 */
@Injectable()
export class UsersRepository extends DatabaseRepository<typeof users> {

  protected readonly table = users

  /**
   * @description Sets `disabled_at` unless it is set, so disabling twice keeps the first; `undefined` for an unknown
   * id.
   */
  async disable (id: string): Promise<UserRow | undefined | never> {
    const [row] = await this.update({
      values: { disabled_at: sql`coalesce(${ users.disabled_at }, now())` },
      where: { id },
    })

    return row
  }

}
