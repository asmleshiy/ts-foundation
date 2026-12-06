import { createHash } from 'node:crypto'

import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import { Logger } from '@nestjs/common'
import { AuthRole, PermissionFailure } from '@packages/auth'
import {
  IssueCode,
  NotFoundFailure,
  ValidationFailure,
} from '@ts-foundation/core/exceptions'
import { Client } from 'pg'
import type { Mock } from 'vitest'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { ApiKeysService } from '../src/api-keys'
import { KeyCreateCommand } from '../src/api-keys/commands/key-create.command'
import { CommandsModule } from '../src/commands/commands.module'
import type { UserIssued, UsersService } from '../src/users'
import { UserCreateCommand } from '../src/users/commands/user-create.command'
import { verifyPassword } from '../src/users/utils/password'

const stdinText = vi.hoisted(() => vi.fn())
const pinoError = vi.hoisted(() => vi.fn())

vi.mock('node:stream/consumers', async original => ({
  ...await original<typeof import('node:stream/consumers')>(),
  text: stdinText,
}))

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: pinoError,
    flush: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  }),
}))

const authDatabaseUrl = (): string => {
  const url = new URL((JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url)

  url.pathname = '/auth'

  return url.toString()
}

/**
 * Runs the CLI as `node main.cli.js <args>` would, and returns what it printed.
 */
const cli = async (args: string[]): Promise<string> => {
  const argv = process.argv
  const write = vi
    .spyOn(process.stdout, 'write')
    .mockImplementation(() => true)

  process.argv = [argv[0] as string, 'main.cli.js', ...args]

  try {
    await Project.cli({ module: CommandsModule })

    return write.mock.calls.map(([chunk]) => String(chunk)).join('')
  }
  finally {
    process.argv = argv
    write.mockRestore()
  }
}

const userOf = (role: AuthRole, disabled = false): UserIssued => ({
  disabled,
  email: faker.internet.email().toLowerCase(),
  id: faker.string.uuid(),
  name: faker.person.fullName(),
  role,
})

describe('the CLI of auth', () => {

  let database: Client
  let exitCode: typeof process.exitCode

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('PROJECT_NAME', `auth-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: authDatabaseUrl() }))
    database = new Client({ connectionString: authDatabaseUrl() })
    await database.connect()
  })

  beforeEach(() => {
    exitCode = process.exitCode
  })

  afterEach(() => {
    // the spec runs in vitest's own process, which would exit with the code a failed command sets
    process.exitCode = exitCode
    pinoError.mockReset()
  })

  afterAll(async () => {
    await database.end()
    vi.unstubAllEnvs()
  })

  describe('when user:create and then key:create are run', () => {

    it('should store a user without a creator, and a key it owns, printing the key\'s secret once', async () => {
      // Given:
      const email = faker.internet.email()
      const password = faker.internet.password({ length: 16 })
      const name = faker.lorem.word()

      stdinText.mockResolvedValue(`${ password }\n`)

      const user = JSON.parse(await cli([
        'user:create',
        '--email',
        email,
        '--name',
        faker.person.fullName(),
        '--role',
        AuthRole.Owner,
        '--password-stdin',
      ])) as UserIssued

      // When:
      const issued = JSON.parse(await cli([
        'key:create',
        '--role',
        AuthRole.Admin,
        '--name',
        ` ${ name } `,
        '--owner',
        email.toUpperCase(),
      ]))

      // Then:
      const { rows: [userRow] } = await database.query(
        'select created_by, password_hash from users where id = $1',
        [user.id],
      )
      const { rows: [keyRow] } = await database.query(
        'select key_hash, name, role, user_id from api_keys where id = $1',
        [issued.id],
      )

      expect(userRow.created_by).toBeNull()
      await expect(verifyPassword(password, userRow.password_hash)).resolves.toBe(true)
      expect(issued).toEqual({
        id: expect.any(String),
        key: expect.stringMatching(/^ak_/),
        name,
        role: AuthRole.Admin,
        user_id: user.id,
      })
      expect(keyRow).toEqual({
        key_hash: createHash('sha256')
          .update(issued.key)
          .digest('hex'),
        name,
        role: AuthRole.Admin,
        user_id: user.id,
      })
    })

  })

  describe('when a command fails', () => {

    it('should report the failure at error and set the exit code to 1', async () => {
      // Given:
      const owner = faker.internet.email()

      // When:
      await cli([
        'key:create',
        '--role',
        AuthRole.Viewer,
        '--name',
        faker.lorem.word(),
        '--owner',
        owner,
      ])

      // Then:
      expect(process.exitCode).toBe(1)
      expect(pinoError).toHaveBeenCalledWith(expect.objectContaining({
        args: expect.objectContaining({ command: 'key:create' }),
        code: IssueCode.NotFound,
        message: `No enabled user ${ owner.toLowerCase() }`,
        sender: 'Project.cli',
      }))
    })

  })

})

describe(KeyCreateCommand, () => {

  let sut: KeyCreateCommand

  let issue: Mock<ApiKeysService['issue']>
  let findByEmail: Mock<UsersService['findByEmail']>

  const optionsOf = (owner: UserIssued, role: AuthRole) => ({
    name: faker.lorem.word(),
    owner: owner.email,
    role,
  })

  beforeEach(() => {
    issue = vi.fn()
    findByEmail = vi.fn()
    sut = new KeyCreateCommand(
      {
        issue,
        ownerOf: vi.fn(),
        revokeOwnedBy: vi.fn(),
      },
      {
        findByEmail,
        issue: vi.fn(),
      },
    )
    vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('when the owner is enabled and holds the key\'s role or above', () => {

    it('should issue the key for the owner, the options parsed', async () => {
      // Given:
      const owner = userOf(AuthRole.Admin)
      const name = faker.lorem.word()

      findByEmail.mockResolvedValue(owner)

      // When:
      await sut.run([], {
        name: ` ${ name } `,
        owner: ` ${ owner.email.toUpperCase() } `,
        role: AuthRole.Admin,
      })

      // Then:
      expect(findByEmail).toHaveBeenCalledExactlyOnceWith(owner.email)
      expect(issue).toHaveBeenCalledExactlyOnceWith({
        name,
        role: AuthRole.Admin,
        user_id: owner.id,
      })
    })

  })

  describe('error paths', () => {

    describe('when an option breaks its rule', () => {

      it.each<[string, object]>([
        ['an owner of another form', { owner: faker.lorem.word() }],
        ['a blank name', { name: '   ' }],
        ['a role of none', { role: faker.lorem.word() }],
      ])('should reject %s with ValidationFailure, before any lookup', async (_name, broken) => {
        // When:
        const result = Reflect.apply(sut.run, sut, [[], {
          ...optionsOf(userOf(AuthRole.Owner), AuthRole.Viewer),
          ...broken,
        }])

        // Then:
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
        expect(findByEmail).not.toHaveBeenCalled()
      })

    })

    describe('when the owner is unknown or disabled', () => {

      it.each<[string, UserIssued | undefined]>([
        ['unknown', undefined],
        ['disabled', userOf(AuthRole.Owner, true)],
      ])('should reject an owner %s with NotFoundFailure', async (_name, found) => {
        // Given:
        findByEmail.mockResolvedValue(found)

        // When:
        const result = sut.run([], optionsOf(userOf(AuthRole.Owner), AuthRole.Viewer))

        // Then:
        await expect(result).rejects.toBeInstanceOf(NotFoundFailure)
        expect(issue).not.toHaveBeenCalled()
      })

    })

    describe('when the key\'s role is above its owner\'s', () => {

      it('should reject it with PermissionFailure', async () => {
        // Given:
        const owner = userOf(AuthRole.Editor)

        findByEmail.mockResolvedValue(owner)

        // When:
        const result = sut.run([], optionsOf(owner, AuthRole.Admin))

        // Then:
        await expect(result).rejects.toBeInstanceOf(PermissionFailure)
        expect(issue).not.toHaveBeenCalled()
      })

    })

  })

})

describe(UserCreateCommand, () => {

  let sut: UserCreateCommand

  let issue: Mock<UsersService['issue']>
  let password: string

  const optionsOf = () => ({
    email: faker.internet.email().toLowerCase(),
    name: faker.person.fullName(),
    role: AuthRole.Owner,
  })

  beforeEach(() => {
    issue = vi.fn()
    password = faker.internet.password({ length: 16 })
    sut = new UserCreateCommand({
      findByEmail: vi.fn(),
      issue,
    })
    vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    stdinText.mockReset()
  })

  describe('happy path', () => {

    describe('when the password is given as an option', () => {

      it('should issue the user with it, the email lowercased and trimmed', async () => {
        // Given:
        const options = optionsOf()

        // When:
        await sut.run([], {
          ...options,
          email: ` ${ options.email.toUpperCase() } `,
          password,
        })

        // Then:
        expect(issue).toHaveBeenCalledExactlyOnceWith({
          ...options,
          password,
        })
      })

    })

    describe('when --password-stdin is given', () => {

      it('should issue the user with the first line of the standard input', async () => {
        // Given:
        stdinText.mockResolvedValue(`${ password }\r\n${ faker.lorem.word() }\n`)

        // When:
        await Reflect.apply(sut.run, sut, [[], {
          ...optionsOf(),
          passwordStdin: true,
        }])

        // Then:
        expect(issue).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ password }))
      })

    })

  })

  describe('error paths', () => {

    describe('when the password breaks its rule or is missing', () => {

      it.each<[string, () => object]>([
        ['a password under 12 characters', () => ({ password: faker.string.alphanumeric(11) })],
        ['no password at all', () => ({})],
        ['a short line on the standard input', () => {
          stdinText.mockResolvedValue(`${ faker.string.alphanumeric(11) }\n`)

          return { passwordStdin: true }
        }],
      ])('should reject %s with ValidationFailure', async (_name, passwordOptionsOf) => {
        // When:
        const result = Reflect.apply(sut.run, sut, [[], {
          ...optionsOf(),
          ...passwordOptionsOf(),
        }])

        // Then:
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
        expect(issue).not.toHaveBeenCalled()
      })

    })

    describe('when an option breaks its rule', () => {

      it('should reject an email of another form with ValidationFailure', async () => {
        // When:
        const result = sut.run([], {
          ...optionsOf(),
          email: faker.lorem.word(),
          password,
        })

        // Then:
        await expect(result).rejects.toBeInstanceOf(ValidationFailure)
        expect(issue).not.toHaveBeenCalled()
      })

    })

  })

})
