import { faker } from '@faker-js/faker'
import {
  ConflictFailure,
  ConnectionFailure,
  DatabaseFailure,
} from '@ts-foundation/core/exceptions'
import { DrizzleQueryError, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { drizzle } from 'drizzle-orm/node-postgres'
import { DatabaseError, Pool } from 'pg'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

import { toDatabaseFailure } from '..'

const databaseErrorOf = (code: string): DatabaseError => {
  const error = new DatabaseError(faker.lorem.sentence(), 0, 'error')

  error.code = code

  return error
}

const urlOf = (): string => (JSON.parse(process.env.DATABASE_CONFIG_JSON ?? '{}') as { url: string }).url

describe(toDatabaseFailure.name, () => {

  describe('when the driver error has a SQLSTATE', () => {

    it.each([
      ['23505', ConflictFailure, { sqlstate: '23505' }],
      ['40001', DatabaseFailure, { kind: 'transaction', sqlstate: '40001' }],
      ['40P01', DatabaseFailure, { kind: 'transaction', sqlstate: '40P01' }],
      ['42P01', DatabaseFailure, { kind: 'schema', sqlstate: '42P01' }],
      ['42703', DatabaseFailure, { kind: 'schema', sqlstate: '42703' }],
      ['08006', ConnectionFailure, { sqlstate: '08006' }],
      ['23503', DatabaseFailure, { kind: 'query', sqlstate: '23503' }],
      ['22P02', DatabaseFailure, { kind: 'query', sqlstate: '22P02' }],
    ])('should map %s to %o with the args %o', (code, Failure, args) => {
      // Given:
      const error = databaseErrorOf(code)

      // When:
      const failure = toDatabaseFailure(error)

      // Then:
      expect(failure).toBeInstanceOf(Failure)
      expect(failure.args).toEqual(args)
      expect(failure.message).toBe(error.message)
      expect(failure.cause).toBe(error)
    })

  })

  describe('when Drizzle wraps the driver error', () => {

    it('should map the driver error, keeping what Drizzle threw as the cause', () => {
      // Given:
      const error = databaseErrorOf('23505')
      const thrown = new DrizzleQueryError(faker.lorem.sentence(), [], error)

      // When:
      const failure = toDatabaseFailure(thrown)

      // Then:
      expect(failure).toBeInstanceOf(ConflictFailure)
      expect(failure.message).toBe(error.message)
      expect(failure.cause).toBe(thrown)
    })

  })

  describe('when the error has no SQLSTATE', () => {

    it('should give a ConnectionFailure', () => {
      // Given:
      const error = new Error('Connection terminated unexpectedly')

      // When:
      const failure = toDatabaseFailure(error)

      // Then:
      expect(failure).toBeInstanceOf(ConnectionFailure)
      expect(failure.message).toBe(error.message)
      expect(failure.cause).toBe(error)
    })

  })

  describe('when a query on PostgreSQL fails', () => {

    let db: NodePgDatabase
    let pool: Pool

    let table: string

    beforeAll(async () => {
      table = `failure_${ faker.string.alpha(8).toLowerCase() }`
      pool = new Pool({ connectionString: urlOf() })
      db = drizzle({ client: pool })
      await db.execute(sql.raw(`create table "${ table }" (id integer primary key)`))
    })

    afterAll(async () => {
      await db.execute(sql.raw(`drop table if exists "${ table }"`))
      await pool.end()
    })

    it('should map a duplicate key to ConflictFailure', async () => {
      // Given:
      const insert = sql.raw(`insert into "${ table }" (id) values (1)`)

      await db.execute(insert)

      // When:
      const failure = await db
        .execute(insert)
        .catch(toDatabaseFailure)

      // Then:
      expect(failure).toBeInstanceOf(ConflictFailure)
    })

    it('should map a missing table to a DatabaseFailure of kind schema', async () => {
      // When:
      const failure = await db
        .execute(sql.raw(`select * from "${ table }_missing"`))
        .catch(toDatabaseFailure)

      // Then:
      expect(failure).toBeInstanceOf(DatabaseFailure)
      expect(failure).toMatchObject({ args: { kind: 'schema' } })
    })

  })

})
