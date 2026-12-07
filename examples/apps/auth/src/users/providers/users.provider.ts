import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { Inject, Injectable } from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import {
  AuthCallerKind,
  AuthRole,
  isRoleAbove,
  PermissionFailure,
} from '@packages/auth'
import { Method } from '@ts-foundation/core/decorators'
import { NotFoundFailure } from '@ts-foundation/core/exceptions'
import { Resolve } from '@ts-foundation/core/operators'

import type { ApiKeysService } from '../../api-keys'
import { API_KEYS_SERVICE } from '../../api-keys'
import type { SessionsService } from '../../sessions'
import { SESSIONS_SERVICE } from '../../sessions'
import { USER_CREATED } from '../const/users.const'
import { UserResponseDto } from '../dto/user-response.dto'
import { UsersRepository } from '../entities/user/user.repository'
import type { UserRow } from '../entities/user/user.types'
import type { UsersService } from '../interfaces/users.interfaces'
import type {
  UserCreateArgs,
  UserCreatedMessage,
  UserDisableArgs,
  UserInsertArgs,
  UserIssueArgs,
  UserIssued,
} from '../types/users.types'
import { normalEmailOf } from '../utils/email'
import { hashPassword } from '../utils/password'

const userOf = (row: UserRow): UserResponseDto => Object.assign(new UserResponseDto(), {
  created_at: row.created_at,
  created_by: row.created_by ?? undefined,
  disabled_at: row.disabled_at ?? undefined,
  email: row.email,
  id: row.id,
  name: row.name,
  role: row.role,
})

const issuedOf = (row: UserRow): UserIssued => ({
  disabled: Boolean(row.disabled_at),
  email: row.email,
  id: row.id,
  name: row.name,
  role: row.role,
})

/**
 * @description A caller creates or disables only a user of a role below its own; an owner any user.
 */
const checkManages = (caller: AuthCaller, role: AuthRole): void | never => {
  if (caller.role === AuthRole.Owner || isRoleAbove(caller.role, role)) return

  throw new PermissionFailure({ message: `A ${ caller.role } caller manages only users of a lower role` })
}

/**
 * @description Creates, lists and disables users; a new user is published on `users:created`, and disabling a user
 * ends their sessions and revokes their API keys.
 */
@Injectable()
export class UsersProvider implements UsersService {

  constructor (
    private readonly repository: UsersRepository,
    @Inject(API_KEYS_SERVICE)
    private readonly apiKeysService: ApiKeysService,
    @Inject(SESSIONS_SERVICE)
    private readonly sessionsService: SessionsService,
  ) {}

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ caller, role }: UserCreateArgs) => ({
        caller_id: caller.id,
        role,
      }),
    },
  })
  async create ({ caller, email, name, password, role }: UserCreateArgs): Promise<UserResponseDto | never> {
    checkManages(caller, role)

    const row = await this.insertUser({
      created_by: await this.userOf(caller),
      email,
      name,
      password,
      role,
    })

    return userOf(row)
  }

  /**
   * @description Disables a user, ends their sessions and revokes their API keys, each dropped from every process's
   * cache.
   */
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ caller, id }: UserDisableArgs) => ({
        caller_id: caller.id,
        id,
      }),
    },
  })
  async disable ({ caller, id }: UserDisableArgs): Promise<UserResponseDto | never> {
    const found = await this.repository.findOne({ where: { id } })

    if (!found) throw new NotFoundFailure({ message: `No user ${ id }` })

    checkManages(caller, found.role)

    const row = await this.repository.disable(id) ?? found

    await this.sessionsService.revokeOwnedBy(id)
    await this.apiKeysService.revokeOwnedBy(id)

    return userOf(row)
  }

  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  async findByEmail (email: string): Promise<UserIssued | undefined | never> {
    const row = await this.repository.findOne({ where: { email: normalEmailOf(email) } })

    return row && issuedOf(row)
  }

  @Method.TryCatch({
    logging: {
      args: ({ role }: UserIssueArgs) => ({ role }),
    },
  })
  async issue (args: UserIssueArgs): Promise<UserIssued | never> {
    const row = await this.insertUser(args)

    return issuedOf(row)
  }

  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  async list (): Promise<UserResponseDto[] | never> {
    const rows = await this.repository.findMany({ order_by: { created_at: 'desc' } })

    return rows.map(userOf)
  }

  @Method.Broadcast({ channel: USER_CREATED })
  private async dispatchCreated ({ created_by, id, role }: UserRow): Promise<UserCreatedMessage> {
    return {
      created_by: created_by ?? undefined,
      id,
      role,
    }
  }

  private async insertUser ({ created_by, email, name, password, role }: UserInsertArgs): Promise<UserRow | never> {
    const row = await this.repository.insert({
      values: {
        created_by,
        email: normalEmailOf(email),
        name,
        password_hash: await hashPassword(password),
        role,
      },
    })

    void this
      .dispatchCreated(row)
      .catch(Resolve.asVoid)

    return row
  }

  /**
   * @description The user behind a caller: a session's own, or the owner of a key.
   */
  private async userOf ({ id, kind }: AuthCaller): Promise<string | undefined | never> {
    return kind === AuthCallerKind.Session ? id : this.apiKeysService.ownerOf(id)
  }

}
