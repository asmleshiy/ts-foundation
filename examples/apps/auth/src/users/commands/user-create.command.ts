import { text } from 'node:stream/consumers'

import { Inject } from '@nestjs/common'
import { AuthRole } from '@packages/auth'
import { Method } from '@ts-foundation/core/decorators'
import { Field, Schema } from '@ts-foundation/schema'
import { Command, CommandRunner, Option } from 'nest-commander'

import { USER_PASSWORD_RULE, USERS_SERVICE } from '../const/users.const'
import { UserCreateOptionsDto } from '../dto/user-create-options.dto'
import type { UsersService } from '../interfaces/users.interfaces'

const PASSWORD = Schema.standard({
  of: Field.String({
    ...USER_PASSWORD_RULE,
    secret: true,
  }),
})

/**
 * @description `user:create --email ops@example.com --name Ops --role owner --password-stdin`: creates a user without
 * a caller, the first owner's on a new database, and prints it. `Method.Args` parses the options into
 * `UserCreateOptionsDto`, every bad one in one `ValidationFailure`; the password comes from `--password`, or from the
 * first line of the standard input with `--password-stdin`, checked by the same rule.
 */
@Command({
  description: 'Creates a user and prints it',
  name: 'user:create',
})
export class UserCreateCommand extends CommandRunner {

  constructor (
    @Inject(USERS_SERVICE)
    private readonly service: UsersService,
  ) {
    super()
  }

  @Method.Args({
    names: ['params', 'options'],
    of: [undefined, Schema.standard({ of: UserCreateOptionsDto })],
  })
  async run (_params: string[], options: UserCreateOptionsDto): Promise<void | never> {
    const { email, name, role } = options
    const password = await this.passwordOf(options)
    const issued = await this.service.issue({ email, name, password, role })

    process.stdout.write(`${ JSON.stringify(issued, null, 2) }\n`)
  }

  @Option({
    description: 'The user\'s email',
    flags: '-e, --email <email>',
    required: true,
  })
  parseEmail (value: string): string {
    return value
  }

  @Option({
    description: 'The user\'s name',
    flags: '-n, --name <name>',
    required: true,
  })
  parseName (value: string): string {
    return value
  }

  @Option({
    description: 'The user\'s password; prefer --password-stdin',
    flags: '-p, --password <password>',
  })
  parsePassword (value: string): string {
    return value
  }

  @Option({
    description: 'Reads the password from the first line of the standard input',
    flags: '--password-stdin',
  })
  parsePasswordStdin (): boolean {
    return true
  }

  @Option({
    choices: Object.values(AuthRole),
    description: 'What the user may do',
    flags: '-r, --role <role>',
    required: true,
  })
  parseRole (value: string): string {
    return value
  }

  /**
   * @description The password of `--password`, or the first line of the standard input with `--password-stdin`,
   * parsed by the password rule: `ValidationFailure` for none or one of another length.
   */
  private async passwordOf ({ password, password_stdin }: UserCreateOptionsDto): Promise<string | never> {
    const [line] = password_stdin ? (await text(process.stdin)).split(/\r?\n/) : [password]

    return Schema.parse({
      of: PASSWORD,
      value: line,
    })
  }

}
