import { Inject } from '@nestjs/common'
import { AuthRole } from '@packages/auth'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Command, CommandRunner, Option } from 'nest-commander'

import type { ApiKeysService } from '../api-keys'
import { API_KEYS_SERVICE } from '../api-keys'

type KeyCreateOptions = {
  name: string
  role: AuthRole
}

/**
 * @description `key:create --role owner --name ops`: creates a key, the first owner's on a new database, without a
 * caller, and prints it with its secret, shown this once.
 */
@Command({
  description: 'Creates an API key and prints it with its secret, shown this once',
  name: 'key:create',
})
export class KeyCreateCommand extends CommandRunner {

  constructor (
    @Inject(API_KEYS_SERVICE)
    private readonly service: ApiKeysService,
  ) {
    super()
  }

  async run (_params: string[], { name, role }: KeyCreateOptions): Promise<void | never> {
    const issued = await this.service.issue({ name, role })

    process.stdout.write(`${ JSON.stringify(issued, null, 2) }\n`)
  }

  @Option({
    description: 'What the key is for',
    flags: '-n, --name <name>',
    required: true,
  })
  parseName (value: string): string | never {
    const name = value.trim()

    if (!name) throw new TypeFailure({ message: 'The name of a key must not be empty' })

    return name
  }

  @Option({
    choices: Object.values(AuthRole),
    description: 'What the key may do',
    flags: '-r, --role <role>',
    required: true,
  })
  parseRole (value: string): AuthRole {
    return value as AuthRole
  }

}
