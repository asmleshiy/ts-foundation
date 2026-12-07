import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import {
  INestApplication,
  Injectable,
  Logger,
} from '@nestjs/common'
import { FastifyAdapter } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type { BootstrapManager } from '@packages/bootstrap'
import { BOOTSTRAP_MANAGER, BootstrapModule } from '@packages/bootstrap'
import { ConfModule } from '@packages/conf'
import { DEBUG_SERVICE, DebugModule } from '@packages/debug'
import { Config } from '@ts-foundation/config'
import { sql } from 'drizzle-orm'
import {
  integer,
  pgTable,
  serial,
  text,
} from 'drizzle-orm/pg-core'
import { Client } from 'pg'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import type { DatabaseService, DatabaseWhere } from '..'
import {
  DATABASE_SERVICE,
  DatabaseModule,
  DatabaseRepository,
  Where,
} from '..'

class MappedFailure extends Error {}

const items = pgTable('items', {
  id: serial().primaryKey(),
  name: text().notNull(),
  note: text(),
  rank: integer().notNull(),
})

@Injectable()
class ItemsRepository extends DatabaseRepository<typeof items> {

  protected readonly table = items

}

const serverUrl = (): string => (JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url

const databaseUrlOf = (database: string): string => {
  const url = new URL(serverUrl())

  url.pathname = `/${ database }`

  return url.toString()
}

describe(DatabaseRepository, () => {

  let sut: ItemsRepository

  let app: INestApplication
  let admin: Client
  let database: string

  const namesOf = async (where?: DatabaseWhere<typeof items>): Promise<string[]> => {
    const rows = await sut.findMany({
      order_by: { rank: 'asc' },
      where,
    })

    return rows.map(({ name }) => name)
  }

  beforeAll(async () => {
    Logger.overrideLogger(false)
    database = `database_${ faker.string.alpha(8).toLowerCase() }`
    admin = new Client({ connectionString: serverUrl() })
    await admin.connect()
    await admin.query(`create database "${ database }"`)
    vi.stubEnv('DATABASE_CONFIG_JSON', JSON.stringify({ url: databaseUrlOf(database) }))
    Config.reset()

    const moduleRef = await Test
      .createTestingModule({
        imports: [
          ConfModule.forRoot(),
          BootstrapModule.forRoot(),
          DebugModule.forRoot(),
          DatabaseModule.forRoot({ failure: cause => new MappedFailure('mapped', { cause }) }),
        ],
        providers: [ItemsRepository],
      })
      .overrideProvider(DEBUG_SERVICE)
      .useValue({
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
      })
      .compile()

    app = moduleRef.createNestApplication(new FastifyAdapter())
    await app.init()
    await app
      .get<BootstrapManager>(BOOTSTRAP_MANAGER)
      .created({
        app,
        settings: {
          env: AppEnv.Dev,
          port: 0,
          project: `project-${ faker.string.alphanumeric(8).toLowerCase() }`,
        },
      })
    await app
      .get<DatabaseService>(DATABASE_SERVICE)
      .db
      .execute(sql`create table items (id serial primary key, name text not null, note text, rank integer not null)`)

    sut = app.get(ItemsRepository)
  })

  afterAll(async () => {
    await app.close()
    await admin.query(`drop database if exists "${ database }" with (force)`)
    await admin.end()
    vi.unstubAllEnvs()
    Config.reset()
  })

  beforeEach(async () => {
    const { db } = app.get<DatabaseService>(DATABASE_SERVICE)

    await db.execute(sql`truncate items`)
    await db
      .insert(items)
      .values([
        {
          name: 'alpha',
          rank: 1,
        },
        {
          name: 'beta',
          note: 'b',
          rank: 2,
        },
        {
          name: 'gamma',
          note: 'g',
          rank: 3,
        },
      ])
  })

  describe('happy path', () => {

    describe('when a where is given', () => {

      it.each<[string, DatabaseWhere<typeof items>, string[]]>([
        ['a value as equality', { name: 'beta' }, ['beta']],
        ['the fields of an object joined by and', {
          name: 'beta',
          rank: 2,
        }, ['beta']],
        ['the objects of an array joined by or', [{ name: 'alpha' }, { rank: 3 }], ['alpha', 'gamma']],
        ['null as is null', { note: null }, ['alpha']],
        ['Where.not(null) as is not null', { note: Where.not(null) }, ['beta', 'gamma']],
        ['Where.not with a value', { rank: Where.not(2) }, ['alpha', 'gamma']],
        ['Where.in', { rank: Where.in([1, 3]) }, ['alpha', 'gamma']],
        ['Where.not over an operator', { rank: Where.not(Where.in([1])) }, ['beta', 'gamma']],
        ['Where.gt', { rank: Where.gt(1) }, ['beta', 'gamma']],
        ['Where.gte', { rank: Where.gte(2) }, ['beta', 'gamma']],
        ['Where.lt', { rank: Where.lt(2) }, ['alpha']],
        ['Where.lte', { rank: Where.lte(2) }, ['alpha', 'beta']],
        ['Where.between, to excluded', { rank: Where.between(1, 3) }, ['alpha', 'beta']],
        ['Where.like', { name: Where.like('g%') }, ['gamma']],
        ['Drizzle\'s SQL as is', sql`${ items.rank } = 2`, ['beta']],
      ])('should take %s', async (_name, where, expected) => {
        await expect(namesOf(where)).resolves.toEqual(expected)
      })

    })

    describe('when findOne is called', () => {

      it('should return the first row matching', async () => {
        // When:
        const row = await sut.findOne({ where: { rank: Where.gte(2) } })

        // Then:
        expect(row).toMatchObject({ rank: expect.any(Number) })
      })

      it('should return undefined when no row matches', async () => {
        await expect(sut.findOne({ where: { name: 'delta' } })).resolves.toBeUndefined()
      })

    })

    describe('when order_by and limit are given', () => {

      it('should sort by each field in the order written and keep the first rows', async () => {
        // When:
        const rows = await sut.findMany({
          limit: 2,
          order_by: { rank: 'desc' },
        })

        // Then:
        expect(rows.map(({ name }) => name)).toEqual(['gamma', 'beta'])
      })

    })

    describe('when a row is inserted', () => {

      it('should return it with its generated id', async () => {
        // When:
        const row = await sut.insert({
          values: {
            name: 'delta',
            rank: 4,
          },
        })

        // Then:
        expect(row).toEqual({
          id: expect.any(Number),
          name: 'delta',
          note: null,
          rank: 4,
        })
      })

    })

    describe('when rows are updated', () => {

      it('should set a column to an SQL expression and return the rows updated', async () => {
        // When:
        const rows = await sut.update({
          values: { rank: sql`${ items.rank } + 10` },
          where: { name: 'alpha' },
        })

        // Then:
        expect(rows).toEqual([expect.objectContaining({
          name: 'alpha',
          rank: 11,
        })])
      })

    })

  })

  describe('edge cases', () => {

    describe('when where is empty or left out', () => {

      it.each<[string, DatabaseWhere<typeof items> | undefined]>([
        ['left out', undefined],
        ['an empty object', {}],
        ['an empty array', []],
      ])('should take every row for %s', async (_name, where) => {
        await expect(namesOf(where)).resolves.toEqual(['alpha', 'beta', 'gamma'])
      })

    })

    describe('when Where.in gets an empty list', () => {

      it('should match nothing', async () => {
        await expect(namesOf({ rank: Where.in([]) })).resolves.toEqual([])
      })

    })

    describe('when a transaction is given', () => {

      it('should run in it, so a rollback undoes the insert', async () => {
        // Given:
        const { db } = app.get<DatabaseService>(DATABASE_SERVICE)

        // When:
        await db
          .transaction(async tx => {
            await sut.insert({
              tx,
              values: {
                name: 'delta',
                rank: 4,
              },
            })
            tx.rollback()
          })
          .catch(() => undefined)

        // Then:
        await expect(sut.findOne({ where: { name: 'delta' } })).resolves.toBeUndefined()
      })

    })

  })

  describe('error paths', () => {

    describe('when a query fails', () => {

      it('should throw what the module\'s failure maps it to, the error as cause', async () => {
        // When:
        const result = sut.findMany({ where: sql`no_such_column = 1` })

        // Then:
        await expect(result).rejects.toBeInstanceOf(MappedFailure)
        await expect(result).rejects.toHaveProperty('cause', expect.any(Error))
      })

    })

  })

})
