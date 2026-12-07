import { Injectable } from '@nestjs/common'
import { DatabaseRepository } from '@packages/database'
import { sql } from 'drizzle-orm'

import { apiKeys } from './api-key.table'
import type { ApiKeyRow, ApiKeyTouchArgs } from './api-key.types'

/**
 * @description The queries of `api_keys` beyond the common ones.
 */
@Injectable()
export class ApiKeysRepository extends DatabaseRepository<typeof apiKeys> {

  protected readonly table = apiKeys

  /**
   * @description Sets `revoked_at` unless it is set, so revoking twice keeps the first; `undefined` for an unknown id.
   */
  async revoke (id: string): Promise<ApiKeyRow | undefined | never> {
    const [row] = await this.update({
      values: { revoked_at: sql`coalesce(${ apiKeys.revoked_at }, now())` },
      where: { id },
    })

    return row
  }

  /**
   * @description Revokes every key of a user, as `revoke` does each.
   */
  async revokeOwnedBy (user_id: string): Promise<ApiKeyRow[] | never> {
    return this.update({
      values: { revoked_at: sql`coalesce(${ apiKeys.revoked_at }, now())` },
      where: { user_id },
    })
  }

  /**
   * @description One update for every use: `last_used_at` moves to the latest `used_at` of a key, never back.
   */
  async touch (uses: ApiKeyTouchArgs[]): Promise<void | never> {
    if (!uses.length) return

    const rows = uses.map(({ id, used_at }) => sql`(${ id }::uuid, ${ new Date(used_at) }::timestamptz)`)
    const values = sql.join(rows, sql`, `)

    await this.query({
      run: db => db
        .update(apiKeys)
        .set({ last_used_at: sql`greatest(${ apiKeys.last_used_at }, "uses"."used_at")` })
        .from(sql`(values ${ values }) as "uses"("id", "used_at")`)
        .where(sql`${ apiKeys.id } = "uses"."id"`),
    })
  }

}
