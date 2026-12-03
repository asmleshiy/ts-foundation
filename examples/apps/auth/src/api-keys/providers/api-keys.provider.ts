import { SERVER_ISSUES_LOGGING } from '@examples/project'
import { Injectable } from '@nestjs/common'
import type { AuthCaller } from '@packages/auth'
import { AuthRole, isRoleAbove, PermissionFailure } from '@packages/auth'
import type { ApiKeyVerifyArgs, ApiKeyVerifyService } from '@packages/auth/api-key'
import { apiKeyHashOf } from '@packages/auth/api-key'
import { Method } from '@ts-foundation/core/decorators'
import { NotFoundFailure } from '@ts-foundation/core/exceptions'
import { Resolve } from '@ts-foundation/core/operators'

import { API_KEYS_CALLER_SHARED, API_KEYS_USED_SHARED } from '../const/api-keys.const'
import { ApiKeyResponseDto } from '../dto/api-key-response.dto'
import { CreatedApiKeyResponseDto } from '../dto/created-api-key-response.dto'
import { ApiKeysRepository } from '../entities/api-key/api-key.repository'
import type { ApiKeyRow, ApiKeyTouchArgs } from '../entities/api-key/api-key.types'
import type { ApiKeysService } from '../interfaces/api-keys.interfaces'
import type {
  ApiKeyCreateArgs,
  ApiKeyInsertArgs,
  ApiKeyInserted,
  ApiKeyIssueArgs,
  ApiKeyIssued,
  ApiKeyLookup,
  ApiKeyRevokeArgs,
} from '../types/api-keys.types'
import { newApiKeySecret } from '../utils/api-key-secret'

const apiKeyOf = (row: ApiKeyRow): ApiKeyResponseDto => Object.assign(new ApiKeyResponseDto(), {
  created_at: row.created_at,
  created_by: row.created_by ?? undefined,
  id: row.id,
  key_prefix: row.key_prefix,
  last_used_at: row.last_used_at ?? undefined,
  name: row.name,
  revoked_at: row.revoked_at ?? undefined,
  role: row.role,
})

/**
 * @description A caller creates or revokes only a key of a role below its own; an owner any key.
 */
const checkManages = (caller: AuthCaller, role: AuthRole): void | never => {
  if (caller.role === AuthRole.Owner || isRoleAbove(caller.role, role)) return

  throw new PermissionFailure({ message: `A ${ caller.role } key manages only keys of a lower role` })
}

/**
 * @description Creates, lists and revokes API keys, and verifies a secret for the guard: a verification is cached in
 * the shared cache, dropped on revocation, and each use of a key is written to `last_used_at` in batches.
 */
@Injectable()
export class ApiKeysProvider implements ApiKeysService, ApiKeyVerifyService {

  constructor (
    private readonly repository: ApiKeysRepository,
  ) {}

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ caller, name, role }: ApiKeyCreateArgs) => ({
        caller_id: caller.id,
        name,
        role,
      }),
    },
  })
  async create ({ caller, name, role }: ApiKeyCreateArgs): Promise<CreatedApiKeyResponseDto | never> {
    checkManages(caller, role)

    const { key, row } = await this.insertKey({
      created_by: caller.id,
      name,
      role,
    })

    return Object.assign(new CreatedApiKeyResponseDto(), apiKeyOf(row), { key })
  }

  @Method.TryCatch({
    logging: {
      args: ({ name, role }: ApiKeyIssueArgs) => ({ name, role }),
    },
  })
  async issue ({ name, role }: ApiKeyIssueArgs): Promise<ApiKeyIssued | never> {
    const { key, row } = await this.insertKey({ name, role })

    return {
      id: row.id,
      key,
      name: row.name,
      role: row.role,
    }
  }

  @Method.TryCatch({ logging: SERVER_ISSUES_LOGGING })
  async list (): Promise<ApiKeyResponseDto[] | never> {
    const rows = await this.repository.findMany({ order_by: { created_at: 'desc' } })

    return rows.map(apiKeyOf)
  }

  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: (caller: AuthCaller) => ({ caller_id: caller.id }),
    },
  })
  async me (caller: AuthCaller): Promise<ApiKeyResponseDto | never> {
    const row = await this.repository.findOne({ where: { id: caller.id } })

    if (!row) throw new NotFoundFailure({ message: 'The calling key is gone' })

    return apiKeyOf(row)
  }

  /**
   * @description Revokes a key and drops its cached verification in every process, so it is refused at once.
   */
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ caller, id }: ApiKeyRevokeArgs) => ({
        caller_id: caller.id,
        id,
      }),
    },
  })
  async revoke ({ caller, id }: ApiKeyRevokeArgs): Promise<ApiKeyResponseDto | never> {
    const found = await this.repository.findOne({ where: { id } })

    if (!found) throw new NotFoundFailure({ message: `No API key ${ id }` })

    checkManages(caller, found.role)

    const row = await this.repository.revoke(id) ?? found

    await Method.forget({
      id: row.key_hash,
      shared: API_KEYS_CALLER_SHARED,
    })

    return apiKeyOf(row)
  }

  /**
   * @description The caller of a secret, `undefined` for an unknown or revoked key, the client IP left unused: this is
   * the app holding the keys. A known key's use is noted for `last_used_at` without waiting for it, a lost use not
   * being worth a failed request.
   */
  @Method.TryCatch({
    logging: {
      ...SERVER_ISSUES_LOGGING,
      args: ({ ip }: ApiKeyVerifyArgs) => ({ ip }),
    },
  })
  async verify ({ key }: ApiKeyVerifyArgs): Promise<AuthCaller | undefined> {
    const { caller } = await this.findCaller(apiKeyHashOf(key))

    if (caller) {
      void this
        .touchKey(caller.id)
        .catch(Resolve.asVoid)
    }

    return caller
  }

  private async insertKey ({ created_by, name, role }: ApiKeyInsertArgs): Promise<ApiKeyInserted | never> {
    const key = newApiKeySecret()
    const row = await this.repository.insert({
      values: {
        created_by,
        key_hash: apiKeyHashOf(key),
        key_prefix: key.slice(0, 10),
        name,
        role,
      },
    })

    return { key, row }
  }

  @Method.HashTable({
    by: (key_hash: string) => key_hash,
    shared: API_KEYS_CALLER_SHARED,
    ttl_ms: 300_000,
  })
  private async findCaller (key_hash: string): Promise<ApiKeyLookup | never> {
    const row = await this.repository.findOne({ where: { key_hash } })

    if (!row || row.revoked_at) return {}

    return {
      caller: {
        id: row.id,
        name: row.name,
        role: row.role,
      },
    }
  }

  /**
   * @description Queues one use of a key per process every 5 seconds at most, however often it is verified, instead
   * of a `QueueStore` write per request.
   */
  @Method.HashTable({
    by: (id: string) => id,
    ttl_ms: 5_000,
  })
  private async touchKey (id: string): Promise<void> {
    await this.touch([{
      id,
      used_at: Date.now(),
    }])
  }

  /**
   * @description Writes a batch of uses, the latest per key, so `last_used_at` is at most about 10 seconds late; a
   * batch is sent again after a crash, which `greatest` makes harmless.
   */
  @Method.Bulk<ApiKeyTouchArgs>({
    amount: 100,
    per_ms: 5_000,
    shared: API_KEYS_USED_SHARED,
  })
  @Method.TryCatch({ logging: true })
  private async touch (uses: ApiKeyTouchArgs[]): Promise<void> {
    const latest = new Map<string, number>()

    uses.forEach(({ id, used_at }) =>
      latest.set(id, Math.max(latest.get(id) ?? 0, used_at)),
    )

    await this.repository
      .touch(
        [...latest].map(([id, used_at]) => ({ id, used_at })),
      )
  }

}
