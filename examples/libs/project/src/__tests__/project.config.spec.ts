import { AppEnv } from '@examples/core'
import { faker } from '@faker-js/faker'
import { Config } from '@ts-foundation/config'
import { ValidationFailure } from '@ts-foundation/core/exceptions'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { projectConfig } from '..'

describe('projectConfig', () => {

  let project: string
  let port: number

  const stubValid = (): void => {
    vi.stubEnv('PROJECT_NAME', project)
    vi.stubEnv('PROJECT_ENV', AppEnv.Local)
    vi.stubEnv('PROJECT_PORT', String(port))
  }

  beforeEach(() => {
    project = faker.lorem.slug()
    port = faker.internet.port()
    Config.reset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    Config.reset()
  })

  describe('when the variables are valid', () => {

    it.each(Object.values(AppEnv))('should read the config of %s', env => {
      // Given:
      stubValid()
      vi.stubEnv('PROJECT_ENV', env)

      // Then:
      expect(projectConfig()).toEqual(expect.objectContaining({
        env,
        port,
        project,
      }))
    })

    it('should default the port to 3000 when PROJECT_PORT is left out', () => {
      // Given:
      stubValid()
      vi.stubEnv('PROJECT_PORT', undefined)

      // Then:
      expect(projectConfig()).toEqual(expect.objectContaining({ port: 3000 }))
    })

    it('should read PROJECT_VERSION', () => {
      // Given:
      const version = faker.system.semver()

      stubValid()
      vi.stubEnv('PROJECT_VERSION', version)

      // Then:
      expect(projectConfig()).toEqual(expect.objectContaining({ version }))
    })

    it('should version the project v0.0.0 without PROJECT_VERSION', () => {
      // Given:
      stubValid()
      vi.stubEnv('PROJECT_VERSION', undefined)

      // Then:
      expect(projectConfig().version).toBe('v0.0.0')
    })

  })

  describe('when a variable is missing or invalid', () => {

    it.each<[string, string, string | undefined, string]>([
      ['a missing PROJECT_NAME', 'PROJECT_NAME', undefined, 'required'],
      ['an empty PROJECT_NAME', 'PROJECT_NAME', '', 'too_small'],
      ['a missing PROJECT_ENV', 'PROJECT_ENV', undefined, 'required'],
      ['an unknown PROJECT_ENV', 'PROJECT_ENV', 'stage', 'invalid_value'],
      ['a PROJECT_PORT out of range', 'PROJECT_PORT', '70000', 'too_big'],
      ['a negative PROJECT_PORT', 'PROJECT_PORT', '-1', 'too_small'],
      ['a fractional PROJECT_PORT', 'PROJECT_PORT', '3000.5', 'invalid_type'],
    ])('should throw ValidationFailure for %s', (_case, path, value, code) => {
      // Given:
      stubValid()
      vi.stubEnv(path, value)

      // Then:
      expect(() => projectConfig()).toThrow(ValidationFailure)
      expect(() => projectConfig()).toThrow(expect.objectContaining({
        args: { issues: [expect.objectContaining({ code, path })] },
      }))
    })

  })

})
