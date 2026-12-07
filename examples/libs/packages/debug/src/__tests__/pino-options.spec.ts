import { Writable } from 'node:stream'

import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import { BootstrapProject } from '@packages/bootstrap'
import { pino } from 'pino'
import { describe, expect, it } from 'vitest'

import { DebugLevel } from '..'
import { REDACTED_CENSOR } from '../const/debug.const'
import { pinoOptionsOf } from '../utils/pino-options'

/**
 * @description The records a logger built from the options writes, each parsed from its JSON line.
 */
const writtenBy = (record: object): Record<string, unknown> => {
  const lines: string[] = []
  const stream = new Writable({
    write: (chunk: Buffer, _encoding, done) => {
      lines.push(chunk.toString())
      done()
    },
  })
  const logger = pino({
    ...pinoOptionsOf({ project: projectOf(AppEnv.Dev) }),
    transport: undefined,
  }, stream)

  logger.error(record)

  return JSON.parse(lines.join('')) as Record<string, unknown>
}

const projectOf = (env: AppEnv): BootstrapProject => ({
  env,
  is_production: env === AppEnv.Prod,
  namespace: `some-project-${ env }`,
  port: 3000,
  project: 'some-project',
  version: '1.0.0',
})

describe(pinoOptionsOf.name, () => {

  describe('when given the project', () => {

    it('should stamp each record with the project, its environment and version', () => {
      // When:
      const { base } = pinoOptionsOf({ project: projectOf(AppEnv.Dev) })

      // Then:
      expect(base).toEqual({
        env: AppEnv.Dev,
        project: 'some-project',
        version: '1.0.0',
      })
    })

    it('should name the message field message', () => {
      // Then:
      expect(pinoOptionsOf({ project: projectOf(AppEnv.Dev) }).messageKey).toBe('message')
    })

    it.each(Object.values(DebugLevel))('should write from %s up', level => {
      // Then:
      expect(pinoOptionsOf({ level, project: projectOf(AppEnv.Dev) }).level).toBe(level)
    })

    it('should write from info up without a level', () => {
      // Then:
      expect(pinoOptionsOf({ project: projectOf(AppEnv.Dev) }).level).toBe(DebugLevel.Info)
    })

    it.each([
      'password',
      'args.password',
      'args.*.password',
      'token',
      'args.authorization',
      '["x-api-key"]',
      'args["x-api-key"]',
      'args.*["x-api-key"]',
    ])('should redact %s', path => {
      // Then:
      expect(pinoOptionsOf({ project: projectOf(AppEnv.Dev) }).redact).toEqual(expect.objectContaining({
        paths: expect.arrayContaining([path]),
      }))
    })

  })

  describe('when choosing the output', () => {

    it('should write pretty lines in the local environment', () => {
      // Then:
      expect(pinoOptionsOf({ project: projectOf(AppEnv.Local) }).transport).toEqual(expect.objectContaining({
        target: 'pino-pretty',
      }))
    })

    it.each([AppEnv.Dev, AppEnv.Prod])('should write JSON on stdout in %s', env => {
      // Then:
      expect(pinoOptionsOf({ project: projectOf(env) }).transport).toBeUndefined()
    })

  })

  describe('when a logger writes a record holding secrets', () => {

    it('should censor them at the top, in args and one level below args', () => {
      // Given:
      const secret = faker.string.alphanumeric(32)

      // When:
      const sut = writtenBy({
        args: {
          failure_args: {
            token: secret,
            'x-api-key': secret,
          },
          'x-api-key': secret,
        },
        message: faker.lorem.sentence(),
        password: secret,
      })

      // Then:
      expect(JSON.stringify(sut)).not.toContain(secret)
      expect(sut).toMatchObject({
        args: {
          failure_args: {
            token: REDACTED_CENSOR,
            'x-api-key': REDACTED_CENSOR,
          },
          'x-api-key': REDACTED_CENSOR,
        },
        password: REDACTED_CENSOR,
      })
    })

  })

})
