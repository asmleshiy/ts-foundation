import { Inject } from '@nestjs/common'
import { AuthRole, isRoleAbove, PermissionFailure } from '@packages/auth'
import { Method } from '@ts-foundation/core/decorators'
import { NotFoundFailure } from '@ts-foundation/core/exceptions'
import { Schema } from '@ts-foundation/schema'
import { Command, CommandRunner, Option } from 'nest-commander'

import { USERS_SERVICE } from '../../users/const/users.const'
import type { UsersService } from '../../users/interfaces/users.interfaces'
import { API_KEYS_SERVICE } from '../const/api-keys.const'
import { KeyCreateOptionsDto } from '../dto/key-create-options.dto'
import type { ApiKeysService } from '../interfaces/api-keys.interfaces'

/**
 * @description `key:create --name ops --role owner --owner ops@example.com`: creates a key owned by a user, without a
 * caller, and prints it with its secret, shown this once. `Method.Args` parses the options into `KeyCreateOptionsDto`,
 * every bad one in one `ValidationFailure`; the owner must exist and be enabled, and the key's role is at most the
 * owner's.
 */
@Command({
  description: 'Creates an API key and prints it with its secret, shown this once',
  name: 'key:create',
})
export class KeyCreateCommand extends CommandRunner {

  constructor (
    @Inject(API_KEYS_SERVICE)
    private readonly service: ApiKeysService,
    @Inject(USERS_SERVICE)
    private readonly usersService: UsersService,
  ) {
    super()
  }

  @Method.Args({
    names: ['params', 'options'],
    of: [undefined, Schema.standard({ of: KeyCreateOptionsDto })],
  })
  async run (_params: string[], { name, owner, role }: KeyCreateOptionsDto): Promise<void | never> {
    const user = await this.usersService.findByEmail(owner)

    if (!user || user.disabled) throw new NotFoundFailure({ message: `No enabled user ${ owner }` })

    if (isRoleAbove(role, user.role)) {
      throw new PermissionFailure({ message: `A key of ${ user.email } has the role ${ user.role } at most` })
    }

    const issued = await this.service.issue({
      name,
      role,
      user_id: user.id,
    })

    process.stdout.write(`${ JSON.stringify(issued, null, 2) }\n`)
  }

  @Option({
    description: 'What the key is for',
    flags: '-n, --name <name>',
    required: true,
  })
  parseName (value: string): string {
    return value
  }

  @Option({
    description: 'The email of the user owning the key',
    flags: '-o, --owner <email>',
    required: true,
  })
  parseOwner (value: string): string {
    return value
  }

  @Option({
    choices: Object.values(AuthRole),
    description: 'What the key may do, at most the owner\'s role',
    flags: '-r, --role <role>',
    required: true,
  })
  parseRole (value: string): string {
    return value
  }

}
