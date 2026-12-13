import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import {
  INestApplication,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type { BootstrapManager } from '@packages/bootstrap'
import { BOOTSTRAP_MANAGER, BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { Config } from '@ts-foundation/config'
import { TypeFailure } from '@ts-foundation/core/exceptions'
import { sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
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

import type { DatabaseService } from '..'
import { DATABASE_SERVICE, DatabaseModule } from '..'

@Injectable()
class DatabaseHolder {

  constructor (
    @Inject(DATABASE_SERVICE)
    readonly databaseService: DatabaseService,
  ) {}

}

type Booted = {
  app: INestApplication
  created: () => Promise<void>
}

const boot = async (): Promise<Booted> => {
  const moduleRef = await Test
    .createTestingModule({
      imports: [
        ConfModule.forRoot(),
        BootstrapModule.forRoot(),
        DatabaseModule.forRoot(),
      ],
      providers: [DatabaseHolder],
    })
    .compile()
  const app = moduleRef.createNestApplication(new FastifyAdapter())

  await app.init()

  return {
    app,
    created: () => app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .created({
        app,
        settings: {
          env: AppEnv.Dev,
          port: 0,
          project: `project-${ faker.string.alphanumeric(8).toLowerCase() }`,
        },
      }),
  }
}

const serverUrl = (): string => (JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url

const databaseUrlOf = (database: string): string => {
  const url = new URL(serverUrl())

  url.pathname = `/${ database }`

  return url.toString()
}

const dbOf = (sut: Booted): NodePgDatabase => sut.app.get(DatabaseHolder).databaseService.db

describe(DatabaseModule, () => {

  let admin: Client

  let database: string

  beforeAll(async () => {
    Logger.overrideLogger(false)
    database = `database_${ faker.string.alpha(8).toLowerCase() }`
    admin = new Client({ connectionString: serverUrl() })
    await admin.connect()
    await admin.query(`create database "${ database }"`)
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: databaseUrlOf(database) }))
    Config.reset()
  })

  afterAll(async () => {
    await admin.query(`drop database if exists "${ database }" with (force)`)
    await admin.end()
    vi.unstubAllEnvs()
    Config.reset()
  })

  describe('when the app is created', () => {

    let sut: Booted

    beforeAll(async () => {
      sut = await boot()
      await sut.created()
    })

    afterAll(async () => {
      await sut.app.close()
    })

    it('should run queries on the database of the module config', async () => {
      // When:
      const { rows } = await dbOf(sut).execute<{ name: string }>(sql`select current_database() as name`)

      // Then:
      expect(rows).toEqual([{ name: database }])
    })

    it('should give the same database on every read', () => {
      // Given:
      const { databaseService } = sut.app.get(DatabaseHolder)

      // Then:
      expect(databaseService.db).toBe(databaseService.db)
    })

    it('should log a connection the server drops and open another for the next query', async () => {
      // Given:
      const warn = vi.spyOn(Logger.prototype, 'warn')

      await dbOf(sut).execute(sql`select 1`)

      // When:
      await admin.query(
        'select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()',
        [database],
      )

      // Then:
      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalledWith(
          expect.stringMatching(/^An idle database connection failed: /),
          expect.any(Error),
        )
        expect(warn.mock.contexts).toContainEqual(expect.objectContaining({ context: 'DatabaseProvider' }))
      })
      await expect(dbOf(sut).execute(sql`select 1`)).resolves.toBeDefined()

      warn.mockRestore()
    })

  })

  describe('when the app shuts down', () => {

    it('should end the pool', async () => {
      // Given:
      const sut = await boot()

      await sut.created()

      const db = dbOf(sut)

      // When:
      await sut.app.close()

      // Then:
      await expect(db.execute(sql`select 1`)).rejects.toThrow()
    })

  })

  describe('when the app is not created yet', () => {

    it('should throw TypeFailure for the database', async () => {
      // Given:
      const sut = await boot()

      // When:
      const read = (): NodePgDatabase => dbOf(sut)

      // Then:
      expect(read).toThrow(new TypeFailure({ message: 'The database is reachable once the app is created' }))
      await sut.app.close()
    })

  })

  describe('when the server is unreachable', () => {

    let sut: Booted

    beforeEach(async () => {
      vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: 'postgres://user:password@127.0.0.1:1/none' }))
      Config.reset()
      sut = await boot()
    })

    afterEach(async () => {
      await sut.app.close()
      vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: databaseUrlOf(database) }))
      Config.reset()
    })

    it('should stop the startup', async () => {
      // When:
      const created = sut.created()

      // Then:
      await expect(created).rejects.toThrow()
    })

  })

})
