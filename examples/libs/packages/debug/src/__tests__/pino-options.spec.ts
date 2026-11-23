import { AppEnv } from '@examples/core'
import { BootstrapProject } from '@packages/bootstrap'
import { describe, expect, it } from 'vitest'

import { DebugLevel } from '..'
import { pinoOptionsOf } from '../utils/pino-options'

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

    it.each(['password', 'args.password', 'token', 'args.authorization'])('should redact %s', path => {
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

})
