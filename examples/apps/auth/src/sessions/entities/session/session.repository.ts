import { Injectable } from '@nestjs/common'
import { DatabaseRepository } from '@packages/database'
import {
  eq,
  lt,
  or,
  sql,
} from 'drizzle-orm'

import { users } from '../../../users/entities/user/user.table'
import type { UserRow } from '../../../users/entities/user/user.types'

import { sessions } from './session.table'
import type {
  SessionFindArgs,
  SessionRotateArgs,
  SessionRow,
  SessionTouchArgs,
  SessionWithUser,
} from './session.types'

/**
 * @description The queries of `sessions` beyond the common ones.
 */
@Injectable()
export class SessionsRepository extends DatabaseRepository<typeof sessions> {

  protected readonly table = sessions

  /**
   * @description The session of an access or refresh hash, with its user.
   */
  async findWithUser (where: SessionFindArgs): Promise<SessionWithUser | undefined | never> {
    const column = 'access_hash' in where ? sessions.access_hash : sessions.refresh_hash
    const hash = 'access_hash' in where ? where.access_hash : where.refresh_hash
    const [row] = await this.query({
      run: db => db
        .select({
          session: sessions,
          user: {
            disabled_at: users.disabled_at,
            name: users.name,
            role: users.role,
          },
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.user_id))
        .where(eq(column, hash))
        .limit(1),
    })

    return row
  }

  /**
   * @description The user of an email, with the password hash a login checks.
   */
  async findUserByEmail (email: string): Promise<UserRow | undefined | never> {
    const [row] = await this.query({
      run: db => db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1),
    })

    return row
  }

  /**
   * @description Removes the sessions that expired or were revoked over a day ago; the number removed.
   */
  async purge (): Promise<number | never> {
    const dayAgo = sql`now() - interval '1 day'`
    const rows = await this.query({
      run: db => db
        .delete(sessions)
        .where(or(lt(sessions.expires_at, dayAgo), lt(sessions.revoked_at, dayAgo)))
        .returning({ id: sessions.id }),
    })

    return rows.length
  }

  /**
   * @description Sets `revoked_at` unless it is set; `undefined` for an unknown id.
   */
  async revoke (id: string): Promise<SessionRow | undefined | never> {
    const [row] = await this.update({
      values: { revoked_at: sql`coalesce(${ sessions.revoked_at }, now())` },
      where: { id },
    })

    return row
  }

  /**
   * @description Revokes every session of a user, as `revoke` does each.
   */
  async revokeOwnedBy (user_id: string): Promise<SessionRow[] | never> {
    return this.update({
      values: { revoked_at: sql`coalesce(${ sessions.revoked_at }, now())` },
      where: { user_id },
    })
  }

  /**
   * @description Writes a rotation while the session still holds `refresh_hash`; `undefined` when another rotation
   * wrote first.
   */
  async rotate (args: SessionRotateArgs): Promise<SessionRow | undefined | never> {
    const {
      access_expires_at,
      access_hash,
      expires_at,
      id,
      next_refresh_hash,
      refresh_hash,
    } = args
    const [row] = await this.update({
      values: {
        access_expires_at,
        access_hash,
        expires_at,
        previous_hash: refresh_hash,
        refresh_hash: next_refresh_hash,
        rotated_at: new Date(),
      },
      where: { id, refresh_hash },
    })

    return row
  }

  /**
   * @description One update for every use: `last_used_at` moves to the latest `used_at` of a session, never back.
   */
  async touch (uses: SessionTouchArgs[]): Promise<void | never> {
    if (!uses.length) return

    const rows = uses.map(({ id, used_at }) => sql`(${ id }::uuid, ${ new Date(used_at) }::timestamptz)`)
    const values = sql.join(rows, sql`, `)

    await this.query({
      run: db => db
        .update(sessions)
        .set({ last_used_at: sql`greatest(${ sessions.last_used_at }, "uses"."used_at")` })
        .from(sql`(values ${ values }) as "uses"("id", "used_at")`)
        .where(sql`${ sessions.id } = "uses"."id"`),
    })
  }

}
