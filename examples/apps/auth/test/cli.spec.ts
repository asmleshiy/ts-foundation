import { createHash } from 'node:crypto'

import { Project } from '@examples/project'
import { faker } from '@faker-js/faker'
import { Logger } from '@nestjs/common'
import { AuthRole } from '@packages/auth'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { Client } from 'pg'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { ApiKeyIssued, ApiKeysService } from '../src/api-keys'
import { CommandsModule } from '../src/commands/commands.module'
import { KeyCreateCommand } from '../src/commands/key-create.command'

vi.mock('pino', async original => ({
  ...await original<typeof import('pino')>(),
  pino: () => ({
    debug: vi.fn(),
    error: vi.fn(),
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

describe('the CLI of auth', () => {

  let database: Client

  beforeAll(async () => {
    Logger.overrideLogger(false)
    vi.stubEnv('PROJECT_NAME', `auth-${ faker.string.alphanumeric(8).toLowerCase() }`)
    vi.stubEnv('PROJECT_ENV', 'dev')
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: authDatabaseUrl() }))
    database = new Client({ connectionString: authDatabaseUrl() })
    await database.connect()
  })

  afterAll(async () => {
    await database.end()
    vi.unstubAllEnvs()
  })

  describe('when key:create is run', () => {

    it('should store a key without a creator and print its secret once', async () => {
      // Given:
      const name = faker.lorem.word()

      // When:
      const issued = JSON.parse(await cli(['key:create', '--role', AuthRole.Owner, '--name', ` ${ name } `])) as ApiKeyIssued

      // Then:
      const { rows: [row] } = await database.query(
        'select created_by, key_hash, name, role from api_keys where id = $1',
        [issued.id],
      )

      expect(issued).toEqual({
        id: expect.any(String),
        key: expect.stringMatching(/^ak_/),
        name,
        role: AuthRole.Owner,
      })
      expect(row).toEqual({
        created_by: null,
        key_hash: createHash('sha256')
          .update(issued.key)
          .digest('hex'),
        name,
        role: AuthRole.Owner,
      })
    })

  })

})

describe(KeyCreateCommand, () => {

  let sut: KeyCreateCommand

  beforeAll(() => {
    sut = new KeyCreateCommand({ issue: vi.fn() } satisfies ApiKeysService)
  })

  describe('when a name is given', () => {

    it('should trim it', () => {
      expect(sut.parseName(' ops ')).toBe('ops')
    })

  })

  describe('when the name is blank', () => {

    it('should throw TypeFailure', () => {
      expect(() => sut.parseName('   ')).toThrow(TypeFailure)
    })

  })

})
